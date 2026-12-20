"""Unit tests for Redis cloud session persistence, env LLM API key fallback, and /api/health."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from llm_client import SERVER_DEFAULT_SENTINEL, resolve_llm_credentials, server_llm_info
from redis_store import RedisSessionStore, SESSIONS_HASH_KEY, ACTIVE_SESSION_KEY


class FakeRedisPipeline:
    def __init__(self, fake):
        self._fake = fake
        self._ops = []

    def hset(self, key, field, value):
        self._ops.append(("hset", key, field, value))
        return self

    def set(self, key, value):
        self._ops.append(("set", key, value))
        return self

    def execute(self):
        for op in self._ops:
            if op[0] == "hset":
                self._fake.hashes.setdefault(op[1], {})[op[2]] = op[3]
            elif op[0] == "set":
                self._fake.kv[op[1]] = op[2]
        self._ops.clear()
        return True


class FakeRedisClient:
    def __init__(self):
        self.hashes = {}
        self.kv = {}

    def ping(self):
        return True

    def hlen(self, key):
        return len(self.hashes.get(key, {}))

    def hgetall(self, key):
        return dict(self.hashes.get(key, {}))

    def hdel(self, key, field):
        bucket = self.hashes.get(key, {})
        return 1 if bucket.pop(field, None) is not None else 0

    def get(self, key):
        return self.kv.get(key)

    def delete(self, key):
        return 1 if self.kv.pop(key, None) is not None else 0

    def pipeline(self):
        return FakeRedisPipeline(self)


class CloudPersistenceAndEnvTests(unittest.TestCase):
    def test_redis_store_disabled_when_no_url(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("REDIS_URL", None)
            store = RedisSessionStore()
            self.assertFalse(store.enabled)
            self.assertEqual(store.health(), {"enabled": False, "status": "disabled", "session_count": 0})
            self.assertEqual(store.list_sessions(), ([], None))
            self.assertEqual(store.save_sessions([{"sessionId": "s1"}]), 0)

    def test_redis_store_crud_and_secret_stripping(self):
        fake = FakeRedisClient()
        store = RedisSessionStore(client=fake)
        self.assertTrue(store.enabled)

        saved = store.save_sessions(
            [
                {
                    "sessionId": "sess-old",
                    "name": "ALU Design",
                    "lastUsedAt": 1000,
                    "apiKey": "sk-secret-should-be-stripped",
                    "snapshot": {
                        "moduleName": "alu_8bit",
                        "llmApiKey": "sk-nested-secret",
                        "messages": [{"role": "user", "content": "设计一个8位ALU"}],
                    },
                },
                {
                    "sessionId": "sess-new",
                    "name": "UART TX",
                    "lastUsedAt": 2000,
                    "snapshot": {"moduleName": "uart_tx"},
                },
            ],
            active_session_id="sess-new",
        )
        self.assertEqual(saved, 2)
        self.assertEqual(store.health(), {"enabled": True, "status": "ok", "session_count": 2})

        sessions, active_id = store.list_sessions()
        self.assertEqual(active_id, "sess-new")
        self.assertEqual([s["sessionId"] for s in sessions], ["sess-new", "sess-old"])
        old_row = sessions[1]
        self.assertNotIn("apiKey", old_row)
        self.assertNotIn("llmApiKey", old_row["snapshot"])
        self.assertEqual(old_row["snapshot"]["moduleName"], "alu_8bit")

        self.assertTrue(store.delete_session("sess-new"))
        self.assertIsNone(fake.get(ACTIVE_SESSION_KEY))
        self.assertEqual(len(fake.hashes[SESSIONS_HASH_KEY]), 1)

    def test_env_llm_fallback_and_byok_priority(self):
        env_patch = {
            "NEXUSRTL_API_KEY": "sk-server-env-key",
            "NEXUSRTL_API_URL": "https://api.deepseek.com/v1",
            "NEXUSRTL_MODEL_NAME": "deepseek-chat",
            "NEXUSRTL_PROVIDER_NAME": "DeepSeek 云端默认",
        }
        with patch.dict(os.environ, env_patch, clear=False):
            info = server_llm_info()
            self.assertTrue(info["configured"])
            self.assertEqual(info["model_name"], "deepseek-chat")
            self.assertEqual(info["provider_name"], "DeepSeek 云端默认")
            self.assertNotIn("sk-server-env-key", str(info))

            url, key, proto = resolve_llm_credentials(SERVER_DEFAULT_SENTINEL, SERVER_DEFAULT_SENTINEL)
            self.assertEqual((url, key, proto), ("https://api.deepseek.com/v1", "sk-server-env-key", "chat_completions"))

            url2, key2, _ = resolve_llm_credentials("https://custom.example/v1", "")
            self.assertEqual((url2, key2), ("https://custom.example/v1", "sk-server-env-key"))

            url3, key3, _ = resolve_llm_credentials("https://api.openai.com/v1", "sk-user-byok")
            self.assertEqual((url3, key3), ("https://api.openai.com/v1", "sk-user-byok"))

    def test_env_llm_raises_when_both_missing(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("NEXUSRTL_API_KEY", None)
            self.assertFalse(server_llm_info()["configured"])
            with self.assertRaises(ValueError):
                resolve_llm_credentials("", "")

    def test_health_and_cloud_session_endpoints(self):
        import main as app_main

        fake = FakeRedisClient()
        with patch.dict(os.environ, {"NEXUSRTL_API_KEY": "sk-hidden-server-key"}, clear=False):
            with patch.object(app_main.default_redis_store, "_client", fake):
                client = TestClient(app_main.app)

                h = client.get("/api/health")
                self.assertEqual(h.status_code, 200)
                hdata = h.json()
                self.assertEqual(hdata["status"], "ok")
                self.assertTrue(hdata["redis"]["enabled"])
                self.assertEqual(hdata["redis"]["status"], "ok")
                self.assertTrue(hdata["server_llm"]["configured"])
                self.assertNotIn("sk-hidden-server-key", h.text)

                put_resp = client.put(
                    "/api/cloud-sessions",
                    json={
                        "sessions": [{"sessionId": "demo-1", "name": "4位计数器", "lastUsedAt": 12345}],
                        "active_session_id": "demo-1",
                    },
                )
                self.assertEqual(put_resp.status_code, 200)
                self.assertEqual(put_resp.json(), {"enabled": True, "saved": 1})

                get_resp = client.get("/api/cloud-sessions")
                self.assertEqual(get_resp.status_code, 200)
                gdata = get_resp.json()
                self.assertTrue(gdata["enabled"])
                self.assertEqual(gdata["active_session_id"], "demo-1")
                self.assertEqual(len(gdata["sessions"]), 1)
                self.assertEqual(gdata["sessions"][0]["name"], "4位计数器")

                del_resp = client.delete("/api/cloud-sessions/demo-1")
                self.assertEqual(del_resp.status_code == 200, True)
                self.assertEqual(del_resp.json(), {"enabled": True, "deleted": True})

    def test_preferred_simulator_selection(self):
        import simulation

        with patch("simulation.shutil.which", side_effect=lambda cmd: None):
            res_iv = simulation.run_simulation_process("module a; endmodule", "module tb; endmodule", preferred_simulator="iverilog")
            self.assertEqual(res_iv["status"], "error")
            self.assertIn("iverilog", res_iv["error_detail"])

            res_q = simulation.run_simulation_process("module a; endmodule", "module tb; endmodule", preferred_simulator="questa")
            self.assertEqual(res_q["status"], "error")
            self.assertIn("Questa/ModelSim", res_q["error_detail"])


if __name__ == "__main__":
    unittest.main()
