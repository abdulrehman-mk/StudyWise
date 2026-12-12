import sys
from pathlib import Path

backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app import app
from db import get_db_connection

def run_tests():
    print("=" * 70)
    print("RUNNING STUDYWISE TOPICS, SUGGESTIONS & DASHBOARD TEST SUITE")
    print("=" * 70)

    client = app.test_client()
    results = {}

    student_a_email = "student.topic.a@university.edu"
    student_b_email = "student.topic.b@university.edu"
    test_password = "SecurePassword123!"

    # Pre-test cleanup
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) IN (%s, %s);", (student_a_email, student_b_email))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Pre-cleanup warning: {e}")

    # 1. Program suggestions endpoint
    res = client.get("/api/suggestions/programs")
    programs = res.get_json().get("programs", [])
    results["Program Suggestions List"] = (
        res.status_code == 200 and
        "BS Computer Science" in programs and
        "BBA" in programs and
        "Psychology" in programs and
        "Mathematics" in programs
    )
    print(f"1. Program suggestions: status={res.status_code}, count={len(programs)}")

    # 2. Course suggestions for degree program
    res = client.get("/api/suggestions/courses?program=BS Computer Science")
    cs_courses = [c["name"] for c in res.get_json().get("suggestions", [])]
    results["Course Suggestions for BS CS"] = (
        res.status_code == 200 and
        "Data Structures & Algorithms" in cs_courses and
        "Database Systems" in cs_courses
    )
    print(f"2. Course suggestions for BS CS: status={res.status_code}, count={len(cs_courses)}")

    # 3. Topic suggestions for course
    res = client.get("/api/suggestions/topics?course=Database Systems")
    db_topics = res.get_json().get("suggestions", [])
    results["Topic Suggestions for Course"] = (
        res.status_code == 200 and
        any("Relational Algebra" in t or "Normalization" in t for t in db_topics)
    )
    print(f"3. Topic suggestions for Database Systems: status={res.status_code}, count={len(db_topics)}")

    # 4. Register & Login Student A
    client.post("/api/auth/register", json={
        "fullName": "Topic Student A",
        "email": student_a_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": "BS Computer Science"
    })
    res_login = client.post("/api/auth/login", json={"email": student_a_email, "password": test_password})
    token_a = res_login.get_json()["token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # Add a course for Student A
    res_c = client.post("/api/courses", json={
        "courseName": "Database Systems",
        "courseCode": "CS301"
    }, headers=headers_a)
    course_id = res_c.get_json().get("course", {}).get("id")
    print(f"4. Created course for Student A: id={course_id}")

    # 5. Course Duplicate Validation
    res_dup_course = client.post("/api/courses", json={
        "courseName": "Database Systems",
        "courseCode": "CS301-B"
    }, headers=headers_a)
    results["Duplicate Course Validation"] = (res_dup_course.status_code == 400 and "already have a course" in res_dup_course.get_json().get("error", "").lower())
    print(f"5. Duplicate course check: status={res_dup_course.status_code}, error={res_dup_course.get_json().get('error')}")

    # 6. Add Topic 1 with full assessment
    res_t1 = client.post(f"/api/courses/{course_id}/topics", json={
        "topicName": "Entity-Relationship (ER) Modeling",
        "confidence": "High",
        "readinessStatus": "Currently Performing Well"
    }, headers=headers_a)
    topic_1 = res_t1.get_json().get("topic", {})
    results["Add Topic with Assessment"] = (
        res_t1.status_code == 201 and
        topic_1.get("confidence") == "High" and
        topic_1.get("readinessStatus") == "Currently Performing Well"
    )
    print(f"6. Add Topic 1: status={res_t1.status_code}, id={topic_1.get('id')}")

    # 7. Add Topic 2 with missing confidence (should remain null, not marked Low)
    res_t2 = client.post(f"/api/courses/{course_id}/topics", json={
        "topicName": "Relational Normalization (1NF, 2NF, 3NF)",
        "confidence": None,
        "readinessStatus": "Not Yet Assessed"
    }, headers=headers_a)
    topic_2 = res_t2.get_json().get("topic", {})
    results["Add Topic with Null Confidence"] = (
        res_t2.status_code == 201 and
        topic_2.get("confidence") is None and
        topic_2.get("readinessStatus") == "Not Yet Assessed"
    )
    print(f"7. Add Topic 2: status={res_t2.status_code}, confidence={topic_2.get('confidence')}")

    # 8. Duplicate Topic Validation within same course
    res_dup_topic = client.post(f"/api/courses/{course_id}/topics", json={
        "topicName": "Entity-Relationship (ER) Modeling"
    }, headers=headers_a)
    results["Duplicate Topic Validation"] = (
        res_dup_topic.status_code == 400 and
        "already exists in this course" in res_dup_topic.get_json().get("error", "").lower()
    )
    print(f"8. Duplicate topic check: status={res_dup_topic.status_code}, error={res_dup_topic.get_json().get('error')}")

    # 9. Edit Topic 2 Assessment
    res_edit_t2 = client.put(f"/api/topics/{topic_2['id']}", json={
        "topicName": "Relational Normalization & BCNF",
        "confidence": "Medium",
        "readinessStatus": "Needs Practice"
    }, headers=headers_a)
    updated_t2 = res_edit_t2.get_json().get("topic", {})
    results["Edit Topic Assessment"] = (
        res_edit_t2.status_code == 200 and
        updated_t2.get("confidence") == "Medium" and
        updated_t2.get("readinessStatus") == "Needs Practice"
    )
    print(f"9. Edit Topic 2: status={res_edit_t2.status_code}, readiness={updated_t2.get('readinessStatus')}")

    # 10. Dashboard Summary Analytics
    res_dash = client.get("/api/dashboard/summary", headers=headers_a)
    dash_data = res_dash.get_json()
    results["Dashboard Summary"] = (
        res_dash.status_code == 200 and
        dash_data.get("totalCourses") == 1 and
        dash_data.get("totalTopics") == 2 and
        dash_data.get("degreeProgram") == "BS Computer Science"
    )
    print(f"10. Dashboard summary: status={res_dash.status_code}, courses={dash_data.get('totalCourses')}, topics={dash_data.get('totalTopics')}")

    # 11. Cross-Student Isolation Test (Student B)
    client.post("/api/auth/register", json={
        "fullName": "Topic Student B",
        "email": student_b_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": "BBA"
    })
    res_login_b = client.post("/api/auth/login", json={"email": student_b_email, "password": test_password})
    token_b = res_login_b.get_json()["token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Student B cannot list Student A's topics
    res_b_list = client.get(f"/api/courses/{course_id}/topics", headers=headers_b)
    results["Isolation: Student B Cannot List Student A Topics"] = (res_b_list.status_code == 404)

    # Student B cannot add a topic to Student A's course
    res_b_add = client.post(f"/api/courses/{course_id}/topics", json={"topicName": "Hacked Topic"}, headers=headers_b)
    results["Isolation: Student B Cannot Add Topic to Student A Course"] = (res_b_add.status_code == 404)

    # Student B cannot edit Student A's topic
    res_b_edit = client.put(f"/api/topics/{topic_1['id']}", json={"topicName": "Hacked Topic"}, headers=headers_b)
    results["Isolation: Student B Cannot Edit Student A Topic"] = (res_b_edit.status_code == 404)

    # Student B cannot delete Student A's topic
    res_b_del = client.delete(f"/api/topics/{topic_1['id']}", headers=headers_b)
    results["Isolation: Student B Cannot Delete Student A Topic"] = (res_b_del.status_code == 404)

    # 12. Student A deletes Topic 1
    res_del_t1 = client.delete(f"/api/topics/{topic_1['id']}", headers=headers_a)
    results["Delete Topic"] = (res_del_t1.status_code == 200)
    print(f"12. Delete Topic 1: status={res_del_t1.status_code}")

    # 13. Persistence Check after Restart
    fresh_client = app.test_client()
    res_fresh_login = fresh_client.post("/api/auth/login", json={"email": student_a_email, "password": test_password})
    fresh_token_a = res_fresh_login.get_json()["token"]
    res_fresh_courses = fresh_client.get("/api/courses", headers={"Authorization": f"Bearer {fresh_token_a}"})
    fresh_courses = res_fresh_courses.get_json().get("courses", [])
    has_topic_2 = any(
        any(t["id"] == topic_2["id"] for t in c.get("topics", []))
        for c in fresh_courses
    )
    results["Topic Persistence Across Restart"] = (res_fresh_courses.status_code == 200 and has_topic_2)
    print(f"13. Persistence check: status={res_fresh_courses.status_code}, topic_persisted={has_topic_2}")

    # Cleanup
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) IN (%s, %s);", (student_a_email, student_b_email))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Post-cleanup warning: {e}")

    print("\n" + "=" * 70)
    print("TOPICS & DASHBOARD TEST SUMMARY")
    print("=" * 70)
    all_passed = True
    for test_name, passed in results.items():
        status = "PASS" if passed else "FAIL"
        if not passed:
            all_passed = False
        print(f"[{status}] {test_name}")

    print("=" * 70)
    print(f"Overall Result: {'ALL TESTS PASSED' if all_passed else 'SOME TESTS FAILED'}")
    print("=" * 70)

    return all_passed

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)

