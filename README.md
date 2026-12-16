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

## Interface ("Coach" design)
Warm sand neutrals, a forest-green card for the thing that matters on each screen and coral for its main action. Light and dark themes, phone first.

- **Navigation**: pill tabs on desktop (Overview, Priorities, Study plan, Courses, Resources, Attention) and an account menu for Profile, System status and Sign out. On phones a bottom tab bar with a coral quick-actions button (add course, focus on the next session, quick check).
- **Overview**: today's sessions from the study plan with tick-off circles, a focus timer for each session, what to study next, upcoming exams, a quick check suggestion and readiness at a glance.
- **Quick check**: five self-assessment questions about a topic. The result suggests a confidence and readiness, which are saved to the topic through `PUT /api/topics/<id>`, so they show in its history, priorities and plan.
- **Focus session**: a timer sized to the planned session. Ticked-off sessions are kept per student in the browser's localStorage for two weeks; nothing about them is sent to the server.
- **Resources**: every topic as a card with search and a course filter; each opens the YouTube videos for that topic.
- **Effects** come from [React Bits](https://reactbits.dev): Aurora (WebGL background on the sign-in screens) and Magnet are vendored unchanged in `frontend/src/components/reactbits/`; BlurText, CountUp and SpotlightCard are small dependency-free versions of the React Bits components. All of them respect `prefers-reduced-motion`, and no animation library is added.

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

## Study Plan
`backend/planner.py` turns priorities, exam dates and study hours into day-by-day sessions, rebuilt on every request. Its rules sit in one configuration block at the top of the file.

- **Hours each topic needs**: from readiness (Needs Practice 4, Needs Revision 3, Improving 2, Not Yet Assessed 2, Performing Well 1), scaled by importance (High x1.5, Medium x1, Low x0.5) and rounded to half hours.
- **Each day** is filled up to that weekday's study hours, taking topics in priority order as of that day, so topics climb as their exam comes closer.
- **Sessions** are at most 1 hour per topic per day, to spread revision out. A topic that would otherwise run out of days before its exam gets catch-up sessions of up to 2 hours.
- **Nothing is planned on or after a course's exam day**, and courses whose exam has passed are left out.
- **Warnings** name every course whose topics do not fit before its exam, and say when no study hours are set.
- The plan covers at least 14 days, or up to the last exam, at most 90 days.

---

## YouTube Resources
Each topic has a Videos button with suggested YouTube videos and the ones the student saved.

- Searches use the YouTube Data API v3 with `YOUTUBE_API_KEY` from `backend/.env`. The API is free with a quota of 10,000 units a day, and one search costs 100 units.
- Results are cached in the database for 7 days per search, so reopening a topic costs nothing. New searches are limited to 20 an hour per student.
- Only videos from a topic's own search results can be saved, and their title and channel are taken from YouTube's response, not from the browser.
- Without a key the feature stays off: saved videos still show, and suggestions explain how to turn it on.

To get a key, open https://console.cloud.google.com, create a project, enable **YouTube Data API v3** under APIs & Services > Library, then create an **API key** under Credentials and paste it into `backend/.env`:
```env
YOUTUBE_API_KEY=your-key
```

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
- **`topic_resources`**: Videos saved to a topic (`ON DELETE CASCADE`).
- **`video_search_cache`**: YouTube search results per query, kept 7 days.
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
│   ├── planner.py         # Day-by-day study plan from priorities and study hours
│   ├── youtube_service.py # YouTube Data API search for topic videos
│   ├── catalog.py         # Curated programs, courses and topics for suggestions
│   ├── email_service.py   # SMTP delivery of sign-up and password reset codes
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
