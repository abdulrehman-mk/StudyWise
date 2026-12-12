"""
Input-validation test suite.

Runs entirely offline: the database layer is mocked, so these tests never
touch Neon PostgreSQL. Run with:  python backend/test_validation.py
"""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

# Prevent schema initialisation against the real database on import
with patch("db.init_db", return_value=None):
    import app as app_module

import validators as v

app = app_module.app
VALID_TOKEN = "a" * 64
FAKE_STUDENT = {"id": 1, "full_name": "Ayesha Khan", "email": "ayesha@uni.edu", "academic_program": "BS Computer Science"}


class PasswordPolicyTests(unittest.TestCase):
    def test_strong_password_passes(self):
        self.assertEqual(v.password_issues("Str0ng!Pass"), [])

    def test_each_rule(self):
        cases = {
            "Sh0rt!": "at least 8 characters",
            "alllower1!": "one uppercase letter",
            "ALLUPPER1!": "one lowercase letter",
            "NoDigits!!": "one number",
            "NoSpecial11": "one special character",
            "Has Space1!": "no spaces",
            "Aaaaa1!xyz": "no character repeated 4+ times",
            "Ab1!" + "x" * 130: "no more than 128 characters",
        }
        for pw, expected in cases.items():
            with self.subTest(pw=pw):
                self.assertTrue(any(expected in i for i in v.password_issues(pw)), v.password_issues(pw))

    def test_password_must_not_contain_email_or_name(self):
        self.assertIn("must not contain your email name", v.password_issues("Ayesha99!x", email="ayesha@uni.edu"))
        self.assertIn("must not contain your name", v.password_issues("Khan2024!x", full_name="Ayesha Khan"))

    def test_confirmation_mismatch(self):
        _, err = v.validate_new_password("Str0ng!Pass", "Str0ng!Pas")
        self.assertIn("do not match", err)


class FieldValidatorTests(unittest.TestCase):
    def test_full_name(self):
        for ok in ["Ayesha Khan", "Mary-Jane O'Neil", "Muhammad A. Khan", "José Álvarez", "Ali"]:
            with self.subTest(ok=ok):
                self.assertIsNone(v.validate_full_name(ok)[1])
        for bad in ["", "A", "John123", "<script>", "Ali_Khan", "--", "a" * 101]:
            with self.subTest(bad=bad):
                self.assertIsNotNone(v.validate_full_name(bad)[1])
        self.assertEqual(v.validate_full_name("  Ayesha    Khan ")[0], "Ayesha Khan")

    def test_email(self):
        for ok in ["student@university.edu", "a.b+tag@sub.uni.edu.pk", "X@Y.IO"]:
            with self.subTest(ok=ok):
                self.assertIsNone(v.validate_email(ok)[1])
        self.assertEqual(v.validate_email(" X@Y.IO ")[0], "x@y.io")
        for bad in ["plain", "a@b", "a..b@uni.edu", ".a@uni.edu", "a.@uni.edu", "a@-uni.edu",
                    "a@uni.c", "a b@uni.edu", "a@uni..edu", ("x" * 65) + "@uni.edu", "a@" + "b" * 250 + ".com"]:
            with self.subTest(bad=bad):
                self.assertIsNotNone(v.validate_email(bad)[1])

    def test_course_code(self):
        self.assertEqual(v.validate_course_code(" cs-201 ")[0], "CS-201")
        self.assertEqual(v.validate_course_code("")[0], None)
        self.assertIsNone(v.validate_course_code(None)[1])
        for bad in ["CS", "201", "CS--201", "CS_201", "C", "CS201" * 5, "-CS201"]:
            with self.subTest(bad=bad):
                self.assertIsNotNone(v.validate_course_code(bad)[1])

    def test_free_text_names(self):
        self.assertEqual(v.validate_course_name("  Data   Structures ")[0], "Data Structures")
        self.assertIsNone(v.validate_topic_name("Relational Normalization (1NF, 2NF, 3NF)")[1])
        self.assertIsNone(v.validate_course_name("C++ & OOP")[1])
        for bad in ["", "x", "<b>OS</b>", "Name\x00null", "---", "a" * 151]:
            with self.subTest(bad=bad):
                self.assertIsNotNone(v.validate_course_name(bad)[1])
        self.assertIsNotNone(v.validate_academic_program("12345")[1])

    def test_enums(self):
        self.assertEqual(v.validate_confidence("")[0], None)
        self.assertEqual(v.validate_confidence("High")[0], "High")
        self.assertIsNotNone(v.validate_confidence("high")[1])
        self.assertIsNotNone(v.validate_confidence(["High"])[1])
        self.assertEqual(v.validate_readiness(None)[0], "Not Yet Assessed")
        self.assertIsNotNone(v.validate_readiness("Done")[1])

    def test_tokens_ids_ips(self):
        self.assertTrue(v.is_valid_session_token(VALID_TOKEN))
        self.assertFalse(v.is_valid_session_token("' OR 1=1 --"))
        self.assertIsNotNone(v.validate_reset_token("short")[1])
        self.assertIsNone(v.validate_reset_token("A" * 43)[1])
        self.assertFalse(v.is_valid_db_id(2_147_483_648))
        self.assertTrue(v.is_valid_db_id(5))
        self.assertIsNone(v.clean_ip("not-an-ip"))
        self.assertEqual(v.clean_ip(" 10.0.0.1 "), "10.0.0.1")


class EndpointValidationTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def _register(self, **overrides):
        body = {"fullName": "Ayesha Khan", "email": "new@uni.edu", "password": "Str0ng!Pass",
                "confirmPassword": "Str0ng!Pass", "academicProgram": "BS Computer Science"}
        body.update(overrides)
        return self.client.post("/api/auth/register", json=body)

    def test_register_rejects_weak_password(self):
        res = self._register(password="weakpassword", confirmPassword="weakpassword")
        self.assertEqual(res.status_code, 400)
        err = res.get_json()["error"]
        self.assertIn("uppercase", err)
        self.assertIn("number", err)
        self.assertIn("special", err)

    def test_register_rejects_non_string_fields(self):
        res = self._register(fullName=["Ayesha"])
        self.assertEqual(res.status_code, 400)
        self.assertIn("must be text", res.get_json()["error"])

    def test_register_rejects_non_object_body(self):
        res = self.client.post("/api/auth/register", data="[1,2]", content_type="application/json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/auth/register", data="{bad json", content_type="application/json")
        self.assertEqual(res.status_code, 400)

    def test_register_normalises_before_saving(self):
        with patch.object(app_module, "find_student_by_email", return_value=None), \
             patch.object(app_module, "create_student") as create:
            create.return_value = {"id": 9, "full_name": "Ayesha Khan", "email": "new@uni.edu", "academic_program": "BS CS"}
            res = self._register(fullName="  Ayesha   Khan ", email=" NEW@Uni.EDU ")
        self.assertEqual(res.status_code, 201)
        kwargs = create.call_args.kwargs
        self.assertEqual(kwargs["full_name"], "Ayesha Khan")
        self.assertEqual(kwargs["email"], "new@uni.edu")
        self.assertNotEqual(kwargs["password_hash"], "Str0ng!Pass")

    def test_login_unknown_email_is_generic(self):
        with patch.object(app_module, "find_student_by_email", return_value=None):
            res = self.client.post("/api/auth/login", json={"email": "who@uni.edu", "password": "Whatever1!"})
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.get_json()["error"], "Invalid email or password.")

    def test_login_rejects_oversized_password_without_db(self):
        with patch.object(app_module, "find_student_by_email") as find:
            res = self.client.post("/api/auth/login", json={"email": "a@uni.edu", "password": "x" * 500})
        self.assertEqual(res.status_code, 401)
        find.assert_not_called()

    def test_reset_password_policy_and_token_format(self):
        res = self.client.post("/api/auth/reset-password", json={"token": "bad", "password": "Str0ng!Pass", "confirmPassword": "Str0ng!Pass"})
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/auth/reset-password", json={"token": "A" * 43, "password": "short", "confirmPassword": "short"})
        self.assertEqual(res.status_code, 400)
        self.assertIn("8 characters", res.get_json()["error"])

    def test_malformed_bearer_token_never_hits_db(self):
        with patch.object(app_module, "get_student_by_token") as lookup:
            res = self.client.get("/api/courses", headers={"Authorization": "Bearer ' OR 1=1 --"})
        self.assertEqual(res.status_code, 401)
        lookup.assert_not_called()

    def _auth(self):
        return patch.object(app_module, "get_student_by_token", return_value=FAKE_STUDENT)

    def test_course_validation(self):
        headers = {"Authorization": f"Bearer {VALID_TOKEN}"}
        with self._auth():
            res = self.client.post("/api/courses", json={"courseName": "<script>x</script>"}, headers=headers)
            self.assertEqual(res.status_code, 400)
            res = self.client.post("/api/courses", json={"courseName": "Operating Systems", "courseCode": "CS@301"}, headers=headers)
            self.assertEqual(res.status_code, 400)
            res = self.client.put("/api/courses/99999999999", json={"courseName": "OS"}, headers=headers)
            self.assertEqual(res.status_code, 404)

    def test_course_code_is_normalised(self):
        headers = {"Authorization": f"Bearer {VALID_TOKEN}"}
        with self._auth(), \
             patch.object(app_module, "course_exists_for_student", return_value=False), \
             patch.object(app_module, "create_course") as create:
            create.return_value = {"id": 1, "student_id": 1, "course_name": "Operating Systems", "course_code": "CS-304", "created_at": None}
            res = self.client.post("/api/courses", json={"courseName": " Operating  Systems ", "courseCode": "cs-304"}, headers=headers)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(create.call_args.kwargs["course_name"], "Operating Systems")
        self.assertEqual(create.call_args.kwargs["course_code"], "CS-304")

    def test_topic_validation(self):
        headers = {"Authorization": f"Bearer {VALID_TOKEN}"}
        with self._auth():
            res = self.client.post("/api/courses/1/topics", json={"topicName": "Deadlocks", "confidence": "Very High"}, headers=headers)
            self.assertEqual(res.status_code, 400)
            res = self.client.post("/api/courses/1/topics", json={"topicName": "Deadlocks", "readinessStatus": "Done"}, headers=headers)
            self.assertEqual(res.status_code, 400)
            res = self.client.put("/api/topics/1", json={"topicName": 42}, headers=headers)
            self.assertEqual(res.status_code, 400)

    def test_oversized_body_rejected(self):
        res = self.client.post("/api/auth/login", data="{" + " " * 20000 + "}", content_type="application/json")
        self.assertEqual(res.status_code, 413)

    def test_security_headers_and_json_404(self):
        res = self.client.get("/api/does-not-exist")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.get_json()["error"], "Resource not found.")
        self.assertEqual(res.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(res.headers["X-Frame-Options"], "DENY")

    def test_x_forwarded_for_ignored_without_trusted_proxy(self):
        with app.test_request_context("/", headers={"X-Forwarded-For": "1.2.3.4"}, environ_base={"REMOTE_ADDR": "9.9.9.9"}):
            self.assertEqual(app_module.get_client_ip(), "9.9.9.9")


if __name__ == "__main__":
    unittest.main(verbosity=2)
