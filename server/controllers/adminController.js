import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Subject } from '../models/Subject.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';
import { Allocation } from '../models/Allocation.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { AuditLog } from '../models/AuditLog.js';
import { formatIST } from '../utils/istTime.js';
import { broadcastSubjectStatus, broadcastLiveActivity } from '../sockets/socketHandler.js';

export const getDashboardOverview = async (req, res, next) => {
  try {
    const totalFaculty = await User.countDocuments({ role: 'FACULTY', isActive: true });
    const totalSubjects = await Subject.countDocuments({ active: true });
    // Total confirmed allocated subject records
    const totalConfirmedAllocations = await Allocation.countDocuments({ status: 'CONFIRMED' });
    const allocatedSubjects = totalConfirmedAllocations;
    const unallocatedSubjects = Math.max(0, totalSubjects - allocatedSubjects);

    // Faculty participation
    const distinctFacultyAllocated = await Allocation.distinct('facultyId', { status: 'CONFIRMED' });
    const facultyParticipated = distinctFacultyAllocated.length;
    const pendingFaculty = Math.max(0, totalFaculty - facultyParticipated);

    // Allocation types
    const fcfsAllocations = await Allocation.countDocuments({ status: 'CONFIRMED', allocationType: 'FACULTY_FCFS' });
    const manualAllocations = await Allocation.countDocuments({ status: 'CONFIRMED', allocationType: 'ADMIN_MANUAL' });

    // Open tickets
    const openSupportTickets = await SupportTicket.countDocuments({ status: { $in: ['OPEN', 'IN_PROGRESS'] } });

    // Live recent activity
    const recentActivity = await AuditLog.find({
      action: {
        $in: [
          'SELECTED_SUBJECT',
          'MANUAL_ALLOCATION',
          'REASSIGNED_SUBJECT',
          'ADMIN_RELEASED_SUBJECT',
          'ADMIN_UNASSIGNED_SUBJECT',
          'FACULTY_SUBJECT_REMOVED',
          'FACULTY_UNSELECTED_SUBJECT',
          'WINDOW_STATUS_CHANGE',
          'FACULTY_DEACTIVATED',
          'FACULTY_REACTIVATED',
        ],
      },
    })
      .sort({ timestamp: -1 })
      .limit(15);

    // Active Window
    const activeWindow = await AllocationWindow.findOne().sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      stats: {
        totalFaculty,
        totalSubjects,
        allocatedSubjects,
        unallocatedSubjects,
        facultyParticipated,
        pendingFaculty,
        fcfsAllocations,
        manualAllocations,
        openSupportTickets,
      },
      recentActivity,
      activeWindow,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to map an Allocation record into a comprehensive allocated subject summary
 * with course, programme, class, and semester details.
 */
export const formatAllocatedSubject = (a) => {
  const sub = a.subjectId || {};
  const prog = a.programId || sub.programId || null;
  const sem = a.semesterId || sub.semesterId || null;

  const programme = prog?.name || prog?.sheetName || sub.sheetName || 'Not specified';
  const course = prog?.sheetName || prog?.code || prog?.name || sub.sheetName || 'Not specified';

  let classSemester = 'Not specified';
  if (sem?.semesterNumber) {
    const progLabel = prog?.sheetName || prog?.name || '';
    classSemester = progLabel
      ? `${progLabel} — Semester ${sem.semesterNumber}${sem.section ? ` (${sem.section})` : ''}`
      : `Semester ${sem.semesterNumber}${sem.section ? ` (${sem.section})` : ''}`;
  } else if (sub.sheetName) {
    classSemester = sub.sheetName;
  }

  const semesterStr = sem?.semesterNumber ? `Semester ${sem.semesterNumber}` : 'Not specified';

  return {
    allocationId: a._id ? a._id.toString() : '',
    subjectId: sub._id ? sub._id.toString() : (a.subjectId?.toString() || ''),
    subjectCode: sub.code || 'N/A',
    subjectName: sub.name || 'Unknown Course',
    credits: sub.credits || 0,
    course,
    programme,
    class: classSemester,
    semester: semesterStr,
    status: 'Allocated',
    allocationType: a.allocationType === 'FACULTY_FCFS' ? 'Faculty Selection' : 'Administrative Manual',
    rawAllocationType: a.allocationType,
    allocatedAt: a.allocatedAt,
    allocatedAtIST: a.allocatedAtIST || (a.allocatedAt ? formatIST(a.allocatedAt) : ''),
  };
};

export const getFacultyList = async (req, res, next) => {
  try {
    const { search, department } = req.query;
    const filter = { role: 'FACULTY' };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { facultyId: { $regex: search, $options: 'i' } },
      ];
    }
    if (department) filter.department = department;

    const facultyList = await User.find(filter)
      .select('-passwordHash -verificationCodeHash')
      .sort({ name: 1 })
      .lean();

    // Fetch all active confirmed allocations (supporting multiple subjects per faculty up to 4)
    const allocations = await Allocation.find({ status: 'CONFIRMED' })
      .populate({
        path: 'subjectId',
        select: 'code name credits department type status sheetName programId semesterId',
        populate: [
          { path: 'programId', select: 'name code sheetName type department' },
          { path: 'semesterId', select: 'semesterNumber academicYear term batch section studentStrength' },
        ],
      })
      .populate('programId', 'name code sheetName type department')
      .populate('semesterId', 'semesterNumber academicYear term batch section studentStrength')
      .sort({ allocatedAt: 1 })
      .lean();

    const allocationsMap = new Map();
    for (const a of allocations) {
      if (!a.facultyId) continue;
      const fid = a.facultyId.toString();
      if (!allocationsMap.has(fid)) {
        allocationsMap.set(fid, []);
      }
      allocationsMap.get(fid).push(formatAllocatedSubject(a));
    }

    const enriched = facultyList.map((f) => {
      const allocatedSubjects = allocationsMap.get(f._id.toString()) || [];
      return {
        ...f,
        allocatedSubjects,
        activeAllocation: allocatedSubjects[0] || null,
      };
    });

    return res.status(200).json({
      success: true,
      count: enriched.length,
      faculty: enriched,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Search faculty for Super Admin Dashboard lookup.
 * Supports case-insensitive partial match on name, facultyId, and email.
 * Includes active allocation count and allocation summary.
 */
export const searchFaculty = async (req, res, next) => {
  try {
    const q = (req.query.q || req.query.search || '').trim();
    const includeDeactivated = req.query.includeDeactivated === 'true';

    const filter = { role: 'FACULTY' };
    if (!includeDeactivated) {
      filter.isActive = true;
    }

    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
        { facultyId: { $regex: escaped, $options: 'i' } },
      ];
    }

    const facultyList = await User.find(filter)
      .select('-passwordHash -verificationCodeHash')
      .sort({ name: 1 })
      .limit(30)
      .lean();

    if (facultyList.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        faculty: [],
      });
    }

    const facultyIds = facultyList.map((f) => f._id);
    const allocations = await Allocation.find({
      facultyId: { $in: facultyIds },
      status: 'CONFIRMED',
    })
      .populate('subjectId', 'code name')
      .sort({ allocatedAt: 1 })
      .lean();

    const allocMap = new Map();
    for (const a of allocations) {
      if (!a.facultyId) continue;
      const fid = a.facultyId.toString();
      if (!allocMap.has(fid)) {
        allocMap.set(fid, []);
      }
      allocMap.get(fid).push(a);
    }

    const results = facultyList.map((f) => {
      const fAllocs = allocMap.get(f._id.toString()) || [];
      const currentSubjectsCount = fAllocs.length;
      return {
        id: f._id.toString(),
        _id: f._id.toString(),
        facultyId: f.facultyId,
        name: f.name,
        email: f.email,
        department: f.department || 'School of Information and Communication Technology (ICT)',
        designation: f.designation || 'Assistant Professor',
        phoneNumber: f.phoneNumber || '',
        accountStatus: f.accountStatus || (f.isActive ? 'ACTIVE' : 'DEACTIVATED'),
        isActive: Boolean(f.isActive),
        currentSubjectsCount,
        maxAllowed: 4,
        remainingSlots: Math.max(0, 4 - currentSubjectsCount),
        allocatedSubjects: fAllocs.map((a) => ({
          allocationId: a._id.toString(),
          subjectId: a.subjectId?._id?.toString() || a.subjectId?.toString() || '',
          code: a.subjectId?.code || 'N/A',
          name: a.subjectId?.name || 'Subject',
        })),
      };
    });

    return res.status(200).json({
      success: true,
      count: results.length,
      faculty: results,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Format active allocation record into full academic profile details
 */
export const formatFacultyAllocation = (a, faculty) => {
  const sub = a.subjectId || {};
  const prog = a.programId || sub.programId || null;
  const sem = a.semesterId || sub.semesterId || null;

  const program = prog?.name || prog?.sheetName || sub.sheetName || 'Not specified';
  const course = prog?.sheetName || prog?.code || prog?.name || sub.sheetName || 'Not specified';
  const department = sub.department || prog?.department || faculty?.department || 'School of Information and Communication Technology (ICT)';
  const semester = sem?.semesterNumber ? String(sem.semesterNumber) : 'Not specified';

  let classSemester = 'Not specified';
  if (sem?.semesterNumber) {
    const progLabel = prog?.sheetName || prog?.name || '';
    classSemester = progLabel
      ? `${progLabel} — Semester ${sem.semesterNumber}${sem.section ? ` (${sem.section})` : ''}`
      : `Semester ${sem.semesterNumber}${sem.section ? ` (${sem.section})` : ''}`;
  } else if (sub.sheetName) {
    classSemester = sub.sheetName;
  }

  const allocationType = a.allocationType === 'FACULTY_FCFS'
    ? 'Faculty Selected'
    : 'Administrative Manual';

  const allocatedBy = a.allocationType === 'FACULTY_FCFS'
    ? 'Faculty Selected'
    : a.reassignedBy?.name
    ? `Admin (${a.reassignedBy.name})`
    : 'Admin (Manual)';

  return {
    allocationId: a._id ? a._id.toString() : '',
    subjectId: sub._id ? sub._id.toString() : (a.subjectId?.toString() || ''),
    subjectCode: sub.code || 'N/A',
    subjectName: sub.name || 'Unknown Course',
    program,
    course,
    department,
    semester,
    class: classSemester,
    section: sem?.section || '',
    credits: sub.credits || 0,
    subjectType: sub.type || 'Core',
    allocationType,
    rawAllocationType: a.allocationType,
    status: 'ACTIVE',
    selectedAt: a.allocatedAtIST || (a.allocatedAt ? formatIST(a.allocatedAt) : 'N/A'),
    allocatedBy,
  };
};

/**
 * Authoritative Faculty Profile endpoint:
 * Returns faculty information, allocation summary, ALL active current allocations,
 * and complete historical allocation activity.
 */
export const getFacultyProfile = async (req, res, next) => {
  try {
    const { id } = req.params;
    let faculty = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      faculty = await User.findOne({ _id: id, role: 'FACULTY' })
        .select('-passwordHash -verificationCodeHash')
        .lean();
    }
    if (!faculty) {
      faculty = await User.findOne({ facultyId: id.toUpperCase(), role: 'FACULTY' })
        .select('-passwordHash -verificationCodeHash')
        .lean();
    }

    if (!faculty) {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    const allocationsRaw = await Allocation.find({ facultyId: faculty._id, status: 'CONFIRMED' })
      .populate({
        path: 'subjectId',
        select: 'code name credits department type status sheetName programId semesterId capacity allocatedFaculty',
        populate: [
          { path: 'programId', select: 'name code sheetName type department' },
          { path: 'semesterId', select: 'semesterNumber academicYear term batch section studentStrength' },
        ],
      })
      .populate('programId', 'name code sheetName type department')
      .populate('semesterId', 'semesterNumber academicYear term batch section studentStrength')
      .populate('reassignedBy', 'name email')
      .sort({ allocatedAt: 1 })
      .lean();

    const currentAllocations = allocationsRaw.map((a) => formatFacultyAllocation(a, faculty));
    const legacyAllocatedSubjects = allocationsRaw.map(formatAllocatedSubject);

    const currentCount = currentAllocations.length;
    const allocationSummary = {
      currentCount,
      maxAllowed: 4,
      remainingSlots: Math.max(0, 4 - currentCount),
      activeAllocations: currentCount,
    };

    // Allocation History from AuditLog
    const fidStr = faculty._id.toString();
    const historyLogs = await AuditLog.find({
      $or: [
        { actorId: faculty._id },
        { entityId: fidStr },
        { 'metadata.facultyId': { $in: [fidStr, faculty.facultyId] } },
        { 'oldValue.facultyId': fidStr },
        { 'newValue.facultyId': fidStr },
      ],
      action: {
        $in: [
          'SELECTED_SUBJECT',
          'FACULTY_UNSELECTED_SUBJECT',
          'FACULTY_SUBJECT_REMOVED',
          'MANUAL_ALLOCATION',
          'MANUALLY_ALLOCATED_SUBJECT',
          'REASSIGNED_SUBJECT',
          'ADMIN_RELEASED_SUBJECT',
          'ADMIN_UNASSIGNED_SUBJECT',
          'FACULTY_DEACTIVATED',
          'FACULTY_REACTIVATED',
          'CREATE_FACULTY',
        ],
      },
    })
      .sort({ timestamp: -1 })
      .limit(50)
      .lean();

    const allocationHistory = historyLogs.map((log) => {
      const subCode = log.metadata?.subjectCode || '';
      const subName = log.metadata?.subjectName || '';
      let subjectLabel = subCode && subName ? `${subCode} — ${subName}` : (subCode || subName || '—');
      if (!subCode && !subName && log.entity === 'Subject') {
        subjectLabel = `Subject ID: ${log.entityId}`;
      } else if (!subCode && !subName && log.action.includes('FACULTY')) {
        subjectLabel = 'Faculty Account';
      }

      return {
        id: log._id.toString(),
        subject: subjectLabel,
        subjectCode: subCode,
        subjectName: subName,
        action: log.action,
        timestamp: log.timestampIST || formatIST(log.timestamp),
        actor: `${log.actorName} (${log.actorRole})`,
        reason: log.metadata?.reason || log.notes || '—',
      };
    });

    return res.status(200).json({
      success: true,
      faculty: {
        ...faculty,
        id: faculty._id.toString(),
        status: faculty.isActive ? 'ACTIVE' : 'DEACTIVATED',
        accountStatus: faculty.accountStatus || (faculty.isActive ? 'ACTIVE' : 'DEACTIVATED'),
        isActive: Boolean(faculty.isActive),
        registrationStatus: 'Registered',
        verificationStatus: faculty.accountStatus === 'PENDING_VERIFICATION' ? 'Pending' : 'Verified',
        allocatedSubjects: legacyAllocatedSubjects,
        activeAllocation: legacyAllocatedSubjects[0] || null,
      },
      allocationSummary,
      currentAllocations,
      allocationHistory,
    });
  } catch (error) {
    next(error);
  }
};

export const getFacultyById = getFacultyProfile;

/**
 * Super Admin Faculty Deactivation.
 * Uses lifecycle status approach (ACTIVE -> DEACTIVATED).
 * Does NOT physically delete the faculty document.
 * If releaseAllocations is true, releases active allocations and marks subjects AVAILABLE.
 */
export const deactivateFaculty = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { releaseAllocations, reason } = req.body;

    let faculty = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      faculty = await User.findOne({ _id: id, role: 'FACULTY' });
    }
    if (!faculty) {
      faculty = await User.findOne({ facultyId: id.toUpperCase(), role: 'FACULTY' });
    }

    if (!faculty) {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    // Fetch active allocations
    const activeAllocations = await Allocation.find({
      facultyId: faculty._id,
      status: 'CONFIRMED',
    });

    let releasedCount = 0;
    if (releaseAllocations && activeAllocations.length > 0) {
      for (const a of activeAllocations) {
        a.status = 'RELEASED';
        a.releasedBy = req.user._id;
        a.releasedAt = now;
        a.releasedAtIST = nowIST;
        a.notes = `Released due to faculty deactivation: ${reason || 'Administrative Action'}`;
        await a.save();

        const subject = await Subject.findById(a.subjectId);
        if (subject) {
          subject.allocatedFaculty = subject.allocatedFaculty.filter(
            (af) => af.facultyId.toString() !== faculty._id.toString()
          );
          if (subject.allocatedFaculty.length < subject.capacity) {
            subject.status = 'AVAILABLE';
          } else {
            subject.status = 'ALLOCATED';
          }
          await subject.save();

          await AuditLog.create({
            actorId: req.user._id,
            actorName: req.user.name,
            actorRole: 'SUPER ADMIN',
            action: 'FACULTY_SUBJECT_REMOVED',
            entity: 'Subject',
            entityId: subject._id.toString(),
            oldValue: { facultyId: faculty._id.toString(), facultyName: faculty.name },
            newValue: { facultyId: null, facultyName: null, status: subject.status },
            metadata: {
              facultyId: faculty._id.toString(),
              facultyName: faculty.name,
              subjectId: subject._id.toString(),
              subjectCode: subject.code,
              subjectName: subject.name,
              allocationId: a._id.toString(),
              actorId: req.user._id.toString(),
              actorName: req.user.name,
              timestamp: now,
              reason: `Faculty Deactivated: ${reason || 'Administrative action'}`,
            },
            ipAddress: req.ip,
            timestamp: now,
            timestampIST: nowIST,
          });

          broadcastSubjectStatus({
            subjectId: subject._id.toString(),
            code: subject.code,
            name: subject.name,
            status: subject.status,
            capacity: subject.capacity,
            allocatedCount: subject.allocatedFaculty.length,
            allocatedFaculty: subject.allocatedFaculty,
            lastAllocation: null,
          });
        }
        releasedCount++;
      }
    }

    faculty.isActive = false;
    faculty.accountStatus = 'DEACTIVATED';
    await faculty.save();

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'FACULTY_DEACTIVATED',
      entity: 'User',
      entityId: faculty._id.toString(),
      metadata: {
        facultyId: faculty.facultyId,
        facultyName: faculty.name,
        email: faculty.email,
        actorId: req.user._id.toString(),
        actorName: req.user.name,
        timestamp: now,
        releaseAllocations: Boolean(releaseAllocations),
        releasedCount,
        reason: reason || 'Faculty removed/deactivated by Super Admin',
      },
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    broadcastLiveActivity({
      type: 'FACULTY_DEACTIVATED',
      message: `Faculty ${faculty.name} (${faculty.facultyId}) deactivated by Super Admin.`,
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: `Faculty ${faculty.name} (${faculty.facultyId}) has been deactivated.`,
      faculty: {
        id: faculty._id.toString(),
        facultyId: faculty.facultyId,
        name: faculty.name,
        email: faculty.email,
        isActive: false,
        accountStatus: 'DEACTIVATED',
      },
      releasedCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Super Admin Faculty Reactivation.
 */
export const reactivateFaculty = async (req, res, next) => {
  try {
    const { id } = req.params;

    let faculty = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      faculty = await User.findOne({ _id: id, role: 'FACULTY' });
    }
    if (!faculty) {
      faculty = await User.findOne({ facultyId: id.toUpperCase(), role: 'FACULTY' });
    }

    if (!faculty) {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    faculty.isActive = true;
    faculty.accountStatus = 'ACTIVE';
    await faculty.save();

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'FACULTY_REACTIVATED',
      entity: 'User',
      entityId: faculty._id.toString(),
      metadata: {
        facultyId: faculty.facultyId,
        facultyName: faculty.name,
        email: faculty.email,
        actorId: req.user._id.toString(),
        actorName: req.user.name,
        timestamp: now,
      },
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    broadcastLiveActivity({
      type: 'FACULTY_REACTIVATED',
      message: `Faculty ${faculty.name} (${faculty.facultyId}) reactivated by Super Admin.`,
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: `Faculty ${faculty.name} (${faculty.facultyId}) has been reactivated.`,
      faculty: {
        id: faculty._id.toString(),
        facultyId: faculty.facultyId,
        name: faculty.name,
        email: faculty.email,
        isActive: true,
        accountStatus: 'ACTIVE',
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createFaculty = async (req, res, next) => {
  try {
    const { name, email, facultyId, password, department, designation, phoneNumber } = req.body;

    if (!name || !email || !facultyId || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, facultyId, and password are required.',
      });
    }

    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { facultyId: facultyId.toUpperCase() }],
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'A faculty member with this email or Faculty ID already exists.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const faculty = await User.create({
      name,
      email: email.toLowerCase(),
      facultyId: facultyId.toUpperCase(),
      passwordHash,
      role: 'FACULTY',
      department: department || 'School of ICT',
      designation: designation || 'Assistant Professor',
      phoneNumber: phoneNumber || '',
      isActive: true,
    });

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'CREATE_FACULTY',
      entity: 'User',
      entityId: faculty._id.toString(),
      metadata: { facultyId: faculty.facultyId, email: faculty.email },
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });

    return res.status(201).json({
      success: true,
      message: `Faculty member ${faculty.name} (${faculty.facultyId}) created successfully.`,
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        facultyId: faculty.facultyId,
        department: faculty.department,
        designation: faculty.designation,
        phoneNumber: faculty.phoneNumber,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateFaculty = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, department, designation, phoneNumber, isActive, password } = req.body;

    const faculty = await User.findById(id);
    if (!faculty || faculty.role !== 'FACULTY') {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    if (name) faculty.name = name;
    if (department) faculty.department = department;
    if (designation) faculty.designation = designation;
    if (phoneNumber !== undefined) faculty.phoneNumber = phoneNumber;
    if (isActive !== undefined) faculty.isActive = isActive;
    if (password) {
      const salt = await bcrypt.genSalt(10);
      faculty.passwordHash = await bcrypt.hash(password, salt);
    }

    await faculty.save();

    return res.status(200).json({
      success: true,
      message: 'Faculty profile updated successfully.',
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        facultyId: faculty.facultyId,
        department: faculty.department,
        designation: faculty.designation,
        phoneNumber: faculty.phoneNumber,
        isActive: faculty.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteFaculty = async (req, res, next) => {
  try {
    const { id } = req.params;
    const faculty = await User.findById(id);
    if (!faculty || faculty.role !== 'FACULTY') {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    // Check if active allocation exists
    const hasAllocation = await Allocation.countDocuments({ facultyId: id, status: 'CONFIRMED' });
    if (hasAllocation > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete faculty member with an active allocation. Please reassign the subject first.',
      });
    }

    faculty.isActive = false;
    await faculty.save();

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'DELETE_FACULTY',
      entity: 'User',
      entityId: id,
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });

    return res.status(200).json({
      success: true,
      message: 'Faculty account deactivated successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs = async (req, res, next) => {
  try {
    const { action, actorRole, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (actorRole) filter.actorRole = actorRole;

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const logs = await AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10));

    const total = await AuditLog.countDocuments(filter);

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      logs,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Dangerous Super Admin Action: Reset all allocations.
 * Requires explicit confirmation text "RESET ALLOCATION".
 */
export const resetAllocations = async (req, res, next) => {
  try {
    const { confirmationText } = req.body;

    if (confirmationText !== 'RESET ALLOCATION') {
      return res.status(400).json({
        success: false,
        message: 'Action rejected. You must provide the exact confirmation text: "RESET ALLOCATION".',
      });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    // Cancel all confirmed allocations
    await Allocation.updateMany(
      { status: 'CONFIRMED' },
      { $set: { status: 'CANCELLED', notes: 'Reset by Super Admin' } }
    );

    // Reset all subjects
    await Subject.updateMany(
      { active: true },
      {
        $set: {
          allocatedFaculty: [],
          status: 'AVAILABLE',
        },
      }
    );

    // Reset window state if finalized
    const activeWindow = await AllocationWindow.findOne().sort({ createdAt: -1 });
    if (activeWindow) {
      activeWindow.status = 'OPEN';
      activeWindow.finalizedAt = null;
      activeWindow.finalizedAtIST = null;
      activeWindow.finalizedBy = null;
      await activeWindow.save();
    }

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'RESET_ALLOCATION',
      entity: 'System',
      entityId: 'ALL_ALLOCATIONS',
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    broadcastLiveActivity({
      type: 'RESET',
      message: 'Super Admin executed complete allocation reset.',
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: 'All allocations have been successfully reset to AVAILABLE.',
    });
  } catch (error) {
    next(error);
  }
};
