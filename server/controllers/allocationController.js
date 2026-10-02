import { Subject } from '../models/Subject.js';
import { Allocation } from '../models/Allocation.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  selectSubjectFCFS,
  unselectSubject,
  manualAllocateSubject,
  reassignSubject,
  adminUnassignSubject,
} from '../services/allocation/allocationService.js';
import { broadcastWindowUpdated, broadcastLiveActivity } from '../sockets/socketHandler.js';
import { formatIST } from '../utils/istTime.js';

export const handleSelectSubject = async (req, res, next) => {
  try {
    const { subjectId } = req.body;
    if (!subjectId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_SUBJECT_ID',
        message: 'Please provide subjectId to allocate.',
      });
    }

    const result = await selectSubjectFCFS({
      facultyId: req.user._id,
      subjectId,
      ipAddress: req.ip,
    });

    return res.status(result.statusCode).json(result);
  } catch (error) {
    next(error);
  }
};

export const handleUnselectSubject = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId || req.params.subjectId || req.query.subjectId;
    const allocationId = req.body.allocationId || req.params.allocationId || req.query.allocationId;

    if (!subjectId && !allocationId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_PARAM',
        message: 'Please provide subjectId or allocationId to unselect.',
      });
    }

    const result = await unselectSubject({
      facultyId: req.user._id,
      subjectId,
      allocationId,
      ipAddress: req.ip,
    });

    return res.status(result.statusCode).json(result);
  } catch (error) {
    next(error);
  }
};

export const handleManualAllocate = async (req, res, next) => {
  try {
    const { facultyId, subjectId, allowFinalizedOverride, allowLimitOverride } = req.body;
    if (!facultyId || !subjectId) {
      return res.status(400).json({
        success: false,
        message: 'Both facultyId and subjectId are required.',
      });
    }

    const result = await manualAllocateSubject({
      adminUser: req.user,
      facultyId,
      subjectId,
      allowFinalizedOverride: Boolean(allowFinalizedOverride),
      allowLimitOverride: Boolean(allowLimitOverride),
      ipAddress: req.ip,
    });

    return res.status(result.statusCode).json(result);
  } catch (error) {
    next(error);
  }
};

export const handleReassign = async (req, res, next) => {
  try {
    const { subjectId, currentFacultyId, newFacultyId, reason, allowFinalizedOverride, allowLimitOverride } = req.body;
    if (!subjectId || !currentFacultyId || !newFacultyId) {
      return res.status(400).json({
        success: false,
        message: 'subjectId, currentFacultyId, and newFacultyId are required.',
      });
    }

    const result = await reassignSubject({
      adminUser: req.user,
      subjectId,
      currentFacultyId,
      newFacultyId,
      reason,
      allowFinalizedOverride: Boolean(allowFinalizedOverride),
      allowLimitOverride: Boolean(allowLimitOverride),
      ipAddress: req.ip,
    });

    return res.status(result.statusCode).json(result);
  } catch (error) {
    next(error);
  }
};

export const handleAdminUnassign = async (req, res, next) => {
  try {
    const { allocationId, subjectId, facultyId, reason, allowFinalizedOverride, action } = req.body;
    if (!allocationId && !subjectId) {
      return res.status(400).json({
        success: false,
        message: 'Either allocationId or subjectId is required to unassign.',
      });
    }

    const result = await adminUnassignSubject({
      adminUser: req.user,
      allocationId,
      subjectId,
      facultyId,
      reason,
      action: action || 'FACULTY_SUBJECT_REMOVED',
      allowFinalizedOverride: Boolean(allowFinalizedOverride),
      ipAddress: req.ip,
    });

    return res.status(result.statusCode).json(result);
  } catch (error) {
    next(error);
  }
};

export const handleFinalizeAllocations = async (req, res, next) => {
  try {
    const activeWindow = await AllocationWindow.findOne({
      status: { $in: ['OPEN', 'CLOSING_SOON', 'CLOSED'] },
    }).sort({ createdAt: -1 });

    if (!activeWindow) {
      return res.status(400).json({
        success: false,
        message: 'No active or closed allocation window available to finalize.',
      });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    // Compute summary snapshot
    const totalSubjects = await Subject.countDocuments({ active: true });
    const allocatedSubjects = await Subject.countDocuments({
      active: true,
      $expr: { $gte: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
    });
    const unallocatedSubjects = totalSubjects - allocatedSubjects;
    const fcfsAllocations = await Allocation.countDocuments({ status: 'CONFIRMED', allocationType: 'FACULTY_FCFS' });
    const manualAllocations = await Allocation.countDocuments({ status: 'CONFIRMED', allocationType: 'ADMIN_MANUAL' });

    activeWindow.status = 'FINALIZED';
    activeWindow.finalizedAt = now;
    activeWindow.finalizedAtIST = nowIST;
    activeWindow.finalizedBy = req.user._id;
    activeWindow.summarySnapshot = {
      totalSubjects,
      allocatedSubjects,
      unallocatedSubjects,
      fcfsAllocations,
      manualAllocations,
    };
    await activeWindow.save();

    // Lock all subjects
    await Subject.updateMany({ active: true }, { $set: { status: 'LOCKED' } });

    // Audit log
    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'FINALIZE_ALLOCATION',
      entity: 'AllocationWindow',
      entityId: activeWindow._id.toString(),
      metadata: activeWindow.summarySnapshot,
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    broadcastWindowUpdated({
      windowId: activeWindow._id,
      status: 'FINALIZED',
      finalizedAtIST: nowIST,
      summary: activeWindow.summarySnapshot,
    });

    broadcastLiveActivity({
      type: 'FINALIZED',
      message: `Super Admin finalized all subject allocations. Portal is now frozen.`,
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: 'Subject allocations have been finalized and frozen successfully.',
      window: activeWindow,
    });
  } catch (error) {
    next(error);
  }
};

export const handleUnfinalizeAllocations = async (req, res, next) => {
  try {
    const activeWindow = await AllocationWindow.findOne().sort({ createdAt: -1 });

    if (!activeWindow) {
      return res.status(404).json({
        success: false,
        error: 'NO_WINDOW_FOUND',
        message: 'No allocation window found.',
      });
    }

    if (activeWindow.status !== 'FINALIZED') {
      return res.status(409).json({
        success: false,
        error: 'NOT_FINALIZED',
        message: 'Only a finalized allocation window can be reopened.',
      });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    // 1. Transition window to OPEN & clear finalized metadata
    activeWindow.status = 'OPEN';
    activeWindow.finalizedAt = null;
    activeWindow.finalizedAtIST = null;
    activeWindow.finalizedBy = null;

    // Ensure valid start and end times for FCFS logic
    if (activeWindow.startTime > now) {
      activeWindow.startTime = now;
    }
    if (activeWindow.endTime <= now) {
      activeWindow.endTime = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hours
    }

    await activeWindow.save();

    // 2. Restore subject status WITHOUT modifying or deleting allocations
    // Fully allocated subjects -> 'ALLOCATED'
    await Subject.updateMany(
      {
        active: true,
        $expr: { $gte: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
      },
      { $set: { status: 'ALLOCATED' } }
    );

    // Unallocated or partially available subjects -> 'AVAILABLE'
    await Subject.updateMany(
      {
        active: true,
        $expr: { $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
      },
      { $set: { status: 'AVAILABLE' } }
    );

    // 3. Compute accurate allocation statistics at time of reopening
    const totalSubjects = await Subject.countDocuments({ active: true });
    const allocatedSubjects = await Subject.countDocuments({
      active: true,
      $expr: { $gte: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
    });
    const unallocatedSubjects = totalSubjects - allocatedSubjects;
    const fcfsAllocations = await Allocation.countDocuments({
      status: 'CONFIRMED',
      allocationType: 'FACULTY_FCFS',
    });
    const manualAllocations = await Allocation.countDocuments({
      status: 'CONFIRMED',
      allocationType: 'ADMIN_MANUAL',
    });

    const statsMetadata = {
      previousStatus: 'FINALIZED',
      newStatus: 'OPEN',
      totalSubjects,
      allocatedSubjects,
      unallocatedSubjects,
      fcfsAllocations,
      manualAllocations,
    };

    // 4. Audit Log (Preserving previous FINALIZE_ALLOCATION records)
    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'ALLOCATION_WINDOW_REOPENED',
      entity: 'AllocationWindow',
      entityId: activeWindow._id.toString(),
      oldValue: { status: 'FINALIZED' },
      newValue: { status: 'OPEN' },
      metadata: statsMetadata,
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    // 5. Broadcast Socket.IO events
    broadcastWindowUpdated({
      windowId: activeWindow._id,
      status: 'OPEN',
      startTime: activeWindow.startTime,
      endTime: activeWindow.endTime,
      serverTimeIST: nowIST,
      isWindowOpen: true,
      summary: statsMetadata,
    });

    broadcastLiveActivity({
      type: 'WINDOW_UPDATE',
      message: 'Super Admin reopened the allocation window. FCFS selection is now active again.',
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: 'Allocation window has been unfinalized and reopened successfully. Existing allocations preserved.',
      window: activeWindow,
      stats: statsMetadata,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyAllocations = async (req, res, next) => {
  try {
    const allocations = await Allocation.find({ facultyId: req.user._id })
      .populate('subjectId')
      .populate('programId')
      .populate('semesterId')
      .sort({ allocatedAt: -1 });

    const confirmedCount = allocations.filter((a) => a.status === 'CONFIRMED').length;
    const maxLimit = 4;
    const isLimitReached = confirmedCount >= maxLimit;

    return res.status(200).json({
      success: true,
      allocations,
      confirmedCount,
      maxLimit,
      isLimitReached,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllAllocations = async (req, res, next) => {
  try {
    const { status, programId, semesterId, type } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (programId) filter.programId = programId;
    if (semesterId) filter.semesterId = semesterId;
    if (type) filter.allocationType = type;

    const allocations = await Allocation.find(filter)
      .populate('facultyId', 'name email facultyId department designation phoneNumber')
      .populate('subjectId')
      .populate('programId')
      .populate('semesterId')
      .sort({ allocatedAt: -1 });

    return res.status(200).json({
      success: true,
      allocations,
    });
  } catch (error) {
    next(error);
  }
};

export const getUnallocatedSubjects = async (req, res, next) => {
  try {
    const subjects = await Subject.find({
      active: true,
      $expr: {
        $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'],
      },
    })
      .populate('programId')
      .populate('semesterId')
      .sort({ sheetName: 1, rowIdx: 1 });

    return res.status(200).json({
      success: true,
      subjects,
    });
  } catch (error) {
    next(error);
  }
};
