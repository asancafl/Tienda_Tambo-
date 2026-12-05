import unittest
import os
import tempfile
from contextlib import closing

from app import app, initialize_auth_db


class AuthenticationTests(unittest.TestCase):
    def setUp(self):
        self.original_config = {
            key: app.config[key]
            for key in (
                "TESTING",
                "DASHBOARD_USERNAME",
                "DASHBOARD_PASSWORD",
                "DATABASE_PATH",
            )
        }
        self.temp_dir = tempfile.TemporaryDirectory()
        app.config.update(
            TESTING=True,
            DASHBOARD_USERNAME="test-admin",
            DASHBOARD_PASSWORD="test-password-long-enough",
            DATABASE_PATH=os.path.join(self.temp_dir.name, "test.db"),
        )
        initialize_auth_db()
        self.client = app.test_client()

    def tearDown(self):
        app.config.update(self.original_config)
        self.temp_dir.cleanup()

    def csrf_token(self):
        with self.client.session_transaction() as session:
            return session["_csrf_token"]

    def test_dashboard_and_api_require_authentication(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 302)
        self.assertIn("/login", page.headers["Location"])
        self.assertEqual(self.client.get("/api/dashboard").status_code, 401)
        self.assertEqual(self.client.get("/api/export_excel").status_code, 401)

    def test_valid_login_grants_access_and_logout_revokes_it(self):
        self.client.get("/login")
        response = self.client.post(
            "/login",
            data={
                "csrf_token": self.csrf_token(),
                "username": "test-admin",
                "password": "test-password-long-enough",
            },
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.client.get("/api/dashboard").status_code, 200)

        response = self.client.post(
            "/logout",
            data={"csrf_token": self.csrf_token()},
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.client.get("/api/dashboard").status_code, 401)

    def test_bootstrap_user_is_stored_with_a_password_hash(self):
        import sqlite3

        with closing(sqlite3.connect(app.config["DATABASE_PATH"])) as connection:
            row = connection.execute(
                "SELECT username, password_hash FROM dashboard_users"
            ).fetchone()

        self.assertEqual(row[0], "test-admin")
        self.assertNotEqual(row[1], "test-password-long-enough")

    def test_invalid_credentials_do_not_authenticate(self):
        self.client.get("/login")
        response = self.client.post(
            "/login",
            data={
                "csrf_token": self.csrf_token(),
                "username": "test-admin",
                "password": "incorrect",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("Usuario o contraseña incorrectos", response.get_data(as_text=True))
        self.assertEqual(self.client.get("/api/dashboard").status_code, 401)

    def test_login_rejects_missing_csrf_token(self):
        response = self.client.post(
            "/login",
            data={"username": "test-admin", "password": "test-password-long-enough"},
        )
        self.assertIn("La sesión del formulario venció", response.get_data(as_text=True))
        self.assertEqual(self.client.get("/api/dashboard").status_code, 401)


if __name__ == "__main__":
    unittest.main()
