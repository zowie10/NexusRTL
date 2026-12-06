import asyncio
import json
import unittest
from unittest.mock import patch

import httpx
from openai import OpenAI, AsyncOpenAI, AuthenticationError, APIError
from fastapi.testclient import TestClient

import llm_client
import main
from models import NL2IRRequest, GenerateRTLRequest, AutoFixRequest, AnalyzeFixRequest


class ProtocolTests(unittest.TestCase):
    def client(self, protocol, handler, asynchronous=False):
        transport = httpx.MockTransport(handler)
        if asynchronous:
            factory = lambda **kw: AsyncOpenAI(**kw, http_client=httpx.AsyncClient(transport=transport))
            name = 'AsyncOpenAI'
        else:
            factory = lambda **kw: OpenAI(**kw, http_client=httpx.Client(transport=transport))
            name = 'OpenAI'
        with patch.object(llm_client, name, side_effect=factory):
            return llm_client.make_client('https://example.invalid/v1/' + ('chat/completions' if protocol == 'chat_completions' else protocol),
                                          'secret', api_protocol=protocol, asynchronous=asynchronous)

    def handler(self, protocol, streaming=False):
        def handle(request):
            body = json.loads(request.content)
            self.assertEqual(request.url.path, '/v1/' + ('chat/completions' if protocol == 'chat_completions' else protocol))
            self.assertEqual(body['model'], 'mock')
            self.assertEqual(body['temperature'], 0.2)
            if protocol == 'messages':
                self.assertEqual(request.headers['x-api-key'], 'secret')
                self.assertEqual(request.headers['anthropic-version'], '2023-06-01')
                self.assertEqual(request.headers['authorization'], 'Bearer secret')
                self.assertEqual(body['messages'], [{'role': 'user', 'content': 'hello'}, {'role': 'assistant', 'content': 'previous'}, {'role': 'user', 'content': 'next'}])
                self.assertIn('system instructions', body['system'])
                self.assertIn('JSON', body['system'])
                self.assertEqual(body['max_tokens'], 123)
                self.assertNotIn('response_format', body)
                data = {'content': [{'type': 'thinking', 'thinking': 'hidden'}, {'type': 'text', 'text': 'module m;'}, {'type': 'text', 'text': ' endmodule'}]}
                events = [{'type': 'content_block_delta', 'delta': {'type': 'thinking_delta', 'thinking': 'hidden'}}, {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': 'module m; endmodule'}}]
            elif protocol == 'responses':
                self.assertEqual(body['input'][0]['content'], 'system instructions')
                self.assertEqual(body['max_output_tokens'], 123)
                self.assertEqual(body['text'], {'format': {'type': 'json_object'}})
                self.assertNotIn('max_tokens', body)
                data = {'output': [{'type': 'reasoning'}, {'type': 'message', 'content': [{'type': 'output_text', 'text': 'module m; endmodule'}]}]}
                events = [{'type': 'response.created'}, {'type': 'response.output_text.delta', 'delta': 'module m; endmodule'}, {'type': 'response.completed'}]
            else:
                self.assertEqual(body['max_tokens'], 123)
                self.assertEqual(body['response_format'], {'type': 'json_object'})
                data = {'choices': [{'message': {'role': 'assistant', 'content': 'module m; endmodule'}}]}
                events = [{'choices': [{'delta': {'content': 'module m; endmodule'}}]}]
            if streaming:
                return httpx.Response(200, headers={'content-type': 'text/event-stream'},
                                      text=''.join(('event: ' + e['type'] + '\n' if 'type' in e else '') + 'data: ' + json.dumps(e) + '\n\n' for e in events) + 'data: [DONE]\n\n')
            return httpx.Response(200, json=data)
        return handle

    def kwargs(self, streaming=False):
        return dict(model='mock', messages=[{'role': 'system', 'content': 'system instructions'},
                    {'role': 'user', 'content': 'hello'}, {'role': 'assistant', 'content': 'previous'}, {'role': 'user', 'content': 'next'}],
                    max_tokens=123, temperature=0.2, response_format={'type': 'json_object'}, stream=streaming)

    def test_sync_and_async_wire_contract(self):
        for protocol in ('chat_completions', 'messages', 'responses'):
            for streaming in (False, True):
                with self.subTest(protocol=protocol, streaming=streaming):
                    client = self.client(protocol, self.handler(protocol, streaming))
                    try:
                        result = client.with_options(timeout=9).chat.completions.create(**self.kwargs(streaming))
                        text = ''.join(c.choices[0].delta.content for c in result) if streaming else result.choices[0].message.content
                        self.assertEqual(text, 'module m; endmodule')
                    finally:
                        client.close()
                    async def run():
                        client = self.client(protocol, self.handler(protocol, streaming), True)
                        try:
                            result = await client.with_options(timeout=9).chat.completions.create(**self.kwargs(streaming))
                            text = ''.join([c.choices[0].delta.content async for c in result]) if streaming else result.choices[0].message.content
                            self.assertEqual(text, 'module m; endmodule')
                        finally:
                            await client.close()
                    asyncio.run(run())

    def test_error_types_preserved(self):
        for protocol in ('messages', 'responses'):
            client = self.client(protocol, lambda req: httpx.Response(401, json={'error': {'message': 'invalid key'}}))
            try:
                with self.assertRaises(AuthenticationError):
                    client.chat.completions.create(**self.kwargs())
            finally:
                client.close()
            with self.assertRaises(APIError):
                llm_client._delta(protocol, {'type': 'error', 'error': {'message': 'failed'}})

    def test_messages_truncation_rejected(self):
        client = self.client('messages', lambda request: httpx.Response(200, json={
            'content': [{'type': 'text', 'text': '{"incomplete":'}], 'stop_reason': 'max_tokens'}))
        try:
            with self.assertRaises(APIError):
                client.chat.completions.create(**self.kwargs())
        finally:
            client.close()
        client = self.client('messages', lambda request: httpx.Response(200,
            headers={'content-type': 'text/event-stream'}, text=
            'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"partial"}}\n\n'
            'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}\n\n'))
        try:
            stream = client.chat.completions.create(**self.kwargs(True))
            self.assertEqual(next(stream).choices[0].delta.content, 'partial')
            with self.assertRaises(APIError):
                next(stream)
        finally:
            client.close()

    def test_url_normalization(self):
        for suffix in ('', '/', '/v1', '/v1/', '/v1/messages', '/v1/responses', '/v1/chat/completions'):
            self.assertEqual(llm_client.base_url('https://example.invalid' + suffix), 'https://example.invalid/v1')
        self.assertEqual(llm_client.base_url('https://example.invalid/proxy/v2/responses'), 'https://example.invalid/proxy/v2')

    def test_every_llm_request_schema_has_protocol(self):
        from pydantic import ValidationError
        schemas = [NL2IRRequest, GenerateRTLRequest, AutoFixRequest, AnalyzeFixRequest,
                   main.NL2IRSplitRequest, main.NL2IRPhase2Request, main.ChatRequest, main.GenTBRequest, main.LLMConnectionRequest]
        for schema in schemas:
            self.assertEqual(schema.model_fields['api_protocol'].default, 'chat_completions')
            with self.assertRaises(ValidationError):
                schema(api_protocol='unsupported')

    def test_connection_and_models_endpoints(self):
        for protocol in ('chat_completions', 'messages', 'responses'):
            calls = []
            def handle(request):
                calls.append(request)
                if protocol == 'messages':
                    self.assertEqual(request.headers['x-api-key'], 'secret')
                if request.url.path.endswith('/models'):
                    return httpx.Response(200, json={'data': [{'id': 'mock', 'display_name': 'Mock model'}]})
                self.assertEqual(json.loads(request.content)['model'], 'mock')
                data = {'choices': [{'message': {'content': 'OK'}}]} if protocol == 'chat_completions' else ({'content': [{'type': 'text', 'text': 'OK'}]} if protocol == 'messages' else {'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': 'OK'}]}]})
                return httpx.Response(200, json=data)
            def factory(*args, **kwargs):
                return self.client(protocol, handle, True)
            with patch.object(main, '_make_async_client', side_effect=factory):
                with TestClient(main.app) as api:
                    payload = dict(api_url='https://example.invalid', api_key='secret', model_name='mock', api_protocol=protocol)
                    self.assertEqual(api.post('/api/test-connection', json=payload).json(), {'success': True})
                    self.assertEqual(api.post('/api/models', json=payload).json()['data'][0]['id'], 'mock')
                    self.assertEqual(len(calls), 2)
                    payload['api_protocol'] = 'unsupported'
                    self.assertEqual(api.post('/api/test-connection', json=payload).status_code, 422)

    def test_all_request_client_factories_forward_protocol(self):
        import ast
        import inspect
        tree = ast.parse(inspect.getsource(main))
        calls = [node for node in ast.walk(tree) if isinstance(node, ast.Call)
                 and isinstance(node.func, ast.Name) and node.func.id in ('_make_client', '_make_async_client')]
        self.assertGreaterEqual(len(calls), 15)
        for call in calls:
            keyword = next((k.value for k in call.keywords if k.arg == 'api_protocol'), None)
            self.assertIsInstance(keyword, ast.Attribute, f'line {call.lineno}')
            self.assertEqual(ast.unparse(keyword), 'req.api_protocol')
        generation = next(node for node in ast.walk(tree) if isinstance(node, ast.Call)
                          and isinstance(node.func, ast.Name) and node.func.id == 'GenerateRTLRequest')
        self.assertIn('api_protocol=req.api_protocol', ast.unparse(generation))

    def test_connection_errors_do_not_expose_secrets(self):
        for protocol in ('chat_completions', 'messages', 'responses'):
            def factory(*args, **kwargs):
                return self.client(protocol, lambda request: httpx.Response(401, json={'error': {'message': 'secret private upstream payload'}}), True)
            with patch.object(main, '_make_async_client', side_effect=factory):
                with TestClient(main.app) as api:
                    payload = dict(api_url='https://example.invalid', api_key='secret', api_protocol=protocol)
                    for path in ('/api/models', '/api/test-connection'):
                        response = api.post(path, json=payload)
                        self.assertEqual(response.status_code, 502)
                        self.assertFalse(response.json()['success'])
                        self.assertNotIn('secret', response.text)

    def test_connection_status_errors_are_classified_and_sanitized(self):
        expected = {400: 'invalid_parameters', 401: 'authentication_failed',
                    403: 'permission_denied', 404: 'model_or_path_not_found',
                    429: 'rate_limit_or_quota', 503: 'upstream_error'}
        for protocol in ('chat_completions', 'messages', 'responses'):
            for status, code in expected.items():
                calls = []
                def handle(request):
                    calls.append(request)
                    return httpx.Response(status, json={'error': {'message': 'secret private upstream payload'}})
                def factory(*args, **kwargs):
                    return self.client(protocol, handle, True)
                with self.subTest(protocol=protocol, status=status), patch.object(main, '_make_async_client', side_effect=factory):
                    with TestClient(main.app) as api:
                        payload = dict(api_url='https://example.invalid', api_key='secret', api_protocol=protocol)
                        for path in ('/api/test-connection', '/api/models'):
                            response = api.post(path, json=payload)
                            self.assertEqual(response.status_code, 502)
                            self.assertEqual(response.json()['code'], code)
                            self.assertEqual(response.json()['upstream_status'], status)
                            self.assertNotIn('secret', response.text)
                            self.assertNotIn('private', response.text)
                        self.assertEqual(len(calls), 2)

    def test_connection_network_errors_and_deadline(self):
        for error, code in ((httpx.ReadTimeout, 'timeout'), (httpx.ConnectError, 'network_error')):
            def handle(request):
                raise error('secret private network details', request=request)
            with patch.object(main, '_make_async_client', side_effect=lambda *a, **kw: self.client('chat_completions', handle, True)):
                with TestClient(main.app) as api:
                    for path in ('/api/test-connection', '/api/models'):
                        result = api.post(path, json=dict(api_url='https://example.invalid', api_key='secret'))
                        self.assertEqual(result.json()['code'], code)
                        self.assertNotIn('secret', result.text)
        async def stall(request):
            await asyncio.Event().wait()
        client = self.client('chat_completions', stall, True)
        with patch.object(main, '_make_async_client', return_value=client), patch.object(main, 'LLM_PROBE_TIMEOUT', 0.01):
            with TestClient(main.app) as api:
                result = api.post('/api/test-connection', json=dict(api_url='https://example.invalid', api_key='secret'))
                self.assertEqual(result.json()['code'], 'timeout')
                self.assertTrue(client.is_closed())

    def test_connection_probe_budget_and_reasoning_only_response(self):
        for message in ({'content': 'OK'}, {'content': None, 'reasoning_content': 'I should reply OK.'}):
            calls = []
            def handle(request):
                calls.append(request)
                body = json.loads(request.content)
                self.assertEqual(body['model'], 'deepseek-flash')
                self.assertEqual(body['max_tokens'], 256)
                self.assertNotIn('temperature', body)
                self.assertNotIn('response_format', body)
                self.assertEqual(request.extensions['timeout']['read'], 30.0)
                return httpx.Response(200, json={'choices': [{'message': message, 'finish_reason': 'length'}]})
            client = self.client('chat_completions', handle, True).with_options(timeout=30.0)
            with patch.object(main, '_make_async_client', return_value=client) as factory:
                with TestClient(main.app) as api:
                    result = api.post('/api/test-connection', json=dict(api_url='https://example.invalid', api_key='secret', model_name='deepseek-flash'))
                    self.assertEqual(result.json(), {'success': True})
                    self.assertEqual(factory.call_args.kwargs['timeout'], 30.0)
                    self.assertEqual(len(calls), 1)
                    self.assertTrue(client.is_closed())

    def test_connection_empty_malformed_and_creation_failure(self):
        for data, code in (({'choices': []}, 'empty_response'),
                           ({'choices': [{'message': {'content': '   '}}]}, 'empty_response'),
                           ({'unexpected': 'secret'}, 'empty_response')):
            client = self.client('chat_completions', lambda request: httpx.Response(200, json=data), True)
            with patch.object(main, '_make_async_client', return_value=client):
                with TestClient(main.app) as api:
                    result = api.post('/api/test-connection', json=dict(api_url='https://example.invalid', api_key='secret'))
                    self.assertEqual(result.json()['code'], code)
                    self.assertNotIn('secret', result.text)
                    self.assertTrue(client.is_closed())
        with patch.object(main, '_make_async_client', side_effect=ValueError('secret configuration')):
            with TestClient(main.app) as api:
                for path in ('/api/test-connection', '/api/models'):
                    result = api.post(path, json=dict(api_url='https://example.invalid', api_key='secret'))
                    self.assertEqual(result.json()['code'], 'invalid_configuration')
                    self.assertNotIn('secret', result.text)

    def test_connection_protocol_budget_exhaustion_is_explicit(self):
        for protocol, data in (
            ('messages', {'content': [{'type': 'thinking', 'thinking': 'secret'}], 'stop_reason': 'max_tokens'}),
            ('responses', {'status': 'incomplete', 'incomplete_details': {'reason': 'max_output_tokens'}, 'output': []}),
        ):
            def handle(request):
                body = json.loads(request.content)
                self.assertEqual(body['max_tokens' if protocol == 'messages' else 'max_output_tokens'], 256)
                return httpx.Response(200, json=data)
            with patch.object(main, '_make_async_client', side_effect=lambda *a, **kw: self.client(protocol, handle, True)):
                with TestClient(main.app) as api:
                    result = api.post('/api/test-connection', json=dict(api_url='https://example.invalid', api_key='secret', api_protocol=protocol))
                    self.assertEqual(result.json()['code'], 'token_budget_exhausted')
                    self.assertNotIn('secret', result.text)

    def test_connection_cleanup_does_not_replace_safe_error(self):
        client = self.client('chat_completions', lambda request: httpx.Response(401, json={}), True)
        close = client.close
        async def fail_close():
            await close()
            raise RuntimeError('secret cleanup details')
        with patch.object(client, 'close', side_effect=fail_close), patch.object(main, '_make_async_client', return_value=client):
            with TestClient(main.app) as api:
                result = api.post('/api/test-connection', json=dict(api_url='https://example.invalid', api_key='secret'))
                self.assertEqual(result.json()['code'], 'authentication_failed')
                self.assertNotIn('secret', result.text)

    def test_rtl_stream_uses_protocol(self):
        async def run(protocol):
            req = GenerateRTLRequest(api_url='https://example.invalid', api_key='secret', api_protocol=protocol, ir={})
            client = self.client(protocol, self.handler(protocol, True))
            with patch.object(main, '_make_client', return_value=client) as factory:
                # Verify the real SSE consumer with actual protocol stream parsing.
                with patch.object(client.chat.completions, 'create', side_effect=lambda **kw: client._stream(iter_stream(protocol))):
                    chunks = [chunk async for chunk in main._generate_rtl_stream(req)]
                self.assertIn('module m; endmodule', ''.join(chunks))
                self.assertEqual(factory.call_args.kwargs['api_protocol'], protocol)
            client.close()
        class iter_stream:
            def __init__(self, protocol): self.protocol = protocol
            def __iter__(self):
                yield {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': 'module m; endmodule'}} if self.protocol == 'messages' else {'type': 'response.output_text.delta', 'delta': 'module m; endmodule'}
            def close(self): pass
        for protocol in ('messages', 'responses'):
            asyncio.run(run(protocol))


if __name__ == '__main__':
    unittest.main()
