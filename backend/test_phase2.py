import sys
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app import app
from db import get_db_connection

def run_tests():
    print("=" * 60)
    print("RUNNING STUDYWISE PHASE 2 TEST SUITE")
    print("=" * 60)

    client = app.test_client()
    results = {}

    test_email = "ayesha.test@university.edu"
    test_password = "SecurePassword123!"
    test_name = "Ayesha Khan"
    test_program = "BS Computer Science"

    # Pre-test cleanup: ensure test email is not already in DB from prior test run
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) = LOWER(%s);", (test_email,))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Pre-cleanup warning: {e}")

    # 1. Test: Invalid email format
    res = client.post("/api/auth/register", json={
        "fullName": test_name,
        "email": "invalid-email-format",
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": test_program
    })
    results["Invalid Email Format"] = (res.status_code == 400 and "valid email" in res.get_json().get("error", "").lower())
    print(f"1. Invalid email: status={res.status_code}, error={res.get_json().get('error')}")

    # 2. Test: Password mismatch
    res = client.post("/api/auth/register", json={
        "fullName": test_name,
        "email": test_email,
        "password": test_password,
        "confirmPassword": "DifferentPassword456",
        "academicProgram": test_program
    })
    results["Password Mismatch"] = (res.status_code == 400 and "match" in res.get_json().get("error", "").lower())
    print(f"2. Password mismatch: status={res.status_code}, error={res.get_json().get('error')}")

    # 3. Test: Successful registration
    res = client.post("/api/auth/register", json={
        "fullName": test_name,
        "email": test_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": test_program
    })
    results["Successful Registration"] = (res.status_code == 201 and res.get_json().get("success") is True)
    print(f"3. Successful registration: status={res.status_code}, student={res.get_json().get('student')}")

    # 4. Test: Duplicate email registration
    res = client.post("/api/auth/register", json={
        "fullName": "Duplicate Student",
        "email": test_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": "BS Software Engineering"
    })
    results["Duplicate Email"] = (res.status_code == 409 and "already exists" in res.get_json().get("error", "").lower())
    print(f"4. Duplicate email: status={res.status_code}, error={res.get_json().get('error')}")

    # 5. Test: Incorrect password login
    res = client.post("/api/auth/login", json={
        "email": test_email,
        "password": "WrongPassword789"
    })
    results["Incorrect Password"] = (res.status_code == 401 and "invalid" in res.get_json().get("error", "").lower())
    print(f"5. Incorrect password login: status={res.status_code}, error={res.get_json().get('error')}")

    # 6. Test: Successful login
    res = client.post("/api/auth/login", json={
        "email": test_email,
        "password": test_password
    })
    token = res.get_json().get("token") if res.status_code == 200 else None
    results["Successful Login"] = (res.status_code == 200 and token is not None)
    print(f"6. Successful login: status={res.status_code}, token_received={bool(token)}")

    # 7. Test: Protected page without login
    res = client.get("/api/auth/me")
    results["Protected Page Without Login"] = (res.status_code == 401)
    print(f"7. Protected endpoint without token: status={res.status_code}, error={res.get_json().get('error')}")

    # 7b. Test: Protected page with valid login
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    student_profile = res.get_json().get("student") if res.status_code == 200 else {}
    results["Protected Page With Login"] = (res.status_code == 200 and student_profile.get("email") == test_email.lower())
    print(f"7b. Protected endpoint with token: status={res.status_code}, student={student_profile.get('fullName')}")

    # 8. Test: Successful logout
    res = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    results["Successful Logout"] = (res.status_code == 200 and res.get_json().get("success") is True)
    print(f"8. Logout: status={res.status_code}, message={res.get_json().get('message')}")

    # 8b. Test: Protected page after logout
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    results["Protected Page After Logout"] = (res.status_code == 401)
    print(f"8b. Protected endpoint after logout: status={res.status_code}")

    # 9. Test: Data persistence after application restart
    # Simulate a fresh application startup and new client
    fresh_client = app.test_client()
    res = fresh_client.post("/api/auth/login", json={
        "email": test_email,
        "password": test_password
    })
    fresh_token = res.get_json().get("token") if res.status_code == 200 else None
    results["Data Still Exists After Restart"] = (res.status_code == 200 and fresh_token is not None)
    print(f"9. Persistence check: status={res.status_code}, student can login after restart={bool(fresh_token)}")

    print("\n" + "=" * 60)
    print("TEST SUMMARY RESULTS")
    print("=" * 60)
    all_passed = True
    for test_name_key, passed in results.items():
        status_text = "PASS" if passed else "FAIL"
        if not passed:
            all_passed = False
        print(f"[{status_text}] {test_name_key}")

    print("=" * 60)
    print(f"Overall Result: {'ALL TESTS PASSED' if all_passed else 'SOME TESTS FAILED'}")
    print("=" * 60)

    return all_passed

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)

