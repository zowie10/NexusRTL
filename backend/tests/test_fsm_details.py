import asyncio
import copy
import json
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch
from pydantic import ValidationError, create_model
from types import SimpleNamespace
from models import HardwareIR
from static_checker import StaticChecker
import main


def fixture():
    names = ['WAIT_ZERO', 'SEEN_ZERO', 'SEEN_01', 'PULSE_END']
    defaults = ['WAIT_ZERO', 'SEEN_ZERO', 'WAIT_ZERO', 'SEEN_ZERO']
    targets = ['SEEN_ZERO', 'SEEN_01', 'PULSE_END', 'SEEN_01']
    return dict(module_name='pulse_detect', notes='retain me', interface_def=[
        dict(name='data_in', width=1, direction='input'),
        dict(name='data_out', width=1, direction='output', registered=False)],
        constraints=dict(reset_behavior='async_active_low', reset_value=''),
        timing_fsm=dict(initial_state='WAIT_ZERO', initial_state_source_type='explicit',
            fsm_states=[dict(name=n, outputs=[dict(signal_name='data_out', value="1'b1" if i == 3 else "1'b0")], default_transition=defaults[i]) for i, n in enumerate(names)],
            fsm_transitions=[dict(from_state=n, to_state=targets[i], condition=f"data_in == 1'b{i % 2}") for i, n in enumerate(names)]),
        control_data_flow=dict(trigger_sources=[dict(signal_name='data_out', logic_description='state output')]))


SPEC_PATH = Path(r'D:\SIT\LLM FSM sit\dataset\by_dataset\RTLLM\NL_FSM\RTLLM_pulse_detect\spec.txt')


def numeric_fixture():
    data = fixture()
    data['interface_def'][:0] = [
        dict(name='clk', width=1, direction='input'),
        dict(name='rst_n', width=1, direction='input'),
    ]
    for i, state in enumerate(data['timing_fsm']['fsm_states']):
        state['outputs'][0]['value'] = 1 if i == 3 else 0
    return data


def mock_client(*responses, asynchronous=True):
    client = MagicMock()
    client.with_options.return_value = client
    if asynchronous:
        client.chat.completions.create = AsyncMock()
        client.close = AsyncMock()
    client.chat.completions.create.side_effect = [
        SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(data)))])
        for data in responses
    ]
    return client


class FSMTests(unittest.TestCase):
    def test_original_schema_reproduces_four_numeric_errors(self):
        output = create_model('OriginalFSMOutput', signal_name=(str, ...), value=(str, ...))
        state = create_model('OriginalFSMState', name=(str, ...), outputs=(list[output], ...))
        timing = create_model('OriginalTiming', fsm_states=(list[state], ...))
        original_ir = create_model('OriginalHardwareIR', timing_fsm=(timing, ...))
        with self.assertRaises(ValidationError) as raised:
            original_ir(**numeric_fixture())
        self.assertEqual([error['loc'] for error in raised.exception.errors()], [
            ('timing_fsm', 'fsm_states', i, 'outputs', 0, 'value') for i in range(4)
        ])
        self.assertEqual([s.outputs[0].value for s in HardwareIR(**numeric_fixture()).timing_fsm.fsm_states], ['0', '0', '0', '1'])

    def test_output_value_model_boundary(self):
        for value in (0, 1, -2, 2**80, '0', '1', "1'b1", 'data_in ? 1 : 0'):
            with self.subTest(value=value):
                data = numeric_fixture()
                data['timing_fsm']['fsm_states'][0]['outputs'][0]['value'] = value
                ir = HardwareIR(**data)
                self.assertEqual(ir.timing_fsm.fsm_states[0].outputs[0].value, str(value))
        for value in ({'value': 1}, [0], True, False, None, 1.5, 1.0):
            with self.subTest(value=value):
                data = numeric_fixture()
                data['timing_fsm']['fsm_states'][0]['outputs'][0]['value'] = value
                with self.assertRaises(ValidationError):
                    HardwareIR(**data)

    def test_all_normalization_paths_preserve_numeric_outputs(self):
        for transform in (lambda data: data, main._normalize_ir_fields, main._sanitize_ir_data):
            with self.subTest(transform=transform.__name__):
                ir = HardwareIR(**transform(numeric_fixture()))
                self.assertEqual([s.outputs[0].value for s in ir.timing_fsm.fsm_states], ['0', '0', '0', '1'])
        for raw in (json.dumps(numeric_fixture()), '```json\n' + json.dumps(numeric_fixture()) + '\n```',
                    'analysis\n' + json.dumps(numeric_fixture())):
            self.assertEqual(main._parse_ir_json(raw).timing_fsm.fsm_states[3].outputs[0].value, '1')

    @unittest.skipUnless(SPEC_PATH.exists(), 'external pulse_detect spec is unavailable')
    def test_real_spec_two_phase_and_fallback(self):
        spec = SPEC_PATH.read_text(encoding='utf-8-sig')
        data = numeric_fixture()
        phase1 = {k: v for k, v in data.items() if k not in ('timing_fsm', 'control_data_flow')}
        phase2 = {k: data[k] for k in ('timing_fsm', 'control_data_flow')}
        for fallback in (False, True):
            responses = [phase1, {}, data['timing_fsm'], data['control_data_flow']] if fallback else [phase1, phase2]
            client = mock_client(*responses)
            with self.subTest(fallback=fallback), self.assertLogs('nexusrtl', level='INFO') as logs:
                ir, _ = asyncio.run(main._nl_to_ir_two_phase(client, 'mock-model', spec))
            self.assertEqual([s.outputs[0].value for s in ir.timing_fsm.fsm_states], ['0', '0', '0', '1'])
            self.assertEqual(len(ir.timing_fsm.fsm_transitions), 4)
            self.assertEqual(client.chat.completions.create.call_count, len(responses))
            for call in client.chat.completions.create.call_args_list:
                self.assertIn(spec, call.kwargs['messages'][1]['content'])
            self.assertTrue(any('elapsed_s=' in line for line in logs.output))

    @unittest.skipUnless(SPEC_PATH.exists(), 'external pulse_detect spec is unavailable')
    def test_stream_split_continue_and_fix_numeric_outputs(self):
        from models import NL2IRRequest, AutoFixRequest, AnalyzeFixRequest, Defect
        spec = SPEC_PATH.read_text(encoding='utf-8-sig')
        data = numeric_fixture()
        phase1 = {k: v for k, v in data.items() if k not in ('timing_fsm', 'control_data_flow')}
        common = dict(api_url='https://example.invalid', api_key='unused', message=spec)
        client = mock_client(phase1, data['timing_fsm'], data['control_data_flow'])
        async def collect():
            response = await main.nl_to_ir_stream(NL2IRRequest(**common))
            return ''.join([chunk async for chunk in response.body_iterator])
        with patch.object(main, '_make_async_client', return_value=client):
            events = [json.loads(line[6:]) for line in asyncio.run(collect()).splitlines() if line.startswith('data: ')]
        self.assertEqual(events[-1]['stage'], 'done')
        self.assertEqual(events[-1]['ir']['timing_fsm']['fsm_states'][3]['outputs'][0]['value'], '1')
        self.assertEqual(client.chat.completions.create.call_count, 3)
        for endpoint, request_type, responses in (
            (main.nl_to_ir_split, main.NL2IRSplitRequest, [data['timing_fsm'], data['control_data_flow']]),
            (main.nl_to_ir_phase2, main.NL2IRPhase2Request, [{k: data[k] for k in ('timing_fsm', 'control_data_flow')}]),
        ):
            client = mock_client(*responses)
            with patch.object(main, '_make_async_client', return_value=client):
                response = asyncio.run(endpoint(request_type(**common, **phase1)))
            self.assertEqual(response.status, 'success')
            self.assertEqual(response.ir.timing_fsm.fsm_states[3].outputs[0].value, '1')
            self.assertEqual(client.chat.completions.create.call_count, len(responses))
        ir = HardwareIR(**copy.deepcopy(data))
        defect = Defect(type='warning', title='test', description='test')
        for endpoint, request, payload in (
            (main.auto_fix, AutoFixRequest(api_url=common['api_url'], api_key='unused', ir=ir, defects=[defect]), data),
            (main.analyze_fix, AnalyzeFixRequest(api_url=common['api_url'], api_key='unused', ir=ir, defect=defect, user_solution='retain pulse'), {'fixed_ir': data, 'verdict': 'good'}),
        ):
            client = mock_client(payload, asynchronous=False)
            with patch.object(main, '_make_client', return_value=client):
                response = asyncio.run(endpoint(request))
            self.assertEqual(response.status, 'success')
            self.assertEqual(response.fixed_ir.timing_fsm.fsm_states[3].outputs[0].value, '1')
            client.chat.completions.create.assert_called_once()

    def test_numeric_output_does_not_trigger_llm_repair(self):
        client = mock_client(numeric_fixture(), asynchronous=False)
        ir = main._parse_ir_with_retry(client, 'mock-model', [])
        self.assertEqual(ir.timing_fsm.fsm_states[3].outputs[0].value, '1')
        client.chat.completions.create.assert_called_once()

    def test_invalid_schema_is_not_reparsed_as_json_syntax(self):
        data = numeric_fixture()
        data['timing_fsm']['fsm_states'][0]['outputs'][0]['value'] = True
        with patch.object(main, '_repair_json', wraps=main._repair_json) as repair:
            with self.assertRaisesRegex(ValueError, 'schema'):
                main._parse_ir_json(json.dumps(data))
        repair.assert_not_called()

    def test_timed_completion_records_failure_without_content(self):
        client = MagicMock()
        client.chat.completions.create.side_effect = RuntimeError('private payload')
        with self.assertLogs('nexusrtl', level='INFO') as logs:
            with self.assertRaises(RuntimeError):
                asyncio.run(main._timed_completion(client, 'test.phase', model='mock-model', max_tokens=100))
        self.assertIn('outcome=RuntimeError', logs.output[-1])
        self.assertNotIn('private payload', logs.output[-1])

    def test_roundtrip_and_old_defaults(self):
        ir = HardwareIR(**fixture())
        self.assertEqual(HardwareIR(**ir.model_dump()).model_dump(), ir.model_dump())
        self.assertFalse(ir.interface_def[1].registered)
        self.assertEqual(ir.constraints.reset_value, '')
        self.assertEqual(HardwareIR().timing_fsm.clock_name, '')
        self.assertIsNone(HardwareIR().timing_fsm.initial_state)

    def test_checker_initial_outputs_targets_and_literals(self):
        checker = StaticChecker(HardwareIR(**fixture()))
        checker.check_fsm_reset()
        checker.check_variable_closure()
        self.assertEqual(checker.ctx.fatals, [])
        data = fixture()
        data['timing_fsm']['fsm_states'][0]['default_transition'] = 'MISSING'
        checker = StaticChecker(HardwareIR(**data))
        checker.check_fsm_reset()
        self.assertTrue(checker.ctx.fatals)
        self.assertEqual(checker._extract_identifiers("data_in == 1'b0"), {'data_in'})

    def test_mock_extraction_preserves_details(self):
        data = fixture()
        phase1 = {k: v for k, v in data.items() if k not in ['timing_fsm', 'control_data_flow']}
        phase1['behavior_summary'] = {'stateful': True}
        client = MagicMock()
        client.with_options.return_value = client
        client.chat.completions.create = AsyncMock()
        client.chat.completions.create.side_effect = [SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(x)))]) for x in [phase1, {k: data[k] for k in ['timing_fsm', 'control_data_flow']}]]
        ir, _ = asyncio.run(main._nl_to_ir_two_phase(client, 'test-model', 'FSM pulse_detect asynchronous active_low unsigned ' + 'x' * 400 + ' initial_state WAIT_ZERO'))
        self.assertEqual(ir.module_name, 'pulse_detect')
        self.assertIn('retain me', ir.notes)
        self.assertEqual(ir.timing_fsm.initial_state, 'WAIT_ZERO')
        self.assertEqual(ir.timing_fsm.fsm_states[3].outputs[0].value, "1'b1")
        self.assertEqual(ir.constraints.reset_behavior.value, 'async_active_low')
        self.assertEqual(ir.constraints.arithmetic_type, 'unsigned')
        self.assertIn('initial_state WAIT_ZERO', client.chat.completions.create.call_args_list[1].kwargs['messages'][1]['content'])
