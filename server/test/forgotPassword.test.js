import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { User } from '../models/User.js';
import { hashVerificationCode } from '../services/email/emailService.js';

describe('GBU-FSAP Faculty Direct Login & Forgot Password Verification Tests', () => {
  const ts = Date.now();
  const facultyEmail = `forgot.fac.${ts}@gbu.ac.in`;
  const facultyId = `GBU-FP-${ts.toString().slice(-4)}`;
  const initialPassword = 'OldPassword2026!';
  const newPassword = 'NewSecurePassword2026!';

  const adminEmail = `forgot.adm.${ts}@gbu.ac.in`;
  const pendingEmail = `forgot.pend.${ts}@gbu.ac.in`;
  const disabledEmail = `forgot.dis.${ts}@gbu.ac.in`;

  let facultyUser;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    const pwdHash = await bcrypt.hash(initialPassword, 10);

    facultyUser = await User.create({
      name: 'Dr. Forgot Tester',
      email: facultyEmail,
      facultyId,
      passwordHash: pwdHash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      accountStatus: 'ACTIVE',
      isActive: true,
    });

    await User.create({
      name: 'Super Admin Forgot Tester',
      email: adminEmail,
      facultyId: `GBU-ADM-FP-${ts.toString().slice(-4)}`,
      passwordHash: pwdHash,
      role: 'SUPER ADMIN',
      accountStatus: 'ACTIVE',
      isActive: true,
    });

    await User.create({
      name: 'Pending Faculty Tester',
      email: pendingEmail,
      facultyId: `GBU-PND-FP-${ts.toString().slice(-4)}`,
      passwordHash: pwdHash,
      role: 'FACULTY',
      accountStatus: 'PENDING_VERIFICATION',
      isActive: false,
    });

    await User.create({
      name: 'Disabled Faculty Tester',
      email: disabledEmail,
      facultyId: `GBU-DIS-FP-${ts.toString().slice(-4)}`,
      passwordHash: pwdHash,
      role: 'FACULTY',
      accountStatus: 'DEACTIVATED',
      isActive: false,
    });
  });

  afterAll(async () => {
    await User.deleteMany({
      email: { $in: [facultyEmail, adminEmail, pendingEmail, disabledEmail] },
    });
  });

  it('1. Active faculty signs in directly without email verification code', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: facultyId, password: initialPassword });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.requiresVerification).toBe(false);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe(facultyEmail);
  });

  it('2. Pending-verification faculty cannot bypass registration verification via login', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: pendingEmail, password: initialPassword });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('PENDING_VERIFICATION');
  });

  it('3. Forgot password rejects unknown users, Super Admin, pending, and deactivated accounts', async () => {
    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: 'missing.faculty@gbu.ac.in' });
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.body.error).toBe('USER_NOT_FOUND');

    const adminRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: adminEmail });
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error).toBe('FORBIDDEN');

    const pendingRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: pendingEmail });
    expect(pendingRes.status).toBe(403);
    expect(pendingRes.body.error).toBe('ACCOUNT_NOT_VERIFIED');

    const disabledRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: disabledEmail });
    expect(disabledRes.status).toBe(403);
    expect(disabledRes.body.error).toBe('ACCOUNT_DISABLED');
  });

  it('4. Forgot password sends 6-char reset code and enforces 60-second cooldown', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: facultyEmail });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.maskedEmail).toBeDefined();

    const updated = await User.findById(facultyUser._id);
    expect(updated.resetPasswordCodeHash).toBeDefined();
    expect(updated.resetPasswordExpiresAt).toBeDefined();

    const cooldownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: facultyEmail });
    expect(cooldownRes.status).toBe(429);
    expect(cooldownRes.body.error).toBe('COOLDOWN_ACTIVE');
  });

  it('5. Wrong reset code increments attempts and 5 failed attempts lock the code', async () => {
    const user = await User.findById(facultyUser._id);
    user.resetPasswordCodeHash = await hashVerificationCode('RST456');
    user.resetPasswordExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.resetPasswordAttempts = 0;
    await user.save();

    const wrongRes = await request(app)
      .post('/api/auth/verify-reset-code')
      .send({ identifier: facultyEmail, code: 'WRONG1' });
    expect(wrongRes.status).toBe(400);
    expect(wrongRes.body.error).toBe('INVALID_CODE');
    expect(wrongRes.body.remainingAttempts).toBe(4);

    user.resetPasswordAttempts = 5;
    await user.save();

    const lockedRes = await request(app)
      .post('/api/auth/verify-reset-code')
      .send({ identifier: facultyEmail, code: 'RST456' });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.error).toBe('MAX_ATTEMPTS_EXCEEDED');
  });

  it('6. Expired reset code is rejected', async () => {
    const user = await User.findById(facultyUser._id);
    user.resetPasswordCodeHash = await hashVerificationCode('EXP789');
    user.resetPasswordExpiresAt = new Date(Date.now() - 1000);
    user.resetPasswordAttempts = 0;
    await user.save();

    const expiredRes = await request(app)
      .post('/api/auth/verify-reset-code')
      .send({ identifier: facultyEmail, code: 'EXP789' });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error).toBe('EXPIRED_CODE');
  });

  it('7. Valid reset code issues single-use resetToken, updates password, and allows login with new password', async () => {
    const user = await User.findById(facultyUser._id);
    const knownCode = 'GBU9KR';
    user.resetPasswordCodeHash = await hashVerificationCode(knownCode);
    user.resetPasswordExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.resetPasswordAttempts = 0;
    await user.save();

    const verifyRes = await request(app)
      .post('/api/auth/verify-reset-code')
      .send({ identifier: facultyEmail, code: knownCode });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);
    expect(verifyRes.body.resetToken).toBeDefined();

    const resetToken = verifyRes.body.resetToken;

    // Mismatch rejected
    const mismatchRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, newPassword, confirmPassword: 'DifferentPassword1!' });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error).toBe('PASSWORD_MISMATCH');

    // Short password rejected
    const weakRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, newPassword: 'short', confirmPassword: 'short' });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.error).toBe('WEAK_PASSWORD');

    // Valid reset succeeds
    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, newPassword, confirmPassword: newPassword });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);

    // Reusing resetToken fails (single-use)
    const replayRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, newPassword, confirmPassword: newPassword });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error).toBe('INVALID_RESET_TOKEN');

    // Old password rejected, new password succeeds directly
    const oldLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: facultyEmail, password: initialPassword });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: facultyEmail, password: newPassword });
    expect(newLoginRes.status).toBe(200);
    expect(newLoginRes.body.success).toBe(true);
    expect(newLoginRes.body.requiresVerification).toBe(false);
    expect(newLoginRes.body.token).toBeDefined();
  });
});

