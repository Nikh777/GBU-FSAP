import mongoose from 'mongoose';
import { Subject } from '../../models/Subject.js';
import { Allocation } from '../../models/Allocation.js';
import { AllocationWindow } from '../../models/AllocationWindow.js';
import { AuditLog } from '../../models/AuditLog.js';
import { User } from '../../models/User.js';
import { SystemSettings } from '../../models/SystemSettings.js';
import { formatIST } from '../../utils/istTime.js';
import { broadcastSubjectStatus, broadcastLiveActivity } from '../../sockets/socketHandler.js';
import { getTransactionSupport } from '../../config/db.js';

// Per-faculty mutex to prevent concurrent allocation races for the same faculty
const facultyLocks = new Map();

export const withFacultyLock = async (facultyId, fn) => {
  const key = String(facultyId);
  while (facultyLocks.has(key)) {
    await facultyLocks.get(key);
  }
  let resolveLock;
  const lockPromise = new Promise((res) => {
    resolveLock = res;
  });
  facultyLocks.set(key, lockPromise);
  try {
    return await fn();
  } finally {
    facultyLocks.delete(key);
    resolveLock();
  }
};

/**
 * Checks whether a faculty member already holds at least one active ('CONFIRMED')
 * theory subject (type !== 'LAB') in the given class (semesterId).
 */
export const hasTheoryInClass = async ({ facultyId, semesterId, session = null }) => {
  if (!semesterId) return false;
  const existingAllocations = await Allocation.find({
    facultyId,
    semesterId,
    status: 'CONFIRMED',
  })
    .populate('subjectId', 'type')
    .session(session);

  return existingAllocations.some(
    (alloc) => alloc.subjectId && alloc.subjectId.type !== 'LAB'
  );
};

/**
 * Atomic First-Come-First-Serve (FCFS) subject selection.
 * Executes atomically inside a MongoDB transaction (or atomic rollback block)
 * ensuring capacity is never exceeded and Allocation + Subject stay 100% consistent.
 */
export const selectSubjectFCFS = async ({ facultyId, subjectId, ipAddress = '' }) => {
  return withFacultyLock(facultyId, async () => {
    const supportsTransactions = getTransactionSupport();
    const session = supportsTransactions ? await mongoose.startSession() : null;

    if (session) {
      session.startTransaction();
    }

    let targetSubject = null;
    let allocation = null;

    try {
      const serverTimestamp = new Date();
      const serverTimestampIST = formatIST(serverTimestamp);

      // 1. Verify Active Allocation Window
      const activeWindow = await AllocationWindow.findOne({
        status: { $in: ['OPEN', 'CLOSING_SOON'] },
        startTime: { $lte: serverTimestamp },
        endTime: { $gte: serverTimestamp },
      });

      if (!activeWindow) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 403,
          error: 'CLOSED',
          message: 'Subject allocation is currently closed.',
        };
      }

      // 2. Fetch Faculty User
      const faculty = await User.findById(facultyId);
      if (!faculty || faculty.role !== 'FACULTY' || !faculty.isActive) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 403,
          error: 'FORBIDDEN',
          message: 'Faculty account is invalid or inactive.',
        };
      }

      // 3. Check System Settings & Confirmed Active Allocations (Strict 4 Subjects Limit)
      const settings = await SystemSettings.findOne().lean();
      const maxAllocations = settings?.maxAllocationsPerFaculty ?? 4;

      // Check existing active confirmed allocations for this faculty
      const existingFacultyAllocations = await Allocation.countDocuments({
        facultyId,
        status: 'CONFIRMED',
      }).session(session);

      if (existingFacultyAllocations >= maxAllocations) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 409,
          error: 'FACULTY_SUBJECT_LIMIT_REACHED',
          message: `You can select a maximum of ${maxAllocations} subjects.`,
        };
      }

    // 4. Duplicate Check: Ensure faculty hasn't already allocated this specific subject
    const alreadyAllocatedSame = await Allocation.findOne({
      facultyId,
      subjectId,
      status: 'CONFIRMED',
    }).session(session);

    if (alreadyAllocatedSame) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 409,
        error: 'DUPLICATE',
        message: 'You have already allocated this subject.',
      };
    }

    // 5. Fetch Target Subject & Check Eligibility
    const targetSubject = await Subject.findById(subjectId).session(session);
    if (!targetSubject || !targetSubject.active) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 404,
        error: 'NOT_FOUND',
        message: 'Subject does not exist or is inactive.',
      };
    }

    // Eligibility check: If specific faculty IDs are restricted
    if (
      targetSubject.eligibleFacultyIds &&
      targetSubject.eligibleFacultyIds.length > 0 &&
      !targetSubject.eligibleFacultyIds.some((id) => id.toString() === facultyId.toString())
    ) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 403,
        error: 'ELIGIBILITY_REJECTED',
        message: 'You are not eligible to select this subject.',
      };
    }

    // Eligibility check: If department restricted
    if (
      targetSubject.eligibleDepartments &&
      targetSubject.eligibleDepartments.length > 0 &&
      !targetSubject.eligibleDepartments.includes(faculty.department)
    ) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 403,
        error: 'ELIGIBILITY_REJECTED',
        message: 'You are not eligible to select this subject.',
      };
    }

    // Class Theory Limit Check: At most 1 active CONFIRMED theory subject per class (LAB exempt)
    if (targetSubject.type !== 'LAB') {
      const alreadyHasTheory = await hasTheoryInClass({
        facultyId,
        semesterId: targetSubject.semesterId,
        session,
      });
      if (alreadyHasTheory) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 409,
          error: 'FACULTY_CLASS_THEORY_LIMIT',
          message:
            'You have already selected a theory subject in this class. Only one theory subject per class is allowed (labs are exempt).',
        };
      }
    }

    let updatedSubject = null;
    let allocation = null;

    // 6. ATOMIC CAPACITY CHECK & UPDATE
    // Atomically push to allocatedFaculty only if current allocations length is strictly less than capacity
    updatedSubject = await Subject.findOneAndUpdate(
      {
        _id: subjectId,
        active: true,
        $expr: {
          $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'],
        },
      },
      {
        $push: {
          allocatedFaculty: {
            facultyId: faculty._id,
            facultyName: faculty.name,
            facultyEmail: faculty.email,
            facultyPhone: faculty.phoneNumber || '',
            allocationType: 'FACULTY_FCFS',
            allocatedAt: serverTimestamp,
            allocatedAtIST: serverTimestampIST,
          },
        },
      },
      {
        session,
        new: true,
      }
    );

    // If updatedSubject is null, another faculty member took the remaining capacity!
    if (!updatedSubject) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 409,
        error: 'CONFLICT_REJECTED',
        message: 'This subject has just been allocated to another faculty member.',
      };
    }

    // If capacity reached, set status to ALLOCATED
    if (updatedSubject.allocatedFaculty.length >= updatedSubject.capacity) {
      updatedSubject.status = 'ALLOCATED';
      await updatedSubject.save({ session });
    }

    // 7. CREATE AUTHORITATIVE ALLOCATION RECORD
    const allocationDocs = await Allocation.create(
      [
        {
          subjectId: targetSubject._id,
          facultyId: faculty._id,
          programId: targetSubject.programId,
          semesterId: targetSubject.semesterId,
          allocationType: 'FACULTY_FCFS',
          status: 'CONFIRMED',
          allocatedAt: serverTimestamp,
          allocatedAtIST: serverTimestampIST,
        },
      ],
      { session }
    );
    allocation = allocationDocs[0];

    // 8. CREATE IMMUTABLE AUDIT LOG
    await AuditLog.create(
      [
        {
          actorId: faculty._id,
          actorName: faculty.name,
          actorRole: 'FACULTY',
          action: 'SELECTED_SUBJECT',
          entity: 'Subject',
          entityId: targetSubject._id.toString(),
          oldValue: { status: targetSubject.status, allocatedCount: targetSubject.allocatedFaculty.length },
          newValue: { status: updatedSubject.status, allocatedCount: updatedSubject.allocatedFaculty.length },
          metadata: {
            subjectCode: targetSubject.code,
            subjectName: targetSubject.name,
            allocationId: allocation._id.toString(),
            allocationType: 'FACULTY_FCFS',
          },
          ipAddress,
          timestamp: serverTimestamp,
          timestampIST: serverTimestampIST,
        },
      ],
      { session }
    );

    // Commit Transaction
    if (session) {
      await session.commitTransaction();
    }

    // 9. REAL-TIME BROADCASTS
    broadcastSubjectStatus({
      subjectId: updatedSubject._id.toString(),
      code: updatedSubject.code,
      name: updatedSubject.name,
      status: updatedSubject.status,
      capacity: updatedSubject.capacity,
      allocatedCount: updatedSubject.allocatedFaculty.length,
      allocatedFaculty: updatedSubject.allocatedFaculty,
      lastAllocation: {
        facultyName: faculty.name,
        timeIST: serverTimestampIST,
      },
    });

    broadcastLiveActivity({
      type: 'FCFS_ALLOCATION',
      message: `${faculty.name} selected ${updatedSubject.code || updatedSubject.name}`,
      timestampIST: serverTimestampIST,
    });

    return {
      success: true,
      statusCode: 200,
      data: {
        allocationId: allocation._id,
        subjectId: updatedSubject._id,
        subjectCode: updatedSubject.code,
        subjectName: updatedSubject.name,
        allocatedAtIST: serverTimestampIST,
        allocationType: 'FACULTY_FCFS',
        status: 'CONFIRMED',
      },
    };
  } catch (error) {
    if (session) {
      await session.abortTransaction();
    } else {
      // In standalone MongoDB, roll back any partial mutations to maintain 100% parity
      try {
        if (targetSubject) {
          const revertSub = await Subject.findById(subjectId);
          if (revertSub) {
            revertSub.allocatedFaculty = revertSub.allocatedFaculty.filter(
              (af) => af.facultyId.toString() !== facultyId.toString()
            );
            if (revertSub.allocatedFaculty.length < revertSub.capacity) {
              revertSub.status = 'AVAILABLE';
            }
            await revertSub.save();
          }
        }
        if (allocation && allocation._id) {
          await Allocation.findByIdAndDelete(allocation._id);
        }
      } catch (rollbackError) {
        console.error('[Rollback Compensation Error]:', rollbackError);
      }
    }
    console.error('[FCFS Allocation Error]:', error);

    // Handle Mongo duplicate key error if concurrent insert passed initial checks
    if (error.code === 11000) {
      return {
        success: false,
        statusCode: 409,
        error: 'CONFLICT_REJECTED',
        message: 'This subject has just been allocated to another faculty member or you have already selected a subject.',
      };
    }

    return {
      success: false,
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: error.message || 'An error occurred while processing the allocation.',
    };
  } finally {
    if (session) {
      session.endSession();
    }
  }
  });
};

/**
 * Super Admin Manual Subject Allocation for leftover / unallocated subjects.
 */
export const manualAllocateSubject = async ({
  adminUser,
  facultyId,
  subjectId,
  allowFinalizedOverride = false,
  allowLimitOverride = false,
  ipAddress = '',
}) => {
  const supportsTransactions = getTransactionSupport();
  const session = supportsTransactions ? await mongoose.startSession() : null;

  if (session) {
    session.startTransaction();
  }

  try {
    const serverTimestamp = new Date();
    const serverTimestampIST = formatIST(serverTimestamp);

    // Check if allocation is finalized
    const finalizedWindow = await AllocationWindow.findOne({ status: 'FINALIZED' });
    if (finalizedWindow && !allowFinalizedOverride) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 403,
        error: 'FINALIZED_LOCKED',
        message: 'Subject allocations are finalized and frozen. Normal administrative changes are blocked unless explicit override is authorized.',
      };
    }

    const faculty = await User.findById(facultyId).session(session);
    if (!faculty || faculty.role !== 'FACULTY' || !faculty.isActive) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 404, message: 'Faculty member not found or inactive.' };
    }

    const subject = await Subject.findById(subjectId).session(session);
    if (!subject || !subject.active) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 404, message: 'Subject not found or inactive.' };
    }

    // Check faculty confirmed allocation limit (max 4)
    const settings = await SystemSettings.findOne().lean();
    const maxAllocations = settings?.maxAllocationsPerFaculty ?? 4;
    const confirmedCount = await Allocation.countDocuments({
      facultyId,
      status: 'CONFIRMED',
    }).session(session);

    if (confirmedCount >= maxAllocations && !allowLimitOverride) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 409,
        error: 'FACULTY_SUBJECT_LIMIT_REACHED',
        message: `Faculty has already reached the maximum limit of ${maxAllocations} subjects. Super Admin override is required to bypass.`,
      };
    }

    // Check if faculty already has confirmed allocation for this subject
    const alreadyAllocated = await Allocation.findOne({
      facultyId,
      subjectId,
      status: 'CONFIRMED',
    }).session(session);

    if (alreadyAllocated) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 409, message: 'Faculty member is already allocated this subject.' };
    }

    // Check class theory limit (max 1 CONFIRMED theory subject per class; LAB exempt)
    let bypassedClassTheoryLimit = false;
    if (subject.type !== 'LAB') {
      const alreadyHasTheory = await hasTheoryInClass({
        facultyId,
        semesterId: subject.semesterId,
        session,
      });
      if (alreadyHasTheory) {
        if (!allowLimitOverride) {
          if (session) await session.abortTransaction();
          return {
            success: false,
            statusCode: 409,
            error: 'FACULTY_CLASS_THEORY_LIMIT',
            message:
              'Faculty already has a theory subject in this class. Only one theory subject per class is allowed (labs are exempt). Super Admin override is required to bypass.',
          };
        }
        bypassedClassTheoryLimit = true;
      }
    }

    // Check capacity
    if (subject.allocatedFaculty.length >= subject.capacity) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 400, message: 'Subject has already reached its maximum capacity.' };
    }

    let subjectUpdated = false;
    let allocation = null;

    // Update Subject
    subject.allocatedFaculty.push({
      facultyId: faculty._id,
      facultyName: faculty.name,
      facultyEmail: faculty.email,
      facultyPhone: faculty.phoneNumber || '',
      allocationType: 'ADMIN_MANUAL',
      allocatedAt: serverTimestamp,
      allocatedAtIST: serverTimestampIST,
    });

    if (subject.allocatedFaculty.length >= subject.capacity) {
      subject.status = 'ALLOCATED';
    }
    await subject.save({ session });
    subjectUpdated = true;

    // Create authoritative Allocation record
    const allocationDocs = await Allocation.create(
      [
        {
          subjectId: subject._id,
          facultyId: faculty._id,
          programId: subject.programId,
          semesterId: subject.semesterId,
          allocationType: 'ADMIN_MANUAL',
          status: 'CONFIRMED',
          allocatedAt: serverTimestamp,
          allocatedAtIST: serverTimestampIST,
          notes: `Manually assigned by Super Admin: ${adminUser.name}`,
        },
      ],
      { session }
    );
    allocation = allocationDocs[0];

    // Audit Log
    await AuditLog.create(
      [
        {
          actorId: adminUser._id,
          actorName: adminUser.name,
          actorRole: 'SUPER ADMIN',
          action: 'MANUAL_ALLOCATION',
          entity: 'Subject',
          entityId: subject._id.toString(),
          oldValue: null,
          newValue: { facultyId: faculty._id, facultyName: faculty.name },
          metadata: {
            subjectCode: subject.code,
            subjectName: subject.name,
            allocationId: allocation._id.toString(),
            allowLimitOverride: Boolean(allowLimitOverride),
            adminOverride: allowLimitOverride ? 'SUPER_ADMIN_LIMIT_OVERRIDE' : undefined,
            bypassedClassTheoryLimit: bypassedClassTheoryLimit || undefined,
          },
          ipAddress,
          timestamp: serverTimestamp,
          timestampIST: serverTimestampIST,
        },
      ],
      { session }
    );

    if (session) {
      await session.commitTransaction();
    }

    broadcastSubjectStatus({
      subjectId: subject._id.toString(),
      code: subject.code,
      name: subject.name,
      status: subject.status,
      capacity: subject.capacity,
      allocatedCount: subject.allocatedFaculty.length,
      allocatedFaculty: subject.allocatedFaculty,
      lastAllocation: {
        facultyName: faculty.name,
        timeIST: serverTimestampIST,
      },
    });

    broadcastLiveActivity({
      type: 'MANUAL_ALLOCATION',
      message: `Admin manually assigned ${faculty.name} to ${subject.code || subject.name}`,
      timestampIST: serverTimestampIST,
    });

    return {
      success: true,
      statusCode: 200,
      data: {
        allocationId: allocation._id,
        subjectId: subject._id,
        facultyName: faculty.name,
        allocatedAtIST: serverTimestampIST,
        allocationType: 'ADMIN_MANUAL',
      },
    };
  } catch (error) {
    if (session) {
      await session.abortTransaction();
    } else {
      try {
        if (subjectUpdated) {
          const revertSub = await Subject.findById(subjectId);
          if (revertSub) {
            revertSub.allocatedFaculty = revertSub.allocatedFaculty.filter(
              (af) => af.facultyId.toString() !== facultyId.toString()
            );
            if (revertSub.allocatedFaculty.length < revertSub.capacity) {
              revertSub.status = 'AVAILABLE';
            }
            await revertSub.save();
          }
        }
        if (allocation && allocation._id) {
          await Allocation.findByIdAndDelete(allocation._id);
        }
      } catch (rollbackError) {
        console.error('[Manual Allocation Rollback Error]:', rollbackError);
      }
    }
    console.error('[Manual Allocation Error]:', error);
    return { success: false, statusCode: 500, message: error.message };
  } finally {
    if (session) session.endSession();
  }
};

/**
 * Super Admin Reassignment: Reassign an already allocated subject to a different faculty member.
 */
export const reassignSubject = async ({
  adminUser,
  subjectId,
  currentFacultyId,
  newFacultyId,
  allowFinalizedOverride = false,
  allowLimitOverride = false,
  reason = '',
  ipAddress = '',
}) => {
  const supportsTransactions = getTransactionSupport();
  const session = supportsTransactions ? await mongoose.startSession() : null;

  if (session) {
    session.startTransaction();
  }

  try {
    const serverTimestamp = new Date();
    const serverTimestampIST = formatIST(serverTimestamp);

    // Check if allocation is finalized
    const finalizedWindow = await AllocationWindow.findOne({ status: 'FINALIZED' });
    if (finalizedWindow && !allowFinalizedOverride) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 403,
        error: 'FINALIZED_LOCKED',
        message: 'Subject allocations are finalized and frozen. Normal administrative changes are blocked unless explicit override is authorized.',
      };
    }

    const newFaculty = await User.findById(newFacultyId).session(session);
    if (!newFaculty || newFaculty.role !== 'FACULTY' || !newFaculty.isActive) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 404, message: 'New faculty member not found or inactive.' };
    }

    const currentFaculty = await User.findById(currentFacultyId).session(session);

    const subject = await Subject.findById(subjectId).session(session);
    if (!subject || !subject.active) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 404, message: 'Subject not found.' };
    }

    // Check target faculty confirmed allocation limit (max 4)
    const settings = await SystemSettings.findOne().lean();
    const maxAllocations = settings?.maxAllocationsPerFaculty ?? 4;
    const targetFacultyConfirmedCount = await Allocation.countDocuments({
      facultyId: newFacultyId,
      status: 'CONFIRMED',
    }).session(session);

    if (targetFacultyConfirmedCount >= maxAllocations && !allowLimitOverride) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 409,
        error: 'FACULTY_SUBJECT_LIMIT_REACHED',
        message: `Target faculty has already reached the maximum limit of ${maxAllocations} subjects. Super Admin override is required to bypass.`,
      };
    }

    // Check if target faculty already has confirmed allocation for this subject
    const alreadyAllocated = await Allocation.findOne({
      facultyId: newFacultyId,
      subjectId,
      status: 'CONFIRMED',
    }).session(session);

    if (alreadyAllocated) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 409, message: 'New faculty member is already allocated this subject.' };
    }

    // Find the existing active allocation record
    const existingAllocation = await Allocation.findOne({
      subjectId: subject._id,
      facultyId: currentFacultyId,
      status: 'CONFIRMED',
    }).session(session);

    if (!existingAllocation) {
      if (session) await session.abortTransaction();
      return { success: false, statusCode: 404, message: 'Active allocation record for specified faculty not found.' };
    }

    // Check target faculty class theory limit (max 1 CONFIRMED theory subject per class; LAB exempt)
    // Checked before marking existingAllocation as REASSIGNED; old faculty's allocation does not count against newFacultyId
    let bypassedClassTheoryLimit = false;
    if (subject.type !== 'LAB') {
      const alreadyHasTheory = await hasTheoryInClass({
        facultyId: newFacultyId,
        semesterId: subject.semesterId,
        session,
      });
      if (alreadyHasTheory) {
        if (!allowLimitOverride) {
          if (session) await session.abortTransaction();
          return {
            success: false,
            statusCode: 409,
            error: 'FACULTY_CLASS_THEORY_LIMIT',
            message:
              'Target faculty already has a theory subject in this class. Only one theory subject per class is allowed (labs are exempt). Super Admin override is required to bypass.',
          };
        }
        bypassedClassTheoryLimit = true;
      }
    }

    // Mark previous allocation as REASSIGNED
    existingAllocation.status = 'REASSIGNED';
    existingAllocation.reassignedBy = adminUser._id;
    existingAllocation.reassignedAt = serverTimestamp;
    existingAllocation.reassignedAtIST = serverTimestampIST;
    existingAllocation.notes = reason || `Reassigned to ${newFaculty.name}`;
    await existingAllocation.save({ session });

    let subjectUpdated = false;
    let newAllocationDocs = null;

    // Remove previous faculty from Subject.allocatedFaculty and push new faculty
    subject.allocatedFaculty = subject.allocatedFaculty.filter(
      (af) => af.facultyId.toString() !== currentFacultyId.toString()
    );
    subject.allocatedFaculty.push({
      facultyId: newFaculty._id,
      facultyName: newFaculty.name,
      facultyEmail: newFaculty.email,
      facultyPhone: newFaculty.phoneNumber || '',
      allocationType: 'ADMIN_MANUAL',
      allocatedAt: serverTimestamp,
      allocatedAtIST: serverTimestampIST,
    });

    if (subject.allocatedFaculty.length >= subject.capacity) {
      subject.status = 'ALLOCATED';
    }
    await subject.save({ session });
    subjectUpdated = true;

    // Create new Allocation record
    newAllocationDocs = await Allocation.create(
      [
        {
          subjectId: subject._id,
          facultyId: newFaculty._id,
          programId: subject.programId,
          semesterId: subject.semesterId,
          allocationType: 'ADMIN_MANUAL',
          status: 'CONFIRMED',
          allocatedAt: serverTimestamp,
          allocatedAtIST: serverTimestampIST,
          previousFacultyId: currentFaculty?._id || null,
          reassignedBy: adminUser._id,
          reassignedAt: serverTimestamp,
          reassignedAtIST: serverTimestampIST,
          notes: `Reassigned from ${currentFaculty?.name || 'Previous Faculty'}. Reason: ${reason}`,
        },
      ],
      { session }
    );

    // Audit Log
    await AuditLog.create(
      [
        {
          actorId: adminUser._id,
          actorName: adminUser.name,
          actorRole: 'SUPER ADMIN',
          action: 'REASSIGNED_SUBJECT',
          entity: 'Subject',
          entityId: subject._id.toString(),
          oldValue: { facultyId: currentFacultyId, facultyName: currentFaculty?.name },
          newValue: { facultyId: newFaculty._id, facultyName: newFaculty.name },
          metadata: {
            subjectCode: subject.code,
            subjectName: subject.name,
            reason,
            allowLimitOverride: Boolean(allowLimitOverride),
            adminOverride: allowLimitOverride ? 'SUPER_ADMIN_LIMIT_OVERRIDE' : undefined,
            bypassedClassTheoryLimit: bypassedClassTheoryLimit || undefined,
          },
          ipAddress,
          timestamp: serverTimestamp,
          timestampIST: serverTimestampIST,
        },
      ],
      { session }
    );

    if (session) {
      await session.commitTransaction();
    }

    broadcastSubjectStatus({
      subjectId: subject._id.toString(),
      code: subject.code,
      name: subject.name,
      status: subject.status,
      capacity: subject.capacity,
      allocatedCount: subject.allocatedFaculty.length,
      allocatedFaculty: subject.allocatedFaculty,
      lastAllocation: {
        facultyName: newFaculty.name,
        timeIST: serverTimestampIST,
      },
    });

    broadcastLiveActivity({
      type: 'REASSIGNMENT',
      message: `Subject ${subject.code || subject.name} reassigned to ${newFaculty.name}`,
      timestampIST: serverTimestampIST,
    });

    return {
      success: true,
      statusCode: 200,
      data: {
        allocationId: newAllocationDocs[0]._id,
        subjectId: subject._id,
        newFacultyName: newFaculty.name,
        reassignedAtIST: serverTimestampIST,
      },
    };
  } catch (error) {
    if (session) {
      await session.abortTransaction();
    } else {
      try {
        if (existingAllocation) {
          existingAllocation.status = 'CONFIRMED';
          await existingAllocation.save();
        }
        if (subjectUpdated) {
          const revertSub = await Subject.findById(subjectId);
          if (revertSub && currentFaculty) {
            revertSub.allocatedFaculty = revertSub.allocatedFaculty.filter(
              (af) => af.facultyId.toString() !== newFacultyId.toString()
            );
            if (!revertSub.allocatedFaculty.some((af) => af.facultyId.toString() === currentFacultyId.toString())) {
              revertSub.allocatedFaculty.push({
                facultyId: currentFaculty._id,
                facultyName: currentFaculty.name,
                facultyEmail: currentFaculty.email,
                facultyPhone: currentFaculty.phoneNumber || '',
                allocationType: 'ADMIN_MANUAL',
                allocatedAt: existingAllocation?.allocatedAt || serverTimestamp,
                allocatedAtIST: existingAllocation?.allocatedAtIST || serverTimestampIST,
              });
            }
            if (revertSub.allocatedFaculty.length >= revertSub.capacity) {
              revertSub.status = 'ALLOCATED';
            } else {
              revertSub.status = 'AVAILABLE';
            }
            await revertSub.save();
          }
        }
        if (newAllocationDocs && newAllocationDocs[0]) {
          await Allocation.findByIdAndDelete(newAllocationDocs[0]._id);
        }
      } catch (rollbackError) {
        console.error('[Reassign Rollback Error]:', rollbackError);
      }
    }
    console.error('[Reassign Error]:', error);
    return { success: false, statusCode: 500, message: error.message };
  } finally {
    if (session) session.endSession();
  }
};

/**
 * Faculty Self-Release / Unselect Subject.
 * Releases a confirmed allocation owned by the logged-in faculty member.
 * Restores the subject to AVAILABLE so other faculty can claim it via FCFS.
 */
export const unselectSubject = async ({ facultyId, subjectId, allocationId, ipAddress = '' }) => {
  return withFacultyLock(facultyId, async () => {
    const supportsTransactions = getTransactionSupport();
    const session = supportsTransactions ? await mongoose.startSession() : null;

    if (session) {
      session.startTransaction();
    }

    let targetSubject = null;
    let allocation = null;
    let previousAllocationStatus = null;
    let subjectModified = false;

    try {
      const serverTimestamp = new Date();
      const serverTimestampIST = formatIST(serverTimestamp);

      // 1. Verify Active Allocation Window
      const activeWindow = await AllocationWindow.findOne({
        status: { $in: ['OPEN', 'CLOSING_SOON'] },
        startTime: { $lte: serverTimestamp },
        endTime: { $gte: serverTimestamp },
      });

      if (!activeWindow) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 403,
          error: 'WINDOW_NOT_OPEN',
          message: 'Subject release is not permitted because the allocation window is finalized or closed.',
        };
      }

      // 2. Fetch Faculty User
      const faculty = await User.findById(facultyId);
      if (!faculty || faculty.role !== 'FACULTY' || !faculty.isActive) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 403,
          error: 'FORBIDDEN',
          message: 'Faculty account is invalid or inactive.',
        };
      }

      // 3. Find Allocation
      let query = { status: 'CONFIRMED' };
      if (allocationId) {
        query._id = allocationId;
      } else if (subjectId) {
        query.subjectId = subjectId;
      } else {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 400,
          error: 'MISSING_PARAM',
          message: 'Either subjectId or allocationId is required to unselect.',
        };
      }

      // Query for the allocation
      allocation = await Allocation.findOne(query).session(session);

      // If allocation not found by query, check if an allocation exists for subjectId owned by someone else
      if (!allocation && subjectId) {
        const otherAlloc = await Allocation.findOne({ subjectId, status: 'CONFIRMED' }).session(session);
        if (otherAlloc && otherAlloc.facultyId.toString() !== facultyId.toString()) {
          if (session) await session.abortTransaction();
          return {
            success: false,
            statusCode: 403,
            error: 'NOT_ALLOCATION_OWNER',
            message: 'You cannot unselect another faculty member\'s subject.',
          };
        }
      }

      if (!allocation) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 404,
          error: 'ALLOCATION_NOT_FOUND',
          message: 'No active confirmed allocation found for this subject.',
        };
      }

      // 4. Verify Ownership
      if (allocation.facultyId.toString() !== facultyId.toString()) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 403,
          error: 'NOT_ALLOCATION_OWNER',
          message: 'You cannot unselect another faculty member\'s subject.',
        };
      }

      // 5. Fetch Target Subject
      targetSubject = await Subject.findById(allocation.subjectId).session(session);
      if (!targetSubject) {
        if (session) await session.abortTransaction();
        return {
          success: false,
          statusCode: 404,
          error: 'NOT_FOUND',
          message: 'Associated subject not found.',
        };
      }

      // Save previous state for compensation
      previousAllocationStatus = allocation.status;

      // 6. Update Allocation Record -> status: 'RELEASED'
      allocation.status = 'RELEASED';
      allocation.releasedAt = serverTimestamp;
      allocation.releasedAtIST = serverTimestampIST;
      allocation.notes = `Voluntarily released by ${faculty.name} at ${serverTimestampIST}`;
      await allocation.save({ session });

      // 7. Update Subject -> remove faculty from allocatedFaculty and restore AVAILABLE status
      const previousAllocatedFaculty = [...targetSubject.allocatedFaculty];
      targetSubject.allocatedFaculty = targetSubject.allocatedFaculty.filter(
        (af) => af.facultyId.toString() !== faculty._id.toString()
      );

      if (targetSubject.allocatedFaculty.length < targetSubject.capacity) {
        targetSubject.status = 'AVAILABLE';
      }
      await targetSubject.save({ session });
      subjectModified = true;

      // 8. Immutable Audit Log
      await AuditLog.create(
        [
          {
            actorId: faculty._id,
            actorName: faculty.name,
            actorRole: 'FACULTY',
            action: 'FACULTY_UNSELECTED_SUBJECT',
            entity: 'Subject',
            entityId: targetSubject._id.toString(),
            oldValue: {
              status: 'ALLOCATED',
              facultyId: faculty._id,
              facultyName: faculty.name,
              allocationStatus: previousAllocationStatus,
            },
            newValue: {
              status: targetSubject.status,
              allocatedCount: targetSubject.allocatedFaculty.length,
              allocationStatus: 'RELEASED',
            },
            metadata: {
              subjectCode: targetSubject.code,
              subjectName: targetSubject.name,
              allocationId: allocation._id.toString(),
              windowId: activeWindow._id.toString(),
              actionType: 'SELF_RELEASE',
            },
            ipAddress,
            timestamp: serverTimestamp,
            timestampIST: serverTimestampIST,
          },
        ],
        { session }
      );

      // Commit Transaction
      if (session) {
        await session.commitTransaction();
      }

      // 9. Real-Time Broadcasts
      broadcastSubjectStatus({
        subjectId: targetSubject._id.toString(),
        code: targetSubject.code,
        name: targetSubject.name,
        status: targetSubject.status,
        capacity: targetSubject.capacity,
        allocatedCount: targetSubject.allocatedFaculty.length,
        allocatedFaculty: targetSubject.allocatedFaculty,
        lastAllocation: null,
      });

      broadcastLiveActivity({
        type: 'FACULTY_RELEASE',
        message: `${faculty.name} released ${targetSubject.code || targetSubject.name}`,
        timestampIST: serverTimestampIST,
      });

      return {
        success: true,
        statusCode: 200,
        message: `Successfully released subject: ${targetSubject.code || targetSubject.name}`,
        data: {
          allocationId: allocation._id,
          subjectId: targetSubject._id,
          subjectCode: targetSubject.code,
          subjectName: targetSubject.name,
          status: targetSubject.status,
          releasedAtIST: serverTimestampIST,
        },
      };
    } catch (error) {
      if (session) {
        await session.abortTransaction();
      } else {
        // Rollback compensation in standalone mode
        try {
          if (allocation && previousAllocationStatus) {
            allocation.status = previousAllocationStatus;
            allocation.releasedAt = null;
            allocation.releasedAtIST = null;
            await allocation.save();
          }
          if (targetSubject && subjectModified) {
            const revertSub = await Subject.findById(targetSubject._id);
            if (revertSub) {
              if (!revertSub.allocatedFaculty.some((af) => af.facultyId.toString() === facultyId.toString())) {
                const fac = await User.findById(facultyId);
                revertSub.allocatedFaculty.push({
                  facultyId: fac._id,
                  facultyName: fac.name,
                  facultyEmail: fac.email,
                  facultyPhone: fac.phoneNumber || '',
                  allocationType: 'FACULTY_FCFS',
                  allocatedAt: allocation?.allocatedAt || new Date(),
                  allocatedAtIST: allocation?.allocatedAtIST || formatIST(new Date()),
                });
              }
              if (revertSub.allocatedFaculty.length >= revertSub.capacity) {
                revertSub.status = 'ALLOCATED';
              }
              await revertSub.save();
            }
          }
        } catch (rollbackError) {
          console.error('[Unselect Rollback Error]:', rollbackError);
        }
      }

      console.error('[Unselect Error]:', error);
      return {
        success: false,
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: error.message || 'An error occurred while unselecting the subject.',
      };
    } finally {
      if (session) session.endSession();
    }
  });
};

/**
 * Super Admin Unassign / Release Subject.
 * Releases an active confirmed allocation from a faculty member WITHOUT assigning it to anyone else.
 * Restores the subject to unallocated/available state.
 * Emits real-time Socket.IO broadcasts and records immutable AuditLog entry (ADMIN_UNASSIGNED_SUBJECT).
 */
export const adminUnassignSubject = async ({
  adminUser,
  allocationId,
  subjectId,
  facultyId,
  reason = '',
  action = 'FACULTY_SUBJECT_REMOVED',
  allowFinalizedOverride = false,
  ipAddress = '',
}) => {
  const supportsTransactions = getTransactionSupport();
  const session = supportsTransactions ? await mongoose.startSession() : null;

  if (session) {
    session.startTransaction();
  }

  let allocation = null;
  let targetSubject = null;
  let faculty = null;
  let previousAllocationStatus = null;
  let subjectModified = false;

  try {
    const serverTimestamp = new Date();
    const serverTimestampIST = formatIST(serverTimestamp);

    // 1. Check if finalized (require explicit override if locked)
    const finalizedWindow = await AllocationWindow.findOne({ status: 'FINALIZED' });
    if (finalizedWindow && !allowFinalizedOverride) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 403,
        error: 'FINALIZED_LOCKED',
        message: 'Subject allocations are finalized and frozen. Administrative changes require unfinalizing or authorized override.',
      };
    }

    // 2. Find Active Allocation
    let query = { status: 'CONFIRMED' };
    if (allocationId) {
      query._id = allocationId;
    } else if (subjectId && facultyId) {
      query.subjectId = subjectId;
      query.facultyId = facultyId;
    } else if (subjectId) {
      query.subjectId = subjectId;
    } else {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 400,
        error: 'MISSING_PARAM',
        message: 'Either allocationId or subjectId is required to unassign.',
      };
    }

    allocation = await Allocation.findOne(query).session(session);
    if (!allocation) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 404,
        error: 'ALLOCATION_NOT_FOUND',
        message: 'Active confirmed allocation not found.',
      };
    }

    // 3. Find Subject and Faculty
    targetSubject = await Subject.findById(allocation.subjectId).session(session);
    if (!targetSubject) {
      if (session) await session.abortTransaction();
      return {
        success: false,
        statusCode: 404,
        error: 'SUBJECT_NOT_FOUND',
        message: 'Associated subject not found.',
      };
    }

    faculty = await User.findById(allocation.facultyId).session(session);
    const facultyName = faculty ? faculty.name : 'Unknown Faculty';
    const facultyIdStr = allocation.facultyId.toString();

    previousAllocationStatus = allocation.status;

    // 4. Update Allocation Record -> status: 'RELEASED'
    allocation.status = 'RELEASED';
    allocation.releasedBy = adminUser._id;
    allocation.releasedAt = serverTimestamp;
    allocation.releasedAtIST = serverTimestampIST;
    allocation.notes = reason
      ? `Unassigned by Super Admin (${adminUser.name}). Reason: ${reason}`
      : `Unassigned by Super Admin (${adminUser.name})`;
    await allocation.save({ session });

    // 5. Update Subject -> remove faculty from allocatedFaculty and restore capacity/availability
    targetSubject.allocatedFaculty = targetSubject.allocatedFaculty.filter(
      (af) => af.facultyId.toString() !== facultyIdStr
    );

    if (targetSubject.allocatedFaculty.length < targetSubject.capacity) {
      targetSubject.status = 'AVAILABLE';
    } else {
      targetSubject.status = 'ALLOCATED';
    }
    await targetSubject.save({ session });
    subjectModified = true;

    // 6. Immutable Audit Log Entry
    const primaryAction = action || 'FACULTY_SUBJECT_REMOVED';
    const auditEntries = [
      {
        actorId: adminUser._id,
        actorName: adminUser.name,
        actorRole: 'SUPER ADMIN',
        action: primaryAction,
        entity: 'Subject',
        entityId: targetSubject._id.toString(),
        oldValue: {
          facultyId: facultyIdStr,
          facultyName,
          allocationStatus: previousAllocationStatus,
        },
        newValue: {
          facultyId: null,
          facultyName: null,
          status: targetSubject.status,
          allocatedCount: targetSubject.allocatedFaculty.length,
          allocationStatus: 'RELEASED',
        },
        metadata: {
          adminId: adminUser._id.toString(),
          actorId: adminUser._id.toString(),
          actorName: adminUser.name,
          facultyId: facultyIdStr,
          facultyName,
          subjectId: targetSubject._id.toString(),
          subjectCode: targetSubject.code,
          subjectName: targetSubject.name,
          allocationId: allocation._id.toString(),
          reason: reason || 'Released by Super Admin',
          timestamp: serverTimestamp,
        },
        ipAddress,
        timestamp: serverTimestamp,
        timestampIST: serverTimestampIST,
      },
    ];

    if (primaryAction === 'FACULTY_SUBJECT_REMOVED') {
      auditEntries.push({
        actorId: adminUser._id,
        actorName: adminUser.name,
        actorRole: 'SUPER ADMIN',
        action: 'ADMIN_RELEASED_SUBJECT',
        entity: 'Subject',
        entityId: targetSubject._id.toString(),
        oldValue: {
          facultyId: facultyIdStr,
          facultyName,
          allocationStatus: previousAllocationStatus,
        },
        newValue: {
          facultyId: null,
          facultyName: null,
          status: targetSubject.status,
          allocatedCount: targetSubject.allocatedFaculty.length,
          allocationStatus: 'RELEASED',
        },
        metadata: {
          adminId: adminUser._id.toString(),
          actorId: adminUser._id.toString(),
          actorName: adminUser.name,
          facultyId: facultyIdStr,
          facultyName,
          subjectId: targetSubject._id.toString(),
          subjectCode: targetSubject.code,
          subjectName: targetSubject.name,
          allocationId: allocation._id.toString(),
          reason: reason || 'Released by Super Admin',
          timestamp: serverTimestamp,
        },
        ipAddress,
        timestamp: serverTimestamp,
        timestampIST: serverTimestampIST,
      });
    }

    await AuditLog.create(auditEntries, { session });

    if (session) {
      await session.commitTransaction();
    }

    // 7. Real-Time Broadcasts
    broadcastSubjectStatus({
      subjectId: targetSubject._id.toString(),
      code: targetSubject.code,
      name: targetSubject.name,
      status: targetSubject.status,
      capacity: targetSubject.capacity,
      allocatedCount: targetSubject.allocatedFaculty.length,
      allocatedFaculty: targetSubject.allocatedFaculty,
      lastAllocation: null,
    });

    broadcastLiveActivity({
      type: 'ADMIN_UNASSIGN',
      message: `Super Admin unassigned ${targetSubject.code || targetSubject.name} from ${facultyName}`,
      timestampIST: serverTimestampIST,
    });

    return {
      success: true,
      statusCode: 200,
      message: `Subject ${targetSubject.code || targetSubject.name} unassigned successfully.`,
      data: {
        allocationId: allocation._id,
        subjectId: targetSubject._id,
        subjectCode: targetSubject.code,
        subjectName: targetSubject.name,
        facultyId: allocation.facultyId,
        facultyName,
        status: targetSubject.status,
        unassignedAtIST: serverTimestampIST,
      },
    };
  } catch (error) {
    if (session) {
      await session.abortTransaction();
    } else {
      // Standalone compensation rollback
      try {
        if (allocation && previousAllocationStatus) {
          allocation.status = previousAllocationStatus;
          allocation.releasedBy = null;
          allocation.releasedAt = null;
          allocation.releasedAtIST = null;
          await allocation.save();
        }
        if (targetSubject && subjectModified && faculty) {
          const revertSub = await Subject.findById(targetSubject._id);
          if (revertSub) {
            if (!revertSub.allocatedFaculty.some((af) => af.facultyId.toString() === faculty._id.toString())) {
              revertSub.allocatedFaculty.push({
                facultyId: faculty._id,
                facultyName: faculty.name,
                facultyEmail: faculty.email,
                facultyPhone: faculty.phoneNumber || '',
                allocationType: allocation.allocationType || 'FACULTY_FCFS',
                allocatedAt: allocation.allocatedAt || new Date(),
                allocatedAtIST: allocation.allocatedAtIST || formatIST(new Date()),
              });
            }
            if (revertSub.allocatedFaculty.length >= revertSub.capacity) {
              revertSub.status = 'ALLOCATED';
            } else {
              revertSub.status = 'AVAILABLE';
            }
            await revertSub.save();
          }
        }
      } catch (rollbackError) {
        console.error('[Admin Unassign Rollback Error]:', rollbackError);
      }
    }

    console.error('[Admin Unassign Error]:', error);
    return {
      success: false,
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: error.message || 'An error occurred while unassigning the subject.',
    };
  } finally {
    if (session) session.endSession();
  }
};

