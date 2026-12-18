"""Optional Redis-backed session persistence for cloud deployments.

When ``REDIS_URL`` is configured (e.g. ``redis://127.0.0.1:6379/0``), NexusRTL
persists sanitized design sessions and Hardware IR snapshots to Redis so they
survive browser reloads, multi-device access, and full server reset/restore
workflows.

When ``REDIS_URL`` is unset (local desktop usage), this module stays inert and
existing local browser/file storage behaves identically.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

logger = logging.getLogger("nexusrtl.redis")

SESSIONS_HASH_KEY = "nexusrtl:sessions"
ACTIVE_SESSION_KEY = "nexusrtl:active_session_id"

_SENSITIVE_KEYS = frozenset({
    "providers", "providerProfiles", "activeProviderId",
    "saveDestination", "directoryHandle",
    "apiUrl", "api_url", "apiKey", "api_key",
    "llmApiKey", "llmApiUrl", "llmModelName", "llmApiProtocol",
    "model_name", "api_protocol", "token", "auth_token",
})


def _strip_sensitive(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            k: _strip_sensitive(v)
            for k, v in value.items()
            if k not in _SENSITIVE_KEYS
        }
    if isinstance(value, list):
        return [_strip_sensitive(item) for item in value]
    return value


class CloudSessionSyncRequest(BaseModel):
    sessions: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    active_session_id: str | None = Field(default=None, max_length=128)


class RedisSessionStore:
    """Lightweight Redis session store with safe fallback when disabled."""

    def __init__(self, redis_url: str | None = None, client: Any = None):
        self._explicit_url = redis_url
        self._client = client

    @property
    def url(self) -> str:
        if self._explicit_url is not None:
            return self._explicit_url.strip()
        return os.getenv("REDIS_URL", "").strip()

    @property
    def enabled(self) -> bool:
        return bool(self._client is not None or self.url)

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.url:
            return None
        try:
            import redis
        except ImportError as exc:
            raise RuntimeError("redis package is not installed; run `pip install redis`") from exc
        self._client = redis.Redis.from_url(
            self.url,
            decode_responses=True,
            socket_connect_timeout=2.0,
            socket_timeout=2.0,
        )
        return self._client

    def health(self) -> dict[str, Any]:
        if not self.enabled:
            return {"enabled": False, "status": "disabled", "session_count": 0}
        try:
            client = self._get_client()
            client.ping()
            count = int(client.hlen(SESSIONS_HASH_KEY))
            return {"enabled": True, "status": "ok", "session_count": count}
        except Exception as exc:
            logger.warning("Redis health check failed: %s", type(exc).__name__)
            return {"enabled": True, "status": "error", "error": type(exc).__name__, "session_count": 0}

    def list_sessions(self) -> tuple[list[dict[str, Any]], str | None]:
        client = self._get_client()
        if client is None:
            return [], None
        raw_map = client.hgetall(SESSIONS_HASH_KEY) or {}
        sessions: list[dict[str, Any]] = []
        for raw_val in raw_map.values():
            try:
                parsed = json.loads(raw_val)
                if isinstance(parsed, dict) and parsed.get("sessionId"):
                    sessions.append(parsed)
            except (TypeError, ValueError):
                continue
        sessions.sort(key=lambda item: float(item.get("lastUsedAt") or 0), reverse=True)
        active_id = client.get(ACTIVE_SESSION_KEY)
        return sessions, active_id

    def save_sessions(self, sessions: list[dict[str, Any]], active_session_id: str | None = None) -> int:
        client = self._get_client()
        if client is None:
            return 0
        saved = 0
        pipe = client.pipeline()
        for row in sessions:
            sid = str(row.get("sessionId") or "").strip()
            if not sid or len(sid) > 128:
                continue
            clean = _strip_sensitive(row)
            encoded = json.dumps(clean, ensure_ascii=False)
            if len(encoded.encode("utf-8")) > 4_000_000:
                continue
            pipe.hset(SESSIONS_HASH_KEY, sid, encoded)
            saved += 1
        if active_session_id:
            pipe.set(ACTIVE_SESSION_KEY, active_session_id)
        pipe.execute()
        return saved

    def delete_session(self, session_id: str) -> bool:
        client = self._get_client()
        if client is None:
            return False
        removed = bool(client.hdel(SESSIONS_HASH_KEY, session_id))
        if client.get(ACTIVE_SESSION_KEY) == session_id:
            client.delete(ACTIVE_SESSION_KEY)
        return removed


default_redis_store = RedisSessionStore()


def create_cloud_session_router(verify_auth, store: RedisSessionStore | None = None) -> APIRouter:
    active_store = store or default_redis_store
    router = APIRouter(prefix="/api/cloud-sessions", dependencies=[Depends(verify_auth)])

    @router.get("")
    def get_cloud_sessions():
        if not active_store.enabled:
            return {"enabled": False, "sessions": [], "active_session_id": None}
        try:
            sessions, active_id = active_store.list_sessions()
            return {"enabled": True, "sessions": sessions, "active_session_id": active_id}
        except Exception as exc:
            logger.warning("Failed to load Redis sessions: %s", type(exc).__name__)
            raise HTTPException(503, f"Redis 会话读取失败: {type(exc).__name__}") from exc

    @router.put("")
    def put_cloud_sessions(body: CloudSessionSyncRequest):
        if not active_store.enabled:
            return {"enabled": False, "saved": 0}
        try:
            saved = active_store.save_sessions(body.sessions, body.active_session_id)
            return {"enabled": True, "saved": saved}
        except Exception as exc:
            logger.warning("Failed to save Redis sessions: %s", type(exc).__name__)
            raise HTTPException(503, f"Redis 会话保存失败: {type(exc).__name__}") from exc

    @router.delete("/{session_id}")
    def delete_cloud_session(session_id: str):
        if not active_store.enabled:
            return {"enabled": False, "deleted": False}
        try:
            deleted = active_store.delete_session(session_id)
            return {"enabled": True, "deleted": deleted}
        except Exception as exc:
            logger.warning("Failed to delete Redis session: %s", type(exc).__name__)
            raise HTTPException(503, f"Redis 会话删除失败: {type(exc).__name__}") from exc

    return router
