"""
Centralised input validation for the StudyWise API.

Every validator returns a tuple ``(clean_value, error_message)``:
  - on success ``error_message`` is ``None`` and ``clean_value`` is the
    normalised value that should be stored / used;
  - on failure ``clean_value`` is ``None`` and ``error_message`` is a
    user-facing string suitable for a 400 response.

The same rules are mirrored on the frontend in ``frontend/src/validation.js``;
keep both files in sync when changing a rule.
"""

import ipaddress
import math
import re
import unicodedata
from datetime import date, timedelta

# ---------------------------------------------------------------------------
# Limits (kept in line with the database column sizes in db.py)
# ---------------------------------------------------------------------------
NAME_MIN, NAME_MAX = 2, 100
EMAIL_MAX = 254            # RFC 5321 path limit
EMAIL_LOCAL_MAX = 64
PASSWORD_MIN, PASSWORD_MAX = 8, 128   # upper cap stops hashing-cost DoS
PROGRAM_MIN, PROGRAM_MAX = 2, 100
COURSE_NAME_MIN, COURSE_NAME_MAX = 2, 150
COURSE_CODE_MIN, COURSE_CODE_MAX = 2, 20
TOPIC_NAME_MIN, TOPIC_NAME_MAX = 2, 200
QUERY_PARAM_MAX = 150
EXAM_DATE_MAX_AHEAD = timedelta(days=730)  # two years: rejects typos like 2207
STUDY_HOURS_DAY_MAX = 16  # leaves at least 8 hours a day for everything else
PG_INT_MAX = 2_147_483_647  # PostgreSQL SERIAL / INTEGER upper bound

# Confidence and importance share one three-level scale
ALLOWED_ROLES = ("student", "admin")
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
ALLOWED_LEVELS = ("Low", "Medium", "High")
ALLOWED_READINESS = (
    "Not Yet Assessed",
    "Needs Practice",
    "Improving",
    "Currently Performing Well",
    "Needs Revision",
)
DEFAULT_READINESS = "Not Yet Assessed"

PASSWORD_SPECIALS = "!@#$%^&*()_+-=[]{};':\",.<>/?\\|`~"

# ---------------------------------------------------------------------------
# Patterns
# ---------------------------------------------------------------------------
# Practical email pattern: ASCII local part without leading/trailing/double
# dots, dotted domain labels that do not start/end with '-', and a 2+ letter TLD.
EMAIL_REGEX = re.compile(
    r"^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+\-]+(?<!\.)"
    r"@(?:[A-Za-z0-9](?:[A-Za-z0-9\-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$"
)
# Unicode letters plus space, apostrophe, hyphen and period (e.g. "Ayesha O'Neil-Khan Jr.")
NAME_REGEX = re.compile(r"^[^\W\d_]+(?:[ '\-.][^\W\d_]*)*\.?$", re.UNICODE)
# Course codes such as CS201, CS-201, MATH 101, SE3002A
COURSE_CODE_REGEX = re.compile(r"^[A-Z0-9]+(?:[ \-][A-Z0-9]+)*$")
# Session tokens are secrets.token_hex(32) -> 64 hex chars
SESSION_TOKEN_REGEX = re.compile(r"^[0-9a-f]{64}$")
# Reset tokens are secrets.token_urlsafe(32) -> 43 URL-safe base64 chars
RESET_TOKEN_REGEX = re.compile(r"^[A-Za-z0-9_\-]{32,128}$")
ISO_DATE_REGEX = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# ASCII digits only: Python's \d would also accept digits from other scripts
EMAIL_CODE_REGEX = re.compile(r"^[0-9]{6}$")
# YouTube video IDs are 11 characters of URL-safe base64
VIDEO_ID_REGEX = re.compile(r"^[A-Za-z0-9_-]{11}$")
# Characters never allowed in free-text fields (HTML/script injection markers)
FORBIDDEN_TEXT_CHARS = re.compile(r"[<>{}\\`$]")


# ---------------------------------------------------------------------------
# Generic helpers
# ---------------------------------------------------------------------------
def _has_control_chars(value: str) -> bool:
    """True if the string contains control / format / invisible characters."""
    return any(unicodedata.category(ch)[0] == "C" for ch in value)


def normalize_text(value) -> str:
    """NFC-normalise, trim and collapse internal whitespace runs to one space."""
    value = unicodedata.normalize("NFC", value)
    return re.sub(r"\s+", " ", value).strip()


def require_string(data: dict, key: str, label: str, required: bool = True):
    """
    Fetch ``data[key]`` and ensure it is a string. Rejects lists, objects,
    numbers, booleans etc. instead of silently str()-ing them.
    Returns (raw_string_or_None, error).
    """
    value = data.get(key)
    if value is None:
        return ("" if required else None), None
    if not isinstance(value, str):
        return None, f"{label} must be text."
    return value, None


def _free_text(value, label, min_len, max_len, require_letter=False):
    """Shared rules for names of courses / topics / programs."""
    if value is None:
        value = ""
    value = normalize_text(value)
    if not value:
        return None, f"{label} is required."
    if _has_control_chars(value):
        return None, f"{label} contains invalid characters."
    if FORBIDDEN_TEXT_CHARS.search(value):
        return None, f"{label} must not contain < > {{ }} \\ ` or $ characters."
    if len(value) < min_len or len(value) > max_len:
        return None, f"{label} must be between {min_len} and {max_len} characters."
    if require_letter and not re.search(r"[^\W\d_]", value, re.UNICODE):
        return None, f"{label} must contain at least one letter."
    if not re.search(r"\w", value, re.UNICODE):
        return None, f"{label} must contain letters or numbers."
    return value, None


# ---------------------------------------------------------------------------
# Field validators
# ---------------------------------------------------------------------------
def validate_full_name(value):
    if value is None or not normalize_text(value):
        return None, "Full name is required."
    value = normalize_text(value)
    if _has_control_chars(value):
        return None, "Full name contains invalid characters."
    if len(value) < NAME_MIN or len(value) > NAME_MAX:
        return None, f"Full name must be between {NAME_MIN} and {NAME_MAX} characters."
    if not NAME_REGEX.match(value):
        return None, "Full name may only contain letters, spaces, apostrophes, hyphens and periods."
    letters = sum(1 for ch in value if ch.isalpha())
    if letters < 2:
        return None, "Full name must contain at least 2 letters."
    return value, None


def validate_email(value):
    if value is None or not value.strip():
        return None, "Email address is required."
    value = value.strip().lower()
    if len(value) > EMAIL_MAX:
        return None, f"Email address must not exceed {EMAIL_MAX} characters."
    if not EMAIL_REGEX.match(value):
        return None, "Please provide a valid email address (e.g., student@university.edu)."
    if len(value.split("@", 1)[0]) > EMAIL_LOCAL_MAX:
        return None, "Please provide a valid email address (e.g., student@university.edu)."
    return value, None


def password_issues(password: str, email: str = "", full_name: str = ""):
    """Return a list of unmet password rules (empty list = strong enough)."""
    issues = []
    if len(password) < PASSWORD_MIN:
        issues.append(f"at least {PASSWORD_MIN} characters")
    if len(password) > PASSWORD_MAX:
        issues.append(f"no more than {PASSWORD_MAX} characters")
    if not re.search(r"[a-z]", password):
        issues.append("one lowercase letter")
    if not re.search(r"[A-Z]", password):
        issues.append("one uppercase letter")
    if not re.search(r"\d", password):
        issues.append("one number")
    if not any(ch in PASSWORD_SPECIALS for ch in password):
        issues.append("one special character (e.g. ! @ # $ %)")
    if re.search(r"\s", password):
        issues.append("no spaces")
    if _has_control_chars(password):
        issues.append("no invisible / control characters")
    if re.search(r"(.)\1\1\1", password):
        issues.append("no character repeated 4+ times in a row")

    lowered = password.lower()
    local_part = (email or "").split("@", 1)[0].lower()
    if len(local_part) >= 3 and local_part in lowered:
        issues.append("must not contain your email name")
    for part in re.split(r"[\s'\-.]+", (full_name or "").lower()):
        if len(part) >= 3 and part in lowered:
            issues.append("must not contain your name")
            break
    return issues


def validate_new_password(password, confirm_password, email="", full_name="", label="Password"):
    """Validate a password being set (registration / reset)."""
    if not password:
        return None, f"{label} is required."
    issues = password_issues(password, email, full_name)
    if issues:
        return None, f"{label} must contain " + ", ".join(issues) + "."
    if confirm_password is None or password != confirm_password:
        return None, "Password and confirmation password do not match."
    return password, None


def validate_login_password(password):
    """Login only checks presence and an upper bound (never reveal the policy)."""
    if not password:
        return None, "Both email and password are required."
    if len(password) > PASSWORD_MAX:
        return None, "Invalid email or password."
    return password, None


def validate_academic_program(value):
    return _free_text(value, "Academic program", PROGRAM_MIN, PROGRAM_MAX, require_letter=True)


def validate_course_name(value):
    return _free_text(value, "Course Name", COURSE_NAME_MIN, COURSE_NAME_MAX)


def validate_course_code(value):
    """Optional. Normalised to upper-case, e.g. ' cs-201 ' -> 'CS-201'."""
    if value is None:
        return None, None
    value = normalize_text(value).upper()
    if not value:
        return None, None
    if len(value) < COURSE_CODE_MIN or len(value) > COURSE_CODE_MAX:
        return None, f"Course Code must be between {COURSE_CODE_MIN} and {COURSE_CODE_MAX} characters."
    if not COURSE_CODE_REGEX.match(value):
        return None, "Course Code may only contain letters, numbers, single spaces or hyphens (e.g., CS201 or CS-201)."
    if not re.search(r"[A-Z]", value) or not re.search(r"\d", value):
        return None, "Course Code must contain both letters and numbers (e.g., CS201)."
    return value, None


def validate_topic_name(value):
    return _free_text(value, "Topic Name", TOPIC_NAME_MIN, TOPIC_NAME_MAX)


def _optional_level(value, label):
    """Optional Low / Medium / High; empty or null means 'not provided'."""
    if value is None or (isinstance(value, str) and not value.strip()):
        return None, None
    if not isinstance(value, str) or value.strip() not in ALLOWED_LEVELS:
        return None, f"{label} must be Low, Medium or High."
    return value.strip(), None


def validate_confidence(value):
    return _optional_level(value, "Confidence")


def validate_importance(value):
    return _optional_level(value, "Importance")


def validate_exam_date(value, current=None):
    """
    Optional ISO date (YYYY-MM-DD). A new date must be today or later and at
    most two years ahead. ``current`` is the stored date: re-saving a course
    whose exam has already passed must not fail just because time moved on.
    """
    if value is None or (isinstance(value, str) and not value.strip()):
        return None, None
    if not isinstance(value, str) or not ISO_DATE_REGEX.fullmatch(value.strip()):
        return None, "Exam date must be in YYYY-MM-DD format."
    try:
        parsed = date.fromisoformat(value.strip())
    except ValueError:
        return None, "Exam date is not a real calendar date."
    if parsed == current:
        return parsed, None
    today = date.today()
    if parsed < today:
        return None, "Exam date cannot be in the past."
    if parsed > today + EXAM_DATE_MAX_AHEAD:
        return None, "Exam date must be within the next two years."
    return parsed, None


def validate_readiness(value):
    if value is None or (isinstance(value, str) and not value.strip()):
        return DEFAULT_READINESS, None
    if not isinstance(value, str) or value.strip() not in ALLOWED_READINESS:
        return None, "Invalid readiness status."
    return value.strip(), None


def validate_reset_token(value):
    if value is None or not str(value).strip():
        return None, "Password reset token is required."
    value = str(value).strip()
    if not RESET_TOKEN_REGEX.match(value):
        return None, "This password reset session is invalid or has expired."
    return value, None


def validate_email_code(value):
    """The 6-digit code sent by email. Spaces are ignored so "123 456" also works."""
    if not isinstance(value, str) or not value.strip():
        return None, "Enter the 6-digit code from the email."
    value = re.sub(r"\s+", "", value)
    if not EMAIL_CODE_REGEX.fullmatch(value):
        return None, "The code must be exactly 6 digits."
    return value, None


def validate_study_hours(value):
    """Seven numbers, Monday first: 0 to 16 hours a day in half-hour steps."""
    if not isinstance(value, list) or len(value) != len(WEEKDAYS):
        return None, "Study hours must list all seven days, Monday to Sunday."
    week = []
    for day, hours in zip(WEEKDAYS, value):
        # bool is a subclass of int, so reject it explicitly
        if isinstance(hours, bool) or not isinstance(hours, (int, float)) or not math.isfinite(hours):
            return None, f"{day}: hours must be a number."
        if not 0 <= hours <= STUDY_HOURS_DAY_MAX:
            return None, f"{day}: hours must be between 0 and {STUDY_HOURS_DAY_MAX}."
        if hours * 2 != int(hours * 2):
            return None, f"{day}: use whole or half hours, such as 1.5."
        week.append(float(hours))
    return week, None


def validate_video_id(value):
    if not isinstance(value, str) or not VIDEO_ID_REGEX.fullmatch(value):
        return None, "That is not a valid YouTube video."
    return value, None


def validate_role(value):
    if value not in ALLOWED_ROLES:
        return None, f"Role must be one of: {', '.join(ALLOWED_ROLES)}."
    return value, None


def is_valid_session_token(value) -> bool:
    return isinstance(value, str) and bool(SESSION_TOKEN_REGEX.match(value))


def is_valid_db_id(value) -> bool:
    return isinstance(value, int) and 0 < value <= PG_INT_MAX


def clean_query_param(value):
    """Trim and cap a free-text query parameter used for catalog lookups."""
    if not value:
        return ""
    value = normalize_text(value)
    if _has_control_chars(value):
        return ""
    return value[:QUERY_PARAM_MAX]


def clean_ip(value):
    """Return a normalised IP string, or None if the value is not an IP."""
    try:
        return str(ipaddress.ip_address((value or "").strip()))
    except ValueError:
        return None
