import sys
import time
import secrets
from pathlib import Path
from datetime import datetime, timezone, timedelta
from unittest.mock import patch

# Ensure backend directory is in sys.path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

# The rate-limit tests simulate client IPs via X-Forwarded-For, which the app
# only honours behind a trusted proxy.
import os
os.environ["TRUST_PROXY"] = "true"

from app import app
from db import (
    get_db_connection,
    find_student_by_email,
    create_student,
    create_session,
    hash_token,
    hash_identifier,
    create_password_reset_token,
    get_valid_reset_token
)
from werkzeug.security import generate_password_hash

def run_tests():
    print("=" * 70)
    print("RUNNING STUDYWISE FORGOT PASSWORD & RESET PASSWORD TEST SUITE")
    print("=" * 70)

    client = app.test_client()
    results = {}

    run_id = secrets.token_hex(4)
    test_email = f"test.reset.{run_id}@university.edu"
    test_password_initial = "InitialPassword123!"
    test_password_updated = "NewStrongPassword456!"
    test_student_name = "Reset Test Student"
    test_program = "BS Computer Science"

    # Pre-test cleanup: ensure test records are cleared
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) = LOWER(%s);", (test_email,))
            email_hash = hash_identifier(test_email)
            ip_hash_local = hash_identifier("127.0.0.1")
            cur.execute("DELETE FROM password_reset_rate_limits WHERE identifier_hash IN (%s, %s);", (email_hash, ip_hash_local))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Pre-cleanup warning: {e}")

    # Register our test student
    student_record = create_student(
        full_name=test_student_name,
        email=test_email,
        password_hash=generate_password_hash(test_password_initial),
        academic_program=test_program
    )
    student_id = student_record["id"]
    print(f"Created test student with ID={student_id}, email={test_email}")

    # Create an active session to test session invalidation upon password reset
    active_session_token = create_session(student_id)
    print(f"Created active login session: {active_session_token[:10]}...")

    # --------------------------------------------------------------------------
    # 1. FORGOT PASSWORD ENDPOINT TESTS
    # --------------------------------------------------------------------------
    print("\n--- 1. Forgot Password Validation & SMTP Handling ---")

    # 1a. Missing email
    res = client.post("/api/auth/forgot-password", json={})
    results["Missing Email Validation"] = (res.status_code == 400 and "email" in res.get_json().get("error", "").lower())
    print(f"1a. Missing email: status={res.status_code}, error={res.get_json().get('error')}")

    # 1b. Invalid email format
    res = client.post("/api/auth/forgot-password", json={"email": "not-an-email"})
    results["Invalid Email Format"] = (res.status_code == 400 and "valid email" in res.get_json().get("error", "").lower())
    print(f"1b. Invalid email: status={res.status_code}, error={res.get_json().get('error')}")

    # 1c. Missing SMTP Configuration check
    temp_smtp_email = f"temp.smtp.{run_id}@university.edu"
    with patch("app.is_smtp_configured", return_value=False):
        res = client.post("/api/auth/forgot-password", json={"email": temp_smtp_email})
        results["Missing SMTP Handled Properly"] = (
            res.status_code == 503 and 
            "not configured" in res.get_json().get("error", "").lower()
        )
        print(f"1c. Missing SMTP: status={res.status_code}, error={res.get_json().get('error')}")

    # 1d. Registered Email Request (with SMTP mock success)
    sent_emails = []
    def mock_send_email(to_email, name, token):
        sent_emails.append({"to": to_email, "name": name, "token": token})
        return True, "Mock email sent successfully."

    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", side_effect=mock_send_email):
        res = client.post("/api/auth/forgot-password", json={"email": test_email})
        data = res.get_json()
        results["Registered Email Request Success"] = (
            res.status_code == 200 and
            data.get("success") is True and
            len(sent_emails) == 1 and
            sent_emails[0]["to"] == test_email
        )
        print(f"1d. Registered email request: status={res.status_code}, message={data.get('message')}")

    generated_raw_token = sent_emails[0]["token"] if sent_emails else None

    # Verify token in DB: stored only as hash, expires in 15 mins
    if generated_raw_token:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM password_reset_tokens WHERE student_id = %s ORDER BY created_at DESC LIMIT 1;",
                (student_id,)
            )
            db_token_row = cur.fetchone()
        conn.close()

        expected_hash = hash_token(generated_raw_token)
        is_hashed_correctly = (db_token_row["token_hash"] == expected_hash)
        now_utc = datetime.now(timezone.utc)
        expires_at = db_token_row["expires_at"]
        diff_minutes = (expires_at - now_utc).total_seconds() / 60
        is_15_minutes = (14.0 <= diff_minutes <= 15.5)

        results["Token Stored As SHA-256 Hash"] = is_hashed_correctly
        results["Token Expiration Is Exactly 15 Minutes"] = is_15_minutes
        print(f"1d-check. Hash match: {is_hashed_correctly}, Expiration diff: {diff_minutes:.2f} mins")

    # 1e. Unregistered Email Request (prevents account enumeration)
    sent_emails.clear()
    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", side_effect=mock_send_email):
        res = client.post("/api/auth/forgot-password", json={"email": "nonexistent.student@university.edu"})
        data = res.get_json()
        results["Unregistered Email Generic Response"] = (
            res.status_code == 200 and
            data.get("success") is True and
            len(sent_emails) == 0  # No email sent for non-existent account
        )
        print(f"1e. Unregistered email request: status={res.status_code}, message={data.get('message')}")

    # 1f. SMTP Delivery Failure Handling
    def mock_send_failure(to_email, name, token):
        return False, "SMTP connection timed out"

    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", side_effect=mock_send_failure):
        res = client.post("/api/auth/forgot-password", json={"email": test_email})
        results["SMTP Failure Handled Honestly"] = (
            res.status_code == 500 and
            "failed" in res.get_json().get("error", "").lower()
        )
        print(f"1f. SMTP Failure: status={res.status_code}, error={res.get_json().get('error')}")

    # --------------------------------------------------------------------------
    # 2. EXACT RATE LIMITING TESTS
    # --------------------------------------------------------------------------
    print("\n--- 2. Exact Rate Limiting (Email & IP) ---")

    # Test Email Limit: Exactly 3 requests per email per hour allowed, 4th must be blocked
    rate_test_email = f"ratelimit.{run_id}@university.edu"
    rate_test_ip = f"192.168.{secrets.randbelow(150) + 10}.50"

    # Ensure clean slate for rate test email and IP
    conn = get_db_connection()
    with conn.cursor() as cur:
        cur.execute("DELETE FROM password_reset_rate_limits WHERE identifier_hash IN (%s, %s);", 
                    (hash_identifier(rate_test_email), hash_identifier(rate_test_ip)))
    conn.commit()
    conn.close()

    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", return_value=(True, "ok")):
        # Request 1: Allowed
        r1 = client.post("/api/auth/forgot-password", json={"email": rate_test_email}, headers={"X-Forwarded-For": rate_test_ip})
        # Request 2: Allowed
        r2 = client.post("/api/auth/forgot-password", json={"email": rate_test_email}, headers={"X-Forwarded-For": rate_test_ip})
        # Request 3: Allowed
        r3 = client.post("/api/auth/forgot-password", json={"email": rate_test_email}, headers={"X-Forwarded-For": rate_test_ip})
        # Request 4: MUST BE BLOCKED (Email limit reached)
        r4 = client.post("/api/auth/forgot-password", json={"email": rate_test_email}, headers={"X-Forwarded-For": rate_test_ip})

    results["Email Rate Limit: First 3 Allowed"] = (r1.status_code == 200 and r2.status_code == 200 and r3.status_code == 200)
    results["Email Rate Limit: 4th Blocked (429)"] = (r4.status_code == 429 and "too many" in r4.get_json().get("error", "").lower())
    print(f"2a. Email limit results: r1={r1.status_code}, r2={r2.status_code}, r3={r3.status_code}, r4={r4.status_code} ({r4.get_json().get('error')})")

    # Test IP Limit: Exactly 5 requests per IP per hour allowed, 6th must be blocked
    dedicated_ip = f"10.{secrets.randbelow(150) + 10}.0.99"
    conn = get_db_connection()
    with conn.cursor() as cur:
        cur.execute("DELETE FROM password_reset_rate_limits WHERE identifier_hash = %s;", (hash_identifier(dedicated_ip),))
    conn.commit()
    conn.close()

    ip_results = []
    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", return_value=(True, "ok")):
        for i in range(1, 7):
            diff_email = f"student.ip.{run_id}.{i}@university.edu"
            res = client.post("/api/auth/forgot-password", json={"email": diff_email}, headers={"X-Forwarded-For": dedicated_ip})
            ip_results.append(res.status_code)

    results["IP Rate Limit: First 5 Allowed"] = (ip_results[:5] == [200, 200, 200, 200, 200])
    results["IP Rate Limit: 6th Blocked (429)"] = (ip_results[5] == 429)
    print(f"2b. IP limit results for 6 distinct emails on same IP: {ip_results}")

    # Test Rolling 1-Hour Window:
    # If the oldest request is pushed back past 1 hour, requests become allowed again
    conn = get_db_connection()
    with conn.cursor() as cur:
        # Move rate_test_email's requests to 65 minutes ago
        cur.execute(
            """
            UPDATE password_reset_rate_limits 
            SET requested_at = NOW() - INTERVAL '65 minutes'
            WHERE identifier_hash = %s;
            """,
            (hash_identifier(rate_test_email),)
        )
    conn.commit()
    conn.close()

    with patch("app.is_smtp_configured", return_value=True), \
         patch("app.send_password_reset_email", return_value=(True, "ok")):
        r_after_window = client.post("/api/auth/forgot-password", json={"email": rate_test_email}, headers={"X-Forwarded-For": "172.16.0.1"})

    results["Rolling 1-Hour Window Expiration Allowed"] = (r_after_window.status_code == 200)
    print(f"2c. Rolling window expiration: status={r_after_window.status_code}")

    # --------------------------------------------------------------------------
    # 3. RESET PASSWORD TOKEN VERIFICATION TESTS
    # --------------------------------------------------------------------------
    print("\n--- 3. Token Verification Tests ---")

    # 3a. Missing token
    res = client.get("/api/auth/verify-reset-token")
    results["Verify Missing Token Rejected"] = (res.status_code == 400 and res.get_json().get("valid") is False)
    print(f"3a. Missing token: status={res.status_code}, error={res.get_json().get('error')}")

    # 3b. Invalid token
    res = client.get("/api/auth/verify-reset-token?token=completely-bogus-token-12345")
    results["Verify Invalid Token Rejected"] = (res.status_code == 400 and res.get_json().get("valid") is False)
    print(f"3b. Invalid token: status={res.status_code}, error={res.get_json().get('error')}")

    # 3c. Valid unexpired token
    valid_raw_token = secrets.token_urlsafe(32)
    valid_token_hash = hash_token(valid_raw_token)
    create_password_reset_token(student_id, valid_token_hash, datetime.now(timezone.utc) + timedelta(minutes=15))

    res = client.get(f"/api/auth/verify-reset-token?token={valid_raw_token}")
    data = res.get_json()
    results["Verify Valid Token Accepted"] = (res.status_code == 200 and data.get("valid") is True and "maskedEmail" in data)
    print(f"3c. Valid token: status={res.status_code}, maskedEmail={data.get('maskedEmail')}")

    # 3d. Expired token (simulate token created 16 minutes ago)
    expired_raw_token = secrets.token_urlsafe(32)
    expired_token_hash = hash_token(expired_raw_token)
    create_password_reset_token(student_id, expired_token_hash, datetime.now(timezone.utc) - timedelta(minutes=1))

    res = client.get(f"/api/auth/verify-reset-token?token={expired_raw_token}")
    data = res.get_json()
    results["Verify Expired Token Rejected"] = (res.status_code == 400 and "expired" in data.get("error", "").lower())
    print(f"3d. Expired token: status={res.status_code}, error={data.get('error')}")

    # --------------------------------------------------------------------------
    # 4. RESET PASSWORD EXECUTION TESTS
    # --------------------------------------------------------------------------
    print("\n--- 4. Reset Password Execution & Security Tests ---")

    # 4a. Password mismatch
    res = client.post("/api/auth/reset-password", json={
        "token": valid_raw_token,
        "password": "Password123!",
        "confirmPassword": "DifferentPassword456!"
    })
    results["Password Mismatch Rejected"] = (res.status_code == 400 and "match" in res.get_json().get("error", "").lower())
    print(f"4a. Password mismatch: status={res.status_code}, error={res.get_json().get('error')}")

    # 4b. Password too short (< 8 chars)
    res = client.post("/api/auth/reset-password", json={
        "token": valid_raw_token,
        "password": "short",
        "confirmPassword": "short"
    })
    results["Short Password Rejected"] = (res.status_code == 400 and "8 characters" in res.get_json().get("error", "").lower())
    print(f"4b. Short password: status={res.status_code}, error={res.get_json().get('error')}")

    # Create an additional outstanding token to test multiple-token invalidation
    sibling_raw_token = secrets.token_urlsafe(32)
    sibling_token_hash = hash_token(sibling_raw_token)
    create_password_reset_token(student_id, sibling_token_hash, datetime.now(timezone.utc) + timedelta(minutes=15))

    # 4c. Successful Password Reset
    res = client.post("/api/auth/reset-password", json={
        "token": valid_raw_token,
        "password": test_password_updated,
        "confirmPassword": test_password_updated
    })
    data = res.get_json()
    results["Successful Password Reset"] = (res.status_code == 200 and data.get("success") is True)
    print(f"4c. Successful reset: status={res.status_code}, message={data.get('message')}")

    # 4d. Token cannot be reused (marked as used)
    res_reuse = client.post("/api/auth/reset-password", json={
        "token": valid_raw_token,
        "password": "AnotherNewPassword789!",
        "confirmPassword": "AnotherNewPassword789!"
    })
    results["Reusing Same Token Blocked"] = (
        res_reuse.status_code == 400 and 
        "already been used" in res_reuse.get_json().get("error", "").lower()
    )
    print(f"4d. Reusing token: status={res_reuse.status_code}, error={res_reuse.get_json().get('error')}")

    # 4e. Sibling outstanding tokens invalidated
    res_sibling = client.get(f"/api/auth/verify-reset-token?token={sibling_raw_token}")
    results["Outstanding Sibling Tokens Invalidated"] = (
        res_sibling.status_code == 400 and 
        "already been used" in res_sibling.get_json().get("error", "").lower()
    )
    print(f"4e. Sibling token check: status={res_sibling.status_code}, error={res_sibling.get_json().get('error')}")

    # 4f. Old password no longer works
    res_old_login = client.post("/api/auth/login", json={
        "email": test_email,
        "password": test_password_initial
    })
    results["Old Password No Longer Works"] = (res_old_login.status_code == 401)
    print(f"4f. Login with old password: status={res_old_login.status_code}")

    # 4g. New password successfully logs in
    res_new_login = client.post("/api/auth/login", json={
        "email": test_email,
        "password": test_password_updated
    })
    new_token_received = res_new_login.status_code == 200 and "token" in res_new_login.get_json()
    results["New Password Successfully Logs In"] = new_token_received
    print(f"4g. Login with new password: status={res_new_login.status_code}, token_received={new_token_received}")

    # 4h. Prior active login sessions invalidated
    res_session = client.get("/api/auth/me", headers={"Authorization": f"Bearer {active_session_token}"})
    results["Prior Active Sessions Invalidated"] = (res_session.status_code == 401)
    print(f"4h. Prior session check: status={res_session.status_code} (401 expected)")

    # --------------------------------------------------------------------------
    # SUMMARY
    # --------------------------------------------------------------------------
    print("\n" + "=" * 70)
    print("FORGOT & RESET PASSWORD TEST RESULTS SUMMARY")
    print("=" * 70)
    all_passed = True
    for test_name, passed in results.items():
        status = "[PASS]" if passed else "[FAIL]"
        if not passed:
            all_passed = False
        print(f"{status} {test_name}")
    print("=" * 70)
    if all_passed:
        print("Overall Result: ALL FORGOT/RESET PASSWORD TESTS PASSED (100%)")
    else:
        print("Overall Result: SOME TESTS FAILED")
    print("=" * 70)

    # Post-test cleanup
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) = LOWER(%s);", (test_email,))
            cur.execute("DELETE FROM password_reset_rate_limits WHERE identifier_hash IN (%s, %s, %s, %s);", 
                        (hash_identifier(test_email), hash_identifier(rate_test_email), hash_identifier(dedicated_ip), hash_identifier("127.0.0.1")))
        conn.commit()
        conn.close()
    except Exception:
        pass

    return all_passed

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
