import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { User } from '../models/User.js';
import { Subject } from '../models/Subject.js';
import { Allocation } from '../models/Allocation.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';

describe('GBU-FSAP Super Admin Faculty Lookup & Profile Tests', () => {
  let adminToken;
  let adminUser;
  let facultyKrishna;
  let facultyAkasha;
  let facultyRemovalTest;
  let testSubjects = [];
  let testProgram;
  let testSemester;

  beforeAll(async () => {
    // Ensure DB connection
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gbu_fsap');
    }

    const salt = await bcrypt.genSalt(10);
    const pwdHash = await bcrypt.hash('Password123!', salt);

    // 1. Create or fetch Super Admin
    adminUser = await User.findOneAndUpdate(
      { email: 'superadmin.lookup@gbu.ac.in' },
      {
        $set: {
          name: 'Super Admin Controller',
          email: 'superadmin.lookup@gbu.ac.in',
          facultyId: `GBU-ADM-${Date.now()}`,
          passwordHash: pwdHash,
          role: 'SUPER ADMIN',
          isActive: true,
          accountStatus: 'ACTIVE',
        },
      },
      { upsert: true, new: true }
    );

    adminToken = jwt.sign(
      { id: adminUser._id, role: adminUser.role, email: adminUser.email },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // 2. Create Open Window
    const now = new Date();
    await AllocationWindow.deleteMany({});
    await AllocationWindow.create({
      title: 'Lookup Test Academic Session 2026',
      academicYear: '2026-27',
      term: 'ODD',
      status: 'OPEN',
      startTime: new Date(now.getTime() - 3600000),
      endTime: new Date(now.getTime() + 86400000),
    });

    // 3. Create Program and Semester
    testProgram = await Program.create({
      code: `BTECH-CSE-${Date.now()}`,
      name: 'B.Tech Computer Science and Engineering',
      sheetName: 'B.Tech CSE',
      type: 'UG',
      department: 'School of Information and Communication Technology (ICT)',
    });

    testSemester = await Semester.create({
      programId: testProgram._id,
      semesterNumber: 5,
      academicYear: '2026-27',
      term: 'ODD',
      batch: '2024-28',
      section: 'A',
      studentStrength: 60,
    });

    // 4. Ensure Faculty Krishna is fetched (has CD301 and CD313 in DB)
    facultyKrishna = await User.findOne({ facultyId: 'GBU-FAC-555' });
    if (!facultyKrishna) {
      facultyKrishna = await User.create({
        name: 'Krishna',
        email: 'maheshwarikrishna67@gmail.com',
        facultyId: 'GBU-FAC-555',
        passwordHash: pwdHash,
        role: 'FACULTY',
        department: 'School of Information and Communication Technology (ICT)',
        designation: 'Assistant Professor',
        phoneNumber: '9876543210',
        isActive: true,
        accountStatus: 'ACTIVE',
      });
    }

    // 5. Dedicated Faculty for Subject Removal Test
    facultyRemovalTest = await User.create({
      name: 'DR. REMOVAL TESTER',
      email: 'removal.tester@gbu.ac.in',
      facultyId: `GBU-REM-${Date.now()}`,
      passwordHash: pwdHash,
      role: 'FACULTY',
      department: 'School of Information and Communication Technology (ICT)',
      designation: 'Assistant Professor',
      phoneNumber: '9876543299',
      isActive: true,
      accountStatus: 'ACTIVE',
    });

    // 6. Upsert Faculty Akasha (Active with 4 subjects)
    facultyAkasha = await User.findOneAndUpdate(
      { facultyId: 'GBU-FAC-777' },
      {
        $set: {
          name: 'DR. AKASHA SHARMA',
          email: 'akasha.test.lookup@gbu.ac.in',
          facultyId: 'GBU-FAC-777',
          passwordHash: pwdHash,
          role: 'FACULTY',
          department: 'School of Information and Communication Technology (ICT)',
          designation: 'Associate Professor',
          phoneNumber: '9876543211',
          isActive: true,
          accountStatus: 'ACTIVE',
        },
      },
      { upsert: true, new: true }
    );

    // 7. Create 6 Test Subjects
    const subjectDefs = [
      { code: `CS301-T-${Date.now()}`, name: 'Compiler Design Test', credits: 4, type: 'CORE', rowIdx: 1001 },
      { code: `CD313-T-${Date.now()}`, name: 'Deep Learning Test', credits: 4, type: 'CORE', rowIdx: 1002 },
      { code: `CS307-T-${Date.now()}`, name: 'Python Programming Test', credits: 3, type: 'LAB', rowIdx: 1003 },
      { code: `AI407-T-${Date.now()}`, name: 'Natural Language Processing Test', credits: 4, type: 'ELECTIVE', rowIdx: 1004 },
      { code: `CS309-T-${Date.now()}`, name: 'Cloud Computing Test', credits: 3, type: 'CORE', rowIdx: 1005 },
      { code: `CS311-T-${Date.now()}`, name: 'Software Engineering Test', credits: 3, type: 'CORE', rowIdx: 1006 },
    ];

    for (const def of subjectDefs) {
      const s = await Subject.create({
        code: def.code,
        name: def.name,
        credits: def.credits,
        type: def.type,
        department: 'School of Information and Communication Technology (ICT)',
        programId: testProgram._id,
        semesterId: testSemester._id,
        sheetName: 'B.Tech CSE',
        rowIdx: def.rowIdx,
        capacity: 1,
        allocatedFaculty: [],
        status: 'AVAILABLE',
        active: true,
      });
      testSubjects.push(s);
    }

    // Allocate 2 subjects to facultyRemovalTest (testSubjects[0] and testSubjects[1])
    for (let i = 0; i < 2; i++) {
      const sub = testSubjects[i];
      sub.allocatedFaculty = [{
        facultyId: facultyRemovalTest._id,
        facultyName: facultyRemovalTest.name,
        facultyEmail: facultyRemovalTest.email,
        facultyPhone: facultyRemovalTest.phoneNumber,
        allocationType: 'FACULTY_FCFS',
        allocatedAt: new Date(),
        allocatedAtIST: '01 Oct 2026, 16:30:00 IST',
      }];
      sub.status = 'ALLOCATED';
      await sub.save();

      await Allocation.create({
        subjectId: sub._id,
        facultyId: facultyRemovalTest._id,
        programId: testProgram._id,
        semesterId: testSemester._id,
        allocationType: 'FACULTY_FCFS',
        status: 'CONFIRMED',
        allocatedAt: new Date(),
        allocatedAtIST: '01 Oct 2026, 16:30:00 IST',
      });

      await AuditLog.create({
        actorId: facultyRemovalTest._id,
        actorName: facultyRemovalTest.name,
        actorRole: 'FACULTY',
        action: 'SELECTED_SUBJECT',
        entity: 'Subject',
        entityId: sub._id.toString(),
        metadata: {
          facultyId: facultyRemovalTest.facultyId,
          facultyName: facultyRemovalTest.name,
          subjectCode: sub.code,
          subjectName: sub.name,
        },
        timestamp: new Date(),
        timestampIST: '01 Oct 2026, 16:30:00 IST',
      });
    }

    // Allocate Akasha: testSubjects[2], testSubjects[3], testSubjects[4], testSubjects[5] (4 subjects)
    for (let i = 2; i < 6; i++) {
      const sub = testSubjects[i];
      sub.allocatedFaculty = [{
        facultyId: facultyAkasha._id,
        facultyName: facultyAkasha.name,
        facultyEmail: facultyAkasha.email,
        facultyPhone: facultyAkasha.phoneNumber,
        allocationType: 'FACULTY_FCFS',
        allocatedAt: new Date(),
        allocatedAtIST: '01 Oct 2026, 16:40:00 IST',
      }];
      sub.status = 'ALLOCATED';
      await sub.save();

      await Allocation.create({
        subjectId: sub._id,
        facultyId: facultyAkasha._id,
        programId: testProgram._id,
        semesterId: testSemester._id,
        allocationType: 'FACULTY_FCFS',
        status: 'CONFIRMED',
        allocatedAt: new Date(),
        allocatedAtIST: '01 Oct 2026, 16:40:00 IST',
      });
    }
  });

  afterAll(async () => {
    // Cleanup created test records (Preserve Krishna GBU-FAC-555 which is seed data)
    await User.deleteMany({
      email: {
        $in: [
          'superadmin.lookup@gbu.ac.in',
          'akasha.test.lookup@gbu.ac.in',
          'removal.tester@gbu.ac.in',
        ],
      },
    });
    if (testSubjects.length > 0) {
      const sids = testSubjects.map((s) => s._id);
      await Subject.deleteMany({ _id: { $in: sids } });
      await Allocation.deleteMany({ subjectId: { $in: sids } });
    }
    if (testProgram) await Program.findByIdAndDelete(testProgram._id);
    if (testSemester) await Semester.findByIdAndDelete(testSemester._id);
  });

  it('1. SEARCH: Search by faculty name (case-insensitive partial match "krishna") returns Krishna with 2/4 subjects', async () => {
    const res = await request(app)
      .get('/api/admin/faculty/search?q=krishna')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.faculty.length).toBeGreaterThanOrEqual(1);

    const krishna = res.body.faculty.find((f) => f.facultyId === 'GBU-FAC-555');
    expect(krishna).toBeDefined();
    expect(krishna.name.toLowerCase()).toContain('krishna');
    expect(krishna.currentSubjectsCount).toBe(2);
    expect(krishna.maxAllowed).toBe(4);
    expect(krishna.remainingSlots).toBe(2);
  });

  it('2. SEARCH: Search by Faculty ID ("GBU-FAC-555" and partial "555") returns matching faculty', async () => {
    const resExact = await request(app)
      .get('/api/admin/faculty/search?q=GBU-FAC-555')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resExact.status).toBe(200);
    expect(resExact.body.faculty.some((f) => f.facultyId === 'GBU-FAC-555')).toBe(true);

    const resPartial = await request(app)
      .get('/api/admin/faculty/search?q=555')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resPartial.status).toBe(200);
    expect(resPartial.body.faculty.some((f) => f.facultyId === 'GBU-FAC-555')).toBe(true);
  });

  it('3. SEARCH: Search by email ("akasha.test") returns Dr. Akasha Sharma with 4/4 subjects', async () => {
    const res = await request(app)
      .get('/api/admin/faculty/search?q=akasha.test')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.faculty.length).toBeGreaterThanOrEqual(1);

    const akasha = res.body.faculty.find((f) => f.facultyId === 'GBU-FAC-777');
    expect(akasha).toBeDefined();
    expect(akasha.currentSubjectsCount).toBe(4);
    expect(akasha.maxAllowed).toBe(4);
    expect(akasha.remainingSlots).toBe(0);
  });

  it('4. FULL PROFILE: GET /api/admin/faculty/:id/profile returns authoritative profile, summary, current subjects and history', async () => {
    const res = await request(app)
      .get(`/api/admin/faculty/${facultyKrishna._id}/profile`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Faculty Information
    expect(res.body.faculty).toBeDefined();
    expect(res.body.faculty.name.toLowerCase()).toContain('krishna');
    expect(res.body.faculty.facultyId).toBe('GBU-FAC-555');
    expect(res.body.faculty.status).toBe('ACTIVE');

    // Allocation Summary
    expect(res.body.allocationSummary).toBeDefined();
    expect(res.body.allocationSummary.currentCount).toBeGreaterThanOrEqual(2);
    expect(res.body.allocationSummary.maxAllowed).toBe(4);

    // Current Subjects (all active subjects present, NOT just latest)
    expect(res.body.currentAllocations).toBeDefined();
    expect(res.body.currentAllocations.length).toBeGreaterThanOrEqual(2);
    const codes = res.body.currentAllocations.map((a) => a.subjectCode);
    expect(codes).toContain('CD301');
    expect(codes).toContain('CD313');

    // Subject fields verification
    const sub0 = res.body.currentAllocations[0];
    expect(sub0.subjectCode).toBeDefined();
    expect(sub0.subjectName).toBeDefined();
    expect(sub0.program).toBeDefined();
    expect(sub0.semester).toBeDefined();
    expect(sub0.credits).toBeDefined();
    expect(sub0.status).toBe('ACTIVE');
    expect(sub0.allocationType).toBeDefined();

    // Allocation History
    expect(res.body.allocationHistory).toBeDefined();
  });

  it('5. FULL PROFILE: Faculty with 4 subjects displays ALL 4 active allocations', async () => {
    const res = await request(app)
      .get(`/api/admin/faculty/${facultyAkasha._id}/profile`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.allocationSummary.currentCount).toBe(4);
    expect(res.body.allocationSummary.remainingSlots).toBe(0);
    expect(res.body.currentAllocations.length).toBe(4);

    const codes = res.body.currentAllocations.map((a) => a.subjectCode);
    expect(codes).toContain(testSubjects[2].code);
    expect(codes).toContain(testSubjects[3].code);
    expect(codes).toContain(testSubjects[4].code);
    expect(codes).toContain(testSubjects[5].code);
  });

  it('6. REMOVE SUBJECT: Removing an active subject unallocates it, restores capacity, and logs FACULTY_SUBJECT_REMOVED', async () => {
    // facultyRemovalTest has testSubjects[0] and testSubjects[1]. Remove testSubjects[0].
    const subToRemove = testSubjects[0];
    const alloc = await Allocation.findOne({
      facultyId: facultyRemovalTest._id,
      subjectId: subToRemove._id,
      status: 'CONFIRMED',
    });
    expect(alloc).toBeDefined();

    const removeRes = await request(app)
      .post('/api/admin/unassign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        allocationId: alloc._id.toString(),
        subjectId: subToRemove._id.toString(),
        facultyId: facultyRemovalTest._id.toString(),
        action: 'FACULTY_SUBJECT_REMOVED',
        reason: 'Super Admin Subject Removal Test',
      });

    expect(removeRes.status).toBe(200);
    expect(removeRes.body.success).toBe(true);

    // Verify subject is now AVAILABLE and unallocated
    const updatedSub = await Subject.findById(subToRemove._id);
    expect(updatedSub.status).toBe('AVAILABLE');
    expect(updatedSub.allocatedFaculty.length).toBe(0);

    // Verify facultyRemovalTest now has only 1 active allocation
    const profileRes = await request(app)
      .get(`/api/admin/faculty/${facultyRemovalTest._id}/profile`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(profileRes.body.allocationSummary.currentCount).toBe(1);
    expect(profileRes.body.allocationSummary.remainingSlots).toBe(3);
    expect(profileRes.body.currentAllocations.length).toBe(1);
    expect(profileRes.body.currentAllocations[0].subjectCode).toBe(testSubjects[1].code);

    // Verify FACULTY_SUBJECT_REMOVED audit log exists with required metadata
    const audit = await AuditLog.findOne({
      action: 'FACULTY_SUBJECT_REMOVED',
      entityId: subToRemove._id.toString(),
    });
    expect(audit).toBeDefined();
    expect(audit.actorRole).toBe('SUPER ADMIN');
    expect(audit.metadata.subjectCode).toBe(subToRemove.code);
    expect(audit.metadata.facultyName).toBe(facultyRemovalTest.name);
    expect(audit.metadata.reason).toBe('Super Admin Subject Removal Test');
  });

  it('7. DEACTIVATE FACULTY WITH ALLOCATIONS RELEASED: Releases subjects to AVAILABLE and marks faculty DEACTIVATED', async () => {
    // Akasha currently has 4 subjects. Deactivate with releaseAllocations: true
    const deactRes = await request(app)
      .post(`/api/admin/faculty/${facultyAkasha._id}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        releaseAllocations: true,
        reason: 'Faculty departed university',
      });

    expect(deactRes.status).toBe(200);
    expect(deactRes.body.success).toBe(true);
    expect(deactRes.body.releasedCount).toBe(4);

    // Faculty account status updated
    const updatedFaculty = await User.findById(facultyAkasha._id);
    expect(updatedFaculty.isActive).toBe(false);
    expect(updatedFaculty.accountStatus).toBe('DEACTIVATED');

    // All 4 subjects now AVAILABLE
    for (let i = 2; i < 6; i++) {
      const s = await Subject.findById(testSubjects[i]._id);
      expect(s.status).toBe('AVAILABLE');
      expect(s.allocatedFaculty.length).toBe(0);
    }

    // Verify FACULTY_DEACTIVATED audit log
    const audit = await AuditLog.findOne({
      action: 'FACULTY_DEACTIVATED',
      entityId: facultyAkasha._id.toString(),
    });
    expect(audit).toBeDefined();
    expect(audit.metadata.facultyName).toBe(facultyAkasha.name);
    expect(audit.metadata.releasedCount).toBe(4);
  });

  it('8. DEACTIVATED FACULTY CANNOT LOGIN: Login attempt returns HTTP 403 ACCOUNT_DISABLED', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        identifier: facultyAkasha.email,
        password: 'Password123!',
      });

    expect(loginRes.status).toBe(403);
    expect(loginRes.body.success).toBe(false);
    expect(loginRes.body.error).toBe('ACCOUNT_DISABLED');
  });

  it('9. DEACTIVATED FACULTY DISAPPEARS FROM SEARCH UNLESS includeDeactivated=true', async () => {
    // Normal search without includeDeactivated does NOT return Akasha
    const resActive = await request(app)
      .get('/api/admin/faculty/search?q=akasha')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resActive.status).toBe(200);
    expect(resActive.body.faculty.some((f) => f.facultyId === 'GBU-FAC-777')).toBe(false);

    // Search with includeDeactivated=true returns Akasha with DEACTIVATED status
    const resAll = await request(app)
      .get('/api/admin/faculty/search?q=akasha&includeDeactivated=true')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resAll.status).toBe(200);
    const found = resAll.body.faculty.find((f) => f.facultyId === 'GBU-FAC-777');
    expect(found).toBeDefined();
    expect(found.isActive).toBe(false);
    expect(found.accountStatus).toBe('DEACTIVATED');
  });

  it('10. REACTIVATE FACULTY: Super Admin can reactivate faculty to ACTIVE status', async () => {
    const reactRes = await request(app)
      .post(`/api/admin/faculty/${facultyAkasha._id}/reactivate`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(reactRes.status).toBe(200);
    expect(reactRes.body.success).toBe(true);

    const reactivatedUser = await User.findById(facultyAkasha._id);
    expect(reactivatedUser.isActive).toBe(true);
    expect(reactivatedUser.accountStatus).toBe('ACTIVE');

    const audit = await AuditLog.findOne({
      action: 'FACULTY_REACTIVATED',
      entityId: facultyAkasha._id.toString(),
    });
    expect(audit).toBeDefined();
  });
});
