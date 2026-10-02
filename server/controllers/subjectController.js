import { Subject } from '../models/Subject.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';
import { Allocation } from '../models/Allocation.js';
import { AuditLog } from '../models/AuditLog.js';
import { formatIST } from '../utils/istTime.js';

export const getLiveSubjectSheet = async (req, res, next) => {
  try {
    const { programId, semesterNumber, status, search } = req.query;

    const filter = { active: true };

    if (programId) filter.programId = programId;
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { code: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
      ];
    }

    let query = Subject.find(filter)
      .populate('programId', 'name code sheetName type')
      .populate('semesterId', 'semesterNumber term academicYear batch section studentStrength')
      .sort({ sheetName: 1, rowIdx: 1 });

    const subjects = await query;

    // Filter by semesterNumber if requested
    const filteredSubjects = semesterNumber
      ? subjects.filter((s) => s.semesterId?.semesterNumber === parseInt(semesterNumber, 10))
      : subjects;

    return res.status(200).json({
      success: true,
      count: filteredSubjects.length,
      subjects: filteredSubjects,
    });
  } catch (error) {
    next(error);
  }
};

export const createSubject = async (req, res, next) => {
  try {
    const { code, name, programId, semesterId, credits, capacity, type, eligibleDepartments } = req.body;

    if (!name || !programId || !semesterId) {
      return res.status(400).json({
        success: false,
        message: 'Name, programId, and semesterId are required.',
      });
    }

    const program = await Program.findById(programId);
    if (!program) {
      return res.status(404).json({ success: false, message: 'Program not found.' });
    }

    // Determine rowIdx for newly added subject
    const maxSubject = await Subject.findOne({ sheetName: program.sheetName }).sort({ rowIdx: -1 });
    const nextRow = (maxSubject?.rowIdx || 10) + 1;

    const subject = await Subject.create({
      code: code || '',
      name,
      programId,
      semesterId,
      credits: credits || 3,
      capacity: capacity || 1,
      type: type || 'CORE',
      eligibleDepartments: eligibleDepartments || [],
      sheetName: program.sheetName,
      rowIdx: nextRow,
      status: 'AVAILABLE',
      active: true,
    });

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'CREATE_SUBJECT',
      entity: 'Subject',
      entityId: subject._id.toString(),
      newValue: subject.toObject(),
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });

    return res.status(201).json({
      success: true,
      message: 'Subject created successfully.',
      subject,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSubject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { code, name, credits, capacity, eligibleDepartments, status } = req.body;

    const subject = await Subject.findById(id);
    if (!subject || !subject.active) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const oldValue = subject.toObject();

    if (code !== undefined) subject.code = code;
    if (name !== undefined) subject.name = name;
    if (credits !== undefined) subject.credits = credits;
    if (capacity !== undefined) subject.capacity = capacity;
    if (eligibleDepartments !== undefined) subject.eligibleDepartments = eligibleDepartments;
    if (status !== undefined) subject.status = status;

    await subject.save();

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'UPDATE_SUBJECT',
      entity: 'Subject',
      entityId: subject._id.toString(),
      oldValue,
      newValue: subject.toObject(),
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });

    return res.status(200).json({
      success: true,
      message: 'Subject updated successfully.',
      subject,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSubject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const subject = await Subject.findById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    // Check if active confirmed allocations exist
    const hasAllocations = await Allocation.countDocuments({ subjectId: id, status: 'CONFIRMED' });
    if (hasAllocations > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete subject with active confirmed allocations. Please reassign or release allocations first.',
      });
    }

    subject.active = false;
    await subject.save();

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'DELETE_SUBJECT',
      entity: 'Subject',
      entityId: id,
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });

    return res.status(200).json({
      success: true,
      message: 'Subject removed successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const getPrograms = async (req, res, next) => {
  try {
    const programs = await Program.find({ isActive: true }).sort({ name: 1 });
    return res.status(200).json({ success: true, programs });
  } catch (error) {
    next(error);
  }
};

export const getSemesters = async (req, res, next) => {
  try {
    const { programId } = req.query;
    const filter = {};
    if (programId) filter.programId = programId;

    const semesters = await Semester.find(filter)
      .populate('programId', 'name code')
      .sort({ semesterNumber: 1, section: 1 });

    return res.status(200).json({ success: true, semesters });
  } catch (error) {
    next(error);
  }
};
