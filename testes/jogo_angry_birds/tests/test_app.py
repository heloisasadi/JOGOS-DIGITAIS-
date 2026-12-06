import tempfile
import unittest
from pathlib import Path

import app


class GameApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        app.DATABASE_DIR = Path(self.temp_dir.name)
        app.DATABASE_PATH = Path(self.temp_dir.name) / "scores.sqlite3"
        app.app.config.update(TESTING=True)
        self.client = app.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_homepage_serves_the_game_and_its_modules(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"game-canvas", response.data)
        self.assertIn(b"physics.js", response.data)
        self.assertIn(b"levels.js", response.data)

    def test_record_is_persisted_and_never_reduced(self):
        self.assertEqual(self.client.get("/api/record").json, {"record": 0})
        self.assertEqual(
            self.client.post("/api/record", json={"score": 12500}).json,
            {"record": 12500},
        )
        self.assertEqual(
            self.client.post("/api/record", json={"score": 9000}).json,
            {"record": 12500},
        )

    def test_record_rejects_negative_non_integer_and_missing_scores(self):
        for payload in ({"score": -1}, {"score": 1.5}, {"score": True}, {}):
            with self.subTest(payload=payload):
                response = self.client.post("/api/record", json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json)


if __name__ == "__main__":
    unittest.main()
