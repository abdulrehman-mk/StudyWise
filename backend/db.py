import os
import time
from pathlib import Path
from datetime import datetime, timezone, timedelta
import secrets
import hashlib
import math
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

# Load environment variables from .env located in the backend directory
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)

def get_database_url():
    """Retrieve the PostgreSQL connection string from the environment."""
    return os.getenv("DATABASE_URL")

def get_db_connection(retries: int = 2, delay: float = 0.5):
    """
    Establish and return a new PostgreSQL connection with dictionary cursor support.
    Includes automated retry for transient serverless Neon cloud disconnects.
    Caller is responsible for closing the connection.
    """
    db_url = get_database_url()
    if not db_url or "username:password" in db_url:
        raise ValueError("DATABASE_URL is not configured properly in backend/.env.")
    
    last_err = None
    for attempt in range(retries + 1):
        try:
            return psycopg2.connect(db_url, cursor_factory=RealDictCursor)
        except (psycopg2.OperationalError, psycopg2.DatabaseError) as err:
            last_err = err
            if attempt < retries:
                time.sleep(delay * (attempt + 1))
            else:
                raise last_err

def init_db():
    """
    Safely initialize the database schema.
    Uses CREATE TABLE IF NOT EXISTS so existing objects are never dropped or recreated.
    """
    db_url = get_database_url()
    if not db_url or "username:password" in db_url:
        return

    conn = None
    try:
        conn = get_db_connection()
        with conn.cursor() as cursor:
            # 1. Students table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS students (
                    id SERIAL PRIMARY KEY,
                    full_name VARCHAR(255) NOT NULL,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    password_hash VARCHAR(255) NOT NULL,
                    academic_program VARCHAR(255) NOT NULL,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
            """)

            # 2. Student sessions table for secure token authentication
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS student_sessions (
                    id SERIAL PRIMARY KEY,
                    token VARCHAR(128) UNIQUE NOT NULL,
                    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
                );
            """)

            # 3. Courses table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS courses (
                    id SERIAL PRIMARY KEY,
                    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                    course_name VARCHAR(150) NOT NULL,
                    course_code VARCHAR(50),
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
            """)

            # 4. Topics table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS topics (
                    id SERIAL PRIMARY KEY,
                    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                    topic_name VARCHAR(200) NOT NULL,
                    confidence VARCHAR(10) CHECK (confidence IS NULL OR confidence IN ('Low', 'Medium', 'High')),
                    readiness_status VARCHAR(40) DEFAULT 'Not Yet Assessed',
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
            """)

            # 5. Password reset tokens table (stores only SHA-256 token hashes, 15-minute expiration)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS password_reset_tokens (
                    id SERIAL PRIMARY KEY,
                    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                    token_hash VARCHAR(64) NOT NULL UNIQUE,
                    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
                    used BOOLEAN DEFAULT FALSE NOT NULL,
                    used_at TIMESTAMP WITH TIME ZONE,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_hash 
                ON password_reset_tokens(token_hash);
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_student 
                ON password_reset_tokens(student_id);
            """)

            # 6. Password reset rate limits table (persistent rolling window for email & IP)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS password_reset_rate_limits (
                    id SERIAL PRIMARY KEY,
                    identifier_type VARCHAR(10) NOT NULL,
                    identifier_hash VARCHAR(64) NOT NULL,
                    requested_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_pw_reset_rate_limits_lookup 
                ON password_reset_rate_limits(identifier_type, identifier_hash, requested_at);
            """)
        conn.commit()
    except Exception as e:
        if conn:
            conn.rollback()
        print(f"Database initialization error: {e}")
    finally:
        if conn:
            conn.close()

def test_db_connection():
    """
    Test the PostgreSQL connection without modifying the database.
    Returns a dictionary with status and message.
    """
    db_url = get_database_url()

    if not db_url or "username:password" in db_url:
        return {
            "success": False,
            "message": "DATABASE_URL is not configured yet. Add your Neon connection string to backend/.env."
        }

    conn = None
    try:
        conn = psycopg2.connect(db_url)
        with conn.cursor() as cursor:
            cursor.execute("SELECT version();")
            db_version = cursor.fetchone()[0]

        return {
            "success": True,
            "message": "Successfully connected to Neon PostgreSQL!",
            "version": db_version
        }
    except Exception as e:
        return {
            "success": False,
            "message": "Database connection failed.",
            "error": str(e)
        }
    finally:
        if conn is not None:
            conn.close()

# --- Student Database Operations ---

def find_student_by_email(email):
    """Find a student by email address (case-insensitive) using parameterized query."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, password_hash, academic_program, created_at "
                "FROM students WHERE LOWER(email) = LOWER(%s);",
                (email.strip(),)
            )
            return cur.fetchone()
    finally:
        conn.close()

def find_student_by_id(student_id):
    """Find a student by ID using parameterized query."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, academic_program, created_at "
                "FROM students WHERE id = %s;",
                (student_id,)
            )
            return cur.fetchone()
    finally:
        conn.close()

def create_student(full_name, email, password_hash, academic_program):
    """Insert a new student into the database using parameterized query."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO students (full_name, email, password_hash, academic_program)
                VALUES (%s, %s, %s, %s)
                RETURNING id, full_name, email, academic_program, created_at;
                """,
                (full_name.strip(), email.strip().lower(), password_hash, academic_program.strip())
            )
            student = cur.fetchone()
        conn.commit()
        return student
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def create_session(student_id, days_valid=7):
    """Generate and store a secure cryptographically random session token."""
    token = secrets.token_hex(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=days_valid)

    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO student_sessions (token, student_id, expires_at)
                VALUES (%s, %s, %s);
                """,
                (token, student_id, expires_at)
            )
        conn.commit()
        return token
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_student_by_token(token):
    """
    Validate a session token and return the associated student.
    Returns None if token is invalid or expired.
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.id, s.full_name, s.email, s.academic_program, s.created_at
                FROM student_sessions sess
                JOIN students s ON sess.student_id = s.id
                WHERE sess.token = %s AND sess.expires_at > NOW();
                """,
                (token.strip(),)
            )
            return cur.fetchone()
    finally:
        conn.close()

def delete_session(token):
    """Delete a session token on logout."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM student_sessions WHERE token = %s;",
                (token.strip(),)
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

# --- Course Database Operations ---

def get_student_courses(student_id):
    """Retrieve all courses for a specific student, ordered by newest first."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, student_id, course_name, course_code, created_at
                FROM courses
                WHERE student_id = %s
                ORDER BY id DESC;
                """,
                (student_id,)
            )
            return cur.fetchall()
    finally:
        conn.close()

def get_course_by_id(course_id, student_id):
    """Retrieve a single course ensuring it belongs to the given student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, student_id, course_name, course_code, created_at
                FROM courses
                WHERE id = %s AND student_id = %s;
                """,
                (course_id, student_id)
            )
            return cur.fetchone()
    finally:
        conn.close()

def create_course(student_id, course_name, course_code=None):
    """Create a new course for a student using parameterized query."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO courses (student_id, course_name, course_code)
                VALUES (%s, %s, %s)
                RETURNING id, student_id, course_name, course_code, created_at;
                """,
                (student_id, course_name.strip(), course_code.strip() if course_code else None)
            )
            course = cur.fetchone()
        conn.commit()
        return course
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def update_course(course_id, student_id, course_name, course_code=None):
    """Update an existing course, ensuring it belongs to the student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE courses
                SET course_name = %s, course_code = %s
                WHERE id = %s AND student_id = %s
                RETURNING id, student_id, course_name, course_code, created_at;
                """,
                (course_name.strip(), course_code.strip() if course_code else None, course_id, student_id)
            )
            course = cur.fetchone()
        conn.commit()
        return course
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def delete_course(course_id, student_id):
    """Delete a course, ensuring it belongs to the student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                DELETE FROM courses
                WHERE id = %s AND student_id = %s
                RETURNING id;
                """,
                (course_id, student_id)
            )
            deleted = cur.fetchone()
        conn.commit()
        return deleted is not None
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def course_exists_for_student(student_id, course_name, exclude_id=None):
    """Check if a course with the same name already exists for the student (case-insensitive)."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            if exclude_id:
                cur.execute(
                    """
                    SELECT id FROM courses
                    WHERE student_id = %s AND LOWER(TRIM(course_name)) = LOWER(TRIM(%s)) AND id != %s;
                    """,
                    (student_id, course_name, exclude_id)
                )
            else:
                cur.execute(
                    """
                    SELECT id FROM courses
                    WHERE student_id = %s AND LOWER(TRIM(course_name)) = LOWER(TRIM(%s));
                    """,
                    (student_id, course_name)
                )
            return cur.fetchone() is not None
    finally:
        conn.close()

# --- Topic Database Operations ---

def get_student_topics_count(student_id):
    """Return total number of topics across all courses belonging to the student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT COUNT(t.id) as total_topics
                FROM topics t
                JOIN courses c ON t.course_id = c.id
                WHERE c.student_id = %s;
                """,
                (student_id,)
            )
            row = cur.fetchone()
            return row["total_topics"] if row else 0
    finally:
        conn.close()

def get_course_topics(course_id, student_id):
    """
    Retrieve all topics for a given course, verifying course ownership.
    Returns None if the course does not belong to the student.
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # Verify ownership
            cur.execute(
                "SELECT id FROM courses WHERE id = %s AND student_id = %s;",
                (course_id, student_id)
            )
            if not cur.fetchone():
                return None

            cur.execute(
                """
                SELECT id, course_id, topic_name, confidence, readiness_status, created_at
                FROM topics
                WHERE course_id = %s
                ORDER BY id ASC;
                """,
                (course_id,)
            )
            return cur.fetchall()
    finally:
        conn.close()

def get_courses_with_topics(student_id):
    """Retrieve all courses for a student with their embedded topics for dashboard rendering."""
    courses = get_student_courses(student_id)
    result = []
    for c in courses:
        topics = get_course_topics(c["id"], student_id) or []
        result.append({
            "id": c["id"],
            "studentId": c["student_id"],
            "courseName": c["course_name"],
            "courseCode": c["course_code"],
            "createdAt": c["created_at"].isoformat() if c.get("created_at") else None,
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
        })
    return result

def topic_exists_for_course(course_id, topic_name, exclude_id=None):
    """Check if a topic with the same name already exists in the course (case-insensitive)."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            if exclude_id:
                cur.execute(
                    """
                    SELECT id FROM topics
                    WHERE course_id = %s AND LOWER(TRIM(topic_name)) = LOWER(TRIM(%s)) AND id != %s;
                    """,
                    (course_id, topic_name, exclude_id)
                )
            else:
                cur.execute(
                    """
                    SELECT id FROM topics
                    WHERE course_id = %s AND LOWER(TRIM(topic_name)) = LOWER(TRIM(%s));
                    """,
                    (course_id, topic_name)
                )
            return cur.fetchone() is not None
    finally:
        conn.close()

def create_topic(course_id, student_id, topic_name, confidence=None, readiness_status="Not Yet Assessed"):
    """
    Create a new topic for a course after verifying the course belongs to the student.
    Returns (topic_dict, error_message).
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # 1. Verify course ownership
            cur.execute(
                "SELECT id FROM courses WHERE id = %s AND student_id = %s;",
                (course_id, student_id)
            )
            if not cur.fetchone():
                return None, "Course not found or access denied."

            # 2. Check for duplicate topic in the same course
            cur.execute(
                "SELECT id FROM topics WHERE course_id = %s AND LOWER(TRIM(topic_name)) = LOWER(TRIM(%s));",
                (course_id, topic_name.strip())
            )
            if cur.fetchone():
                return None, "A topic with this name already exists in this course."

            # 3. Insert topic
            cur.execute(
                """
                INSERT INTO topics (course_id, topic_name, confidence, readiness_status)
                VALUES (%s, %s, %s, %s)
                RETURNING id, course_id, topic_name, confidence, readiness_status, created_at;
                """,
                (course_id, topic_name.strip(), confidence, readiness_status)
            )
            topic = cur.fetchone()
        conn.commit()
        return topic, None
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()

def update_topic(topic_id, student_id, topic_name, confidence=None, readiness_status="Not Yet Assessed"):
    """
    Update an existing topic after verifying ownership through its course.
    Returns (updated_topic_dict, error_message).
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # 1. Verify topic exists and belongs to a course owned by student
            cur.execute(
                """
                SELECT t.id, t.course_id
                FROM topics t
                JOIN courses c ON t.course_id = c.id
                WHERE t.id = %s AND c.student_id = %s;
                """,
                (topic_id, student_id)
            )
            existing = cur.fetchone()
            if not existing:
                return None, "Topic not found or access denied."

            course_id = existing["course_id"]

            # 2. Check duplicate topic name in the same course
            cur.execute(
                """
                SELECT id FROM topics
                WHERE course_id = %s AND LOWER(TRIM(topic_name)) = LOWER(TRIM(%s)) AND id != %s;
                """,
                (course_id, topic_name.strip(), topic_id)
            )
            if cur.fetchone():
                return None, "A topic with this name already exists in this course."

            # 3. Update topic
            cur.execute(
                """
                UPDATE topics
                SET topic_name = %s, confidence = %s, readiness_status = %s
                WHERE id = %s
                RETURNING id, course_id, topic_name, confidence, readiness_status, created_at;
                """,
                (topic_name.strip(), confidence, readiness_status, topic_id)
            )
            topic = cur.fetchone()
        conn.commit()
        return topic, None
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()

def delete_topic(topic_id, student_id):
    """
    Delete a topic after verifying ownership through its course.
    Returns True if deleted, False if not found or unauthorized.
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                DELETE FROM topics t
                USING courses c
                WHERE t.course_id = c.id AND t.id = %s AND c.student_id = %s
                RETURNING t.id;
                """,
                (topic_id, student_id)
            )
            deleted = cur.fetchone()
        conn.commit()
        return deleted is not None
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

# --- Password Reset & Rate Limiting Operations ---

def hash_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest of a raw reset token."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()

def hash_identifier(value: str) -> str:
    """Compute SHA-256 hex digest of a normalized identifier (email or IP)."""
    return hashlib.sha256(value.strip().lower().encode("utf-8")).hexdigest()

def record_and_check_reset_rate_limit(email: str, ip_address: str):
    """
    Persistent, concurrency-safe rolling 1-hour rate limiter for password reset requests.
    Enforces:
      - Email: max 3 requests per 1-hour rolling window (4th blocked)
      - IP: max 5 requests per 1-hour rolling window (6th blocked)
    Returns:
      (allowed: bool, limit_type: str | None, retry_after_minutes: int, message: str)
    """
    email_hash = hash_identifier(email)
    ip_hash = hash_identifier(ip_address)

    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # Advisory transaction locks to serialize concurrent requests for the same email or IP
            cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s));", (f"rl_em_{email_hash[:30]}",))
            cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s));", (f"rl_ip_{ip_hash[:30]}",))

            # Prune records older than 24 hours to keep the rate limit table lean
            cur.execute("DELETE FROM password_reset_rate_limits WHERE requested_at < NOW() - INTERVAL '24 hours';")

            now_utc = datetime.now(timezone.utc)

            # 1. Check Email-based rate limit: max 3 requests in rolling 1 hour
            cur.execute(
                """
                SELECT COUNT(*), MIN(requested_at)
                FROM password_reset_rate_limits
                WHERE identifier_type = 'email'
                  AND identifier_hash = %s
                  AND requested_at >= NOW() - INTERVAL '1 hour';
                """,
                (email_hash,)
            )
            row_email = cur.fetchone()
            email_count = row_email["count"]
            oldest_email_req = row_email["min"]

            if email_count >= 3:
                if oldest_email_req:
                    elapsed = (now_utc - oldest_email_req).total_seconds()
                    remaining_sec = max(0, 3600 - elapsed)
                    retry_after = max(1, math.ceil(remaining_sec / 60))
                else:
                    retry_after = 60
                return False, "email", retry_after, f"Too many password reset requests for this email. Please try again in {retry_after} minute(s)."

            # 2. Check IP-based rate limit: max 5 requests in rolling 1 hour
            cur.execute(
                """
                SELECT COUNT(*), MIN(requested_at)
                FROM password_reset_rate_limits
                WHERE identifier_type = 'ip'
                  AND identifier_hash = %s
                  AND requested_at >= NOW() - INTERVAL '1 hour';
                """,
                (ip_hash,)
            )
            row_ip = cur.fetchone()
            ip_count = row_ip["count"]
            oldest_ip_req = row_ip["min"]

            if ip_count >= 5:
                if oldest_ip_req:
                    elapsed = (now_utc - oldest_ip_req).total_seconds()
                    remaining_sec = max(0, 3600 - elapsed)
                    retry_after = max(1, math.ceil(remaining_sec / 60))
                else:
                    retry_after = 60
                return False, "ip", retry_after, f"Too many password reset requests from your IP address. Please try again in {retry_after} minute(s)."

            # 3. Within limits: persist the requests for both email and IP
            cur.execute(
                """
                INSERT INTO password_reset_rate_limits (identifier_type, identifier_hash, requested_at)
                VALUES ('email', %s, NOW()), ('ip', %s, NOW());
                """,
                (email_hash, ip_hash)
            )

        conn.commit()
        return True, None, 0, "OK"
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def create_password_reset_token(student_id: int, token_hash: str, expires_at: datetime):
    """Store a SHA-256 hashed password reset token with exact expiration in PostgreSQL."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO password_reset_tokens (student_id, token_hash, expires_at)
                VALUES (%s, %s, %s)
                RETURNING id, student_id, token_hash, expires_at, used, created_at;
                """,
                (student_id, token_hash, expires_at)
            )
            token_record = cur.fetchone()
        conn.commit()
        return token_record
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_valid_reset_token(token_hash: str):
    """
    Validate a password reset token hash.
    Checks:
      1. Token exists in database
      2. Token has not already been used
      3. Token has not expired (within 15 minutes)
    Returns: (token_record, error_message)
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT t.id, t.student_id, t.token_hash, t.expires_at, t.used, t.used_at,
                       s.email, s.full_name
                FROM password_reset_tokens t
                JOIN students s ON t.student_id = s.id
                WHERE t.token_hash = %s;
                """,
                (token_hash.strip(),)
            )
            token_record = cur.fetchone()

        if not token_record:
            return None, "Invalid password reset token."

        if token_record["used"]:
            return None, "This password reset token has already been used. Please request a new one."

        now_utc = datetime.now(timezone.utc)
        if token_record["expires_at"] <= now_utc:
            return None, "This password reset token has expired. Please request a new one."

        return token_record, None
    finally:
        conn.close()

def complete_password_reset(token_hash: str, new_password_hash: str):
    """
    Atomically reset the student's password:
      - Validates and row-locks the token record
      - Updates student's password_hash
      - Marks the reset token as used with timestamp
      - Invalidates all other outstanding reset tokens for this student
      - Invalidates all active login sessions for this student
    Returns: (success: bool, message: str)
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, student_id, expires_at, used
                FROM password_reset_tokens
                WHERE token_hash = %s
                FOR UPDATE;
                """,
                (token_hash.strip(),)
            )
            token_record = cur.fetchone()

            if not token_record:
                conn.rollback()
                return False, "Invalid password reset token."

            if token_record["used"]:
                conn.rollback()
                return False, "This password reset token has already been used. Please request a new one."

            now_utc = datetime.now(timezone.utc)
            if token_record["expires_at"] <= now_utc:
                conn.rollback()
                return False, "This password reset token has expired. Please request a new one."

            student_id = token_record["student_id"]
            token_id = token_record["id"]

            # 1. Update student password
            cur.execute(
                "UPDATE students SET password_hash = %s WHERE id = %s;",
                (new_password_hash, student_id)
            )

            # 2. Mark current token as used
            cur.execute(
                "UPDATE password_reset_tokens SET used = TRUE, used_at = NOW() WHERE id = %s;",
                (token_id,)
            )

            # 3. Invalidate all other outstanding reset tokens for this student
            cur.execute(
                """
                UPDATE password_reset_tokens 
                SET used = TRUE, used_at = NOW() 
                WHERE student_id = %s AND id != %s AND used = FALSE;
                """,
                (student_id, token_id)
            )

            # 4. Invalidate all existing login sessions for security
            cur.execute(
                "DELETE FROM student_sessions WHERE student_id = %s;",
                (student_id,)
            )

        conn.commit()
        return True, "Your password has been successfully reset. Please sign in with your new password."
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()



