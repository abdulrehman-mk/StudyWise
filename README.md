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

## Database Schema (Neon PostgreSQL)
- **`students`**: User credentials with Werkzeug scrypt password hashing.
- **`student_sessions`**: Active session tokens with expiration and cascade deletion.
- **`courses`**: Coursework modules assigned per student (`ON DELETE CASCADE`).
- **`topics`**: Topic entities assigned per course with confidence rating (`Low`, `Medium`, `High`) and readiness status (`ON DELETE CASCADE`).

---

## Folder Structure
```
fyp-studywise/
├── backend/
│   ├── app.py             # Flask application, endpoints (auth, courses, topics, dashboard, suggestions)
│   ├── catalog.py         # Curated degree programs, courses, and topic catalogs
│   ├── db.py              # PostgreSQL schema, connection pooling & parameterized queries
│   ├── requirements.txt   # Minimal backend dependencies
│   ├── test_phase2.py     # Automated test suite for registration/login/security
│   ├── test_courses.py    # Automated test suite for course CRUD & isolation
│   ├── test_topics.py     # Automated test suite for topics, suggestions & dashboard summary
│   ├── .env               # Local environment variables (ignored by git)
│   └── .env.example       # Example environment variables template
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # Dashboard, Course & Topic management, Registration & Login
│   │   ├── App.css        # Academic design system styling & component styles
│   │   └── index.css      # Core styles & variables
│   └── package.json       # React & Vite dependencies
└── .gitignore             # Ignores .env, node_modules, etc.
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

---

## Running the Automated Test Suite

1. **Authentication & Session Suite**:
   ```powershell
   python backend/test_phase2.py
   ```

2. **Courses Management & Multi-tenant Isolation Suite**:
   ```powershell
   python backend/test_courses.py
   ```

3. **Topics, Suggestions & Dashboard Metrics Suite**:
   ```powershell
   python backend/test_topics.py
   ```

4. **Input Validation Suite** (offline, never touches the database):
   ```powershell
   python backend/test_validation.py
   ```

5. **Connection Pool Suite** (offline):
   ```powershell
   python backend/test_pool.py
   ```
