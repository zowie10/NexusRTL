import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import FastAPI
from fastapi.testclient import TestClient
import storage


class StorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.config = self.base / 'config' / 'storage.json'
        self.patch = patch('storage.config_path', return_value=self.config)
        self.patch.start()
        app = FastAPI()
        async def auth():
            return None
        app.include_router(storage.create_storage_router(auth, True))
        self.client = TestClient(app, base_url='http://localhost', client=('127.0.0.1', 50000))
        response = self.client.put('/api/storage/config', json={'root': str(self.base / 'sessions')}, headers={'origin': 'http://localhost:5175'})
        self.assertEqual(response.status_code, 200, response.text)
        self.root = response.json()

    def tearDown(self):
        self.patch.stop()
        self.temp.cleanup()

    def bundle(self, **extra):
        return {'generation_id': '20261102-test-123', 'module_name': 'counter', 'root_id': self.root['root_id'], 'rtl': 'module counter; endmodule', **extra}

    def test_save_and_idempotent_retry_no_overwrite(self):
        body = self.bundle(ir={'module_name': 'counter'}, tb='module tb; endmodule')
        first = self.client.post('/api/storage/sessions', json=body)
        self.assertEqual(first.status_code, 200, first.text)
        directory = Path(first.json()['path'])
        self.assertEqual((directory / 'src/counter.v').read_text(), body['rtl'])
        self.assertTrue((directory / 'ir/counter.ir.json').exists())
        self.assertTrue((directory / 'tb/counter_tb.sv').exists())
        self.assertTrue(self.client.post('/api/storage/sessions', json=body).json()['reused'])
        self.assertEqual(self.client.post('/api/storage/sessions', json={**body, 'rtl': 'changed'}).status_code, 409)

    def test_rtl_language_suffix_and_validation(self):
        for language, suffix in [('verilog', '.v'), ('systemverilog', '.sv')]:
            with self.subTest(language=language):
                body = self.bundle(generation_id=language, rtl_language=language, tb='module tb; endmodule')
                response = self.client.post('/api/storage/sessions', json=body)
                self.assertEqual(response.status_code, 200, response.text)
                directory = Path(response.json()['path'])
                self.assertEqual((directory / 'src' / ('counter' + suffix)).read_text(), body['rtl'])
                self.assertEqual(list((directory / 'src').iterdir()), [directory / 'src' / ('counter' + suffix)])
                self.assertTrue((directory / 'tb/counter_tb.sv').exists())
                self.assertTrue(self.client.post('/api/storage/sessions', json=body).json()['reused'])
                other = 'systemverilog' if language == 'verilog' else 'verilog'
                self.assertEqual(self.client.post('/api/storage/sessions', json={**body, 'rtl_language': other}).status_code, 409)
        for invalid in ('vhdl', 'Verilog', '', None):
            self.assertEqual(self.client.post('/api/storage/sessions', json=self.bundle(rtl_language=invalid)).status_code, 422)

    def test_config_persist_and_errors(self):
        self.assertEqual(storage.read_config(), self.root)
        self.config.write_text('broken')
        self.assertEqual(self.client.get('/api/storage/config').status_code, 503)

    def test_traversal_extra_state_and_stale_root(self):
        for field in ('generation_id', 'module_name'):
            for invalid in ('../outside', '/absolute', 'a/b', 'a\\b', '..'):
                self.assertEqual(self.client.post('/api/storage/sessions', json=self.bundle(**{field: invalid})).status_code, 422)
        self.assertEqual(self.client.post('/api/storage/sessions', json=self.bundle(api_key='secret')).status_code, 422)
        response = self.client.post('/api/storage/sessions', json=self.bundle(ir={'llmApiKey': 'secret'}))
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('secret', (Path(response.json()['path']) / 'ir/counter.ir.json').read_text())
        self.assertEqual(self.client.post('/api/storage/sessions', json=self.bundle(root_id='x' * 64)).status_code, 409)
        self.assertEqual(self.client.post('/api/storage/sessions', json=self.bundle(rtl=None)).status_code, 400)

    def test_local_origin_and_remote_restrictions(self):
        for origin in ('null', 'https://evil.example', 'http://localhost.evil.example:5175', 'http://localhost:1234'):
            self.assertEqual(self.client.put('/api/storage/config', json={'root': str(self.base)}, headers={'origin': origin}).status_code, 403)
        remote = TestClient(self.client.app, client=('192.0.2.1', 50000))
        self.assertEqual(remote.put('/api/storage/config', json={'root': str(self.base)}).status_code, 403)
        self.assertEqual(remote.post('/api/storage/sessions', json=self.bundle()).status_code, 403)

    def test_symlink_rejected(self):
        link = self.base / 'link'
        try:
            link.symlink_to(self.base / 'sessions', target_is_directory=True)
        except OSError:
            self.skipTest('Host does not permit symlink creation')
        self.assertEqual(self.client.put('/api/storage/config', json={'root': str(link)}).status_code, 400)

    def test_auth_dependency_and_host_rebinding(self):
        self.assertEqual(self.client.get('/api/storage/config', headers={'host': 'evil.example'}).status_code, 403)
        for invalid in ('../relative', '//server/share'):
            self.assertEqual(self.client.put('/api/storage/config', json={'root': invalid}).status_code, 400)
        app = FastAPI()
        from fastapi import HTTPException
        async def denied():
            raise HTTPException(401, 'Denied')
        app.include_router(storage.create_storage_router(denied, False))
        client = TestClient(app)
        self.assertEqual(client.get('/api/storage/config').status_code, 401)
        self.assertEqual(client.post('/api/storage/sessions', json=self.bundle()).status_code, 401)

    def test_picker_security_cancel_and_errors(self):
        headers = {'origin': 'http://localhost:5175'}
        before = self.config.read_text()
        with patch('storage.pick_directory', return_value=str(self.base / 'chosen')) as picker:
            self.assertEqual(self.client.post('/api/storage/pick-directory', headers=headers).json(), {'path': str(self.base / 'chosen')})
            for invalid in ({}, {'origin': 'null'}, {'origin': 'http://evil.example'}, {'origin': 'http://localhost:5175', 'host': 'evil.example'}):
                self.assertEqual(self.client.post('/api/storage/pick-directory', headers=invalid).status_code, 403)
            remote = TestClient(self.client.app, base_url='http://localhost', client=('192.0.2.1', 1))
            self.assertEqual(remote.post('/api/storage/pick-directory', headers=headers).status_code, 403)
            picker.assert_called_once()
        self.assertEqual(self.config.read_text(), before)
        with patch('storage.pick_directory', return_value=None):
            self.assertIsNone(self.client.post('/api/storage/pick-directory', headers=headers).json()['path'])
        with patch('storage.pick_directory', side_effect=RuntimeError('unavailable')):
            self.assertEqual(self.client.post('/api/storage/pick-directory', headers=headers).status_code, 503)
        with storage._PICKER_LOCK:
            self.assertEqual(self.client.post('/api/storage/pick-directory', headers=headers).status_code, 409)
        app = FastAPI()
        from fastapi import HTTPException
        async def denied():
            raise HTTPException(401, 'Denied')
        app.include_router(storage.create_storage_router(denied, False))
        self.assertEqual(TestClient(app, base_url='http://localhost').post('/api/storage/pick-directory', headers=headers).status_code, 401)

    def test_write_error_is_reported(self):
        with patch('storage.tempfile.mkdtemp', side_effect=OSError('disk full')):
            response = self.client.post('/api/storage/sessions', json=self.bundle())
        self.assertEqual(response.status_code, 500)
        self.assertIn('disk full', response.json()['detail'])


if __name__ == '__main__':
    unittest.main()
