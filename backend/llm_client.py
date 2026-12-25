"""Protocol adapters for the application's text completion interface."""
import os
from typing import Any
from types import SimpleNamespace
from urllib.parse import urlsplit, urlunsplit

from openai import AsyncOpenAI, AsyncStream, OpenAI, Stream, APIError

SERVER_DEFAULT_SENTINEL = '__SERVER_DEFAULT__'


def server_llm_info() -> dict[str, Any]:
    """Return non-sensitive metadata describing optional server-side LLM defaults.

    Never returns the actual API key.
    """
    configured = bool(os.getenv('NEXUSRTL_API_KEY', '').strip())
    protocol = (os.getenv('NEXUSRTL_API_PROTOCOL', 'chat_completions') or 'chat_completions').strip()
    if protocol not in ('chat_completions', 'messages', 'responses'):
        protocol = 'chat_completions'
    raw_name = (os.getenv('NEXUSRTL_PROVIDER_NAME', '试用') or '试用').strip()
    return {
        'configured': configured,
        'provider_name': raw_name,
        'model_name': (os.getenv('NEXUSRTL_MODEL_NAME', 'deepseek-flash') or 'deepseek-flash').strip(),
        'api_protocol': protocol,
        'trial_limit_flows': 1,
    }


def resolve_llm_credentials(api_url: str, api_key: str, api_protocol: str = 'chat_completions') -> tuple[str, str, str]:
    """Resolve effective LLM credentials: explicit BYOK always wins; otherwise fall back to server env."""
    raw_key = (api_key or '').strip()
    raw_url = (api_url or '').strip()
    use_server_default = (not raw_key) or (raw_key == SERVER_DEFAULT_SENTINEL)

    if use_server_default:
        env_key = os.getenv('NEXUSRTL_API_KEY', '').strip()
        if not env_key:
            raise ValueError('未配置 API Key，请在前端「配置 API」中填写或在服务端设置 NEXUSRTL_API_KEY 环境变量。')
        resolved_key = env_key
        if not raw_url or raw_url == SERVER_DEFAULT_SENTINEL:
            resolved_url = (os.getenv('NEXUSRTL_API_URL', 'https://api.deepseek.com/v1') or 'https://api.deepseek.com/v1').strip()
        else:
            resolved_url = raw_url
        env_proto = (os.getenv('NEXUSRTL_API_PROTOCOL', '') or '').strip()
        resolved_protocol = env_proto if (raw_url == SERVER_DEFAULT_SENTINEL and env_proto in ('chat_completions', 'messages', 'responses')) else api_protocol
        return resolved_url, resolved_key, resolved_protocol

    return raw_url, raw_key, api_protocol


def base_url(api_url):
    parts = urlsplit(api_url.strip())
    path = parts.path.rstrip('/')
    for suffix in ('/chat/completions', '/messages', '/responses', '/models'):
        if path.endswith(suffix):
            path = path[:-len(suffix)]
            break
    if not path:
        path = '/v1'
    return urlunsplit((parts.scheme, parts.netloc, path, parts.query, parts.fragment))


def _result(text, streaming=False):
    value = SimpleNamespace(content=text)
    return SimpleNamespace(choices=[SimpleNamespace(**{'delta' if streaming else 'message': value})])


def _body(protocol, kwargs):
    body = dict(kwargs)
    messages = body.pop('messages')
    response_format = body.pop('response_format', None)
    if protocol == 'responses':
        body['input'] = messages
        if 'max_tokens' in body:
            body['max_output_tokens'] = body.pop('max_tokens')
        if response_format:
            body['text'] = {'format': response_format}
    else:
        system = [m['content'] for m in messages if m['role'] in ('system', 'developer')]
        body['messages'] = [dict(m) for m in messages if m['role'] not in ('system', 'developer')]
        if system:
            body['system'] = '\n\n'.join(system)
        # Messages has no JSON-object mode; retain the contract in the system instruction.
        if response_format:
            body['system'] = body.get('system', '') + '\nReturn only a valid JSON object, without Markdown fences.'
        body.setdefault('max_tokens', 4096)
    return body


def _text(protocol, data):
    if protocol == 'messages':
        if data.get('stop_reason') == 'max_tokens':
            raise APIError('Model response exceeded token limit', request=None, body=data)
        return ''.join(b.get('text', '') for b in data.get('content', []) if b.get('type') == 'text')
    if data.get('status') in ('failed', 'incomplete'):
        raise APIError('Model response did not complete', request=None, body=data)
    return ''.join(b.get('text', '') for item in data.get('output', [])
                   if item.get('type') == 'message' for b in item.get('content', [])
                   if b.get('type') == 'output_text')


def _delta(protocol, event):
    kind = event.get('type')
    if kind in ('error', 'response.failed', 'response.incomplete'):
        raise APIError('Model stream failed', request=None, body=event)
    if protocol == 'messages' and kind == 'message_delta' and event.get('delta', {}).get('stop_reason') == 'max_tokens':
        raise APIError('Model stream exceeded token limit', request=None, body=event)
    if protocol == 'messages' and kind == 'content_block_delta':
        delta = event.get('delta', {})
        if delta.get('type') == 'text_delta':
            return delta.get('text', '')
    if protocol == 'responses' and kind == 'response.output_text.delta':
        return event.get('delta', '')
    return ''


class ClientAdapter:
    def __init__(self, client, protocol, asynchronous=False):
        self._client = client
        self.protocol = protocol
        self.asynchronous = asynchronous
        self.chat = SimpleNamespace(completions=self)
        self.models = client.models

    def with_options(self, **kwargs):
        return ClientAdapter(self._client.with_options(**kwargs), self.protocol, self.asynchronous)

    def close(self):
        return self._client.close()

    def create(self, **kwargs):
        if self.asynchronous:
            return self._create_async(**kwargs)
        streaming = kwargs.get('stream', False)
        response = self._client.post('/' + self.protocol, cast_to=dict[str, Any],
                                     body=_body(self.protocol, kwargs), stream=streaming,
                                     stream_cls=Stream[dict[str, Any]])
        if not streaming:
            return _result(_text(self.protocol, response))
        return self._stream(response)

    def _stream(self, response):
        try:
            for event in response:
                text = _delta(self.protocol, event)
                if text:
                    yield _result(text, True)
        finally:
            response.close()

    async def _create_async(self, **kwargs):
        streaming = kwargs.get('stream', False)
        response = await self._client.post('/' + self.protocol, cast_to=dict[str, Any],
                                           body=_body(self.protocol, kwargs), stream=streaming,
                                           stream_cls=AsyncStream[dict[str, Any]])
        if not streaming:
            return _result(_text(self.protocol, response))
        return self._stream_async(response)

    async def _stream_async(self, response):
        try:
            async for event in response:
                text = _delta(self.protocol, event)
                if text:
                    yield _result(text, True)
        finally:
            await response.close()


def make_client(api_url, api_key, timeout=60.0, api_protocol='chat_completions', *, asynchronous=False):
    api_url, api_key, api_protocol = resolve_llm_credentials(api_url, api_key, api_protocol)
    if api_protocol not in ('chat_completions', 'messages', 'responses'):
        raise ValueError('Unsupported API protocol')
    headers = {'x-api-key': api_key, 'anthropic-version': '2023-06-01'} if api_protocol == 'messages' else None
    cls = AsyncOpenAI if asynchronous else OpenAI
    client = cls(base_url=base_url(api_url), api_key=api_key, timeout=timeout,
                 max_retries=0, default_headers=headers)
    return client if api_protocol == 'chat_completions' else ClientAdapter(client, api_protocol, asynchronous)
