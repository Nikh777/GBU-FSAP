# Gautam Buddha University — Smart Faculty Subject Allocation Portal (GBU-FSAP)

> **Official Institutional System:** Gautam Buddha University (GBU)  
> **Academic Unit:** School of Information and Communication Technology (ICT)  
> **Core Architecture:** Node.js, Express.js, MongoDB, Socket.IO, React, TypeScript, Tailwind CSS, ExcelJS

---

## 1. Project Overview & Identity

**GBU-FSAP** is an institutional, production-grade, real-time First-Come-First-Serve (FCFS) faculty subject allocation platform designed specifically for the **School of Information and Communication Technology (ICT)** at **Gautam Buddha University (GBU)**.

The system replaces manual allocation processes and external spreadsheet manipulation with an automated, race-condition-protected portal that uses MongoDB as the single authoritative source of truth while strictly preserving the official institutional workbook format (`subject_allocation.xlsx`).

### Exact Roles
There are strictly **two roles**:
1. **FACULTY**: Authenticates via credentials and a 6-character Email Verification Code; accesses the Live Subject Allocation Sheet; selects available subjects on an atomic First-Come-First-Serve basis; views confirmed allocations; submits Help & Support tickets.
2. **SUPER ADMIN**: Exercises comprehensive administrative authority through an authenticated web dashboard: manages faculties, subjects, programmes, semesters, allocation windows, unallocated subjects, manual assignments, reassignments, finalization/freeze, Excel imports/exports, support tickets, and audit trails. **The Super Admin never needs to use the terminal, run Python/Node scripts, or execute manual database queries for normal administration.**

---

## 2. Key Architecture & Technical Implementations

### 2.1 Atomic FCFS Allocation & Concurrency Protection
- **Authoritative Source of Truth:** The `Allocation` MongoDB collection is the sole authoritative record for confirmed faculty-subject allocations. The `Subject.allocatedFaculty` field is transactionally consistent with `Allocation`.
- **Atomic Concurrency Protection:** Allocation requests execute within a **MongoDB transaction** (`session.startTransaction()`). An atomic `$expr: { $lt: [{ $size: "$allocatedFaculty" }, "$capacity"] }` check ensures that when multiple faculty members attempt to select the same capacity-1 subject simultaneously, **exactly one request succeeds and all other concurrent requests receive `HTTP 409 Conflict`** with the message:
  > *"This subject has just been allocated to another faculty member."*
- **Authoritative Server Timestamps:** FCFS priority is determined exclusively by the server/database timestamp, recorded and formatted in Indian Standard Time (IST), e.g. `20 September 2026, 20:30:15 IST`. Client time is never trusted.
- **One Theory Subject Per Class Limit:** A faculty member may hold at most one active (`CONFIRMED`) theory subject (`type !== 'LAB'`) per class (`semesterId`). Lab subjects are exempt, allowing any number of labs alongside one theory subject in the same class.

### 2.2 6-Character Email Verification Code
- Faculty members enter their official email or Faculty ID and password.
- The server validates credentials, generates a random uppercase 6-character alphanumeric code (e.g. `GBU7KQ`), stores only a secure **bcrypt hash** in MongoDB, and dispatches the code to the registered official email via Nodemailer.
- Enforces strict security rules:
  - Expires after **5 minutes**.
  - Maximum **5 verification attempts**.
  - **60-second resend cooldown**.
  - Single-use: used codes are invalidated immediately.
  - A new code request invalidates previous codes.
- The UI features six separate character cells with automatic forward focus, backspace navigation, and paste support.

### 2.3 Institutional Excel Preservation (`subject_allocation.xlsx`)
- **Institutional Reference:** The application uses the actual university workbook `subject_allocation.xlsx` containing all 8 worksheets (`Instructions`, `B.Tech-CSE`, `Int. B.Tech-M.Tech`, `B.Tech Cyber`, `B.Tech-Machine-learning`, `B.Tech AI`, `B.Tech Data_Sci`, and `M.Tech`).
- **Dynamic Import:** Super Admin can upload the workbook via the web dashboard. The system dynamically detects column layouts (including structural differences in the postgraduate `M.Tech` sheet), validates all rows, presents a preview report, and upserts the academic matrix into MongoDB.
- **Direct Template Population Export:** When allocations are finalized, the system loads `subject_allocation.xlsx` directly as a template using `ExcelJS`, populates allocated faculty details (`Name`, `Phone`, `Email`) into the exact target coordinates for each course, and preserves 100% of formatting, merged cells, and institutional instructions.

### 2.4 Allocation Window State Machine
The allocation window transitions strictly through five states:
$$\text{UPCOMING} \longrightarrow \text{OPEN} \longrightarrow \text{CLOSING\_SOON} \longrightarrow \text{CLOSED} \longrightarrow \text{FINALIZED}$$
When the window is finalized by the Super Admin, all allocations freeze, faculty selection is locked, and the final populated Excel becomes available for download.

---

## 3. Getting Started & Setup Instructions

### Prerequisites
- **Node.js**: v18.0+ (Tested on v22.14.0)
- **MongoDB**: v4.4+ running locally on port 27017 (or MongoDB Atlas connection string)
- **npm**: v9.0+

### Step 1: Install Dependencies
From the project root:
```bash
npm install
```
This automatically installs dependencies across root, `server/`, and `client/` workspaces.

### Step 2: Seed the Database
Seed the database with all 8 academic programme sheets from `subject_allocation.xlsx`, default Super Admin, and test faculty members:
```bash
npm run seed
```

### Step 3: Run Full-Stack Development Servers
Run backend (port 5000) and frontend (port 5173) concurrently:
```bash
npm run dev
```
Access the application at: **`http://localhost:5173`**

### Step 4: Run Automated Tests
Run integration concurrency and component tests:
```bash
npm test
# Or run individually:
npm run test:backend
npm run test:frontend
```

---

## 4. Credentials & Access Configuration

Initial development and administrative credentials are configured strictly via environment variables (in `server/.env`):
- **Super Admin Email:** Configured via `SUPER_ADMIN_EMAIL` (default: `admin@gbu.ac.in`)
- **Super Admin Faculty ID:** Configured via `SUPER_ADMIN_FACULTY_ID` (default: `GBU-ADMIN-01`)
- **Super Admin Password:** Set in `server/.env` under `SUPER_ADMIN_PASSWORD`
- **Faculty Initial Passwords:** Set in `server/.env` under `TEST_FACULTY_PASSWORD`

*(Passwords are never exposed through the frontend or client bundles. In development mode, generated 6-character Email Verification Codes are displayed on the verification screen and in the server logs for developer testing).*

---

## 5. Responsive Design & Accessibility Compliance

- **Mobile Viewports (< 640px):** Live Subject Allocation Sheet collapses from a dense desktop table into an intuitive stacked card list with 44px+ touch targets, enabling effortless subject selection on smartphones during live FCFS windows.
- **Desktop Viewports (> 1024px):** Full institutional data sheet with sticky headers, search, programme/semester filters, and live breathing indicators.
- **Accessibility:** WCAG 2.2 AA compliant with high-contrast color tokens (4.5:1 text contrast), visible keyboard focus rings, `aria-live` real-time announcements, and reduced-motion fallbacks.
