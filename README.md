# StudyWise - Academic Productivity Platform

University Final Year Project (FYP) prototype built with React (Vite), Python Flask, and Neon PostgreSQL.

## Tech Stack
- **Frontend**: React.js with Vite
- **Backend**: Python Flask with Werkzeug secure password hashing
- **Database**: Neon PostgreSQL

---

## Phase 2 Completed Features
- **Student Registration**: Full name, email format validation, secure scrypt password hashing, academic program selection (or custom program input), password confirmation, duplicate email detection.
- **Student Authentication**: Secure login, cryptographically random token generation via `secrets`, protected `/api/auth/me` endpoint.
- **Student Home View**: Authenticated welcome screen displaying student profile, academic program badge, and session logout.
- **Security & Data Integrity**: Parameterized SQL queries, safe non-destructive schema migrations (`CREATE TABLE IF NOT EXISTS`), CORS restriction to Vite frontend development origin, no exposure of secrets or password hashes.

---

## Phase 3 Completed Features: Courses, Topics & Academic Dashboard
- **Degree Program Selection**: Curated list of common university programs (BS Computer Science, BS Software Engineering, BS Artificial Intelligence, BS Information Technology, BBA, Accounting & Finance, Psychology, Economics, Mathematics, etc.) plus custom "Other / Enter Manually" entry.
- **Program-Based Course Suggestions**: Interactive suggestion pills mapped to the student's degree program with one-click course addition, alongside custom course name and code entry. Duplicate course names are prevented per student.
- **Course-Based Topic Suggestions**: Curated topics tailored to the chosen course (e.g. Memory Management, Deadlocks for OS; Normalization, ACID Properties for DBMS) with custom topic addition. Duplicate topic names within the same course are prevented.
- **Topic Assessment & Readiness Tracking**: Confidence ratings (`Low`, `Medium`, `High`, or unassessed `None`) and readiness statuses (`Not Yet Assessed`, `Needs Practice`, `Improving`, `Currently Performing Well`, `Needs Revision`).
- **Academic Dashboard & Summary Metrics**: Real-time stats showing Total Courses, Total Topics, Topics Needing Attention, and Confident Topics, with topic breakdown cards and modal CRUD management.
- **Multi-Tenant Security & Isolation**: Strict ownership validation on all course and topic endpoints ensuring students can only access, edit, or delete their own data. Cascading deletion removes child topics when a course is deleted.

---

## Study Prioritization
Every topic gets a score from 0 to 100 and a High, Medium or Low priority, with one to three reasons such as "Exam in 5 days" or "Marked Needs Revision". The rules live in `backend/priority.py`, and the weights and thresholds sit in one configuration block at the top of that file.

| Factor | Weight | Value (1 = study sooner) |
|---|---|---|
| Exam urgency | 0.40 | 1.0 on exam day, falling to 0 at 60 days away |
| Importance | 0.25 | High 1.0, Medium 0.6, Low 0.2 |
| Readiness | 0.20 | Needs Practice 1.0, Needs Revision 0.9, Improving 0.5, Performing Well 0 |
| Confidence | 0.15 | Low 1.0, Medium 0.5, High 0 |

- **Score** = weighted average of the known factors x 100. **High** is 65 or more, **Medium** is 40 to 64, **Low** is below 40.
- **Unknown factors are left out**, and the remaining weights are rescaled. A topic without an exam date, or not yet assessed, is still ranked; it is labelled "No exam date entered" or "Assessment recommended", and an unassessed topic is never counted as weak.
- **Priorities are recalculated on every request**, so they always reflect the latest exam dates and assessments. No machine learning is involved: every score can be checked by hand.

---

## Accounts, Profile and Progress
- **Email verification**: Sign-up and password reset both email a 6-digit code. Codes expire after 10 minutes, work once, allow 5 wrong attempts and are stored only as scrypt hashes. An account is created only after its code is confirmed.
- **Profile**: Students view their details and change their name and degree program. The email address is the sign-in identity, so it cannot be changed.
- **Study hours**: Hours available on each weekday, Monday to Sunday, from 0 to 16 in half-hour steps, with the weekly total.
- **Readiness history**: Every change to a topic's confidence or readiness is recorded with its date and shown from the topic's history button.
- **Dashboard**: Upcoming exams with countdowns and the top five priorities, next to readiness and topics needing attention.
- **Admin role**: Accounts are students by default. Only admins see System status (account totals and connectivity checks); the API refuses these requests from students with 403.

---

## Database Schema (Neon PostgreSQL)
- **`students`**: User credentials with Werkzeug scrypt password hashing and a `student` or `admin` role.
- **`student_sessions`**: Active session tokens with expiration and cascade deletion.
- **`courses`**: Courses per student, with an optional exam date (`ON DELETE CASCADE`).
- **`topics`**: Topics per course with importance and confidence (`Low`, `Medium`, `High`) and a readiness status (`ON DELETE CASCADE`).
- **`topic_history`**: Dated confidence and readiness records per topic (`ON DELETE CASCADE`).
- **`study_hours`**: Study hours per weekday per student.
- **`email_codes`**: Pending sign-up and reset codes, hashed, with attempt counts and expiry.
- **`password_reset_tokens`** and **`auth_rate_limits`**: Hashed single-use reset tokens and rate limits on emailed codes.

---

## Folder Structure
```
StudyWise/
├── backend/
│   ├── app.py             # Flask API: auth, courses, topics, dashboard, suggestions
│   ├── db.py              # PostgreSQL schema, connection pool and parameterized queries
│   ├── validators.py      # Server-side input validation for every endpoint
│   ├── priority.py        # Explainable topic prioritization and its configuration
│   ├── catalog.py         # Curated programs, courses and topics for suggestions
│   ├── email_service.py   # SMTP delivery for password reset emails
│   ├── requirements.txt   # Backend dependencies
│   └── .env.example       # Environment variable template (.env itself is git-ignored)
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # App shell, pages and forms
│   │   ├── ui.jsx         # Shared UI components (icons, readiness, notices)
│   │   ├── validation.js  # Client-side validation mirroring validators.py
│   │   ├── dates.js       # Calendar date helpers for exam dates
│   │   ├── readiness.js   # Readiness labels and counts
│   │   ├── App.css        # Component styles
│   │   └── index.css      # Theme tokens (light and dark)
│   └── package.json       # React and Vite dependencies
└── .gitignore
```

---

## How to Run the Application

### 1. Database Configuration
Ensure `backend/.env` contains your Neon PostgreSQL connection string:
```env
DATABASE_URL=postgresql://<user>:<password>@<neon-host>/<dbname>?sslmode=require
PORT=5000
```

### 2. Start the Backend Server
In a terminal, run:
```powershell
cd backend
python app.py
```
Backend runs at `http://127.0.0.1:5000`.

### 3. Start the Frontend Server
In a second terminal, run:
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Make an Account an Admin
New accounts are students. To give one the admin role, run this in `backend`:
```powershell
flask --app app set-role student@university.edu admin
```
Use `student` in place of `admin` to remove the role again.
