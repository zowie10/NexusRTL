import asyncio
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from openai import APIStatusError
import main
from models import NL2IRRequest
from test_fsm_details import numeric_fixture, SPEC_PATH


def client_with(*results):
    client = MagicMock()
    client.with_options.return_value = client
    client.close = AsyncMock()
    client.chat.completions.create = AsyncMock(side_effect=list(results))
    return client


def response(data):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(data)))])


def error(status):
    return APIStatusError('private upstream payload', response=httpx.Response(status, request=httpx.Request('POST', 'https://example.invalid/v1'), headers={'Retry-After': '0.01'}), body={'error': 'busy' if status == 503 else 'invalid'})


class ReliabilityTests(unittest.IsolatedAsyncioTestCase):
    def request(self, message='please help with en and reg'):
        return NL2IRRequest(api_url='https://example.invalid', api_key='unused', model_name='mock', message=message)

    def connected(self):
        return SimpleNamespace(is_disconnected=AsyncMock(return_value=False))

    async def test_local_zero_calls_and_ambiguous_one_call(self):
        specs = ['设计一个计数器', 'module pulse_detect input clk output data_out', '请生成 Verilog 代码实现脉冲检测']
        if SPEC_PATH.exists():
            specs.append(SPEC_PATH.read_text(encoding='utf-8-sig'))
        with patch.object(main, '_make_async_client') as factory:
            for spec in specs:
                self.assertEqual((await main.check_intent(self.request(spec), self.connected()))['source'], 'local')
            factory.assert_not_called()
        client = client_with(SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='<result>yes</result>'))]))
        with patch.object(main, '_make_async_client', return_value=client):
            result = await main.check_intent(self.request(), self.connected())
        self.assertEqual(result['source'], 'llm')
        client.chat.completions.create.assert_awaited_once()
        client.close.assert_awaited_once()

    async def test_intent_timeout_classified_and_closed(self):
        client = client_with(asyncio.TimeoutError())
        with patch.object(main, '_make_async_client', return_value=client):
            result = await main.check_intent(self.request(), self.connected())
        self.assertEqual(result['code'], 'intent_timeout')
        client.close.assert_awaited_once()

    async def test_phase2_busy_does_not_retry(self):
        data = numeric_fixture()
        phase1 = {k: v for k, v in data.items() if k not in ('timing_fsm', 'control_data_flow')}
        for status in (503, 529):
            client = client_with(response(phase1), error(status))
            with self.assertRaises(main.UpstreamBusy):
                await main._nl_to_ir_two_phase(client, 'mock', '设计状态机')
            self.assertEqual(client.chat.completions.create.await_count, 2)

    async def test_phase2_timeout_degrades_to_split(self):
        data = numeric_fixture()
        phase1 = {k: v for k, v in data.items() if k not in ('timing_fsm', 'control_data_flow')}
        # Phase 2 首次超时 → 进入 Phase 2a+2b 拆分降级；降级也全败 → 报错，共 4 次调用
        client = client_with(response(phase1), asyncio.TimeoutError())
        with self.assertRaises(ValueError):
            await main._nl_to_ir_two_phase(client, 'mock', '设计状态机')
        self.assertEqual(client.chat.completions.create.await_count, 4)
        # 拆分降级成功时返回合并后的 IR，不再因首次超时直接失败
        client = client_with(response(phase1), asyncio.TimeoutError(),
                             response(data['timing_fsm']), response(data['control_data_flow']))
        ir = await main._nl_to_ir_two_phase(client, 'mock', '设计状态机')
        self.assertEqual(client.chat.completions.create.await_count, 4)
        self.assertEqual([s.name for s in ir.timing_fsm.fsm_states],
                         [s['name'] for s in data['timing_fsm']['fsm_states']])

    async def test_two_completions_overlap(self):
        started = 0
        two_started = asyncio.Event()
        release = asyncio.Event()

        async def completion(**kwargs):
            nonlocal started
            started += 1
            if started == 2:
                two_started.set()
            await release.wait()

        client = client_with()
        client.chat.completions.create.side_effect = completion
        tasks = [asyncio.create_task(main._timed_completion(client, 'test', model='mock')) for _ in range(2)]
        try:
            await asyncio.wait_for(two_started.wait(), 1)
            self.assertEqual(started, 2)
        finally:
            release.set()
            await asyncio.gather(*tasks)

    async def test_total_deadline_cancels_call(self):
        client = client_with()
        async def waiting(**kwargs):
            await asyncio.sleep(10)
        client.chat.completions.create.side_effect = waiting
        with self.assertRaises(ValueError):
            await main._nl_to_ir_two_phase(client, 'mock', '设计状态机', total_timeout=0.01)

    async def test_busy_exits_structured_and_other_errors_not_retried(self):
        client = client_with(error(503), error(503))
        with patch.object(main, '_make_async_client', return_value=client):
            result = await main.nl_to_ir(self.request('设计一个计数器'), self.connected())
        payload = json.loads(result.body)
        self.assertEqual(payload['code'], 'upstream_busy')
        self.assertTrue(payload['retryable'])
        self.assertEqual(client.chat.completions.create.await_count, 1)
        self.assertNotIn('private upstream', str(payload))
        client.close.assert_awaited_once()
        for status in (401, 422):
            client = client_with(error(status))
            with self.assertRaises(APIStatusError):
                await main._timed_completion(client, 'test', model='mock')
            client.chat.completions.create.assert_awaited_once()
        client = client_with(response({'invalid': True}))
        with self.assertRaises(ValueError):
            await main._nl_to_ir_two_phase(client, 'mock', 'FSM')
        client.chat.completions.create.assert_awaited_once()

    async def test_health_responsive_and_disconnect_stops_phase2(self):
        started = asyncio.Event()
        cancelled = asyncio.Event()
        async def waiting(**kwargs):
            started.set()
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.set()
        client = client_with()
        client.chat.completions.create.side_effect = waiting
        request = self.connected()
        with patch.object(main, '_make_async_client', return_value=client):
            task = asyncio.create_task(main.nl_to_ir(self.request('设计状态机'), request))
            await asyncio.wait_for(started.wait(), 1)
            health = await asyncio.wait_for(main.health(), 0.2)
            self.assertEqual(health['status'], 'ok')
            request.is_disconnected.return_value = True
            with self.assertRaises(asyncio.CancelledError):
                await asyncio.wait_for(task, 1)
        self.assertTrue(cancelled.is_set())
        client.chat.completions.create.assert_awaited_once()
        client.close.assert_awaited_once()
