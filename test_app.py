import os
import tempfile
import unittest
from unittest.mock import Mock, patch
from pathlib import Path

TEST_DIR = tempfile.TemporaryDirectory(prefix="pulsewatch-tests-")
os.environ["PULSEWATCH_DATABASE_URL"] = "sqlite:///" + (Path(TEST_DIR.name) / "test.db").as_posix()
from fastapi.testclient import TestClient
from app.main import app, scheduler
from app.database import engine, SessionLocal
from app.models import Base, Service, ServiceCheck

class MonitoringTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(engine)
        with SessionLocal() as db:
            db.add(Service(name="Existing monitor", url="https://existing.example.com/", status="UNKNOWN"))
            db.commit()
        cls.client_context = TestClient(app)
        cls.client = cls.client_context.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)
        engine.dispose()
        TEST_DIR.cleanup()

    def test_existing_services_scheduled_on_startup(self):
        self.assertIsNotNone(scheduler.get_job("service_1"))

    def test_create_check_history_and_remove(self):
        response = self.client.post("/services", json={"name":"  Test API  ", "url":"https://test.example.com/health"})
        self.assertEqual(response.status_code, 201)
        service = response.json()
        self.assertEqual(service["name"], "Test API")
        self.assertEqual(self.client.post("/services", json={"name":"Duplicate", "url":service["url"]}).status_code, 409)
        mock_response = Mock(status_code=200)
        with patch("app.monitor.requests.get", return_value=mock_response):
            checked = self.client.post(f'/services/{service["id"]}/check')
        self.assertEqual(checked.json()["status"], "UP")
        history = self.client.get(f'/services/{service["id"]}/history').json()
        self.assertEqual(len(history), 1)
        self.assertIn("T", history[0]["checked_at"])
        self.assertTrue(history[0]["checked_at"].endswith("+00:00"))
        self.assertEqual(self.client.delete(f'/services/{service["id"]}').status_code, 200)
        with SessionLocal() as db:
            self.assertEqual(db.query(ServiceCheck).filter_by(service_id=service["id"]).count(), 0)
        self.assertIsNone(scheduler.get_job(f'service_{service["id"]}'))

    def test_validation_and_missing_records(self):
        for payload in [{"name":" ","url":"https://a.example.com"},{"name":"Unsafe scheme","url":"javascript:alert(1)"}]:
            self.assertEqual(self.client.post("/services",json=payload).status_code,422)
        self.assertEqual(self.client.get('/services/99999/history').status_code,404)
        self.assertEqual(self.client.get('/services/1/history?limit=501').status_code,422)
        self.assertEqual(self.client.post('/services/99999/check').status_code,404)

    def test_static_assets(self):
        for path in ['/', '/static/dashboard.css', '/static/dashboard.js']:
            self.assertEqual(self.client.get(path).status_code,200)

if __name__ == "__main__": unittest.main(verbosity=2)
