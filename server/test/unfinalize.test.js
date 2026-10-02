import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { Subject } from '../models/Subject.js';
import { Allocation } from '../models/Allocation.js';
import { User } from '../models/User.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { selectSubjectFCFS } from '../services/allocation/allocationService.js';
import { generateFinalExcelWorkbook } from '../services/excel/excelExportService.js';

describe('GBU-FSAP Super Admin Unfinalize & Reopen Window Tests', () => {
  let adminUser = null;
  let adminToken = null;
  let facultyUser = null;
  let facultyUser2 = null;
  let facultyToken = null;
  let preAllocatedSubject = null;
  let preAllocatedRecord = null;
  let availableSubject = null;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // 1. Fetch Super Admin & generate auth token
    adminUser = await User.findOne({ role: 'SUPER ADMIN' });
    expect(adminUser).toBeDefined();
    adminToken = jwt.sign(
      {
        id: adminUser._id,
        email: adminUser.email,
        facultyId: adminUser.facultyId,
        role: adminUser.role,
        name: adminUser.name,
      },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // 2. Fetch or create test faculty members
    const faculties = await User.find({ role: 'FACULTY', isActive: true }).limit(2);
    facultyUser = faculties[0];
    facultyUser2 = faculties[1] || faculties[0];
    expect(facultyUser).toBeDefined();

    facultyToken = jwt.sign(
      {
        id: facultyUser._id,
        email: facultyUser.email,
        facultyId: facultyUser.facultyId,
        role: facultyUser.role,
        name: facultyUser.name,
      },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // 3. Ensure window exists and is OPEN
    let window = await AllocationWindow.findOne().sort({ createdAt: -1 });
    if (!window) {
      window = await AllocationWindow.create({
        title: 'Odd Semester 2025-26 Faculty Subject Allocation',
        academicSession: '2025-26',
        status: 'OPEN',
        startTime: new Date(Date.now() - 3600000),
        endTime: new Date(Date.now() + 7200000),
      });
    } else {
      window.status = 'OPEN';
      window.startTime = new Date(Date.now() - 3600000);
      window.endTime = new Date(Date.now() + 7200000);
      await window.save();
    }

    // Ensure available subjects have status: 'AVAILABLE'
    await Subject.updateMany(
      {
        active: true,
        $expr: { $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
      },
      { $set: { status: 'AVAILABLE' } }
    );
  });

  it('1. Setup & Finalize Window: OPEN -> FINALIZE -> FINALIZED', async () => {
    // Pick an available subject and allocate to facultyUser
    const testSub = await Subject.findOne({
      active: true,
      $expr: { $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
    });
    expect(testSub).toBeDefined();

    // Clear active allocations for facultyUser first
    await Allocation.deleteMany({ facultyId: facultyUser._id });

    const allocResult = await selectSubjectFCFS({
      facultyId: facultyUser._id,
      subjectId: testSub._id,
      ipAddress: '127.0.0.1',
    });
    expect(allocResult.success).toBe(true);

    preAllocatedSubject = await Subject.findById(testSub._id);
    preAllocatedRecord = await Allocation.findOne({ subjectId: testSub._id, status: 'CONFIRMED' });
    expect(preAllocatedRecord).toBeDefined();

    // Pick another subject that remains unallocated
    availableSubject = await Subject.findOne({
      _id: { $ne: preAllocatedSubject._id },
      active: true,
      $expr: { $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
    });
    expect(availableSubject).toBeDefined();

    // Finalize window via Super Admin API
    const finRes = await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(finRes.status).toBe(200);
    expect(finRes.body.success).toBe(true);
    expect(finRes.body.window.status).toBe('FINALIZED');

    // Verify all subjects became LOCKED
    const lockedCount = await Subject.countDocuments({ active: true, status: 'LOCKED' });
    const totalCount = await Subject.countDocuments({ active: true });
    expect(lockedCount).toBe(totalCount);
  });

  it('2. Non-finalized window validation: Cannot unfinalize a window that is not FINALIZED', async () => {
    // If window were OPEN, calling unfinalize returns 409
    const win = await AllocationWindow.findOne().sort({ createdAt: -1 });
    const originalStatus = win.status;
    win.status = 'OPEN';
    await win.save();

    const res = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('NOT_FINALIZED');
    expect(res.body.message).toContain('Only a finalized allocation window can be reopened');

    // Restore to FINALIZED for next tests
    win.status = originalStatus;
    await win.save();
  });

  it('3. Security: Faculty cannot call unfinalize endpoint (HTTP 403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${facultyToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('FORBIDDEN');
  });

  it('4. Security: Faculty cannot call /api/admin/allocation-window/unfinalize (HTTP 403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/admin/allocation-window/unfinalize')
      .set('Authorization', `Bearer ${facultyToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('FORBIDDEN');
  });

  it('5. FINALIZED -> UNFINALIZE -> OPEN succeeds via Super Admin API', async () => {
    const res = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.window.status).toBe('OPEN');
    expect(res.body.window.finalizedAt).toBeNull();
    expect(res.body.stats).toBeDefined();
    expect(res.body.stats.previousStatus).toBe('FINALIZED');
    expect(res.body.stats.newStatus).toBe('OPEN');

    const win = await AllocationWindow.findOne().sort({ createdAt: -1 });
    expect(win.status).toBe('OPEN');
    expect(win.finalizedAt).toBeNull();
  });

  it('6. Existing allocations remain strictly unchanged after unfinalization', async () => {
    const currentAllocation = await Allocation.findById(preAllocatedRecord._id);
    expect(currentAllocation).toBeDefined();
    expect(currentAllocation.status).toBe('CONFIRMED');
    expect(String(currentAllocation.facultyId)).toBe(String(preAllocatedRecord.facultyId));
    expect(String(currentAllocation.subjectId)).toBe(String(preAllocatedRecord.subjectId));

    // Existing timestamps remain identical
    expect(new Date(currentAllocation.allocatedAt).getTime()).toBe(
      new Date(preAllocatedRecord.allocatedAt).getTime()
    );
    expect(currentAllocation.allocatedAtIST).toBe(preAllocatedRecord.allocatedAtIST);
  });

  it('7. Subject statuses restored accurately: Allocated stays ALLOCATED, unallocated becomes AVAILABLE', async () => {
    const refreshedAllocatedSubject = await Subject.findById(preAllocatedSubject._id);
    expect(refreshedAllocatedSubject.status).toBe('ALLOCATED');
    expect(refreshedAllocatedSubject.allocatedFaculty.length).toBeGreaterThan(0);
    expect(String(refreshedAllocatedSubject.allocatedFaculty[0].facultyId)).toBe(
      String(preAllocatedSubject.allocatedFaculty[0].facultyId)
    );

    const refreshedAvailableSubject = await Subject.findById(availableSubject._id);
    expect(refreshedAvailableSubject.status).toBe('AVAILABLE');
  });

  it('8. Faculty cannot modify or take over an already allocated subject', async () => {
    // Another faculty tries to select the already allocated subject
    const conflictResult = await selectSubjectFCFS({
      facultyId: facultyUser2._id,
      subjectId: preAllocatedSubject._id,
      ipAddress: '127.0.0.1',
    });

    expect(conflictResult.success).toBe(false);
    expect([400, 409]).toContain(conflictResult.statusCode);
  });

  it('9. Faculty can select a currently unallocated subject after reopening', async () => {
    // Clear active allocations for facultyUser2
    await Allocation.deleteMany({ facultyId: facultyUser2._id });

    const selectResult = await selectSubjectFCFS({
      facultyId: facultyUser2._id,
      subjectId: availableSubject._id,
      ipAddress: '127.0.0.1',
    });

    expect(selectResult.success).toBe(true);
    expect(selectResult.statusCode).toBe(200);

    const checkSubject = await Subject.findById(availableSubject._id);
    expect(checkSubject.status).toBe('ALLOCATED');
  });

  it('10. Audit log contains ALLOCATION_WINDOW_REOPENED and preserves previous FINALIZE_ALLOCATION', async () => {
    const reopenLog = await AuditLog.findOne({ action: 'ALLOCATION_WINDOW_REOPENED' }).sort({
      timestamp: -1,
    });
    expect(reopenLog).toBeDefined();
    expect(reopenLog.actorRole).toBe('SUPER ADMIN');
    expect(reopenLog.oldValue?.status).toBe('FINALIZED');
    expect(reopenLog.newValue?.status).toBe('OPEN');
    expect(reopenLog.metadata?.previousStatus).toBe('FINALIZED');
    expect(reopenLog.metadata?.newStatus).toBe('OPEN');

    const finalizeLog = await AuditLog.findOne({ action: 'FINALIZE_ALLOCATION' });
    expect(finalizeLog).toBeDefined(); // Previous finalize record remains untouched
  });

  it('11. Dedicated route alias /api/admin/allocation-window/unfinalize functions identically', async () => {
    // Finalize first
    await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`);

    // Call alias endpoint
    const res = await request(app)
      .post('/api/admin/allocation-window/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.window.status).toBe('OPEN');
  });

  it('12. Full lifecycle: OPEN -> FINALIZE -> UNFINALIZE -> OPEN -> FINALIZE works without data corruption', async () => {
    // Finalize again
    const finRes = await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finRes.status).toBe(200);
    expect(finRes.body.window.status).toBe('FINALIZED');

    // Unfinalize again
    const unfinRes = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unfinRes.status).toBe(200);
    expect(unfinRes.body.window.status).toBe('OPEN');

    // Finalize one more time
    const finalRes = await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finalRes.status).toBe(200);
    expect(finalRes.body.window.status).toBe('FINALIZED');

    // Reopen to leave window in OPEN state for normal usage
    const reopenRes = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.window.status).toBe('OPEN');
  });

  it('13. Institutional Excel Export continues to work smoothly after unfinalization lifecycle', async () => {
    const templatePath = path.resolve('../subject_allocation.xlsx');
    expect(fs.existsSync(templatePath)).toBe(true);

    const generatedWb = await generateFinalExcelWorkbook(templatePath);
    expect(generatedWb).toBeDefined();
    expect(generatedWb.worksheets.length).toBe(8);
  });
});
