import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { Subject } from '../models/Subject.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';
import { Allocation } from '../models/Allocation.js';
import { User } from '../models/User.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSettings } from '../models/SystemSettings.js';
import {
  selectSubjectFCFS,
  unselectSubject,
  manualAllocateSubject,
  reassignSubject,
} from '../services/allocation/allocationService.js';

describe('GBU-FSAP One Theory Subject Per Class Limit Tests', () => {
  const ts = Date.now();
  let adminUser = null;
  let faculty1 = null;
  let faculty1Token = '';
  let faculty2 = null;
  let faculty3 = null;
  let concFaculty = null;
  let limitFaculty = null;
  let program = null;
  let classA = null;
  let classB = null;
  let classC = null;
  let classD = null;
  let classE = null;
  let classConc = null;
  let openWindow = null;

  let theoryX = null;
  let theoryY = null;
  let theoryZ = null;
  let lab1 = null;
  let lab2 = null;
  let lab3 = null;
  let lab4 = null;
  let theoryB1 = null;
  let theoryC1 = null;
  let theoryD1 = null;
  let theoryE1 = null;
  let concTheory1 = null;
  let concTheory2 = null;
  let createdSubjects = [];
  let createdSemesters = [];
  let createdUsers = [];

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    await SystemSettings.findOneAndUpdate(
      {},
      { $set: { maxAllocationsPerFaculty: 4 } },
      { upsert: true, new: true }
    );

    const passwordHash = await bcrypt.hash('TestPass@123', 10);

    adminUser = await User.create({
      name: 'Super Admin Class Theory Tester',
      email: `sa.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-ADM-CTL-${ts}`,
      passwordHash,
      role: 'SUPER ADMIN',
      department: 'School of ICT',
      designation: 'Administrator',
      isActive: true,
    });

    faculty1 = await User.create({
      name: 'Dr. Class Theory One',
      email: `fac1.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-CTL-1-${ts}`,
      passwordHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      isActive: true,
    });
    faculty1Token = jwt.sign(
      { id: faculty1._id, email: faculty1.email, role: faculty1.role, name: faculty1.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    faculty2 = await User.create({
      name: 'Dr. Class Theory Two',
      email: `fac2.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-CTL-2-${ts}`,
      passwordHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      isActive: true,
    });

    faculty3 = await User.create({
      name: 'Dr. Class Theory Three',
      email: `fac3.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-CTL-3-${ts}`,
      passwordHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Associate Professor',
      isActive: true,
    });

    concFaculty = await User.create({
      name: 'Dr. Class Theory Race',
      email: `fac.race.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-CTL-RACE-${ts}`,
      passwordHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      isActive: true,
    });

    limitFaculty = await User.create({
      name: 'Dr. Class Theory Regression',
      email: `fac.limit.classtheory.${ts}@gbu.ac.in`,
      facultyId: `GBU-CTL-LIM-${ts}`,
      passwordHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Professor',
      isActive: true,
    });

    createdUsers = [adminUser, faculty1, faculty2, faculty3, concFaculty, limitFaculty];

    program = await Program.create({
      name: `B.Tech. Class Theory Test ${ts}`,
      code: `CTL_PROG_${ts}`,
      sheetName: `CTL-SHEET-${ts}`,
      type: 'UG',
    });

    classA = await Semester.create({ programId: program._id, semesterNumber: 5, section: 'A', academicYear: '2026-27', term: 'ODD' });
    classB = await Semester.create({ programId: program._id, semesterNumber: 5, section: 'B', academicYear: '2026-27', term: 'ODD' });
    classC = await Semester.create({ programId: program._id, semesterNumber: 5, section: 'C', academicYear: '2026-27', term: 'ODD' });
    classD = await Semester.create({ programId: program._id, semesterNumber: 5, section: 'D', academicYear: '2026-27', term: 'ODD' });
    classE = await Semester.create({ programId: program._id, semesterNumber: 5, section: 'E', academicYear: '2026-27', term: 'ODD' });
    classConc = await Semester.create({ programId: program._id, semesterNumber: 3, section: 'A', academicYear: '2026-27', term: 'ODD' });
    createdSemesters = [classA, classB, classC, classD, classE, classConc];

    await AllocationWindow.updateMany({}, { $set: { status: 'CLOSED' } });
    openWindow = await AllocationWindow.create({
      title: 'Class Theory Limit Test Window',
      academicSession: '2026-27',
      status: 'OPEN',
      startTime: new Date(Date.now() - 3600000),
      endTime: new Date(Date.now() + 3600000),
      createdBy: adminUser._id,
    });

    const mkSubject = async (rowIdx, code, name, semesterId, type = 'CORE') => {
      const sub = await Subject.create({
        code: `${code}-${ts}`,
        name,
        programId: program._id,
        semesterId,
        credits: type === 'LAB' ? 1 : 4,
        type,
        capacity: 1,
        status: 'AVAILABLE',
        allocatedFaculty: [],
        sheetName: program.sheetName,
        rowIdx,
        active: true,
      });
      createdSubjects.push(sub);
      return sub;
    };

    theoryX = await mkSubject(1, 'CTL-X', 'Operating Systems', classA._id, 'CORE');
    theoryY = await mkSubject(2, 'CTL-Y', 'Compiler Design', classA._id, 'ELECTIVE');
    theoryZ = await mkSubject(3, 'CTL-Z', 'Capstone Project', classA._id, 'PROJECT');
    lab1 = await mkSubject(4, 'CTL-L1', 'Operating Systems Lab', classA._id, 'LAB');
    lab2 = await mkSubject(5, 'CTL-L2', 'Compiler Design Lab', classA._id, 'LAB');
    lab3 = await mkSubject(6, 'CTL-L3', 'Networking Lab', classA._id, 'LAB');
    lab4 = await mkSubject(13, 'CTL-L4', 'Software Engineering Lab', classA._id, 'LAB');

    theoryB1 = await mkSubject(7, 'CTL-B1', 'Operating Systems (Sec B)', classB._id, 'CORE');
    theoryC1 = await mkSubject(8, 'CTL-C1', 'Operating Systems (Sec C)', classC._id, 'CORE');
    theoryD1 = await mkSubject(9, 'CTL-D1', 'Operating Systems (Sec D)', classD._id, 'CORE');
    theoryE1 = await mkSubject(10, 'CTL-E1', 'Operating Systems (Sec E)', classE._id, 'CORE');

    concTheory1 = await mkSubject(11, 'CTL-CONC1', 'Discrete Mathematics', classConc._id, 'CORE');
    concTheory2 = await mkSubject(12, 'CTL-CONC2', 'Data Structures', classConc._id, 'ELECTIVE');
  });

  afterAll(async () => {
    const userIds = createdUsers.map((u) => u._id);
    const subjectIds = createdSubjects.map((s) => s._id);
    if (userIds.length > 0) {
      await Allocation.deleteMany({ facultyId: { $in: userIds } });
    }
    if (subjectIds.length > 0) {
      await Allocation.deleteMany({ subjectId: { $in: subjectIds } });
      await AuditLog.deleteMany({ entityId: { $in: subjectIds.map((id) => id.toString()) } });
      await Subject.deleteMany({ _id: { $in: subjectIds } });
    }
    if (createdSemesters.length > 0) {
      await Semester.deleteMany({ _id: { $in: createdSemesters.map((s) => s._id) } });
    }
    if (program) {
      await Program.deleteOne({ _id: program._id });
    }
    if (userIds.length > 0) {
      await User.deleteMany({ _id: { $in: userIds } });
    }
    if (openWindow) {
      await AllocationWindow.deleteOne({ _id: openWindow._id });
    }
  });

  it('1. Theory X in class A succeeds; second theory Y in class A is rejected with 409 FACULTY_CLASS_THEORY_LIMIT', async () => {
    const resX = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: theoryX._id,
      ipAddress: '127.0.0.1',
    });
    expect(resX.success).toBe(true);
    expect(resX.statusCode).toBe(200);

    const resY = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({ subjectId: theoryY._id });

    expect(resY.status).toBe(409);
    expect(resY.body.success).toBe(false);
    expect(resY.body.error).toBe('FACULTY_CLASS_THEORY_LIMIT');
    expect(resY.body.message).toBe(
      'You have already selected a theory subject in this class. Only one theory subject per class is allowed (labs are exempt).'
    );

    const unchangedY = await Subject.findById(theoryY._id);
    expect(unchangedY.status).toBe('AVAILABLE');
    expect(unchangedY.allocatedFaculty).toHaveLength(0);
  });

  it('2. Multiple LAB subjects (2 labs) in class A are allowed alongside an existing theory subject', async () => {
    const resL1 = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: lab1._id,
      ipAddress: '127.0.0.1',
    });
    expect(resL1.success).toBe(true);
    expect(resL1.statusCode).toBe(200);

    const resL2 = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: lab2._id,
      ipAddress: '127.0.0.1',
    });
    expect(resL2.success).toBe(true);
    expect(resL2.statusCode).toBe(200);
  });

  it('3. Multiple labs without theory and theory after lab in class A are allowed', async () => {
    const resLabOnly1 = await selectSubjectFCFS({
      facultyId: faculty2._id,
      subjectId: lab3._id,
      ipAddress: '127.0.0.1',
    });
    expect(resLabOnly1.success).toBe(true);
    expect(resLabOnly1.statusCode).toBe(200);

    const resLabOnly2 = await selectSubjectFCFS({
      facultyId: faculty2._id,
      subjectId: lab4._id,
      ipAddress: '127.0.0.1',
    });
    expect(resLabOnly2.success).toBe(true);
    expect(resLabOnly2.statusCode).toBe(200);

    const resTheory = await selectSubjectFCFS({
      facultyId: faculty2._id,
      subjectId: theoryZ._id,
      ipAddress: '127.0.0.1',
    });
    expect(resTheory.success).toBe(true);
    expect(resTheory.statusCode).toBe(200);
  });

  it('4. Theory subject in class B is allowed even when faculty holds theory X in class A', async () => {
    const resB = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: theoryB1._id,
      ipAddress: '127.0.0.1',
    });
    expect(resB.success).toBe(true);
    expect(resB.statusCode).toBe(200);
  });

  it('5. Another faculty can select theory Y in class A', async () => {
    const resOther = await selectSubjectFCFS({
      facultyId: faculty3._id,
      subjectId: theoryY._id,
      ipAddress: '127.0.0.1',
    });
    expect(resOther.success).toBe(true);
    expect(resOther.statusCode).toBe(200);
  });

  it('6. After unselecting theory X in class A, theory Y becomes selectable in class A', async () => {
    const releaseY = await unselectSubject({
      facultyId: faculty3._id,
      subjectId: theoryY._id,
      ipAddress: '127.0.0.1',
    });
    expect(releaseY.success).toBe(true);

    const unselectX = await unselectSubject({
      facultyId: faculty1._id,
      subjectId: theoryX._id,
      ipAddress: '127.0.0.1',
    });
    expect(unselectX.success).toBe(true);

    const selectY = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: theoryY._id,
      ipAddress: '127.0.0.1',
    });
    expect(selectY.success).toBe(true);
    expect(selectY.statusCode).toBe(200);
  });

  it('7. Super Admin manualAllocate and reassign enforce the rule (409) unless allowLimitOverride is true', async () => {
    // Release theoryB1 & labs from faculty1 so total count is 1 (under 4-subject limit) and only theoryY in classA is held
    await unselectSubject({ facultyId: faculty1._id, subjectId: theoryB1._id });
    await unselectSubject({ facultyId: faculty1._id, subjectId: lab1._id });
    await unselectSubject({ facultyId: faculty1._id, subjectId: lab2._id });

    // Manual allocate theoryX (classA) to faculty1 without override -> 409 FACULTY_CLASS_THEORY_LIMIT
    const manualFail = await manualAllocateSubject({
      adminUser,
      facultyId: faculty1._id,
      subjectId: theoryX._id,
      allowLimitOverride: false,
      ipAddress: '127.0.0.1',
    });
    expect(manualFail.success).toBe(false);
    expect(manualFail.statusCode).toBe(409);
    expect(manualFail.error).toBe('FACULTY_CLASS_THEORY_LIMIT');

    // Manual allocate theoryX (classA) to faculty1 WITH allowLimitOverride: true -> 200
    const manualOverride = await manualAllocateSubject({
      adminUser,
      facultyId: faculty1._id,
      subjectId: theoryX._id,
      allowLimitOverride: true,
      ipAddress: '127.0.0.1',
    });
    expect(manualOverride.success).toBe(true);
    expect(manualOverride.statusCode).toBe(200);

    const manualAudit = await AuditLog.findOne({
      entityId: theoryX._id.toString(),
      action: 'MANUAL_ALLOCATION',
    }).sort({ timestamp: -1 });
    expect(manualAudit).toBeDefined();
    expect(manualAudit.metadata.allowLimitOverride).toBe(true);
    expect(manualAudit.metadata.bypassedClassTheoryLimit).toBe(true);

    // Release theoryX and give theoryX to faculty3, then test reassign to faculty1
    await Allocation.deleteOne({ _id: manualOverride.data.allocationId });
    await Subject.findByIdAndUpdate(theoryX._id, {
      $set: { allocatedFaculty: [], status: 'AVAILABLE' },
    });

    const assignF3 = await selectSubjectFCFS({
      facultyId: faculty3._id,
      subjectId: theoryX._id,
      ipAddress: '127.0.0.1',
    });
    expect(assignF3.success).toBe(true);

    // Reassign theoryX (classA) from faculty3 -> faculty1 (who holds theoryY in classA) without override -> 409
    const reassignFail = await reassignSubject({
      adminUser,
      subjectId: theoryX._id,
      currentFacultyId: faculty3._id,
      newFacultyId: faculty1._id,
      allowLimitOverride: false,
      reason: 'Testing class theory limit',
      ipAddress: '127.0.0.1',
    });
    expect(reassignFail.success).toBe(false);
    expect(reassignFail.statusCode).toBe(409);
    expect(reassignFail.error).toBe('FACULTY_CLASS_THEORY_LIMIT');

    // Reassign theoryX from faculty3 -> faculty1 WITH allowLimitOverride: true -> 200
    const reassignOverride = await reassignSubject({
      adminUser,
      subjectId: theoryX._id,
      currentFacultyId: faculty3._id,
      newFacultyId: faculty1._id,
      allowLimitOverride: true,
      reason: 'Dean approved override',
      ipAddress: '127.0.0.1',
    });
    expect(reassignOverride.success).toBe(true);
    expect(reassignOverride.statusCode).toBe(200);

    const reassignAudit = await AuditLog.findOne({
      entityId: theoryX._id.toString(),
      action: 'REASSIGNED_SUBJECT',
    }).sort({ timestamp: -1 });
    expect(reassignAudit).toBeDefined();
    expect(reassignAudit.metadata.allowLimitOverride).toBe(true);
    expect(reassignAudit.metadata.bypassedClassTheoryLimit).toBe(true);

    // Old faculty's allocation being reassigned does not count against new faculty (faculty3 has 0 in classA now)
    const reassignToCleanFaculty = await reassignSubject({
      adminUser,
      subjectId: theoryX._id,
      currentFacultyId: faculty1._id,
      newFacultyId: faculty3._id,
      allowLimitOverride: false,
      reason: 'Reassign to clean faculty',
      ipAddress: '127.0.0.1',
    });
    expect(reassignToCleanFaculty.success).toBe(true);
    expect(reassignToCleanFaculty.statusCode).toBe(200);

    // Cleanup allocations from this test so subsequent tests have clean subjects
    await Allocation.deleteMany({
      subjectId: { $in: [theoryX._id, theoryY._id] },
      status: 'CONFIRMED',
    });
    await Subject.updateMany(
      { _id: { $in: [theoryX._id, theoryY._id] } },
      { $set: { allocatedFaculty: [], status: 'AVAILABLE' } }
    );
  });

  it('8. Concurrent Promise.all of 2 theory selects by the same faculty in the same class allows exactly one', async () => {
    const [res1, res2] = await Promise.all([
      selectSubjectFCFS({
        facultyId: concFaculty._id,
        subjectId: concTheory1._id,
        ipAddress: '127.0.0.1',
      }),
      selectSubjectFCFS({
        facultyId: concFaculty._id,
        subjectId: concTheory2._id,
        ipAddress: '127.0.0.1',
      }),
    ]);

    const successes = [res1, res2].filter((r) => r.success === true);
    const failures = [res1, res2].filter((r) => r.success === false);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].statusCode).toBe(409);
    expect(failures[0].error).toBe('FACULTY_CLASS_THEORY_LIMIT');

    const confirmedCount = await Allocation.countDocuments({
      facultyId: concFaculty._id,
      semesterId: classConc._id,
      status: 'CONFIRMED',
    });
    expect(confirmedCount).toBe(1);
  });

  it('9. Regression: 4-subject limit still returns FACULTY_SUBJECT_LIMIT_REACHED when 4 subjects are in 4 different classes', async () => {
    const fourSubjects = [theoryX, theoryB1, theoryC1, theoryD1];
    for (const sub of fourSubjects) {
      const res = await selectSubjectFCFS({
        facultyId: limitFaculty._id,
        subjectId: sub._id,
        ipAddress: '127.0.0.1',
      });
      expect(res.success).toBe(true);
      expect(res.statusCode).toBe(200);
    }

    const fifthRes = await selectSubjectFCFS({
      facultyId: limitFaculty._id,
      subjectId: theoryE1._id,
      ipAddress: '127.0.0.1',
    });
    expect(fifthRes.success).toBe(false);
    expect(fifthRes.statusCode).toBe(409);
    expect(fifthRes.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');
  });
});
