"""
Explainable study prioritization (SRS FR-35, FR-37 to FR-43).

Every topic gets a score from 0 to 100: the weighted average of the factors
known for it, each first scaled to 0..1 (1 = study this sooner). Factors that
are unknown, such as a missing exam date or a topic not yet assessed, are left
out and the remaining weights are rescaled, so every topic still gets a
priority from what is known (FR-38, FR-39).

The score maps to High / Medium / Low through fixed thresholds. There is no
machine learning: every priority can be recalculated by hand from the
configuration below. Priorities are computed on each request, so they always
reflect the latest exam dates and assessments (FR-41).
"""

from datetime import date

# ---------------------------------------------------------------------------
# Configuration (FR-42): change the rules here; nothing else needs editing.
# ---------------------------------------------------------------------------

# Share of the score each factor carries when it is known (sums to 1)
WEIGHTS = {
    "urgency": 0.40,     # how soon the course exam is
    "importance": 0.25,  # importance the student gave the topic
    "readiness": 0.20,   # self-assessed readiness state
    "confidence": 0.15,  # self-assessed confidence
}

# Minimum score for each level; anything lower is Low
THRESHOLDS = {"High": 65, "Medium": 40}

# An exam this many days away or more adds no urgency; urgency rises
# linearly to 1.0 on the exam day
URGENCY_HORIZON_DAYS = 60

# How strongly each answer pulls a topic up the list (0..1)
IMPORTANCE_VALUE = {"High": 1.0, "Medium": 0.6, "Low": 0.2}
CONFIDENCE_VALUE = {"Low": 1.0, "Medium": 0.5, "High": 0.0}
READINESS_VALUE = {
    "Needs Practice": 1.0,
    "Needs Revision": 0.9,
    "Improving": 0.5,
    "Currently Performing Well": 0.0,
    # "Not Yet Assessed" is deliberately absent: performance is unknown and
    # an unassessed topic is never treated as weak (FR-35)
}

READINESS_REASON = {
    "Needs Practice": "Marked Needs Practice",
    "Needs Revision": "Marked Needs Revision",
    "Improving": "Still improving",
    "Currently Performing Well": "Performing well",
}

MAX_REASONS = 3  # FR-40: one to three reasons per topic


# ---------------------------------------------------------------------------
# Factors: each returns (value 0..1, reason) or None when unknown
# ---------------------------------------------------------------------------

def _urgency(exam_date, today):
    # A passed exam date means no upcoming exam is known
    if exam_date is None or exam_date < today:
        return None
    days = (exam_date - today).days
    if days == 0:
        reason = "Exam today"
    elif days == 1:
        reason = "Exam tomorrow"
    else:
        reason = f"Exam in {days} days"
    return max(0.0, 1 - days / URGENCY_HORIZON_DAYS), reason


def _importance(level):
    if level not in IMPORTANCE_VALUE:
        return None
    return IMPORTANCE_VALUE[level], f"{level} importance"


def _readiness(status):
    if status not in READINESS_VALUE:
        return None
    return READINESS_VALUE[status], READINESS_REASON[status]


def _confidence(level):
    if level not in CONFIDENCE_VALUE:
        return None
    return CONFIDENCE_VALUE[level], f"{level} confidence"


def level_for(score):
    for level in ("High", "Medium"):
        if score >= THRESHOLDS[level]:
            return level
    return "Low"


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def prioritize_topic(topic, exam_date, today):
    """
    Priority for one topic.

    ``topic`` has ``importance``, ``readiness_status`` and ``confidence``;
    ``exam_date`` is the course's exam date or None.
    Returns ``{"level", "score", "reasons"}``.
    """
    factors = {
        "urgency": _urgency(exam_date, today),
        "importance": _importance(topic["importance"]),
        "readiness": _readiness(topic["readiness_status"]),
        "confidence": _confidence(topic["confidence"]),
    }
    known = {name: f for name, f in factors.items() if f is not None}

    total_weight = sum(WEIGHTS[name] for name in known)
    weighted = sum(WEIGHTS[name] * value for name, (value, _) in known.items())
    score = round(100 * weighted / total_weight) if total_weight else 0
    level = level_for(score)

    # Reasons name the factors that did most to put the topic at its level:
    # the strongest pulls for High and Medium, the weakest for Low.
    def influence(name):
        value = known[name][0]
        return WEIGHTS[name] * (1 - value if level == "Low" else value)

    notes = []
    if exam_date is None:
        notes.append("No exam date entered")
    elif exam_date < today:
        notes.append("Exam date has passed")
    if factors["readiness"] is None:
        notes.append("Assessment recommended")

    ranked = sorted((name for name in known if influence(name) > 0), key=influence, reverse=True)
    reasons = [known[name][1] for name in ranked][:max(MAX_REASONS - len(notes), 0)]
    return {"level": level, "score": score, "reasons": reasons + notes}


def rank_topics(courses, today=None):
    """
    Every topic across ``courses`` (as returned by db.get_courses_with_topics)
    with its priority, highest score first (FR-43). Ties go to the sooner
    exam, then to the topic name.
    """
    today = today or date.today()
    ranked = []
    for course in courses:
        for topic in course["topics"]:
            ranked.append({
                "course": course,
                "topic": topic,
                "priority": prioritize_topic(topic, course["exam_date"], today),
            })

    def sort_key(item):
        exam = item["course"]["exam_date"]
        days_to_exam = (exam - today).days if exam and exam >= today else float("inf")
        return (-item["priority"]["score"], days_to_exam, item["topic"]["topic_name"].lower())

    return sorted(ranked, key=sort_key)
