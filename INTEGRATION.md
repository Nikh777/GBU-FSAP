# GBU-FSAP Integration & API Contracts Specification

**Institution:** Gautam Buddha University (GBU)  
**System:** Smart Faculty Subject Allocation Portal (GBU-FSAP)  
**Protocol Version:** 1.0.0 Institutional

---

## 1. Authoritative REST API Endpoints

### 1.1 Authentication & Email Verification Code
Base URL: `/api/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/login` | Public | Submits `identifier` (email or Faculty ID) and `password`. Validates credentials, generates random uppercase 6-character Email Verification Code, stores bcrypt hash, and dispatches to registered email. Returns `{ requiresVerification: true, email, maskedEmail }`. |
| `POST` | `/verify-code` | Public | Submits `identifier` and 6-character code. Validates 5-min expiry, max 5 attempts limit, verifies hash, invalidates code immediately, and issues 7-day JWT token. Returns `{ token, user }`. |
| `POST` | `/resend-code` | Public | Enforces 60-second cooldown timer. Generates new code, invalidates previous code, and dispatches to email. |
| `GET` | `/me` | Authenticated | Returns current user profile, active allocation record, unread notification count, and active allocation window metadata. |

### 1.2 Subject Matrix & Academic Structures
Base URL: `/api/subjects`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/sheet` | Authenticated | Primary live sheet endpoint. Supports query params: `programId`, `semesterNumber`, `status` (`AVAILABLE`, `ALLOCATED`), `search`. Returns full course matrix populated with current allocation state. |
| `GET` | `/programs` | Authenticated | Lists all degree programmes (`B.Tech-CSE`, `M.Tech`, `B.Tech AI`, etc.) matching `subject_allocation.xlsx`. |
| `GET` | `/semesters` | Authenticated | Lists semesters and sections for a programme. |
| `POST` | `/` | Super Admin | Creates a new academic subject. |
| `PUT` | `/:id` | Super Admin | Updates subject details, credits, capacity, or eligibility criteria. |
| `DELETE` | `/:id` | Super Admin | Soft-deletes a subject (guarded against deletion if active allocations exist). |

### 1.3 Atomic FCFS Allocation & Administrative Management
Base URL: `/api/allocations`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/select` | Faculty | **Atomic FCFS subject selection.** Validates active window, checks faculty single-allocation limit, checks eligibility, and performs an atomic MongoDB transaction check against capacity. If another faculty won, returns `HTTP 409 Conflict`. |
| `GET` | `/my` | Faculty | Returns authenticated faculty member's confirmed subject allocation with IST timestamp. |
| `GET` | `/all` | Super Admin | Lists all allocations across all programmes with filters. |
| `GET` | `/unallocated`| Super Admin | Returns courses with remaining capacity after FCFS window closes. |
| `POST` | `/manual` | Super Admin | Assigns unallocated subject to eligible faculty as `ADMIN_MANUAL` inside a transaction. |
| `POST` | `/reassign` | Super Admin | Reassigns an allocated subject from one faculty to another with audit trail and notification. |
| `POST` | `/finalize` | Super Admin | Computes summary snapshot, locks all subjects, sets window status to `FINALIZED`, and freezes portal. |

### 1.4 Allocation Window State Machine
Base URL: `/api/window`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/active` | Authenticated | Returns current active window, remaining seconds countdown, and authoritative server time in IST. |
| `PUT` | `/` | Super Admin | Updates window title, session, start/end dates, or transitions state (`UPCOMING`, `OPEN`, `CLOSING_SOON`, `CLOSED`, `FINALIZED`). Broadcasts update to all connected clients. |

### 1.5 Institutional Excel Processing
Base URL: `/api/excel`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/preview-import` | Super Admin | Accepts multipart `.xlsx` upload of `subject_allocation.xlsx`. Parses all 8 sheets dynamically and returns validation preview report without modifying DB. |
| `POST` | `/confirm-import` | Super Admin | Confirms upload and performs authoritative batch upsert of programmes, semesters, and subjects into MongoDB. |
| `GET` | `/export-final` | Super Admin | Loads actual `subject_allocation.xlsx` template, queries finalized allocations, populates faculty name, phone, and email in exact target cells, and streams generated `.xlsx` to browser. |

### 1.6 Support Tickets & In-App Notifications
Base URL: `/api/support` & `/api/notifications`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/support` | Faculty | Creates ticket with Category, Subject, Description, Priority, and optional screenshot upload (Multer). |
| `GET` | `/support` | Authenticated | Lists tickets (Faculty sees own tickets, Super Admin sees all tickets). |
| `GET` | `/support/:id` | Authenticated | Returns ticket details with threaded discussion and screenshot URL. |
| `POST` | `/support/:id/reply` | Authenticated | Appends reply to ticket. Dispatches notification to faculty if admin replied. |
| `PATCH` | `/support/:id/status` | Super Admin | Updates ticket status (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`) and priority. |
| `GET` | `/notifications` | Authenticated | Lists user-specific and broadcast notifications. |
| `PATCH` | `/notifications/:id/read` | Authenticated | Marks notification as read. |
| `POST` | `/notifications/mark-all-read`| Authenticated | Marks all user notifications as read. |

---

## 2. Real-Time Socket.IO Event Specification

Socket URL: `ws://localhost:5000/socket.io` (proxied via `/socket.io`)

### 2.1 Emitted Events (Server to Client)

#### `subject:status-updated`
Broadcast to all connected clients when a subject is claimed, capacity decrements, or reassignment occurs.
```json
{
  "subjectId": "65b...",
  "code": "AI401",
  "name": "Parallel Processing and CUDA Programming",
  "status": "ALLOCATED",
  "capacity": 1,
  "allocatedCount": 1,
  "allocatedFaculty": [
    {
      "facultyId": "65b...",
      "facultyName": "Dr. Anurag Sharma",
      "allocatedAtIST": "20 September 2026, 20:30:15 IST",
      "allocationType": "FACULTY_FCFS"
    }
  ],
  "lastAllocation": {
    "facultyName": "Dr. Anurag Sharma",
    "timeIST": "20 September 2026, 20:30:15 IST"
  }
}
```

#### `allocation:window-updated`
Broadcast when the allocation window transitions state.
```json
{
  "windowId": "65b...",
  "status": "OPEN",
  "startTime": "2026-09-20T14:30:00.000Z",
  "endTime": "2026-09-20T18:30:00.000Z",
  "serverTimeIST": "20 September 2026, 20:30:15 IST"
}
```

#### `live-activity:event`
Quiet real-time event for FCFS transparency strip.
```json
{
  "type": "FCFS_ALLOCATION",
  "message": "Dr. Anurag Sharma selected AI401",
  "timestampIST": "20 September 2026, 20:30:15 IST"
}
```

#### `support:ticket-updated`
Emitted to `admin_room` and target user room when a ticket is created, replied to, or resolved.

---

## 3. Reconnection & Stale-Event Reconciliation

1. **Reconnection Handling**: On socket disconnect, the client displays a banner: `"Connection lost. Reconnecting to the live allocation system..."`.
2. **Reconciliation**: When reconnected, TanStack Query invalidates `['live-subjects']` and `['active-window']`, reconciling any events missed while offline with the authoritative MongoDB state.
3. **Scroll & Filter Preservation**: State updates mutate row items in-place without resetting table filters or user scroll position.
