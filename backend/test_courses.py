import sys
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app import app
from db import get_db_connection

def run_course_tests():
    print("=" * 65)
    print("RUNNING STUDYWISE COURSES MODULE TEST SUITE")
    print("=" * 65)

    client = app.test_client()
    results = {}

    student_a_email = "student.a@university.edu"
    student_b_email = "student.b@university.edu"
    test_password = "SecurePassword123!"

    # Pre-test cleanup: ensure test accounts do not pre-exist
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) IN (%s, %s);", (student_a_email, student_b_email))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Pre-cleanup warning: {e}")

    # 1. Unauthenticated access check
    res = client.get("/api/courses")
    results["Unauthenticated GET Blocked"] = (res.status_code == 401)
    print(f"1. Unauthenticated GET /api/courses: status={res.status_code}")

    res = client.post("/api/courses", json={"courseName": "Data Structures"})
    results["Unauthenticated POST Blocked"] = (res.status_code == 401)
    print(f"2. Unauthenticated POST /api/courses: status={res.status_code}")

    # 2. Register & Login Student A
    client.post("/api/auth/register", json={
        "fullName": "Student A",
        "email": student_a_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": "BS Computer Science"
    })
    res_login_a = client.post("/api/auth/login", json={"email": student_a_email, "password": test_password})
    token_a = res_login_a.get_json()["token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 3. Validation: Missing Course Name
    res = client.post("/api/courses", json={"courseCode": "CS101"}, headers=headers_a)
    results["Validation: Missing Course Name"] = (res.status_code == 400 and "course name is required" in res.get_json().get("error", "").lower())
    print(f"3. Missing course name: status={res.status_code}, error={res.get_json().get('error')}")

    # 4. Add Course 1 & Course 2 for Student A
    res_c1 = client.post("/api/courses", json={
        "courseName": "Computer Networks",
        "courseCode": "CS302"
    }, headers=headers_a)
    course_1_id = res_c1.get_json().get("course", {}).get("id") if res_c1.status_code == 201 else None
    results["Add Course 1"] = (res_c1.status_code == 201 and course_1_id is not None)
    print(f"4. Add Course 1: status={res_c1.status_code}, id={course_1_id}")

    res_c2 = client.post("/api/courses", json={
        "courseName": "Operating Systems",
        "courseCode": "CS304"
    }, headers=headers_a)
    course_2_id = res_c2.get_json().get("course", {}).get("id") if res_c2.status_code == 201 else None
    results["Add Course 2"] = (res_c2.status_code == 201 and course_2_id is not None)
    print(f"5. Add Course 2: status={res_c2.status_code}, id={course_2_id}")

    # 5. List Student A's courses
    res = client.get("/api/courses", headers=headers_a)
    courses_a = res.get_json().get("courses", [])
    results["List Student Courses"] = (res.status_code == 200 and len(courses_a) == 2)
    print(f"6. List Student A courses: status={res.status_code}, count={len(courses_a)}")

    # 6. Edit Course 1
    res_edit = client.put(f"/api/courses/{course_1_id}", json={
        "courseName": "Advanced Computer Networks",
        "courseCode": "CS402"
    }, headers=headers_a)
    updated_name = res_edit.get_json().get("course", {}).get("courseName") if res_edit.status_code == 200 else None
    results["Edit Course"] = (res_edit.status_code == 200 and updated_name == "Advanced Computer Networks")
    print(f"7. Edit Course: status={res_edit.status_code}, new_name={updated_name}")

    # 7. Multi-tenant Isolation Test: Register & Login Student B
    client.post("/api/auth/register", json={
        "fullName": "Student B",
        "email": student_b_email,
        "password": test_password,
        "confirmPassword": test_password,
        "academicProgram": "BS Software Engineering"
    })
    res_login_b = client.post("/api/auth/login", json={"email": student_b_email, "password": test_password})
    token_b = res_login_b.get_json()["token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Student B should see 0 courses
    res_b_list = client.get("/api/courses", headers=headers_b)
    courses_b = res_b_list.get_json().get("courses", [])
    results["Data Isolation: Student B Sees 0 Courses"] = (res_b_list.status_code == 200 and len(courses_b) == 0)
    print(f"8. Isolation Check (Student B list): count={len(courses_b)}")

    # Student B attempts to edit Student A's course
    res_b_hack_edit = client.put(f"/api/courses/{course_1_id}", json={
        "courseName": "Hacked Course Name"
    }, headers=headers_b)
    results["Data Isolation: Student B Cannot Edit Student A Course"] = (res_b_hack_edit.status_code == 404)
    print(f"9. Isolation Check (Student B edit Student A course): status={res_b_hack_edit.status_code}")

    # Student B attempts to delete Student A's course
    res_b_hack_del = client.delete(f"/api/courses/{course_1_id}", headers=headers_b)
    results["Data Isolation: Student B Cannot Delete Student A Course"] = (res_b_hack_del.status_code == 404)
    print(f"10. Isolation Check (Student B delete Student A course): status={res_b_hack_del.status_code}")

    # 8. Student A deletes Course 1
    res_del = client.delete(f"/api/courses/{course_1_id}", headers=headers_a)
    results["Delete Course"] = (res_del.status_code == 200)
    print(f"11. Delete Course 1: status={res_del.status_code}")

    # Verify Course 1 is gone from Student A's list
    res_after_del = client.get("/api/courses", headers=headers_a)
    remaining_courses = res_after_del.get_json().get("courses", [])
    results["Course Removed After Deletion"] = (len(remaining_courses) == 1 and remaining_courses[0]["id"] == course_2_id)
    print(f"12. Remaining courses count for Student A: {len(remaining_courses)}")

    # 9. Persistence Check (Simulate new client & app restart)
    fresh_client = app.test_client()
    res_fresh_login = fresh_client.post("/api/auth/login", json={"email": student_a_email, "password": test_password})
    fresh_token_a = res_fresh_login.get_json()["token"]
    res_fresh_list = fresh_client.get("/api/courses", headers={"Authorization": f"Bearer {fresh_token_a}"})
    fresh_courses = res_fresh_list.get_json().get("courses", [])
    results["Persistence Across Restart"] = (res_fresh_list.status_code == 200 and len(fresh_courses) == 1 and fresh_courses[0]["courseName"] == "Operating Systems")
    print(f"13. Persistence check after restart: count={len(fresh_courses)}, course={fresh_courses[0]['courseName'] if fresh_courses else 'None'}")

    # Post-test cleanup
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM students WHERE LOWER(email) IN (%s, %s);", (student_a_email, student_b_email))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Post-cleanup warning: {e}")

    print("\n" + "=" * 65)
    print("COURSES MODULE TEST RESULTS")
    print("=" * 65)
    all_passed = True
    for test_name, passed in results.items():
        status = "PASS" if passed else "FAIL"
        if not passed:
            all_passed = False
        print(f"[{status}] {test_name}")

    print("=" * 65)
    print(f"Overall Result: {'ALL TESTS PASSED' if all_passed else 'SOME TESTS FAILED'}")
    print("=" * 65)

    return all_passed

if __name__ == "__main__":
    success = run_course_tests()
    sys.exit(0 if success else 1)

