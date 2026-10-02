export type Role = 'FACULTY' | 'SUPER ADMIN';

export interface AllocatedSubjectSummary {
  allocationId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  credits?: number;
  course?: string;
  programme?: string;
  class?: string;
  semester?: string;
  status?: string;
  allocationType?: string;
  rawAllocationType?: 'FACULTY_FCFS' | 'ADMIN_MANUAL';
  allocatedAt?: string;
  allocatedAtIST?: string;
}

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  facultyId: string;
  role: Role;
  department: string;
  designation: string;
  phoneNumber?: string;
  accountStatus?: string;
  isActive?: boolean;
  activeAllocation?: any | null;
  allocatedSubjects?: AllocatedSubjectSummary[];
}

export interface FacultySearchResult {
  id: string;
  _id?: string;
  facultyId: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  phoneNumber?: string;
  accountStatus?: string;
  isActive: boolean;
  currentSubjectsCount: number;
  maxAllowed: number;
  remainingSlots: number;
  allocatedSubjects?: {
    allocationId: string;
    subjectId: string;
    code: string;
    name: string;
  }[];
}

export interface FacultyCurrentAllocation {
  allocationId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  program: string;
  course: string;
  department: string;
  semester: string;
  class: string;
  section?: string;
  credits: number;
  subjectType: string;
  allocationType: string;
  rawAllocationType?: string;
  status: string;
  selectedAt: string;
  allocatedBy: string;
}

export interface FacultyAllocationHistoryRecord {
  id: string;
  subject: string;
  subjectCode?: string;
  subjectName?: string;
  action: string;
  timestamp: string;
  actor: string;
  reason?: string;
}

export interface FacultyProfileData {
  faculty: {
    id: string;
    _id?: string;
    facultyId: string;
    name: string;
    email: string;
    department: string;
    designation: string;
    phoneNumber?: string;
    status: string;
    accountStatus: string;
    isActive: boolean;
    registrationStatus: string;
    verificationStatus: string;
  };
  allocationSummary: {
    currentCount: number;
    maxAllowed: number;
    remainingSlots: number;
    activeAllocations: number;
  };
  currentAllocations: FacultyCurrentAllocation[];
  allocationHistory: FacultyAllocationHistoryRecord[];
}

export interface Program {
  _id: string;
  name: string;
  code: string;
  sheetName: string;
  type: 'UG' | 'PG' | 'INTEGRATED';
  department: string;
}

export interface Semester {
  _id: string;
  programId: Program | string;
  semesterNumber: number;
  academicYear: string;
  term: 'ODD' | 'EVEN';
  batch: string;
  section: string;
  studentStrength: string;
}

export interface AllocatedFacultyMember {
  facultyId: string;
  facultyName: string;
  facultyEmail?: string;
  facultyPhone?: string;
  allocationType: 'FACULTY_FCFS' | 'ADMIN_MANUAL';
  allocatedAt: string;
  allocatedAtIST: string;
}

export interface Subject {
  _id: string;
  code: string;
  name: string;
  programId: Program;
  semesterId: Semester;
  credits: number;
  type: 'CORE' | 'ELECTIVE' | 'LAB' | 'PROJECT' | 'GP' | 'OTHER';
  electiveBasket?: string | null;
  capacity: number;
  status: 'AVAILABLE' | 'ALLOCATED' | 'LOCKED';
  allocatedFaculty: AllocatedFacultyMember[];
  eligibleFacultyIds?: string[];
  eligibleDepartments?: string[];
  sheetName: string;
  rowIdx: number;
  active: boolean;
}

export interface Allocation {
  _id: string;
  subjectId: Subject;
  facultyId: User;
  programId?: Program;
  semesterId?: Semester;
  allocationType: 'FACULTY_FCFS' | 'ADMIN_MANUAL';
  status: 'CONFIRMED' | 'CANCELLED' | 'REASSIGNED' | 'RELEASED';
  allocatedAt: string;
  allocatedAtIST: string;
  previousFacultyId?: User | null;
  reassignedBy?: User | null;
  reassignedAtIST?: string;
  releasedBy?: User | null;
  releasedAtIST?: string;
  notes?: string;
}

export interface AllocationWindow {
  _id: string;
  title: string;
  academicSession: string;
  status: 'UPCOMING' | 'OPEN' | 'CLOSING_SOON' | 'CLOSED' | 'FINALIZED';
  startTime: string;
  endTime: string;
  timezone: string;
  autoClose: boolean;
  finalizedAt?: string | null;
  finalizedAtIST?: string | null;
  summarySnapshot?: {
    totalSubjects: number;
    allocatedSubjects: number;
    unallocatedSubjects: number;
    fcfsAllocations: number;
    manualAllocations: number;
  };
}

export interface TicketReply {
  _id: string;
  senderId: {
    _id: string;
    name: string;
    role: Role;
  };
  senderRole: Role;
  message: string;
  createdAtIST: string;
}

export interface SupportTicket {
  _id: string;
  ticketNumber: string;
  facultyId: User;
  category: 'ALLOCATION_ISSUE' | 'TECHNICAL_GLITCH' | 'SUBJECT_DISCREPANCY' | 'ACCOUNT_ACCESS' | 'OTHER';
  subject: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  screenshotUrl?: string | null;
  replies: TicketReply[];
  createdAt: string;
  resolvedAtIST?: string | null;
}

export interface Notification {
  _id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  link?: string;
  createdAtIST: string;
}

export interface AuditLog {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  oldValue?: any;
  newValue?: any;
  metadata?: any;
  ipAddress?: string;
  timestampIST: string;
}
