import os
import sys
from pathlib import Path
import secrets
import threading
from datetime import datetime, timezone, timedelta
import click
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash

# Ensure the backend directory is in the Python module search path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from db import (
    init_db,
    test_db_connection,
    find_student_by_email,
    update_student_profile,
    set_student_role,
    get_study_hours,
    set_study_hours,
    get_system_counts,
    get_topic_history,
    get_topic_context,
    get_cached_videos,
    store_cached_videos,
    get_topic_resources,
    save_topic_resource,
    delete_topic_resource,
    create_session,
    get_student_by_token,
    delete_session,
    get_student_courses,
    create_course,
    update_course,
    delete_course,
    get_course_by_id,
    course_exists_for_student,
    get_student_topics_count,
    get_course_topics,
    get_courses_with_topics,
    create_topic,
    update_topic,
    delete_topic,
    hash_token,
    record_and_check_rate_limit,
    issue_email_code,
    discard_email_code,
    complete_signup,
    start_password_reset,
    get_valid_reset_token,
    EMAIL_CODE_TTL,
    EMAIL_CODE_RESEND_SECONDS,
    complete_password_reset
)

from email_service import (
    is_smtp_configured,
    send_code_email
)

from validators import (
    validate_full_name,
    validate_email,
    validate_new_password,
    validate_login_password,
    validate_academic_program,
    validate_course_name,
    validate_course_code,
    validate_topic_name,
    validate_confidence,
    validate_importance,
    validate_exam_date,
    validate_readiness,
    validate_reset_token,
    validate_email_code,
    validate_study_hours,
    validate_role,
    validate_video_id,
    require_string,
    is_valid_session_token,
    is_valid_db_id,
    clean_query_param,
    clean_ip,
)

from priority import rank_topics
from planner import build_plan
from youtube_service import YouTubeError, build_query, is_youtube_configured, search_videos

from catalog import (
    COMMON_PROGRAMS,
    get_suggested_courses_for_program,
    get_suggested_topics_for_course
)

# Load environment variables from .env in backend directory
load_dotenv(dotenv_path=backend_dir / ".env")

app = Flask(__name__)

# Reject oversized request bodies early (all payloads here are small JSON forms)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

# Only trust X-Forwarded-For when explicitly running behind a reverse proxy;
# otherwise any client could spoof it to bypass the IP rate limit.
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").strip().lower() in ("1", "true", "yes")

# Hourly limits on emailed codes: (per email address, per IP address)
SIGNUP_CODE_LIMITS = (5, 10)
RESET_CODE_LIMITS = (3, 5)
CODE_VALID_MINUTES = int(EMAIL_CODE_TTL.total_seconds() // 60)
RESET_TOKEN_TTL = timedelta(minutes=15)

# YouTube searches: results are reused for a week, and a student may run
# this many new searches an hour (per account, per IP address)
VIDEO_CACHE_TTL = timedelta(days=7)
VIDEO_SEARCH_LIMITS = (20, 40)

# Pre-computed hash used to equalise login timing for unknown emails,
# so response time does not reveal whether an account exists.
_DUMMY_PASSWORD_HASH = generate_password_hash(secrets.token_urlsafe(16))

# Restrict CORS to Vite React development server origins
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173"
]

CORS(
    app,
    resources={r"/api/*": {"origins": ALLOWED_ORIGINS}},
    supports_credentials=True,
    allow_headers=["Content-Type", "Authorization"]
)

# Safely verify/initialize database schema at startup
try:
    init_db()
except Exception as e:
    print(f"Warning: Database init could not run at start: {e}")

@app.after_request
def set_security_headers(response):
    """Baseline security headers for every API response."""
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cache-Control", "no-store")
    return response

# JSON error responses instead of Flask's default HTML pages
@app.errorhandler(400)
def handle_bad_request(e):
    return jsonify({"error": "Bad request."}), 400

@app.errorhandler(404)
def handle_not_found(e):
    return jsonify({"error": "Resource not found."}), 404

@app.errorhandler(405)
def handle_method_not_allowed(e):
    return jsonify({"error": "Method not allowed."}), 405

@app.errorhandler(413)
def handle_payload_too_large(e):
    return jsonify({"error": "Request body is too large."}), 413

@app.errorhandler(500)
def handle_server_error(e):
    return jsonify({"error": "An unexpected server error occurred."}), 500

def get_json_body():
    """
    Parse the request body as a JSON object.
    Returns (dict, error_response). An empty body is treated as {} so that
    field-level validation can report which fields are missing.
    """
    if not request.get_data(cache=True):
        return {}, None
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify({"error": "Request body must be a valid JSON object."}), 400)
    return data, None

def read_fields(data, spec):
    """
    Read several string fields at once. ``spec`` is a list of
    (json_key, label, required). Returns (values_dict, error_response).
    """
    values = {}
    for key, label, required in spec:
        value, err = require_string(data, key, label, required)
        if err:
            return None, (jsonify({"error": err}), 400)
        values[key] = value
    return values, None

def bad_request(message):
    return jsonify({"error": message}), 400

def get_client_ip():
    """Client IP, honouring X-Forwarded-For only when TRUST_PROXY is enabled."""
    if TRUST_PROXY:
        forwarded_for = request.headers.get("X-Forwarded-For", "")
        candidate = clean_ip(forwarded_for.split(",")[0]) if forwarded_for else None
        if candidate:
            return candidate
    return clean_ip(request.remote_addr) or "127.0.0.1"

def _iso(value):
    return value.isoformat() if value else None

def serialize_topic(t):
    return {
        "id": t["id"],
        "courseId": t["course_id"],
        "topicName": t["topic_name"],
        "confidence": t["confidence"],
        "importance": t["importance"],
        "readinessStatus": t["readiness_status"],
        "createdAt": _iso(t["created_at"]),
    }

def serialize_student(s):
    return {
        "id": s["id"],
        "fullName": s["full_name"],
        "email": s["email"],
        "academicProgram": s["academic_program"],
        "role": s["role"],
        "createdAt": _iso(s.get("created_at")),
    }

def serialize_course(c, topics=()):
    return {
        "id": c["id"],
        "studentId": c["student_id"],
        "courseName": c["course_name"],
        "courseCode": c["course_code"],
        "examDate": _iso(c["exam_date"]),
        "createdAt": _iso(c["created_at"]),
        "topics": [serialize_topic(t) for t in topics],
    }

def email_unavailable():
    return jsonify({"error": "Email delivery is not configured on this server, so codes cannot be sent."}), 503

def too_many_requests(message, retry_after_seconds):
    return jsonify({"error": message, "retryAfterSeconds": retry_after_seconds}), 429

def code_sent_response(message, status=200):
    return jsonify({
        "success": True,
        "message": message,
        "codeExpiresInMinutes": CODE_VALID_MINUTES,
        "resendAfterSeconds": EMAIL_CODE_RESEND_SECONDS,
    }), status

def send_signup_code(email, full_name, code):
    """Email a sign-up code; on failure forget it so the student can retry at once."""
    sent, _ = send_code_email(email, full_name, code, "signup", CODE_VALID_MINUTES)
    if not sent:
        discard_email_code("signup", email)
    return sent

# Helper to extract and validate the authenticated student from Bearer token
def get_current_student():
    auth_header = request.headers.get("Authorization", "")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None, None
    token = auth_header.split(" ", 1)[1].strip()
    # Reject malformed tokens without touching the database
    if not is_valid_session_token(token):
        return None, None
    student = get_student_by_token(token)
    return student, token

def require_student():
    """(student, None) for a signed-in request, otherwise (None, 401 response)."""
    student, _ = get_current_student()
    if not student:
        return None, (jsonify({"error": "Authentication required. Please log in."}), 401)
    return student, None

def require_admin():
    """Like require_student, but only admins pass; students get 403 (FR-18)."""
    student, err = require_student()
    if err:
        return None, err
    if student["role"] != "admin":
        return None, (jsonify({"error": "Only administrators can use this."}), 403)
    return student, None

# --- Phase 1 Connectivity Endpoints ---

@app.route("/api/health", methods=["GET"])
def health_check():
    """Basic health check endpoint to confirm backend is running."""
    return jsonify({
        "status": "healthy",
        "service": "StudyWise Flask Backend",
        "message": "Backend API is running and accessible!"
    }), 200

@app.route("/api/db-check", methods=["GET"])
def db_check():
    """Admin only: verify the connection to Neon PostgreSQL."""
    _, err = require_admin()
    if err:
        return err
    result = test_db_connection()
    status_code = 200 if result.get("success") else 503
    return jsonify(result), status_code

# --- Phase 2 Authentication Endpoints ---

@app.route("/api/auth/register", methods=["POST"])
def register():
    """Register a new student account."""
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("fullName", "Full name", True),
        ("email", "Email address", True),
        ("password", "Password", True),
        ("confirmPassword", "Confirm password", True),
        ("academicProgram", "Academic program", True),
    ])
    if err:
        return err

    # 1. Validate and normalise every field
    full_name, msg = validate_full_name(fields["fullName"])
    if msg:
        return bad_request(msg)

    email, msg = validate_email(fields["email"])
    if msg:
        return bad_request(msg)

    if not (fields["academicProgram"] or "").strip():
        return bad_request("Please select or enter your academic program.")
    academic_program, msg = validate_academic_program(fields["academicProgram"])
    if msg:
        return bad_request(msg)

    password, msg = validate_new_password(
        fields["password"], fields["confirmPassword"], email=email, full_name=full_name
    )
    if msg:
        return bad_request(msg)

    if not is_smtp_configured():
        return email_unavailable()

    try:
        # 2. Reject emails that already have an account
        if find_student_by_email(email):
            return jsonify({"error": "An account with this email address already exists. Please log in."}), 409

        allowed, retry_minutes, rate_msg = record_and_check_rate_limit(
            "signup", email, get_client_ip(), *SIGNUP_CODE_LIMITS
        )
        if not allowed:
            return too_many_requests(rate_msg, retry_minutes * 60)

        # 3. The account is created only after the emailed code is confirmed,
        #    so keep the details (with the password already hashed) until then
        code, _, wait = issue_email_code("signup", email, payload={
            "full_name": full_name,
            "academic_program": academic_program,
            "password_hash": generate_password_hash(password),
        })
        if code is None:
            return too_many_requests(f"Please wait {wait} seconds before requesting another code.", wait)

        if not send_signup_code(email, full_name, code):
            return jsonify({"error": "We could not send the verification email. Please try again."}), 502

        return code_sent_response(f"We sent a 6-digit code to {email}.", 202)

    except Exception as e:
        # Avoid leaking internal stack trace or DB credentials
        print(f"Error during registration: {e}")
        return jsonify({"error": "A server error occurred during registration. Please try again later."}), 500

@app.route("/api/auth/register/resend", methods=["POST"])
def resend_signup_code():
    """Send a fresh code for a pending sign-up."""
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [("email", "Email address", True)])
    if err:
        return err
    email, msg = validate_email(fields["email"])
    if msg:
        return bad_request(msg)
    if not is_smtp_configured():
        return email_unavailable()

    try:
        allowed, retry_minutes, rate_msg = record_and_check_rate_limit(
            "signup", email, get_client_ip(), *SIGNUP_CODE_LIMITS
        )
        if not allowed:
            return too_many_requests(rate_msg, retry_minutes * 60)

        code, pending, wait = issue_email_code("signup", email, resend=True)
        if code is None and wait == 0:
            return jsonify({"error": "No sign-up is waiting for this email. Please start again."}), 404
        if code is None:
            return too_many_requests(f"Please wait {wait} seconds before requesting another code.", wait)

        if not send_signup_code(email, pending["full_name"], code):
            return jsonify({"error": "We could not send the verification email. Please try again."}), 502

        return code_sent_response(f"We sent a new code to {email}.")
    except Exception as e:
        print(f"Error resending sign-up code: {e}")
        return jsonify({"error": "A server error occurred. Please try again later."}), 500

@app.route("/api/auth/register/verify", methods=["POST"])
def verify_signup_code():
    """Confirm the emailed code and create the account."""
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("email", "Email address", True),
        ("code", "Verification code", True),
    ])
    if err:
        return err
    email, msg = validate_email(fields["email"])
    if msg:
        return bad_request(msg)
    code, msg = validate_email_code(fields["code"])
    if msg:
        return bad_request(msg)

    try:
        student, problem, conflict = complete_signup(email, code)
        if problem:
            return jsonify({"error": problem}), 409 if conflict else 400
        return jsonify({
            "success": True,
            "message": "Email verified. Sign in with your new password.",
            "student": serialize_student(student)
        }), 201
    except Exception as e:
        print(f"Error verifying sign-up code: {e}")
        return jsonify({"error": "A server error occurred. Please try again later."}), 500

@app.route("/api/auth/login", methods=["POST"])
def login():
    """Authenticate student and return a secure session token."""
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("email", "Email address", True),
        ("password", "Password", True),
    ])
    if err:
        return err

    raw_email = (fields["email"] or "").strip()
    if not raw_email or not fields["password"]:
        return bad_request("Both email and password are required.")

    email, msg = validate_email(raw_email)
    if msg:
        return bad_request(msg)

    password, msg = validate_login_password(fields["password"])
    if msg:
        return jsonify({"error": msg}), 401

    try:
        student = find_student_by_email(email)
        if not student:
            # Burn the same hashing time as a real check, then return the
            # generic message, so neither timing nor text reveals the account.
            check_password_hash(_DUMMY_PASSWORD_HASH, password)
            return jsonify({"error": "Invalid email or password."}), 401

        # Verify password hash
        if not check_password_hash(student["password_hash"], password):
            return jsonify({"error": "Invalid email or password."}), 401

        # Create session token in database
        token = create_session(student["id"])

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "token": token,
            "student": serialize_student(student)
        }), 200

    except Exception as e:
        print(f"Error during login: {e}")
        return jsonify({"error": "A server error occurred during login. Please try again later."}), 500

@app.route("/api/auth/me", methods=["GET"])
def get_current_user():
    """Protected endpoint: Returns current authenticated student profile."""
    try:
        student, _ = get_current_student()
        if not student:
            return jsonify({"error": "Authentication required. Please log in."}), 401

        return jsonify({
            "success": True,
            "student": serialize_student(student)
        }), 200

    except Exception as e:
        print(f"Error checking authentication: {e}")
        return jsonify({"error": "A server error occurred checking authentication."}), 500

@app.route("/api/admin/overview", methods=["GET"])
def admin_overview():
    """Admin only: account and content totals across the whole system."""
    _, err = require_admin()
    if err:
        return err
    try:
        counts = get_system_counts()
        return jsonify({
            "students": counts["students"],
            "admins": counts["admins"],
            "courses": counts["courses"],
            "topics": counts["topics"],
            "activeSessions": counts["active_sessions"],
        }), 200
    except Exception as e:
        print(f"Error loading admin overview: {e}")
        return jsonify({"error": "Failed to load system totals."}), 500

# --- Profile (FR-20, FR-21) and study hours (FR-44) ---

@app.route("/api/profile", methods=["GET"])
def get_profile():
    student, err = require_student()
    if err:
        return err
    try:
        return jsonify({
            "student": serialize_student(student),
            "studyHours": get_study_hours(student["id"]),
        }), 200
    except Exception as e:
        print(f"Error loading profile: {e}")
        return jsonify({"error": "Failed to load your profile."}), 500

@app.route("/api/profile", methods=["PUT"])
def edit_profile():
    """Change name and degree program. Email changes are not offered: it is the sign-in identity."""
    student, err = require_student()
    if err:
        return err
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("fullName", "Full name", True),
        ("academicProgram", "Academic program", True),
    ])
    if err:
        return err
    full_name, msg = validate_full_name(fields["fullName"])
    if msg:
        return bad_request(msg)
    academic_program, msg = validate_academic_program(fields["academicProgram"])
    if msg:
        return bad_request(msg)

    try:
        updated = update_student_profile(student["id"], full_name, academic_program)
        return jsonify({
            "success": True,
            "message": "Profile saved.",
            "student": serialize_student(updated),
        }), 200
    except Exception as e:
        print(f"Error updating profile: {e}")
        return jsonify({"error": "Failed to save your profile."}), 500

@app.route("/api/profile/study-hours", methods=["PUT"])
def edit_study_hours():
    student, err = require_student()
    if err:
        return err
    data, err = get_json_body()
    if err:
        return err
    week, msg = validate_study_hours(data.get("hours"))
    if msg:
        return bad_request(msg)
    try:
        set_study_hours(student["id"], week)
        return jsonify({"success": True, "message": "Study hours saved.", "studyHours": week}), 200
    except Exception as e:
        print(f"Error saving study hours: {e}")
        return jsonify({"error": "Failed to save study hours."}), 500

@app.route("/api/auth/logout", methods=["POST"])
def logout():
    """Protected endpoint: Invalidate the current session token."""
    try:
        student, token = get_current_student()
        if token:
            delete_session(token)

        return jsonify({
            "success": True,
            "message": "Successfully logged out."
        }), 200

    except Exception as e:
        print(f"Error during logout: {e}")
        return jsonify({"error": "A server error occurred during logout."}), 500

# --- Forgot Password & Reset Password Endpoints ---

@app.route("/api/auth/forgot-password", methods=["POST"])
def forgot_password():
    """
    Email a 6-digit reset code when the address has an account. Also used to
    resend. The response is the same whether or not the account exists, and
    the email goes out in the background so response time does not tell
    either.
    """
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [("email", "Email address", True)])
    if err:
        return err
    email, msg = validate_email(fields["email"])
    if msg:
        return bad_request(msg)
    if not is_smtp_configured():
        return email_unavailable()

    try:
        allowed, retry_minutes, rate_msg = record_and_check_rate_limit(
            "reset", email, get_client_ip(), *RESET_CODE_LIMITS
        )
        if not allowed:
            return too_many_requests(rate_msg, retry_minutes * 60)

        student = find_student_by_email(email)
        if student:
            code, _, _ = issue_email_code("reset", email)
            if code:  # None while the previous code is under a minute old
                threading.Thread(
                    target=send_code_email,
                    args=(email, student["full_name"], code, "reset", CODE_VALID_MINUTES),
                    daemon=True,
                ).start()

        return code_sent_response("If an account uses this email, we sent it a 6-digit code.")
    except Exception as e:
        print(f"Error during forgot password request: {e}")
        return jsonify({"error": "A server error occurred. Please try again later."}), 500

@app.route("/api/auth/verify-reset-code", methods=["POST"])
def verify_reset_code():
    """Exchange a correct reset code for a single-use, 15-minute reset token."""
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("email", "Email address", True),
        ("code", "Reset code", True),
    ])
    if err:
        return err
    email, msg = validate_email(fields["email"])
    if msg:
        return bad_request(msg)
    code, msg = validate_email_code(fields["code"])
    if msg:
        return bad_request(msg)

    try:
        raw_token = secrets.token_urlsafe(32)
        problem = start_password_reset(
            email, code, hash_token(raw_token), datetime.now(timezone.utc) + RESET_TOKEN_TTL
        )
        if problem:
            return bad_request(problem)
        return jsonify({"success": True, "resetToken": raw_token}), 200
    except Exception as e:
        print(f"Error verifying reset code: {e}")
        return jsonify({"error": "A server error occurred. Please try again later."}), 500

@app.route("/api/auth/reset-password", methods=["POST"])
def reset_password():
    """
    Complete password reset with validation:
      - Validates and row-locks token
      - Hashes password using existing Werkzeug scrypt
      - Marks token as used
      - Invalidates all other reset tokens for this student
      - Invalidates all active login sessions
    """
    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("token", "Token", True),
        ("password", "New password", True),
        ("confirmPassword", "Confirm password", True),
    ])
    if err:
        return err

    token, msg = validate_reset_token(fields["token"])
    if msg:
        return bad_request(msg)

    try:
        token_hash = hash_token(token)
        record, msg = get_valid_reset_token(token_hash)
        if msg:
            return bad_request(msg)

        # Same rules as sign-up, including not containing the name or email
        password, msg = validate_new_password(
            fields["password"], fields["confirmPassword"],
            email=record["email"], full_name=record["full_name"], label="New password"
        )
        if msg:
            return bad_request(msg)

        new_password_hash = generate_password_hash(password)

        success, msg = complete_password_reset(token_hash, new_password_hash)
        if not success:
            return jsonify({"error": msg}), 400

        return jsonify({
            "success": True,
            "message": msg
        }), 200

    except Exception as e:
        print(f"Error resetting password: {e}")
        return jsonify({"error": "A server error occurred while resetting your password."}), 500

# --- Suggestions Endpoints ---

@app.route("/api/suggestions/programs", methods=["GET"])
def list_program_suggestions():
    """Retrieve the curated list of degree programs."""
    return jsonify({
        "success": True,
        "programs": COMMON_PROGRAMS
    }), 200

@app.route("/api/suggestions/courses", methods=["GET"])
def list_course_suggestions():
    """
    Retrieve suggested courses based on a degree program.
    If 'program' query parameter is omitted, defaults to the authenticated student's program.
    """
    program = clean_query_param(request.args.get("program"))
    if not program:
        student, _ = get_current_student()
        if student:
            program = student.get("academic_program")

    suggestions = get_suggested_courses_for_program(program)
    return jsonify({
        "success": True,
        "program": program or "",
        "suggestions": suggestions
    }), 200

@app.route("/api/suggestions/topics", methods=["GET"])
def list_topic_suggestions():
    """Retrieve suggested topics based on a course name."""
    course_name = clean_query_param(request.args.get("course", ""))
    suggestions = get_suggested_topics_for_course(course_name)
    return jsonify({
        "success": True,
        "course": course_name,
        "suggestions": suggestions
    }), 200

# --- Dashboard Summary Endpoint ---

@app.route("/api/dashboard/summary", methods=["GET"])
def dashboard_summary():
    """Return summary analytics for the student dashboard."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

    try:
        courses = get_student_courses(student["id"])
        total_topics = get_student_topics_count(student["id"])
        return jsonify({
            "success": True,
            "degreeProgram": student["academic_program"],
            "totalCourses": len(courses),
            "totalTopics": total_topics
        }), 200
    except Exception as e:
        print(f"Error loading dashboard summary: {e}")
        return jsonify({"error": "Failed to load dashboard summary."}), 500

# --- Phase 3 Courses Endpoints ---

@app.route("/api/courses", methods=["GET"])
def list_courses():
    """Retrieve all courses for the authenticated student, including embedded topics."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

    try:
        courses = get_courses_with_topics(student["id"])
        return jsonify({
            "success": True,
            "courses": [serialize_course(c, c["topics"]) for c in courses]
        }), 200
    except Exception as e:
        print(f"Error fetching courses: {e}")
        return jsonify({"error": "Failed to retrieve courses."}), 500

@app.route("/api/courses", methods=["POST"])
def add_course():
    """Add a new course for the authenticated student with duplicate check."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("courseName", "Course Name", True),
        ("courseCode", "Course Code", False),
        ("examDate", "Exam Date", False),
    ])
    if err:
        return err

    course_name, msg = validate_course_name(fields["courseName"])
    if msg:
        return bad_request(msg)
    course_code, msg = validate_course_code(fields["courseCode"])
    if msg:
        return bad_request(msg)
    exam_date, msg = validate_exam_date(fields["examDate"])
    if msg:
        return bad_request(msg)

    try:
        # Prevent duplicate course names for the same student
        if course_exists_for_student(student["id"], course_name):
            return jsonify({"error": "You already have a course with this name."}), 400

        course = create_course(
            student_id=student["id"],
            course_name=course_name,
            course_code=course_code,
            exam_date=exam_date
        )
        return jsonify({
            "success": True,
            "message": "Course created successfully.",
            "course": serialize_course(course)
        }), 201
    except Exception as e:
        print(f"Error creating course: {e}")
        return jsonify({"error": "Failed to create course."}), 500

@app.route("/api/courses/<int:course_id>", methods=["PUT"])
def edit_course(course_id):
    """Edit an existing course belonging to the authenticated student with duplicate check."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(course_id):
        return jsonify({"error": "Course not found or access denied."}), 404

    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [
        ("courseName", "Course Name", True),
        ("courseCode", "Course Code", False),
        ("examDate", "Exam Date", False),
    ])
    if err:
        return err

    course_name, msg = validate_course_name(fields["courseName"])
    if msg:
        return bad_request(msg)
    course_code, msg = validate_course_code(fields["courseCode"])
    if msg:
        return bad_request(msg)

    try:
        existing = get_course_by_id(course_id, student["id"])
        if not existing:
            return jsonify({"error": "Course not found or access denied."}), 404

        # A passed exam date may be kept unchanged; a new one must be upcoming
        exam_date, msg = validate_exam_date(fields["examDate"], current=existing["exam_date"])
        if msg:
            return bad_request(msg)

        # Prevent duplicate course names for the same student
        if course_exists_for_student(student["id"], course_name, exclude_id=course_id):
            return jsonify({"error": "You already have a course with this name."}), 400

        updated_course = update_course(
            course_id=course_id,
            student_id=student["id"],
            course_name=course_name,
            course_code=course_code,
            exam_date=exam_date
        )
        if not updated_course:
            return jsonify({"error": "Course not found or access denied."}), 404

        return jsonify({
            "success": True,
            "message": "Course updated successfully.",
            "course": serialize_course(updated_course)
        }), 200
    except Exception as e:
        print(f"Error updating course: {e}")
        return jsonify({"error": "Failed to update course."}), 500

@app.route("/api/courses/<int:course_id>", methods=["DELETE"])
def remove_course(course_id):
    """Delete a course belonging to the authenticated student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(course_id):
        return jsonify({"error": "Course not found or access denied."}), 404

    try:
        deleted = delete_course(course_id=course_id, student_id=student["id"])
        if not deleted:
            return jsonify({"error": "Course not found or access denied."}), 404

        return jsonify({
            "success": True,
            "message": "Course deleted successfully."
        }), 200
    except Exception as e:
        print(f"Error deleting course: {e}")
        return jsonify({"error": "Failed to delete course."}), 500

# --- Study Prioritization ---

@app.route("/api/priorities", methods=["GET"])
def list_priorities():
    """Every topic of the student with its High / Medium / Low priority and reasons, highest first."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

    try:
        ranked = rank_topics(get_courses_with_topics(student["id"]))
        return jsonify({
            "success": True,
            "topics": [
                {
                    **serialize_topic(item["topic"]),
                    "courseName": item["course"]["course_name"],
                    "courseCode": item["course"]["course_code"],
                    "examDate": _iso(item["course"]["exam_date"]),
                    "priority": item["priority"]["level"],
                    "priorityScore": item["priority"]["score"],
                    "priorityReasons": item["priority"]["reasons"],
                }
                for item in ranked
            ]
        }), 200
    except Exception as e:
        print(f"Error calculating priorities: {e}")
        return jsonify({"error": "Failed to calculate priorities."}), 500

@app.route("/api/plan", methods=["GET"])
def study_plan():
    """Day-by-day study sessions from priorities, exam dates and study hours (FR-45 to FR-47)."""
    student, err = require_student()
    if err:
        return err
    try:
        plan = build_plan(get_courses_with_topics(student["id"]), get_study_hours(student["id"]))
        return jsonify({
            "success": True,
            "start": _iso(plan["start"]),
            "end": _iso(plan["end"]),
            "neededHours": plan["needed"],
            "scheduledHours": plan["scheduled"],
            "warnings": plan["warnings"],
            "courses": [{
                "courseId": t["course"]["id"],
                "courseName": t["course"]["course_name"],
                "examDate": _iso(t["course"]["exam_date"]),
                "neededHours": t["needed"],
                "scheduledHours": t["scheduled"],
            } for t in plan["courses"]],
            "days": [{
                "date": _iso(d["date"]),
                "availableHours": d["available"],
                "sessions": [{
                    "topicId": sess["topic"]["id"],
                    "topicName": sess["topic"]["topic_name"],
                    "courseId": sess["course"]["id"],
                    "courseName": sess["course"]["course_name"],
                    "hours": sess["hours"],
                    "priority": sess["priority"],
                    "priorityScore": sess["score"],
                } for sess in d["sessions"]],
            } for d in plan["days"]],
        }), 200
    except Exception as e:
        print(f"Error building study plan: {e}")
        return jsonify({"error": "Failed to build your study plan."}), 500

# --- Phase 4 Topics Endpoints ---

@app.route("/api/courses/<int:course_id>/topics", methods=["GET"])
def list_topics(course_id):
    """Retrieve all topics under a course owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(course_id):
        return jsonify({"error": "Course not found or access denied."}), 404

    try:
        topics = get_course_topics(course_id, student["id"])
        if topics is None:
            return jsonify({"error": "Course not found or access denied."}), 404

        topics_list = [serialize_topic(t) for t in topics]
        return jsonify({
            "success": True,
            "topics": topics_list
        }), 200
    except Exception as e:
        print(f"Error fetching topics: {e}")
        return jsonify({"error": "Failed to retrieve topics."}), 500

@app.route("/api/courses/<int:course_id>/topics", methods=["POST"])
def add_topic(course_id):
    """Add a new topic to a course owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(course_id):
        return jsonify({"error": "Course not found or access denied."}), 404

    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [("topicName", "Topic Name", True)])
    if err:
        return err

    topic_name, msg = validate_topic_name(fields["topicName"])
    if msg:
        return bad_request(msg)
    confidence, msg = validate_confidence(data.get("confidence"))
    if msg:
        return bad_request(msg)
    importance, msg = validate_importance(data.get("importance"))
    if msg:
        return bad_request(msg)
    readiness_status, msg = validate_readiness(data.get("readinessStatus"))
    if msg:
        return bad_request(msg)

    try:
        topic, error_msg = create_topic(
            course_id=course_id,
            student_id=student["id"],
            topic_name=topic_name,
            confidence=confidence,
            importance=importance,
            readiness_status=readiness_status
        )
        if error_msg:
            status_code = 404 if "not found" in error_msg.lower() else 400
            return jsonify({"error": error_msg}), status_code

        return jsonify({
            "success": True,
            "message": "Topic added successfully.",
            "topic": serialize_topic(topic)
        }), 201
    except Exception as e:
        print(f"Error adding topic: {e}")
        return jsonify({"error": "Failed to add topic."}), 500

@app.route("/api/topics/<int:topic_id>", methods=["PUT"])
def edit_topic(topic_id):
    """Update an existing topic owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(topic_id):
        return jsonify({"error": "Topic not found or access denied."}), 404

    data, err = get_json_body()
    if err:
        return err
    fields, err = read_fields(data, [("topicName", "Topic Name", True)])
    if err:
        return err

    topic_name, msg = validate_topic_name(fields["topicName"])
    if msg:
        return bad_request(msg)
    confidence, msg = validate_confidence(data.get("confidence"))
    if msg:
        return bad_request(msg)
    importance, msg = validate_importance(data.get("importance"))
    if msg:
        return bad_request(msg)
    readiness_status, msg = validate_readiness(data.get("readinessStatus"))
    if msg:
        return bad_request(msg)

    try:
        topic, error_msg = update_topic(
            topic_id=topic_id,
            student_id=student["id"],
            topic_name=topic_name,
            confidence=confidence,
            importance=importance,
            readiness_status=readiness_status
        )
        if error_msg:
            status_code = 404 if "not found" in error_msg.lower() else 400
            return jsonify({"error": error_msg}), status_code

        return jsonify({
            "success": True,
            "message": "Topic updated successfully.",
            "topic": serialize_topic(topic)
        }), 200
    except Exception as e:
        print(f"Error updating topic: {e}")
        return jsonify({"error": "Failed to update topic."}), 500

@app.route("/api/topics/<int:topic_id>/history", methods=["GET"])
def topic_history(topic_id):
    """Dated confidence and readiness records of one topic, oldest first (FR-36)."""
    student, err = require_student()
    if err:
        return err
    if not is_valid_db_id(topic_id):
        return jsonify({"error": "Topic not found or access denied."}), 404
    try:
        rows = get_topic_history(topic_id, student["id"])
        if rows is None:
            return jsonify({"error": "Topic not found or access denied."}), 404
        return jsonify({"history": [{
            "confidence": r["confidence"],
            "readinessStatus": r["readiness_status"],
            "recordedAt": _iso(r["recorded_at"]),
        } for r in rows]}), 200
    except Exception as e:
        print(f"Error loading topic history: {e}")
        return jsonify({"error": "Failed to load topic history."}), 500

# --- YouTube resources (FR-52 to FR-57) ---

def serialize_resource(r):
    return {
        "videoId": r["video_id"],
        "title": r["title"],
        "channelTitle": r["channel_title"],
        "savedAt": _iso(r["saved_at"]),
    }

def owned_topic(topic_id):
    """(student, topic context, None) for the signed-in owner, otherwise an error response."""
    student, err = require_student()
    if err:
        return None, None, err
    topic = get_topic_context(topic_id, student["id"]) if is_valid_db_id(topic_id) else None
    if not topic:
        return None, None, (jsonify({"error": "Topic not found or access denied."}), 404)
    return student, topic, None

@app.route("/api/topics/<int:topic_id>/videos", methods=["GET"])
def topic_videos(topic_id):
    """
    Suggested YouTube videos for a topic, plus the ones the student saved.
    Saved videos are returned even when the search itself fails (searchError).
    """
    student, topic, err = owned_topic(topic_id)
    if err:
        return err
    try:
        saved = [serialize_resource(r) for r in get_topic_resources(topic_id)]
        if not is_youtube_configured():
            return jsonify({"configured": False, "videos": [], "saved": saved}), 200

        query = build_query(topic["topic_name"], topic["course_name"])
        videos, search_error = get_cached_videos(query, VIDEO_CACHE_TTL), None
        if videos is None:
            allowed, retry_minutes, _ = record_and_check_rate_limit(
                "videos", student["email"], get_client_ip(), *VIDEO_SEARCH_LIMITS
            )
            if not allowed:
                search_error = f"Too many new video searches. Try again in {retry_minutes} minutes."
            else:
                try:
                    videos = search_videos(query)
                    store_cached_videos(query, videos)
                except YouTubeError as e:
                    search_error = str(e)
        return jsonify({
            "configured": True,
            "videos": videos or [],
            "saved": saved,
            "searchError": search_error,
        }), 200
    except Exception as e:
        print(f"Error loading topic videos: {e}")
        return jsonify({"error": "Failed to load videos for this topic."}), 500

@app.route("/api/topics/<int:topic_id>/resources", methods=["POST"])
def save_resource(topic_id):
    """Save one of the topic's suggested videos. Only videos from its search results can be saved."""
    _, topic, err = owned_topic(topic_id)
    if err:
        return err
    data, err = get_json_body()
    if err:
        return err
    video_id, msg = validate_video_id(data.get("videoId"))
    if msg:
        return bad_request(msg)
    try:
        # Title and channel come from YouTube's own results, never from the request
        suggested = get_cached_videos(build_query(topic["topic_name"], topic["course_name"]), VIDEO_CACHE_TTL) or []
        video = next((v for v in suggested if v["videoId"] == video_id), None)
        if not video:
            return bad_request("This video is not among the topic's suggestions. Reload the videos and try again.")
        save_topic_resource(topic_id, video)
        return jsonify({"success": True, "saved": [serialize_resource(r) for r in get_topic_resources(topic_id)]}), 201
    except Exception as e:
        print(f"Error saving resource: {e}")
        return jsonify({"error": "Failed to save the video."}), 500

@app.route("/api/topics/<int:topic_id>/resources/<video_id>", methods=["DELETE"])
def remove_resource(topic_id, video_id):
    _, _, err = owned_topic(topic_id)
    if err:
        return err
    video_id, msg = validate_video_id(video_id)
    if msg:
        return bad_request(msg)
    try:
        if not delete_topic_resource(topic_id, video_id):
            return jsonify({"error": "That video is not saved to this topic."}), 404
        return jsonify({"success": True, "saved": [serialize_resource(r) for r in get_topic_resources(topic_id)]}), 200
    except Exception as e:
        print(f"Error removing resource: {e}")
        return jsonify({"error": "Failed to remove the video."}), 500

@app.route("/api/topics/<int:topic_id>", methods=["DELETE"])
def remove_topic(topic_id):
    """Delete a topic owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401
    if not is_valid_db_id(topic_id):
        return jsonify({"error": "Topic not found or access denied."}), 404

    try:
        deleted = delete_topic(topic_id=topic_id, student_id=student["id"])
        if not deleted:
            return jsonify({"error": "Topic not found or access denied."}), 404

        return jsonify({
            "success": True,
            "message": "Topic deleted successfully."
        }), 200
    except Exception as e:
        print(f"Error deleting topic: {e}")
        return jsonify({"error": "Failed to delete topic."}), 500

@app.cli.command("set-role")
@click.argument("email")
@click.argument("role")
def set_role_command(email, role):
    """Make an account an admin or a student: flask --app app set-role EMAIL admin"""
    email, msg = validate_email(email)
    if not msg:
        role, msg = validate_role(role)
    if msg:
        raise click.UsageError(msg)
    if not set_student_role(email, role):
        raise click.ClickException(f"No account uses {email}.")
    click.echo(f"{email} is now {role}.")

if __name__ == "__main__":
    try:
        port = int(os.getenv("PORT", "5000"))
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        print("Warning: invalid PORT value, falling back to 5000")
        port = 5000
    # Never enable the Werkzeug debugger unless explicitly requested
    debug = os.getenv("FLASK_DEBUG", "false").strip().lower() in ("1", "true", "yes")
    print(f"Starting StudyWise Backend on http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=debug)
