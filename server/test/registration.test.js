import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { User } from '../models/User.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import {
  generateVerificationCode,
  hashVerificationCode,
  compareVerificationCode,
} from '../services/email/emailService.js';

describe('GBU-FSAP Faculty Registration & Authentication Verification Tests', () => {
  const timestamp = Date.now();
  const testGbuEmail = `test.faculty.${timestamp}@gbu.ac.in`;
  const testFacultyId = `GBU-REG-${timestamp.toString().slice(-4)}`;
  const testPassword = 'SecurePassword2026!';

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }
    // Ensure all existing active users have accountStatus populated
    await User.updateMany(
      { isActive: true, accountStatus: { $ne: 'PENDING_VERIFICATION' } },
      { $set: { accountStatus: 'ACTIVE' } }
    );
  });

  afterAll(async () => {
    // Clean up created test user
    await User.deleteMany({ email: new RegExp(`test.faculty.${timestamp}`, 'i') });
    await User.deleteMany({ email: /test\.temp\..*@/i });
  });

  // 1. Valid faculty registration
  it('1. Valid faculty registration creates unverified pending user with 6-char verification code', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Test Registrant',
        facultyId: testFacultyId,
        email: testGbuEmail,
        password: testPassword,
        confirmPassword: testPassword,
        department: 'School of ICT',
        designation: 'Assistant Professor',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.requiresVerification).toBe(true);
    expect(res.body.isRegistration).toBe(true);
    expect(res.body.email).toBe(testGbuEmail.toLowerCase());

    // Check DB state
    const created = await User.findOne({ email: testGbuEmail.toLowerCase() });
    expect(created).toBeDefined();
    expect(created.accountStatus).toBe('PENDING_VERIFICATION');
    expect(created.isActive).toBe(false);
    expect(created.role).toBe('FACULTY');
    expect(created.verificationCodeHash).toBeDefined();
  });

  // 2. Invalid email format
  it('2. Invalid email format is rejected with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Invalid Email',
        facultyId: `GBU-INV-1`,
        email: 'not-an-email',
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('INVALID_EMAIL');
  });

  // 3. Missing required fields
  it('3. Missing required fields is rejected with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Incomplete',
        // facultyId missing
        email: `incomplete.${Date.now()}@gbu.ac.in`,
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('MISSING_FIELDS');
  });

  // 4. Password mismatch
  it('4. Password mismatch is rejected with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Mismatch',
        facultyId: `GBU-MISMATCH-${Date.now().toString().slice(-3)}`,
        email: `mismatch.${Date.now()}@gbu.ac.in`,
        password: 'PasswordA123',
        confirmPassword: 'PasswordB456',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('PASSWORD_MISMATCH');
  });

  // 5. Duplicate email protection
  it('5. Duplicate active email returns 409 conflict', async () => {
    // Pick an existing seeded active user
    const existingUser = await User.findOne({ role: 'FACULTY', isActive: true });
    expect(existingUser).toBeDefined();

    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Impostor',
        facultyId: `GBU-IMP-${Date.now().toString().slice(-4)}`,
        email: existingUser.email,
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('DUPLICATE_EMAIL');
  });

  // 6. Duplicate Faculty ID protection
  it('6. Duplicate Faculty ID returns 409 conflict', async () => {
    const existingUser = await User.findOne({ role: 'FACULTY', isActive: true });
    expect(existingUser).toBeDefined();

    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Impostor ID',
        facultyId: existingUser.facultyId,
        email: `unique.${Date.now()}@gbu.ac.in`,
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('DUPLICATE_FACULTY_ID');
  });

  // 7. Non-GBU email accepted in development mode when ALLOW_NON_GBU_REGISTRATION=true
  it('7. Non-GBU email (e.g. Gmail) accepted when ALLOW_NON_GBU_REGISTRATION=true in development', async () => {
    config.nodeEnv = 'development';
    config.registration.allowNonGbuRegistration = true;

    const gmailAddress = `test.dev.${Date.now()}@gmail.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. External Tester',
        facultyId: `GBU-EXT-${Date.now().toString().slice(-4)}`,
        email: gmailAddress,
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.email).toBe(gmailAddress.toLowerCase());

    // Clean up
    await User.deleteOne({ email: gmailAddress.toLowerCase() });
  });

  // 8. Non-GBU email rejected when development override is disabled
  it('8. Non-GBU email rejected with 400 when allowNonGbuRegistration is false', async () => {
    config.registration.allowNonGbuRegistration = false;

    const nonGbuEmail = `unauthorized.${Date.now()}@yahoo.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Rejected Non-GBU',
        facultyId: `GBU-REJ-${Date.now().toString().slice(-4)}`,
        email: nonGbuEmail,
        password: testPassword,
        confirmPassword: testPassword,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('INVALID_DOMAIN');
    expect(res.body.message).toContain('Please use your official GBU faculty email address');

    // Restore dev setting
    config.registration.allowNonGbuRegistration = true;
  });

  // 9. Email verification code generation
  it('9. Verification code generated is exactly 6 uppercase alphanumeric chars and bcrypt-hashed', async () => {
    const code = generateVerificationCode();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    const hash = await hashVerificationCode(code);
    expect(hash).not.toBe(code);
    expect(hash.startsWith('$2a$') || hash.startsWith('$2b$')).toBe(true);

    const match = await compareVerificationCode(code, hash);
    expect(match).toBe(true);
  });

  // 10. Code expiration
  it('10. Expired verification code cannot activate account', async () => {
    const user = await User.findOne({ email: testGbuEmail.toLowerCase() });
    expect(user).toBeDefined();

    // Force code to be expired
    user.verificationExpiresAt = new Date(Date.now() - 1000);
    await user.save();

    const res = await request(app)
      .post('/api/auth/verify-code')
      .send({
        identifier: testGbuEmail,
        code: 'ANY123',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('EXPIRED_CODE');
  });

  // 11. Maximum attempts enforcement
  it('11. Maximum 5 failed verification attempts locks code', async () => {
    const user = await User.findOne({ email: testGbuEmail.toLowerCase() });
    user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.verificationAttempts = 5; // Exceeded limit
    await user.save();

    const res = await request(app)
      .post('/api/auth/verify-code')
      .send({
        identifier: testGbuEmail,
        code: 'WRONG1',
      });

    expect(res.status).toBe(429);
    expect(res.body.error).toBe('MAX_ATTEMPTS_EXCEEDED');
  });

  // 12. Resend cooldown enforcement
  it('12. Resend verification code enforces 60-second cooldown', async () => {
    const user = await User.findOne({ email: testGbuEmail.toLowerCase() });
    user.lastVerificationCodeSentAt = new Date(); // Sent right now
    await user.save();

    const res = await request(app)
      .post('/api/auth/resend-code')
      .send({ identifier: testGbuEmail });

    expect(res.status).toBe(429);
    expect(res.body.error).toBe('COOLDOWN_ACTIVE');
    expect(res.body.remainingCooldown).toBeGreaterThan(0);
  });

  // 13. Successful verification activates account
  it('13. Successful 6-character code verification activates account to ACTIVE status', async () => {
    const user = await User.findOne({ email: testGbuEmail.toLowerCase() });
    const code = 'GBU7KQ';
    user.verificationCodeHash = await hashVerificationCode(code);
    user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.verificationAttempts = 0;
    user.lastVerificationCodeSentAt = new Date(Date.now() - 70000); // 70s ago
    await user.save();

    const res = await request(app)
      .post('/api/auth/verify-code')
      .send({
        identifier: testGbuEmail,
        code,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe(testGbuEmail.toLowerCase());

    // Verify DB accountStatus is now ACTIVE and isActive is true
    const updatedUser = await User.findById(user._id);
    expect(updatedUser.accountStatus).toBe('ACTIVE');
    expect(updatedUser.isActive).toBe(true);
    expect(updatedUser.verificationCodeHash).toBeNull();
  });

  // 14. Unverified account cannot access protected endpoints
  it('14. Unverified pending account without valid JWT cannot access protected endpoints', async () => {
    // Attempt request to /api/allocations/my without token
    const unauthRes = await request(app).get('/api/allocations/my');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error).toBe('UNAUTHORIZED');
  });

  // 15. Public user cannot register as SUPER ADMIN
  it('15. Registration strictly forces FACULTY role even if SUPER ADMIN is sent in payload', async () => {
    const superEmail = `sneaky.admin.${Date.now()}@gbu.ac.in`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dr. Sneaky',
        facultyId: `GBU-SNK-${Date.now().toString().slice(-4)}`,
        email: superEmail,
        password: testPassword,
        confirmPassword: testPassword,
        role: 'SUPER ADMIN', // Attempting escalation
      });

    expect(res.status).toBe(201);
    const createdUser = await User.findOne({ email: superEmail.toLowerCase() });
    expect(createdUser.role).toBe('FACULTY'); // Forced to FACULTY
    expect(createdUser.role).not.toBe('SUPER ADMIN');

    // Clean up
    await User.deleteOne({ _id: createdUser._id });
  });

  // 16. Existing faculty login continues working
  it('16. Existing faculty login continues working smoothly with credentials and 6-char code', async () => {
    // Use test user that was activated in test 13
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        identifier: testGbuEmail,
        password: testPassword,
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.requiresVerification).toBe(true);

    const user = await User.findOne({ email: testGbuEmail.toLowerCase() });
    expect(user.verificationCodeHash).toBeDefined();

    // Generate known code for login completion
    const knownLoginCode = 'LOG789';
    user.verificationCodeHash = await hashVerificationCode(knownLoginCode);
    user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.verificationAttempts = 0;
    await user.save();

    const verifyRes = await request(app)
      .post('/api/auth/verify-code')
      .send({
        identifier: testGbuEmail,
        code: knownLoginCode,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);
    expect(verifyRes.body.token).toBeDefined();
    expect(verifyRes.body.user.role).toBe('FACULTY');
  });
});
