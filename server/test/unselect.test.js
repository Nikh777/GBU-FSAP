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
} from '../services/allocation/allocationService.js';

describe('GBU-FSAP Faculty Unselect & Release Subject Action Tests', () => {
  let adminUser = null;
  let adminToken = '';
  let faculty1 = null;
  let facultyToken1 = '';
  let faculty2 = null;
  let facultyToken2 = '';
  let program = null;
  let semester = null;
  let testSemesters = [];
  let testSubjects = [];
  let openWindow = null;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // Ensure system settings maxAllocationsPerFaculty = 4
    await SystemSettings.findOneAndUpdate(
      {},
      { $set: { maxAllocationsPerFaculty: 4 } },
      { upsert: true, new: true }
    );

    // Drop legacy index if present
    try {
      await Allocation.collection.dropIndex('facultyId_1_status_1');
    } catch {}

    // Program & Semester
    program = await Program.findOne();
    if (!program) {
      program = await Program.create({
        name: 'B.Tech. Computer Science & Engineering',
        code: `BTECH_CSE_${Date.now()}`,
        sheetName: 'B.Tech. (CSE)',
        type: 'UG',
      });
    }

    testSemesters = [];
    for (const section of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const sem = await Semester.create({
        programId: program._id,
        semesterNumber: 5,
        section,
        academicYear: '2025-26',
        term: 'ODD',
      });
      testSemesters.push(sem);
    }
    semester = testSemesters[0];

    // Super Admin
    const adminHash = await bcrypt.hash('Admin@123456', 10);
    adminUser = await User.findOneAndUpdate(
      { email: 'superadmin.unselect.test@gbu.ac.in' },
      {
        $setOnInsert: {
          name: 'Super Admin Unselect Tester',
          email: 'superadmin.unselect.test@gbu.ac.in',
          facultyId: 'GBU-ADM-UNSEL',
          passwordHash: adminHash,
          role: 'SUPER ADMIN',
          department: 'School of ICT',
          designation: 'Administrator',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    adminToken = jwt.sign(
      { id: adminUser._id, email: adminUser.email, role: adminUser.role, name: adminUser.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // Faculty 1
    const facultyHash = await bcrypt.hash('Faculty@123456', 10);
    faculty1 = await User.findOneAndUpdate(
      { email: 'dr.unselect1@gbu.ac.in' },
      {
        $setOnInsert: {
          name: 'Dr. Nitin Allocator',
          email: 'dr.unselect1@gbu.ac.in',
          facultyId: 'GBU-FAC-UNSEL1',
          passwordHash: facultyHash,
          role: 'FACULTY',
          department: 'School of ICT',
          designation: 'Assistant Professor',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    facultyToken1 = jwt.sign(
      { id: faculty1._id, email: faculty1.email, role: faculty1.role, name: faculty1.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // Faculty 2
    faculty2 = await User.findOneAndUpdate(
      { email: 'dr.unselect2@gbu.ac.in' },
      {
        $setOnInsert: {
          name: 'Dr. Amit Observer',
          email: 'dr.unselect2@gbu.ac.in',
          facultyId: 'GBU-FAC-UNSEL2',
          passwordHash: facultyHash,
          role: 'FACULTY',
          department: 'School of ICT',
          designation: 'Associate Professor',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    facultyToken2 = jwt.sign(
      { id: faculty2._id, email: faculty2.email, role: faculty2.role, name: faculty2.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // Clear prior allocations for both test faculties
    await Allocation.deleteMany({ facultyId: { $in: [faculty1._id, faculty2._id] } });

    // Open Allocation Window
    await AllocationWindow.updateMany({}, { $set: { status: 'CLOSED' } });
    openWindow = await AllocationWindow.create({
      title: 'Unselect Feature Test Window',
      academicYear: '2025-26',
      semesterType: 'ODD',
      startTime: new Date(Date.now() - 3600000),
      endTime: new Date(Date.now() + 3600000),
      status: 'OPEN',
      createdBy: adminUser._id,
    });

    // Create 6 isolated test subjects
    const ts = Date.now();
    testSubjects = [];
    for (let i = 1; i <= 6; i++) {
      const sub = await Subject.create({
        code: `UNSEL-${ts % 10000}-${i}`,
        name: `Database & System Architecture ${i}`,
        sheetName: program.sheetName,
        programId: program._id,
        semesterId: testSemesters[i - 1]._id,
        rowIdx: 4000 + i,
        credits: 4,
        type: 'CORE',
        capacity: 1,
        status: 'AVAILABLE',
        active: true,
        allocatedFaculty: [],
      });
      testSubjects.push(sub);
    }
  });

  afterAll(async () => {
    if (faculty1) {
      await Allocation.deleteMany({ facultyId: faculty1._id });
      await User.deleteOne({ _id: faculty1._id });
    }
    if (faculty2) {
      await Allocation.deleteMany({ facultyId: faculty2._id });
      await User.deleteOne({ _id: faculty2._id });
    }
    if (adminUser) {
      await User.deleteOne({ _id: adminUser._id });
    }
    if (testSubjects.length > 0) {
      const ids = testSubjects.map((s) => s._id);
      await Allocation.deleteMany({ subjectId: { $in: ids } });
      await Subject.deleteMany({ _id: { $in: ids } });
    }
    if (testSemesters.length > 0) {
      await Semester.deleteMany({ _id: { $in: testSemesters.map((s) => s._id) } });
    }
    if (openWindow) {
      await AllocationWindow.deleteOne({ _id: openWindow._id });
    }
  });

  it('1. Faculty can select a subject, then unselect their own confirmed subject', async () => {
    // Select Subject 0
    const selectRes = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: testSubjects[0]._id,
      ipAddress: '127.0.0.1',
    });
    expect(selectRes.success).toBe(true);

    const countBefore = await Allocation.countDocuments({
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(countBefore).toBe(1);

    // Call Unselect endpoint
    const unselectRes = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[0]._id });

    expect(unselectRes.status).toBe(200);
    expect(unselectRes.body.success).toBe(true);
    expect(unselectRes.body.data.status).toBe('AVAILABLE');
  });

  it('2. Unselect returns the subject to AVAILABLE with empty allocatedFaculty', async () => {
    const updatedSub = await Subject.findById(testSubjects[0]._id);
    expect(updatedSub.status).toBe('AVAILABLE');
    expect(updatedSub.allocatedFaculty).toHaveLength(0);
  });

  it('3. Faculty selection count decreases and released allocation does not count toward limit', async () => {
    const countAfter = await Allocation.countDocuments({
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(countAfter).toBe(0);

    const releasedAlloc = await Allocation.findOne({
      subjectId: testSubjects[0]._id,
      facultyId: faculty1._id,
      status: 'RELEASED',
    });
    expect(releasedAlloc).toBeDefined();
    expect(releasedAlloc.releasedAt).toBeDefined();
    expect(releasedAlloc.releasedAtIST).toBeDefined();
  });

  it('4. Faculty CANNOT unselect another faculty member\'s subject — returns HTTP 403 NOT_ALLOCATION_OWNER', async () => {
    // Faculty 1 selects Subject 1
    const selectRes = await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: testSubjects[1]._id,
      ipAddress: '127.0.0.1',
    });
    expect(selectRes.success).toBe(true);

    // Faculty 2 attempts to unselect Faculty 1's subject
    const unselectRes = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken2}`)
      .send({ subjectId: testSubjects[1]._id });

    expect(unselectRes.status).toBe(403);
    expect(unselectRes.body.success).toBe(false);
    expect(unselectRes.body.error).toBe('NOT_ALLOCATION_OWNER');

    // Verify Faculty 1's allocation is still CONFIRMED
    const stillConfirmed = await Allocation.findOne({
      subjectId: testSubjects[1]._id,
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(stillConfirmed).toBeDefined();

    // Clean up Subject 1
    await unselectSubject({
      facultyId: faculty1._id,
      subjectId: testSubjects[1]._id,
    });
  });

  it('5. Audit log is created with action FACULTY_UNSELECTED_SUBJECT', async () => {
    const audit = await AuditLog.findOne({
      actorId: faculty1._id,
      action: 'FACULTY_UNSELECTED_SUBJECT',
      entityId: testSubjects[0]._id.toString(),
    });

    expect(audit).toBeDefined();
    expect(audit.actorName).toBe(faculty1.name);
    expect(audit.oldValue.status).toBe('ALLOCATED');
    expect(audit.newValue.status).toBe('AVAILABLE');
  });

  it('6. Another faculty can claim the released subject through FCFS', async () => {
    // Subject 0 was released by Faculty 1
    // Faculty 2 should now be able to select Subject 0
    const selectRes = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${facultyToken2}`)
      .send({ subjectId: testSubjects[0]._id });

    expect(selectRes.status).toBe(200);
    expect(selectRes.body.success).toBe(true);

    const sub = await Subject.findById(testSubjects[0]._id);
    expect(sub.status).toBe('ALLOCATED');
    expect(sub.allocatedFaculty[0].facultyId.toString()).toBe(faculty2._id.toString());

    // Clean up Faculty 2's allocation
    await unselectSubject({
      facultyId: faculty2._id,
      subjectId: testSubjects[0]._id,
    });
  });

  it('7. Faculty can select another subject after releasing one (4-subject limit integration)', async () => {
    // Allocate 4 subjects to Faculty 1 to reach limit
    for (let k = 0; k < 4; k++) {
      const r = await selectSubjectFCFS({
        facultyId: faculty1._id,
        subjectId: testSubjects[k]._id,
      });
      expect(r.success).toBe(true);
    }

    let count = await Allocation.countDocuments({
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(4);

    // Try selecting 5th -> 409 limit reached
    const failFifth = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[4]._id });
    expect(failFifth.status).toBe(409);
    expect(failFifth.body.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');

    // Faculty unselects Subject 0
    const unsel = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[0]._id });
    expect(unsel.status).toBe(200);

    count = await Allocation.countDocuments({
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(3);

    // Now faculty can select Subject 4!
    const selectNow = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[4]._id });
    expect(selectNow.status).toBe(200);
    expect(selectNow.body.success).toBe(true);

    count = await Allocation.countDocuments({
      facultyId: faculty1._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(4);
  });

  it('8. Unselect is rejected with 403 when window is FINALIZED', async () => {
    // Finalize window
    await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();

    const unsel = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[1]._id });

    expect(unsel.status).toBe(403);
    expect(unsel.body.error).toBe('WINDOW_NOT_OPEN');
  });

  it('9. Unselect is rejected with 403 when window is CLOSED', async () => {
    // Set window status to CLOSED
    await AllocationWindow.updateMany({}, { $set: { status: 'CLOSED' } });

    const unsel = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[1]._id });

    expect(unsel.status).toBe(403);
    expect(unsel.body.error).toBe('WINDOW_NOT_OPEN');
  });

  it('10. Unselect works smoothly after Super Admin unfinalizes/reopens window', async () => {
    // Set window back to FINALIZED first then call unfinalize
    await AllocationWindow.updateMany({}, { $set: { status: 'FINALIZED' } });

    const unfinRes = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(unfinRes.status).toBe(200);

    // Unselect should now succeed
    const unsel = await request(app)
      .post('/api/allocations/unselect')
      .set('Authorization', `Bearer ${facultyToken1}`)
      .send({ subjectId: testSubjects[1]._id });

    expect(unsel.status).toBe(200);
    expect(unsel.body.success).toBe(true);
  });

  it('11. Direct API call with DELETE /api/allocations/:allocationId works', async () => {
    // Find confirmed allocation for subject 2
    const alloc = await Allocation.findOne({
      facultyId: faculty1._id,
      subjectId: testSubjects[2]._id,
      status: 'CONFIRMED',
    });
    expect(alloc).toBeDefined();

    const delRes = await request(app)
      .delete(`/api/allocations/${alloc._id}`)
      .set('Authorization', `Bearer ${facultyToken1}`);

    expect(delRes.status).toBe(200);
    expect(delRes.body.success).toBe(true);

    const reloaded = await Allocation.findById(alloc._id);
    expect(reloaded.status).toBe('RELEASED');
  });

  it('12. Concurrent unselect and select operations maintain atomic database consistency', async () => {
    // Ensure Subject 5 is allocated to Faculty 1
    await selectSubjectFCFS({
      facultyId: faculty1._id,
      subjectId: testSubjects[5]._id,
    });

    // Simultaneously: Faculty 1 unselects Subject 5 while Faculty 2 attempts to select Subject 5
    const [unselResult, selectResult] = await Promise.all([
      unselectSubject({
        facultyId: faculty1._id,
        subjectId: testSubjects[5]._id,
      }),
      selectSubjectFCFS({
        facultyId: faculty2._id,
        subjectId: testSubjects[5]._id,
      }),
    ]);

    // Unselect must always succeed
    expect(unselResult.success).toBe(true);

    // Verify DB consistency
    const subjectFinal = await Subject.findById(testSubjects[5]._id);
    const confirmedAllocs = await Allocation.find({
      subjectId: testSubjects[5]._id,
      status: 'CONFIRMED',
    });

    // Confirmed allocations count must match subject.allocatedFaculty length
    expect(confirmedAllocs.length).toBe(subjectFinal.allocatedFaculty.length);
    expect(subjectFinal.allocatedFaculty.length).toBeLessThanOrEqual(subjectFinal.capacity);
  });
});
