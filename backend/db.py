import os
import time
from pathlib import Path
from datetime import datetime, timezone, timedelta
import secrets
import hashlib
import math
import atexit
import threading
import psycopg2
import psycopg2.extensions
from psycopg2.extras import RealDictCursor, Json
from psycopg2.pool import ThreadedConnectionPool, PoolError
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash

# Load environment variables from .env located in the backend directory
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)

# One-time email codes (sign-up verification and password reset)
EMAIL_CODE_TTL = timedelta(minutes=10)
EMAIL_CODE_MAX_ATTEMPTS = 5
EMAIL_CODE_RESEND_SECONDS = 60
CODE_PROBLEM_EXPIRED = "This code is invalid or has expired. Request a new one."
CODE_PROBLEM_LOCKED = "Too many incorrect attempts. Request a new code."

def get_database_url():
    """Retrieve the PostgreSQL connection string from the environment."""
    return os.getenv("DATABASE_URL")

# ---------------------------------------------------------------------------
# Connection pool
#
# Opening a TLS connection to Neon costs one to several seconds, and a single
# API request can touch the database 2-3 times. Connections are therefore
# kept open in a thread-safe pool and reused. Callers keep the same pattern:
#     conn = get_db_connection() ... conn.close()
# where close() hands the connection back to the pool instead of dropping it.
# ---------------------------------------------------------------------------
POOL_MIN_CONN = int(os.getenv("DB_POOL_MIN", "1"))
POOL_MAX_CONN = int(os.getenv("DB_POOL_MAX", "10"))
POOL_WAIT_SECONDS = 15        # how long a request waits for a free connection
IDLE_PING_SECONDS = 30        # re-check connections idle longer than this

_pool = None
_pool_lock = threading.Lock()
_pool_slots = threading.BoundedSemaphore(POOL_MAX_CONN)
_last_used = {}  # id(raw connection) -> time.monotonic() when last returned


def _connect_kwargs():
    return {
        "cursor_factory": RealDictCursor,
        "connect_timeout": 10,
        # TCP keepalives so idle pooled connections are not silently dropped
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 3,
    }


def _get_pool():
    """Create the pool on first use (so importing this module never hits the network)."""
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                db_url = get_database_url()
                if not db_url or "username:password" in db_url:
                    raise ValueError("DATABASE_URL is not configured properly in backend/.env.")
                _pool = ThreadedConnectionPool(POOL_MIN_CONN, POOL_MAX_CONN, db_url, **_connect_kwargs())
    return _pool


def _is_alive(raw_conn) -> bool:
    """Cheap liveness check for a connection that has been idle for a while."""
    if raw_conn.closed:
        return False
    try:
        with raw_conn.cursor() as cur:
            cur.execute("SELECT 1;")
        raw_conn.rollback()
        return True
    except (psycopg2.OperationalError, psycopg2.InterfaceError):
        return False


class PooledConnection:
    """
    Wraps a pooled psycopg2 connection. Behaves like the connection itself
    (cursor, commit, rollback, ...), but close() returns it to the pool.
    """

    def __init__(self, pool, raw_conn, autocommit=False):
        self._pool = pool
        self._conn = raw_conn
        self._released = False
        if autocommit:
            # Single-statement reads: skip the BEGIN/ROLLBACK round trips
            raw_conn.autocommit = True

    def __getattr__(self, name):
        return getattr(self._conn, name)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.close()

    def close(self):
        if self._released:
            return
        self._released = True
        raw = self._conn
        try:
            broken = bool(raw.closed)
            if not broken:
                try:
                    # Never hand an open or failed transaction to the next request
                    if raw.get_transaction_status() != psycopg2.extensions.TRANSACTION_STATUS_IDLE:
                        raw.rollback()
                    if raw.autocommit:
                        raw.autocommit = False  # pooled connections default to transactions
                    _last_used[id(raw)] = time.monotonic()
                except Exception:
                    # Any doubt about the connection's state: throw it away
                    broken = True
            if broken:
                _last_used.pop(id(raw), None)
            self._pool.putconn(raw, close=broken)
        finally:
            # Always free the slot, or the pool would slowly run dry
            _pool_slots.release()

    def __del__(self):
        # Safety net: a connection dropped without close() still goes back
        try:
            self.close()
        except Exception:
            pass


def get_db_connection(retries: int = 2, delay: float = 0.5, autocommit: bool = False):
    """
    Borrow a PostgreSQL connection (dictionary cursors) from the shared pool.
    Retries transient Neon disconnects. Call close() when done to return it.

    autocommit=True is for functions that run a single read-only statement:
    each statement then costs one network round trip instead of three
    (BEGIN, statement, ROLLBACK). Anything needing atomicity or row locks
    must keep the default transactional mode.
    """
    pool = _get_pool()
    if not _pool_slots.acquire(timeout=POOL_WAIT_SECONDS):
        raise psycopg2.OperationalError("Database is busy: no free connection in the pool.")

    last_err = None
    try:
        for attempt in range(retries + 1):
            try:
                raw = pool.getconn()
                last = _last_used.get(id(raw))
                idle_for = time.monotonic() - last if last is not None else 0
                if raw.closed or (idle_for > IDLE_PING_SECONDS and not _is_alive(raw)):
                    # Stale (e.g. Neon suspended the compute): discard and retry
                    _last_used.pop(id(raw), None)
                    pool.putconn(raw, close=True)
                    raise psycopg2.OperationalError("Stale pooled connection discarded.")
                return PooledConnection(pool, raw, autocommit=autocommit)
            except (psycopg2.OperationalError, psycopg2.DatabaseError, PoolError) as err:
                last_err = err
                if attempt < retries:
                    time.sleep(delay * (attempt + 1))
        raise last_err
    except BaseException:
        _pool_slots.release()
        raise


def close_pool():
    """Close every pooled connection (called on interpreter exit)."""
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.closeall()
            _pool = None
            _last_used.clear()


atexit.register(close_pool)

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
                    role VARCHAR(10) NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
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
                    exam_date DATE,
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
                    importance VARCHAR(10) CHECK (importance IS NULL OR importance IN ('Low', 'Medium', 'High')),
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

            # 6. Rate limits for emailed codes (rolling window per email and per IP).
            #    Earlier versions only limited password resets under another name.
            cursor.execute("""
                DO $$
                BEGIN
                    IF to_regclass('password_reset_rate_limits') IS NOT NULL
                       AND to_regclass('auth_rate_limits') IS NULL THEN
                        ALTER TABLE password_reset_rate_limits RENAME TO auth_rate_limits;
                        ALTER INDEX IF EXISTS idx_pw_reset_rate_limits_lookup RENAME TO idx_auth_rate_limits_lookup;
                    END IF;
                END $$;
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS auth_rate_limits (
                    id SERIAL PRIMARY KEY,
                    identifier_type VARCHAR(10) NOT NULL,
                    identifier_hash VARCHAR(64) NOT NULL,
                    requested_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_lookup
                ON auth_rate_limits(identifier_type, identifier_hash, requested_at);
            """)

            # 7. One-time email codes. Only a scrypt hash of the code is stored;
            #    a pending sign-up keeps its details in payload until verified.
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS email_codes (
                    id SERIAL PRIMARY KEY,
                    purpose VARCHAR(10) NOT NULL CHECK (purpose IN ('signup', 'reset')),
                    email VARCHAR(255) NOT NULL,
                    code_hash VARCHAR(255) NOT NULL,
                    payload JSONB,
                    attempts SMALLINT NOT NULL DEFAULT 0,
                    sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
                    UNIQUE (purpose, email)
                );
            """)

            # 8. Upgrades for databases created before a column existed (no-ops otherwise)
            cursor.execute("ALTER TABLE courses ADD COLUMN IF NOT EXISTS exam_date DATE;")
            cursor.execute("""
                ALTER TABLE topics ADD COLUMN IF NOT EXISTS importance VARCHAR(10)
                CHECK (importance IS NULL OR importance IN ('Low', 'Medium', 'High'));
            """)
            cursor.execute("""
                ALTER TABLE students ADD COLUMN IF NOT EXISTS role VARCHAR(10) NOT NULL DEFAULT 'student'
                CHECK (role IN ('student', 'admin'));
            """)

            # 9. Hours a student can study on each weekday (0 = Monday). A missing
            #    row means the day has not been set yet.
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS study_hours (
                    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
                    hours NUMERIC(3, 1) NOT NULL
                        CHECK (hours BETWEEN 0 AND 16 AND hours * 2 = TRUNC(hours * 2)),
                    PRIMARY KEY (student_id, weekday)
                );
            """)

            # 10. Every confidence or readiness value a topic has had, with its date
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS topic_history (
                    id SERIAL PRIMARY KEY,
                    topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
                    confidence VARCHAR(10),
                    readiness_status VARCHAR(40) NOT NULL,
                    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_topic_history_topic
                ON topic_history(topic_id, recorded_at);
            """)

            # 11. YouTube search results, shared by query, so repeat visits do
            #     not spend the API's daily quota
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS video_search_cache (
                    query VARCHAR(400) PRIMARY KEY,
                    videos JSONB NOT NULL,
                    fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            """)

            # 12. Videos a student saved to a topic
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS topic_resources (
                    id SERIAL PRIMARY KEY,
                    topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
                    video_id VARCHAR(11) NOT NULL,
                    title VARCHAR(300) NOT NULL,
                    channel_title VARCHAR(200) NOT NULL DEFAULT '',
                    saved_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE (topic_id, video_id)
                );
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
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, password_hash, academic_program, role, created_at "
                "FROM students WHERE LOWER(email) = LOWER(%s);",
                (email.strip(),)
            )
            return cur.fetchone()
    finally:
        conn.close()

def find_student_by_id(student_id):
    """Find a student by ID using parameterized query."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, full_name, email, academic_program, role, created_at "
                "FROM students WHERE id = %s;",
                (student_id,)
            )
            return cur.fetchone()
    finally:
        conn.close()

def update_student_profile(student_id, full_name, academic_program):
    """Change a student's name and program; returns the updated student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE students SET full_name = %s, academic_program = %s
                WHERE id = %s
                RETURNING id, full_name, email, academic_program, role, created_at;
                """,
                (full_name, academic_program, student_id)
            )
            student = cur.fetchone()
        conn.commit()
        return student
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def set_student_role(email, role):
    """Give an account the student or admin role; returns False if no account uses the email."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE students SET role = %s WHERE LOWER(email) = LOWER(%s) RETURNING id;",
                (role, email.strip())
            )
            updated = cur.fetchone() is not None
        conn.commit()
        return updated
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_study_hours(student_id):
    """Hours for each weekday, Monday first; None for a day not set yet."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT weekday, hours FROM study_hours WHERE student_id = %s;",
                (student_id,)
            )
            rows = cur.fetchall()
    finally:
        conn.close()
    week = [None] * 7
    for r in rows:
        week[r["weekday"]] = float(r["hours"])
    return week

def set_study_hours(student_id, week):
    """Replace all seven days at once, so a week is never half saved."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.executemany(
                """
                INSERT INTO study_hours (student_id, weekday, hours)
                VALUES (%s, %s, %s)
                ON CONFLICT (student_id, weekday) DO UPDATE SET hours = EXCLUDED.hours;
                """,
                [(student_id, day, hours) for day, hours in enumerate(week)]
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_system_counts():
    """Totals across all accounts, for the admin system page."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM students) AS students,
                    (SELECT COUNT(*) FROM students WHERE role = 'admin') AS admins,
                    (SELECT COUNT(*) FROM courses) AS courses,
                    (SELECT COUNT(*) FROM topics) AS topics,
                    (SELECT COUNT(*) FROM student_sessions WHERE expires_at > NOW()) AS active_sessions;
                """
            )
            return cur.fetchone()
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
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.id, s.full_name, s.email, s.academic_program, s.role, s.created_at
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
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, student_id, course_name, course_code, exam_date, created_at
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
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, student_id, course_name, course_code, exam_date, created_at
                FROM courses
                WHERE id = %s AND student_id = %s;
                """,
                (course_id, student_id)
            )
            return cur.fetchone()
    finally:
        conn.close()

def create_course(student_id, course_name, course_code=None, exam_date=None):
    """Create a new course for a student using parameterized query."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO courses (student_id, course_name, course_code, exam_date)
                VALUES (%s, %s, %s, %s)
                RETURNING id, student_id, course_name, course_code, exam_date, created_at;
                """,
                (student_id, course_name, course_code, exam_date)
            )
            course = cur.fetchone()
        conn.commit()
        return course
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def update_course(course_id, student_id, course_name, course_code=None, exam_date=None):
    """Update an existing course, ensuring it belongs to the student."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE courses
                SET course_name = %s, course_code = %s, exam_date = %s
                WHERE id = %s AND student_id = %s
                RETURNING id, student_id, course_name, course_code, exam_date, created_at;
                """,
                (course_name, course_code, exam_date, course_id, student_id)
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
    conn = get_db_connection(autocommit=True)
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
    conn = get_db_connection(autocommit=True)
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
    One query: the LEFT JOIN returns no rows when the course is not the student's.
    """
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT t.id, t.course_id, t.topic_name, t.confidence, t.importance, t.readiness_status, t.created_at
                FROM courses c
                LEFT JOIN topics t ON t.course_id = c.id
                WHERE c.id = %s AND c.student_id = %s
                ORDER BY t.id ASC;
                """,
                (course_id, student_id)
            )
            rows = cur.fetchall()
        if not rows:
            return None
        return [r for r in rows if r["id"] is not None]
    finally:
        conn.close()

def get_courses_with_topics(student_id):
    """
    All of a student's courses (newest first), each with a ``topics`` list in
    creation order. One joined query instead of one query per course.
    """
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT c.id AS c_id, c.student_id, c.course_name, c.course_code, c.exam_date,
                       c.created_at AS c_created_at,
                       t.id AS t_id, t.topic_name, t.confidence, t.importance,
                       t.readiness_status, t.created_at AS t_created_at
                FROM courses c
                LEFT JOIN topics t ON t.course_id = c.id
                WHERE c.student_id = %s
                ORDER BY c.id DESC, t.id ASC;
                """,
                (student_id,)
            )
            rows = cur.fetchall()
    finally:
        conn.close()

    courses = {}
    for r in rows:
        course = courses.get(r["c_id"])
        if course is None:
            course = courses[r["c_id"]] = {
                "id": r["c_id"],
                "student_id": r["student_id"],
                "course_name": r["course_name"],
                "course_code": r["course_code"],
                "exam_date": r["exam_date"],
                "created_at": r["c_created_at"],
                "topics": [],
            }
        if r["t_id"] is not None:
            course["topics"].append({
                "id": r["t_id"],
                "course_id": r["c_id"],
                "topic_name": r["topic_name"],
                "confidence": r["confidence"],
                "importance": r["importance"],
                "readiness_status": r["readiness_status"],
                "created_at": r["t_created_at"],
            })
    return list(courses.values())  # dicts keep insertion order, so newest first

def topic_exists_for_course(course_id, topic_name, exclude_id=None):
    """Check if a topic with the same name already exists in the course (case-insensitive)."""
    conn = get_db_connection(autocommit=True)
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

def create_topic(course_id, student_id, topic_name, confidence=None, importance=None, readiness_status="Not Yet Assessed"):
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
                INSERT INTO topics (course_id, topic_name, confidence, importance, readiness_status)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, course_id, topic_name, confidence, importance, readiness_status, created_at;
                """,
                (course_id, topic_name, confidence, importance, readiness_status)
            )
            topic = cur.fetchone()
            # Keep a dated record of the self-assessment (FR-36)
            cur.execute(
                "INSERT INTO topic_history (topic_id, confidence, readiness_status) VALUES (%s, %s, %s);",
                (topic["id"], confidence, readiness_status)
            )
        conn.commit()
        return topic, None
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def update_topic(topic_id, student_id, topic_name, confidence=None, importance=None, readiness_status="Not Yet Assessed"):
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
                SELECT t.id, t.course_id, t.confidence, t.readiness_status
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
                SET topic_name = %s, confidence = %s, importance = %s, readiness_status = %s
                WHERE id = %s
                RETURNING id, course_id, topic_name, confidence, importance, readiness_status, created_at;
                """,
                (topic_name, confidence, importance, readiness_status, topic_id)
            )
            topic = cur.fetchone()

            # Only an actual change of confidence or readiness is history (FR-36)
            if (existing["confidence"], existing["readiness_status"]) != (confidence, readiness_status):
                cur.execute(
                    "INSERT INTO topic_history (topic_id, confidence, readiness_status) VALUES (%s, %s, %s);",
                    (topic_id, confidence, readiness_status)
                )
        conn.commit()
        return topic, None
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_topic_history(topic_id, student_id):
    """
    Dated confidence and readiness records of a topic the student owns, oldest
    first. Returns None when the topic is not theirs.
    """
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT t.id FROM topics t
                JOIN courses c ON t.course_id = c.id
                WHERE t.id = %s AND c.student_id = %s;
                """,
                (topic_id, student_id)
            )
            if not cur.fetchone():
                return None
            cur.execute(
                """
                SELECT confidence, readiness_status, recorded_at
                FROM topic_history WHERE topic_id = %s
                ORDER BY recorded_at, id;
                """,
                (topic_id,)
            )
            return cur.fetchall()
    finally:
        conn.close()

def get_topic_context(topic_id, student_id):
    """The topic's name and its course's name, or None when the topic is not the student's."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT t.id, t.topic_name, c.course_name
                FROM topics t
                JOIN courses c ON t.course_id = c.id
                WHERE t.id = %s AND c.student_id = %s;
                """,
                (topic_id, student_id)
            )
            return cur.fetchone()
    finally:
        conn.close()

def get_cached_videos(query, max_age):
    """Cached results for a search no older than ``max_age`` (timedelta), or None."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT videos FROM video_search_cache WHERE query = %s AND fetched_at > NOW() - %s;",
                (query, max_age)
            )
            row = cur.fetchone()
            return row["videos"] if row else None
    finally:
        conn.close()

def store_cached_videos(query, videos):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO video_search_cache (query, videos, fetched_at)
                VALUES (%s, %s, NOW())
                ON CONFLICT (query) DO UPDATE SET videos = EXCLUDED.videos, fetched_at = NOW();
                """,
                (query, Json(videos))
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def get_topic_resources(topic_id):
    """Saved videos of a topic, newest first. Check ownership before calling."""
    conn = get_db_connection(autocommit=True)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT video_id, title, channel_title, saved_at
                FROM topic_resources WHERE topic_id = %s
                ORDER BY saved_at DESC, id DESC;
                """,
                (topic_id,)
            )
            return cur.fetchall()
    finally:
        conn.close()

def save_topic_resource(topic_id, video):
    """Save a video to a topic; saving it twice keeps the first."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO topic_resources (topic_id, video_id, title, channel_title)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (topic_id, video_id) DO NOTHING;
                """,
                (topic_id, video["videoId"], video["title"][:300], video["channelTitle"][:200])
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def delete_topic_resource(topic_id, video_id):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM topic_resources WHERE topic_id = %s AND video_id = %s RETURNING id;",
                (topic_id, video_id)
            )
            deleted = cur.fetchone() is not None
        conn.commit()
        return deleted
    except Exception:
        conn.rollback()
        raise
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

def record_and_check_rate_limit(action: str, email: str, ip_address: str, email_limit: int, ip_limit: int):
    """
    Persistent, concurrency-safe rolling one-hour limit for an action
    ("signup", "reset" or "videos"), counted separately per email address and per IP.
    Records the request when it is allowed.
    Returns (allowed: bool, retry_after_minutes: int, message: str).
    """
    email_hash = hash_identifier(f"{action}:{email}")
    ip_hash = hash_identifier(f"{action}:{ip_address}")
    checks = (("email", email_hash, email_limit, "this email address"),
              ("ip", ip_hash, ip_limit, "your network"))

    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # Serialize concurrent requests for the same email or IP
            for kind, digest, _, _ in checks:
                cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s));", (f"rl_{kind}_{digest[:30]}",))

            # Keep the table small: nothing older than a day is ever needed
            cur.execute("DELETE FROM auth_rate_limits WHERE requested_at < NOW() - INTERVAL '24 hours';")

            now_utc = datetime.now(timezone.utc)
            for kind, digest, limit, label in checks:
                cur.execute(
                    """
                    SELECT COUNT(*) AS count, MIN(requested_at) AS oldest
                    FROM auth_rate_limits
                    WHERE identifier_type = %s AND identifier_hash = %s
                      AND requested_at >= NOW() - INTERVAL '1 hour';
                    """,
                    (kind, digest)
                )
                row = cur.fetchone()
                if row["count"] >= limit:
                    remaining = 3600 - (now_utc - row["oldest"]).total_seconds()
                    retry_after = max(1, math.ceil(remaining / 60))
                    conn.rollback()
                    return False, retry_after, f"Too many requests from {label}. Try again in {retry_after} minute(s)."

            cur.execute(
                """
                INSERT INTO auth_rate_limits (identifier_type, identifier_hash)
                VALUES ('email', %s), ('ip', %s);
                """,
                (email_hash, ip_hash)
            )
        conn.commit()
        return True, 0, "OK"
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

# --- One-time email codes ---

def issue_email_code(purpose: str, email: str, payload: dict = None, resend: bool = False):
    """
    Create or replace the code for (purpose, email) and return it in plain text
    so it can be emailed; only its hash is stored.

    ``payload`` holds a pending sign-up's details. A resend keeps the stored
    payload and needs a pending request to exist.
    Returns (code, payload, wait_seconds). ``code`` is None when the previous
    code was sent less than EMAIL_CODE_RESEND_SECONDS ago (``wait_seconds`` > 0)
    or when a resend finds nothing pending (``wait_seconds`` == 0).
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM email_codes WHERE expires_at < NOW() - INTERVAL '1 day';")
            cur.execute(
                "SELECT payload, sent_at FROM email_codes WHERE purpose = %s AND email = %s FOR UPDATE;",
                (purpose, email)
            )
            existing = cur.fetchone()
            if resend and existing is None:
                conn.commit()
                return None, None, 0
            if existing:
                waited = (datetime.now(timezone.utc) - existing["sent_at"]).total_seconds()
                if waited < EMAIL_CODE_RESEND_SECONDS:
                    conn.commit()
                    return None, existing["payload"], math.ceil(EMAIL_CODE_RESEND_SECONDS - waited)

            code = f"{secrets.randbelow(10 ** 6):06d}"
            cur.execute(
                """
                INSERT INTO email_codes (purpose, email, code_hash, payload, expires_at)
                VALUES (%s, %s, %s, %s, NOW() + %s)
                ON CONFLICT (purpose, email) DO UPDATE
                SET code_hash = EXCLUDED.code_hash,
                    payload = COALESCE(EXCLUDED.payload, email_codes.payload),
                    attempts = 0,
                    sent_at = NOW(),
                    expires_at = EXCLUDED.expires_at
                RETURNING payload;
                """,
                (purpose, email, generate_password_hash(code), Json(payload) if payload else None, EMAIL_CODE_TTL)
            )
            stored_payload = cur.fetchone()["payload"]
        conn.commit()
        return code, stored_payload, 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def discard_email_code(purpose: str, email: str):
    """Forget a code that could not be delivered, so the student can retry at once."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM email_codes WHERE purpose = %s AND email = %s;", (purpose, email))
        conn.commit()
    finally:
        conn.close()

def _take_email_code(cur, purpose, email, code):
    """
    Check a submitted code inside the caller's transaction, locking its row.
    Returns (row, problem). On success the row is deleted, so a code works once.
    A wrong guess is counted; the caller must commit for the count to stick.
    """
    cur.execute(
        """
        SELECT id, code_hash, payload, attempts, expires_at
        FROM email_codes WHERE purpose = %s AND email = %s FOR UPDATE;
        """,
        (purpose, email)
    )
    row = cur.fetchone()
    if row is None or row["expires_at"] <= datetime.now(timezone.utc):
        return None, CODE_PROBLEM_EXPIRED
    if row["attempts"] >= EMAIL_CODE_MAX_ATTEMPTS:
        return None, CODE_PROBLEM_LOCKED
    if not check_password_hash(row["code_hash"], code):
        cur.execute("UPDATE email_codes SET attempts = attempts + 1 WHERE id = %s;", (row["id"],))
        left = EMAIL_CODE_MAX_ATTEMPTS - row["attempts"] - 1
        if left == 0:
            return None, CODE_PROBLEM_LOCKED
        return None, f"Incorrect code. {left} attempt{'s' if left > 1 else ''} left."
    cur.execute("DELETE FROM email_codes WHERE id = %s;", (row["id"],))
    return row, None

def complete_signup(email: str, code: str):
    """
    Verify a sign-up code and create the account in one transaction.
    Returns (student, problem, conflict): ``conflict`` is True when the email
    was registered by someone else while the code was pending.
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            pending, problem = _take_email_code(cur, "signup", email, code)
            if problem:
                conn.commit()  # keep the attempt count
                return None, problem, False

            cur.execute("SELECT 1 FROM students WHERE email = %s;", (email,))
            if cur.fetchone():
                conn.commit()  # the pending sign-up is void either way
                return None, "An account with this email address already exists. Please sign in.", True

            details = pending["payload"]
            cur.execute(
                """
                INSERT INTO students (full_name, email, password_hash, academic_program)
                VALUES (%s, %s, %s, %s)
                RETURNING id, full_name, email, academic_program, role, created_at;
                """,
                (details["full_name"], email, details["password_hash"], details["academic_program"])
            )
            student = cur.fetchone()
        conn.commit()
        return student, None, False
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def start_password_reset(email: str, code: str, token_hash: str, expires_at: datetime):
    """
    Exchange a correct reset code for a single-use reset token (stored hashed).
    Returns ``problem``: None on success, otherwise a message for the student.
    """
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _, problem = _take_email_code(cur, "reset", email, code)
            if problem:
                conn.commit()  # keep the attempt count
                return problem

            cur.execute("SELECT id FROM students WHERE email = %s;", (email,))
            student = cur.fetchone()
            if student is None:  # account deleted while the code was pending
                conn.commit()
                return CODE_PROBLEM_EXPIRED

            cur.execute(
                "INSERT INTO password_reset_tokens (student_id, token_hash, expires_at) VALUES (%s, %s, %s);",
                (student["id"], token_hash, expires_at)
            )
        conn.commit()
        return None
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
    conn = get_db_connection(autocommit=True)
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



