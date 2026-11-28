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
  manualAllocateSubject,
  reassignSubject,
  adminUnassignSubject,
} from '../services/allocation/allocationService.js';

describe('GBU-FSAP Faculty Management — Allocation Data Fix, Search & Detail Tests', () => {
  let adminUser = null;
  let adminToken = '';
  let facultyTest = null;
  let program = null;
  let semester = null;
  let testSemesters = [];
  let testSubjects = [];
  let openWindow = null;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    await SystemSettings.findOneAndUpdate(
      {},
      { $set: { maxAllocationsPerFaculty: 4 } },
      { upsert: true, new: true }
    );

    // Drop legacy index if present
    try {
      await Allocation.collection.dropIndex('facultyId_1_status_1');
    } catch {}

    program = await Program.findOne();
    if (!program) {
      program = await Program.create({
        name: 'B.Tech. Computer Science & Engineering',
        code: `BTECH_CSE_${Date.now()}`,
        sheetName: 'B.Tech-CSE',
        type: 'UG',
      });
    }

    testSemesters = [];
    for (const section of ['A', 'B', 'C', 'D', 'E']) {
      const sem = await Semester.create({
        programId: program._id,
        semesterNumber: 5,
        academicYear: '2026-27',
        term: 'ODD',
        batch: '2024-2028',
        section,
        studentStrength: '60',
      });
      testSemesters.push(sem);
    }
    semester = testSemesters[0];

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash('TestPass123!', salt);

    // Super Admin
    adminUser = await User.create({
      name: 'Super Admin Tester',
      email: `sa_${Date.now()}@gbu.ac.in`,
      facultyId: `SA-${Date.now()}`,
      passwordHash: hash,
      role: 'SUPER ADMIN',
      department: 'School of ICT',
      designation: 'Director',
      isActive: true,
    });
    adminToken = jwt.sign(
      { id: adminUser._id, role: adminUser.role, email: adminUser.email },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // Faculty Test Member
    facultyTest = await User.create({
      name: 'Dr. Multi Subject Professor',
      email: `multiprof_${Date.now()}@gbu.ac.in`,
      facultyId: `PROF-MSP-${Date.now()}`,
      passwordHash: hash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Professor',
      isActive: true,
    });

    // Create 5 subjects for tests
    for (let i = 1; i <= 5; i++) {
      const s = await Subject.create({
        code: `MSP-CS-${Date.now()}-${i}`,
        name: `Advanced Course Module ${i}`,
        programId: program._id,
        semesterId: testSemesters[i - 1]._id,
        credits: 3,
        type: 'CORE',
        capacity: 1,
        status: 'AVAILABLE',
        allocatedFaculty: [],
        sheetName: 'B.Tech-CSE',
        rowIdx: 2000 + i,
        active: true,
      });
      testSubjects.push(s);
    }

    const now = new Date();
    await AllocationWindow.deleteMany({});
    openWindow = await AllocationWindow.create({
      title: 'Current Testing Session',
      academicSession: '2026-27 ODD',
      status: 'OPEN',
      startTime: new Date(now.getTime() - 1000 * 60 * 60),
      endTime: new Date(now.getTime() + 1000 * 60 * 60 * 24),
      timezone: 'Asia/Kolkata',
      autoClose: false,
    });
  });

  afterAll(async () => {
    if (adminUser) await User.deleteOne({ _id: adminUser._id });
    if (facultyTest) await User.deleteOne({ _id: facultyTest._id });
    if (testSubjects.length > 0) {
      const ids = testSubjects.map((s) => s._id);
      await Subject.deleteMany({ _id: { $in: ids } });
      await Allocation.deleteMany({ subjectId: { $in: ids } });
      await AuditLog.deleteMany({ entityId: { $in: ids.map((id) => id.toString()) } });
    }
    if (testSemesters.length > 0) {
      await Semester.deleteMany({ _id: { $in: testSemesters.map((s) => s._id) } });
    }
    if (openWindow) await AllocationWindow.deleteMany({ _id: openWindow._id });
  });

  it('TEST 1: Faculty with 1 subject -> exactly 1 shown in allocatedSubjects', async () => {
    await selectSubjectFCFS({
      facultyId: facultyTest._id,
      subjectId: testSubjects[0]._id,
      ipAddress: '127.0.0.1',
    });

    const res = await request(app)
      .get(`/api/admin/faculty?search=${facultyTest.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.faculty.length).toBe(1);
    expect(res.body.faculty[0].allocatedSubjects.length).toBe(1);
    expect(res.body.faculty[0].allocatedSubjects[0].subjectCode).toBe(testSubjects[0].code);
  });

  it('TEST 2: Faculty with 2 subjects -> both shown', async () => {
    await selectSubjectFCFS({
      facultyId: facultyTest._id,
      subjectId: testSubjects[1]._id,
      ipAddress: '127.0.0.1',
    });

    const res = await request(app)
      .get(`/api/admin/faculty?search=${facultyTest.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.faculty[0].allocatedSubjects.length).toBe(2);
    const codes = res.body.faculty[0].allocatedSubjects.map((s) => s.subjectCode);
    expect(codes).toContain(testSubjects[0].code);
    expect(codes).toContain(testSubjects[1].code);
  });

  it('TEST 3: Faculty with 3 subjects -> all 3 shown', async () => {
    await selectSubjectFCFS({
      facultyId: facultyTest._id,
      subjectId: testSubjects[2]._id,
      ipAddress: '127.0.0.1',
    });

    const res = await request(app)
      .get(`/api/admin/faculty?search=${facultyTest.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.faculty[0].allocatedSubjects.length).toBe(3);
  });

  it('TEST 4: Faculty with 4 subjects -> all 4 shown', async () => {
    await selectSubjectFCFS({
      facultyId: facultyTest._id,
      subjectId: testSubjects[3]._id,
      ipAddress: '127.0.0.1',
    });

    const res = await request(app)
      .get(`/api/admin/faculty?search=${facultyTest.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.faculty[0].allocatedSubjects.length).toBe(4);
    for (let i = 0; i < 4; i++) {
      expect(res.body.faculty[0].allocatedSubjects.some((s) => s.subjectCode === testSubjects[i].code)).toBe(true);
    }
  });

  it('TEST 5: Krishna has CD313 and CD301 returned in allocatedSubjects if both active in DB', async () => {
    const res = await request(app)
      .get('/api/admin/faculty?search=Krishna')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const krishna = res.body.faculty.find((f) => f.name.toLowerCase().includes('krishna'));
    expect(krishna).toBeDefined();

    // Check confirmed active allocations in DB for Krishna
    const confirmedCount = await Allocation.countDocuments({
      facultyId: krishna._id,
      status: 'CONFIRMED',
    });
    expect(krishna.allocatedSubjects.length).toBe(confirmedCount);
    const codes = krishna.allocatedSubjects.map((s) => s.subjectCode);
    expect(codes).toContain('CD301');
    expect(codes).toContain('CD313');
  });

  it('TEST 6: Akasha has all currently active confirmed allocations returned', async () => {
    const res = await request(app)
      .get('/api/admin/faculty?search=AKASHA')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const akasha = res.body.faculty.find((f) => f.name.toLowerCase().includes('akasha'));
    expect(akasha).toBeDefined();

    const confirmedCount = await Allocation.countDocuments({
      facultyId: akasha._id,
      status: 'CONFIRMED',
    });
    expect(akasha.allocatedSubjects.length).toBe(confirmedCount);
    const codes = akasha.allocatedSubjects.map((s) => s.subjectCode);
    expect(codes).toContain('AI407');
    expect(codes).toContain('CS307');
  });

  it('TEST 7: Search by faculty name (case-insensitive)', async () => {
    const resLower = await request(app)
      .get('/api/admin/faculty?search=krishna')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resLower.status).toBe(200);
    expect(resLower.body.faculty.some((f) => f.name.toLowerCase().includes('krishna'))).toBe(true);

    const resUpper = await request(app)
      .get('/api/admin/faculty?search=KRISHNA')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resUpper.status).toBe(200);
    expect(resUpper.body.faculty.some((f) => f.name.toLowerCase().includes('krishna'))).toBe(true);
  });

  it('TEST 8: Search by Faculty ID (case-insensitive)', async () => {
    const res = await request(app)
      .get('/api/admin/faculty?search=gbu-fac-555')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.faculty.length).toBeGreaterThanOrEqual(1);
    expect(res.body.faculty[0].facultyId).toBe('GBU-FAC-555');
  });

  it('TEST 9: Search by email (case-insensitive)', async () => {
    const res = await request(app)
      .get('/api/admin/faculty?search=maheshwari')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.faculty.length).toBeGreaterThanOrEqual(1);
    expect(res.body.faculty[0].email).toContain('maheshwarikrishna67@gmail.com');
  });

  it('TEST 10: Faculty detail view GET /api/admin/faculty/:id returns complete profile + course/class/semester', async () => {
    const res = await request(app)
      .get(`/api/admin/faculty/${facultyTest._id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const f = res.body.faculty;
    expect(f.name).toBe(facultyTest.name);
    expect(f.facultyId).toBe(facultyTest.facultyId);
    expect(f.allocatedSubjects.length).toBe(4);

    const sub0 = f.allocatedSubjects[0];
    expect(sub0.subjectCode).toBe(testSubjects[0].code);
    expect(sub0.subjectName).toBe(testSubjects[0].name);
    expect(sub0.course).toBeDefined();
    expect(sub0.programme).toBeDefined();
    expect(sub0.class).toBeDefined();
    expect(sub0.semester).toBeDefined();
    expect(sub0.status).toBe('Allocated');
    expect(sub0.allocationType).toBe('Faculty Selection');
    expect(sub0.allocatedAtIST).toBeDefined();
  });

  it('TEST 11: Admin releases one subject -> only that subject disappears from faculty allocated list', async () => {
    // Release subject 2
    const unassignRes = await request(app)
      .post('/api/allocations/unassign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectId: testSubjects[2]._id.toString(),
        facultyId: facultyTest._id.toString(),
        reason: 'Administrative test removal',
      });

    expect(unassignRes.status).toBe(200);

    // Fetch faculty details
    const res = await request(app)
      .get(`/api/admin/faculty/${facultyTest._id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    // Was 4, now 3
    expect(res.body.faculty.allocatedSubjects.length).toBe(3);
    const remainingCodes = res.body.faculty.allocatedSubjects.map((s) => s.subjectCode);
    expect(remainingCodes).not.toContain(testSubjects[2].code);
    expect(remainingCodes).toContain(testSubjects[0].code);
    expect(remainingCodes).toContain(testSubjects[1].code);
    expect(remainingCodes).toContain(testSubjects[3].code);
  });

  it('TEST 12: Released subject must NOT automatically be assigned to another faculty', async () => {
    const sub2 = await Subject.findById(testSubjects[2]._id);
    expect(sub2.status).toBe('AVAILABLE');
    expect(sub2.allocatedFaculty.length).toBe(0);

    const activeAllocs = await Allocation.find({
      subjectId: testSubjects[2]._id,
      status: 'CONFIRMED',
    });
    expect(activeAllocs.length).toBe(0);
  });

  it('TEST 13: Reassignment workflow still works independently', async () => {
    // Reassign subject 0 from facultyTest to Krishna
    const krishna = await User.findOne({ name: 'Krishna' });
    const reassignRes = await request(app)
      .post('/api/allocations/reassign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectId: testSubjects[0]._id.toString(),
        currentFacultyId: facultyTest._id.toString(),
        newFacultyId: krishna._id.toString(),
        reason: 'Testing Reassignment independence',
      });

    expect(reassignRes.status).toBe(200);

    // Subject 0 is now allocated to Krishna
    const sub0 = await Subject.findById(testSubjects[0]._id);
    expect(sub0.allocatedFaculty[0].facultyId.toString()).toBe(krishna._id.toString());
  });

  it('TEST 14: Manual Allocation still works independently', async () => {
    // Subject 4 is unallocated. Admin manually allocates to facultyTest
    const manualRes = await request(app)
      .post('/api/allocations/manual')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        facultyId: facultyTest._id.toString(),
        subjectId: testSubjects[4]._id.toString(),
      });

    expect(manualRes.status).toBe(200);
    const sub4 = await Subject.findById(testSubjects[4]._id);
    expect(sub4.status).toBe('ALLOCATED');
    expect(sub4.allocatedFaculty[0].facultyId.toString()).toBe(facultyTest._id.toString());
  });

  it('TEST 15: Audit history remains intact after removal and reassignment', async () => {
    const audits = await AuditLog.find({
      entityId: { $in: testSubjects.map((s) => s._id.toString()) },
    });
    expect(audits.length).toBeGreaterThanOrEqual(4);
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('SELECTED_SUBJECT');
    expect(actions.some((a) => a === 'ADMIN_RELEASED_SUBJECT' || a === 'ADMIN_UNASSIGNED_SUBJECT')).toBe(true);
    expect(actions).toContain('REASSIGNED_SUBJECT');
  });
});
