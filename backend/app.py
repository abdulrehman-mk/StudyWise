import os
import sys
import re
from pathlib import Path
import secrets
from datetime import datetime, timezone, timedelta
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
    create_student,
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
    record_and_check_reset_rate_limit,
    create_password_reset_token,
    get_valid_reset_token,
    complete_password_reset
)

from email_service import (
    is_smtp_configured,
    send_password_reset_email
)

from catalog import (
    COMMON_PROGRAMS,
    get_suggested_courses_for_program,
    get_suggested_topics_for_course
)

# Load environment variables from .env in backend directory
load_dotenv(dotenv_path=backend_dir / ".env")

app = Flask(__name__)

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

# Email validation regex pattern
EMAIL_REGEX = re.compile(r"^[\w\.-]+@[\w\.-]+\.\w+$")

# Helper to extract and validate the authenticated student from Bearer token
def get_current_student():
    auth_header = request.headers.get("Authorization", "")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None, None
    token = auth_header.split(" ", 1)[1].strip()
    student = get_student_by_token(token)
    return student, token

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
    """Simple endpoint to verify connection to Neon PostgreSQL."""
    result = test_db_connection()
    status_code = 200 if result.get("success") else 503
    return jsonify(result), status_code

# --- Phase 2 Authentication Endpoints ---

@app.route("/api/auth/register", methods=["POST"])
def register():
    """Register a new student account."""
    data = request.get_json(silent=True) or {}

    full_name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    confirm_password = str(data.get("confirmPassword", ""))
    academic_program = str(data.get("academicProgram", "")).strip()

    # 1. Validate required fields
    if not full_name:
        return jsonify({"error": "Full name is required."}), 400
    if len(full_name) < 2 or len(full_name) > 100:
        return jsonify({"error": "Full name must be between 2 and 100 characters."}), 400

    if not email:
        return jsonify({"error": "Email address is required."}), 400
    if not EMAIL_REGEX.match(email):
        return jsonify({"error": "Please provide a valid email address (e.g., student@university.edu)."}), 400

    if not academic_program:
        return jsonify({"error": "Please select or enter your academic program."}), 400

    if not password:
        return jsonify({"error": "Password is required."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400

    if password != confirm_password:
        return jsonify({"error": "Password and confirmation password do not match."}), 400

    # 2. Check for duplicate email
    try:
        existing = find_student_by_email(email)
        if existing:
            return jsonify({"error": "An account with this email address already exists. Please log in."}), 409

        # 3. Securely hash password using Werkzeug's modern scrypt algorithm
        password_hash = generate_password_hash(password)

        # 4. Save new student in database
        student = create_student(
            full_name=full_name,
            email=email,
            password_hash=password_hash,
            academic_program=academic_program
        )

        return jsonify({
            "success": True,
            "message": "Registration successful! You can now sign in with your credentials.",
            "student": {
                "id": student["id"],
                "fullName": student["full_name"],
                "email": student["email"],
                "academicProgram": student["academic_program"]
            }
        }), 201

    except Exception as e:
        # Avoid leaking internal stack trace or DB credentials
        print(f"Error during registration: {e}")
        return jsonify({"error": "A server error occurred during registration. Please try again later."}), 500

@app.route("/api/auth/login", methods=["POST"])
def login():
    """Authenticate student and return a secure session token."""
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Both email and password are required."}), 400

    try:
        student = find_student_by_email(email)
        if not student:
            # Generic error message to prevent email enumeration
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
            "student": {
                "id": student["id"],
                "fullName": student["full_name"],
                "email": student["email"],
                "academicProgram": student["academic_program"]
            }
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
            "student": {
                "id": student["id"],
                "fullName": student["full_name"],
                "email": student["email"],
                "academicProgram": student["academic_program"],
                "createdAt": student["created_at"].isoformat() if student.get("created_at") else None
            }
        }), 200

    except Exception as e:
        print(f"Error checking authentication: {e}")
        return jsonify({"error": "A server error occurred checking authentication."}), 500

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
    Initiate a secure password reset flow:
      1. Rate-limit by email (max 3/hr) and IP address (max 5/hr) via PostgreSQL.
      2. Check SMTP server configuration.
      3. If configured and student exists, generate random token, store SHA-256 hash
         with exact 15-minute expiration, and deliver reset email.
      4. Always return generic response to prevent account enumeration.
    """
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()

    if not email:
        return jsonify({"error": "Email address is required."}), 400
    if not EMAIL_REGEX.match(email):
        return jsonify({"error": "Please provide a valid email address."}), 400

    # Extract client IP address (supporting reverse proxy X-Forwarded-For)
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        client_ip = forwarded_for.split(",")[0].strip()
    else:
        client_ip = (request.remote_addr or "127.0.0.1").strip()

    try:
        # Check and persistently record rate limits
        allowed, limit_type, retry_after, rate_msg = record_and_check_reset_rate_limit(email, client_ip)
        if not allowed:
            return jsonify({
                "error": rate_msg,
                "retryAfterMinutes": retry_after
            }), 429

        # Verify SMTP server configuration
        if not is_smtp_configured():
            return jsonify({
                "error": "Password reset email delivery is currently not configured on this server. Please contact support or the administrator."
            }), 503

        # Lookup student by email
        student = find_student_by_email(email)
        if student:
            # Generate secure cryptographic random token
            raw_token = secrets.token_urlsafe(32)
            token_hash = hash_token(raw_token)
            expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)

            # Store only the SHA-256 hash in database
            create_password_reset_token(student["id"], token_hash, expires_at)

            # Attempt SMTP delivery
            sent, send_err = send_password_reset_email(student["email"], student["full_name"], raw_token)
            if not sent:
                print(f"Failed to deliver reset email: {send_err}")
                return jsonify({"error": "Failed to send password reset email. Please try again later."}), 500

        # Uniform generic response whether account exists or not
        return jsonify({
            "success": True,
            "message": "If an account is registered with this email, a password reset link has been sent. Please check your inbox and spam folder."
        }), 200

    except Exception as e:
        print(f"Error during forgot password request: {e}")
        return jsonify({"error": "A server error occurred. Please try again later."}), 500

@app.route("/api/auth/verify-reset-token", methods=["GET", "POST"])
def verify_reset_token():
    """
    Verify whether a reset token is valid, unexpired (15 mins), and unused.
    """
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        token = str(data.get("token", "")).strip()
    else:
        token = str(request.args.get("token", "")).strip()

    if not token:
        return jsonify({"error": "Password reset token is required.", "valid": False}), 400

    try:
        token_hash = hash_token(token)
        token_record, error_msg = get_valid_reset_token(token_hash)

        if error_msg:
            return jsonify({"error": error_msg, "valid": False}), 400

        # Mask email for privacy: e.g. "a***n@example.com"
        raw_email = token_record["email"]
        parts = raw_email.split("@")
        if len(parts) == 2:
            name_part, domain_part = parts
            if len(name_part) > 2:
                masked_email = f"{name_part[0]}***{name_part[-1]}@{domain_part}"
            else:
                masked_email = f"{name_part[0]}***@{domain_part}"
        else:
            masked_email = raw_email

        return jsonify({
            "success": True,
            "valid": True,
            "maskedEmail": masked_email
        }), 200

    except Exception as e:
        print(f"Error verifying reset token: {e}")
        return jsonify({"error": "Failed to verify reset token.", "valid": False}), 500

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
    data = request.get_json(silent=True) or {}
    token = str(data.get("token", "")).strip()
    password = str(data.get("password", ""))
    confirm_password = str(data.get("confirmPassword", ""))

    if not token:
        return jsonify({"error": "Password reset token is required."}), 400
    if not password:
        return jsonify({"error": "New password is required."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400
    if password != confirm_password:
        return jsonify({"error": "Password and confirmation password do not match."}), 400

    try:
        token_hash = hash_token(token)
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

# Valid confidence and readiness choices
ALLOWED_CONFIDENCE = {None, "", "Low", "Medium", "High"}
ALLOWED_READINESS = {
    "Not Yet Assessed",
    "Needs Practice",
    "Improving",
    "Currently Performing Well",
    "Needs Revision"
}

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
    program = request.args.get("program")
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
    course_name = request.args.get("course", "")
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
        courses_with_topics = get_courses_with_topics(student["id"])
        return jsonify({
            "success": True,
            "courses": courses_with_topics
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

    data = request.get_json(silent=True) or {}
    course_name = str(data.get("courseName", "")).strip()
    course_code = str(data.get("courseCode", "")).strip() or None

    if not course_name:
        return jsonify({"error": "Course Name is required."}), 400
    if len(course_name) > 150:
        return jsonify({"error": "Course Name must not exceed 150 characters."}), 400
    if course_code and len(course_code) > 50:
        return jsonify({"error": "Course Code must not exceed 50 characters."}), 400

    # Prevent duplicate course names for the same student
    if course_exists_for_student(student["id"], course_name):
        return jsonify({"error": "You already have a course with this name."}), 400

    try:
        course = create_course(
            student_id=student["id"],
            course_name=course_name,
            course_code=course_code
        )
        return jsonify({
            "success": True,
            "message": "Course created successfully.",
            "course": {
                "id": course["id"],
                "studentId": course["student_id"],
                "courseName": course["course_name"],
                "courseCode": course["course_code"],
                "createdAt": course["created_at"].isoformat() if course.get("created_at") else None,
                "topics": []
            }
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

    data = request.get_json(silent=True) or {}
    course_name = str(data.get("courseName", "")).strip()
    course_code = str(data.get("courseCode", "")).strip() or None

    if not course_name:
        return jsonify({"error": "Course Name is required."}), 400
    if len(course_name) > 150:
        return jsonify({"error": "Course Name must not exceed 150 characters."}), 400
    if course_code and len(course_code) > 50:
        return jsonify({"error": "Course Code must not exceed 50 characters."}), 400

    # Prevent duplicate course names for the same student
    if course_exists_for_student(student["id"], course_name, exclude_id=course_id):
        return jsonify({"error": "You already have a course with this name."}), 400

    try:
        updated_course = update_course(
            course_id=course_id,
            student_id=student["id"],
            course_name=course_name,
            course_code=course_code
        )
        if not updated_course:
            return jsonify({"error": "Course not found or access denied."}), 404

        topics = get_course_topics(course_id, student["id"]) or []

        return jsonify({
            "success": True,
            "message": "Course updated successfully.",
            "course": {
                "id": updated_course["id"],
                "studentId": updated_course["student_id"],
                "courseName": updated_course["course_name"],
                "courseCode": updated_course["course_code"],
                "createdAt": updated_course["created_at"].isoformat() if updated_course.get("created_at") else None,
                "topics": [
                    {
                        "id": t["id"],
                        "courseId": t["course_id"],
                        "topicName": t["topic_name"],
                        "confidence": t["confidence"],
                        "readinessStatus": t["readiness_status"],
                        "createdAt": t["created_at"].isoformat() if t.get("created_at") else None
                    }
                    for t in topics
                ]
            }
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

# --- Phase 4 Topics Endpoints ---

@app.route("/api/courses/<int:course_id>/topics", methods=["GET"])
def list_topics(course_id):
    """Retrieve all topics under a course owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

    try:
        topics = get_course_topics(course_id, student["id"])
        if topics is None:
            return jsonify({"error": "Course not found or access denied."}), 404

        topics_list = [
            {
                "id": t["id"],
                "courseId": t["course_id"],
                "topicName": t["topic_name"],
                "confidence": t["confidence"],
                "readinessStatus": t["readiness_status"],
                "createdAt": t["created_at"].isoformat() if t.get("created_at") else None
            }
            for t in topics
        ]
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

    data = request.get_json(silent=True) or {}
    topic_name = str(data.get("topicName", "")).strip()
    raw_confidence = data.get("confidence")
    confidence = str(raw_confidence).strip() if raw_confidence not in (None, "") else None
    readiness_status = str(data.get("readinessStatus", "Not Yet Assessed")).strip() or "Not Yet Assessed"

    # Validations
    if not topic_name:
        return jsonify({"error": "Topic Name is required."}), 400
    if len(topic_name) > 200:
        return jsonify({"error": "Topic Name must not exceed 200 characters."}), 400

    if confidence not in ALLOWED_CONFIDENCE:
        return jsonify({"error": "Invalid confidence value. Allowed: Low, Medium, High, or null."}), 400

    if readiness_status not in ALLOWED_READINESS:
        return jsonify({"error": "Invalid readiness status."}), 400

    try:
        topic, error_msg = create_topic(
            course_id=course_id,
            student_id=student["id"],
            topic_name=topic_name,
            confidence=confidence,
            readiness_status=readiness_status
        )
        if error_msg:
            status_code = 404 if "not found" in error_msg.lower() else 400
            return jsonify({"error": error_msg}), status_code

        return jsonify({
            "success": True,
            "message": "Topic added successfully.",
            "topic": {
                "id": topic["id"],
                "courseId": topic["course_id"],
                "topicName": topic["topic_name"],
                "confidence": topic["confidence"],
                "readinessStatus": topic["readiness_status"],
                "createdAt": topic["created_at"].isoformat() if topic.get("created_at") else None
            }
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

    data = request.get_json(silent=True) or {}
    topic_name = str(data.get("topicName", "")).strip()
    raw_confidence = data.get("confidence")
    confidence = str(raw_confidence).strip() if raw_confidence not in (None, "") else None
    readiness_status = str(data.get("readinessStatus", "Not Yet Assessed")).strip() or "Not Yet Assessed"

    if not topic_name:
        return jsonify({"error": "Topic Name is required."}), 400
    if len(topic_name) > 200:
        return jsonify({"error": "Topic Name must not exceed 200 characters."}), 400

    if confidence not in ALLOWED_CONFIDENCE:
        return jsonify({"error": "Invalid confidence value. Allowed: Low, Medium, High, or null."}), 400

    if readiness_status not in ALLOWED_READINESS:
        return jsonify({"error": "Invalid readiness status."}), 400

    try:
        topic, error_msg = update_topic(
            topic_id=topic_id,
            student_id=student["id"],
            topic_name=topic_name,
            confidence=confidence,
            readiness_status=readiness_status
        )
        if error_msg:
            status_code = 404 if "not found" in error_msg.lower() else 400
            return jsonify({"error": error_msg}), status_code

        return jsonify({
            "success": True,
            "message": "Topic updated successfully.",
            "topic": {
                "id": topic["id"],
                "courseId": topic["course_id"],
                "topicName": topic["topic_name"],
                "confidence": topic["confidence"],
                "readinessStatus": topic["readiness_status"],
                "createdAt": topic["created_at"].isoformat() if topic.get("created_at") else None
            }
        }), 200
    except Exception as e:
        print(f"Error updating topic: {e}")
        return jsonify({"error": "Failed to update topic."}), 500

@app.route("/api/topics/<int:topic_id>", methods=["DELETE"])
def remove_topic(topic_id):
    """Delete a topic owned by the student."""
    student, _ = get_current_student()
    if not student:
        return jsonify({"error": "Authentication required. Please log in."}), 401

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

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    print(f"Starting StudyWise Backend on http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=True)
