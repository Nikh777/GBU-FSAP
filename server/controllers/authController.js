import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Allocation } from '../models/Allocation.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { config } from '../config/index.js';
import {
  generateVerificationCode,
  hashVerificationCode,
  compareVerificationCode,
  sendVerificationEmail,
} from '../services/email/emailService.js';
import { formatIST } from '../utils/istTime.js';

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      facultyId: user.facultyId,
      role: user.role,
      name: user.name,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
};

export const registerFaculty = async (req, res, next) => {
  try {
    const {
      name,
      facultyId,
      email,
      password,
      confirmPassword,
      department,
      designation,
      phoneNumber,
    } = req.body;

    // 1. Validate required fields
    if (!name || !facultyId || !email || !password || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_FIELDS',
        message: 'Full Name, Faculty ID, Official Email, Password, and Confirm Password are required.',
      });
    }

    // 2. Validate password match and minimum length
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'PASSWORD_MISMATCH',
        message: 'Password and Confirm Password do not match.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'WEAK_PASSWORD',
        message: 'Password must be at least 8 characters in length.',
      });
    }

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedFacultyId = facultyId.trim().toUpperCase();

    // 3. Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_EMAIL',
        message: 'Please provide a valid email address.',
      });
    }

    // 4. Institutional Domain Restriction
    const emailDomain = trimmedEmail.split('@')[1];
    const isDevNonGbuAllowed =
      config.nodeEnv === 'development' && config.registration.allowNonGbuRegistration;

    if (!isDevNonGbuAllowed) {
      const isDomainAllowed = config.registration.allowedEmailDomains.includes(emailDomain);
      if (!isDomainAllowed) {
        return res.status(400).json({
          success: false,
          error: 'INVALID_DOMAIN',
          message: 'Please use your official GBU faculty email address.',
        });
      }
    }

    // 5. Duplicate Check for Email and Faculty ID
    const existingEmailUser = await User.findOne({ email: trimmedEmail });
    if (existingEmailUser) {
      if (existingEmailUser.accountStatus === 'ACTIVE') {
        return res.status(409).json({
          success: false,
          error: 'DUPLICATE_EMAIL',
          message: 'An account with this official email already exists. Please sign in.',
        });
      }
    }

    const existingFacultyIdUser = await User.findOne({ facultyId: trimmedFacultyId });
    if (existingFacultyIdUser) {
      if (
        existingFacultyIdUser.accountStatus === 'ACTIVE' ||
        existingFacultyIdUser.email !== trimmedEmail
      ) {
        return res.status(409).json({
          success: false,
          error: 'DUPLICATE_FACULTY_ID',
          message: 'An account with this Faculty ID already exists.',
        });
      }
    }

    // 6. Password Hash & 6-character Code Generation
    const passwordHash = await bcrypt.hash(password, 10);
    const code = generateVerificationCode();
    const codeHash = await hashVerificationCode(code);
    const now = new Date();

    let user;
    if (existingEmailUser && existingEmailUser.accountStatus === 'PENDING_VERIFICATION') {
      user = existingEmailUser;
      user.name = name.trim();
      user.facultyId = trimmedFacultyId;
      user.passwordHash = passwordHash;
      user.department = department?.trim() || 'School of Information and Communication Technology (ICT)';
      user.designation = designation?.trim() || 'Assistant Professor';
      user.phoneNumber = phoneNumber?.trim() || '';
      user.role = 'FACULTY'; // STRICTLY FACULTY
      user.verificationCodeHash = codeHash;
      user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
      user.verificationAttempts = 0;
      user.lastVerificationCodeSentAt = now;
      await user.save();
    } else {
      user = await User.create({
        name: name.trim(),
        email: trimmedEmail,
        facultyId: trimmedFacultyId,
        passwordHash,
        role: 'FACULTY', // STRICTLY FACULTY - NEVER ALLOW SUPER ADMIN
        department: department?.trim() || 'School of Information and Communication Technology (ICT)',
        designation: designation?.trim() || 'Assistant Professor',
        phoneNumber: phoneNumber?.trim() || '',
        accountStatus: 'PENDING_VERIFICATION',
        isActive: false, // Inactive until code verification
        verificationCodeHash: codeHash,
        verificationExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        verificationAttempts: 0,
        lastVerificationCodeSentAt: now,
      });
    }

    // 7. Dispatch 6-Character Verification Code Email
    await sendVerificationEmail({
      toEmail: user.email,
      recipientName: user.name,
      code,
    });

    // 8. Audit Log
    await AuditLog.create({
      actorId: user._id,
      actorName: user.name,
      actorRole: 'FACULTY',
      action: 'FACULTY_REGISTRATION_REQUESTED',
      entity: 'User',
      entityId: user._id.toString(),
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: formatIST(now),
    });

    const maskedEmail = user.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '*'.repeat(b.length) + c);

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      isRegistration: true,
      email: user.email,
      facultyId: user.facultyId,
      maskedEmail,
      message: 'Registration initiated. Please enter the 6-character Email Verification Code sent to your registered email to activate your account.',
      devCode: config.nodeEnv === 'development' ? code : undefined,
    });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(409).json({
        success: false,
        error: field === 'facultyId' ? 'DUPLICATE_FACULTY_ID' : 'DUPLICATE_EMAIL',
        message: field === 'facultyId' ? 'An account with this Faculty ID already exists.' : 'An account with this email already exists.',
      });
    }
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_CREDENTIALS',
        message: 'Please provide official email or Faculty ID, and password.',
      });
    }

    const trimmedId = identifier.trim();
    // Lookup by either email or uppercase facultyId
    const user = await User.findOne({
      $or: [
        { email: trimmedId.toLowerCase() },
        { facultyId: trimmedId.toUpperCase() },
      ],
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email/Faculty ID or password.',
      });
    }

    if (user.accountStatus === 'DISABLED' || user.accountStatus === 'DEACTIVATED' || user.isActive === false) {
      return res.status(403).json({
        success: false,
        error: 'ACCOUNT_DISABLED',
        message: 'Your account has been deactivated. Please contact the administrator.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email/Faculty ID or password.',
      });
    }

    // Check resend cooldown: 60 seconds
    const now = new Date();
    if (user.lastVerificationCodeSentAt) {
      const secondsSinceLast = Math.floor((now - user.lastVerificationCodeSentAt) / 1000);
      if (secondsSinceLast < 60 && user.verificationExpiresAt > now) {
        // Allow user to proceed with existing active code
        const masked = user.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '*'.repeat(b.length) + c);
        return res.status(200).json({
          success: true,
          requiresVerification: true,
          email: user.email,
          facultyId: user.facultyId,
          maskedEmail: masked,
          message: 'An active 6-character Email Verification Code was recently sent. Please check your inbox.',
        });
      }
    }

    // Generate random uppercase 6-character verification code
    const code = generateVerificationCode();
    const codeHash = await hashVerificationCode(code);

    user.verificationCodeHash = codeHash;
    user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
    user.verificationAttempts = 0;
    user.lastVerificationCodeSentAt = now;
    await user.save();

    // Send code to official email via Nodemailer
    await sendVerificationEmail({
      toEmail: user.email,
      recipientName: user.name,
      code,
    });

    // Audit log
    await AuditLog.create({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'REQUEST_VERIFICATION_CODE',
      entity: 'User',
      entityId: user._id.toString(),
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: formatIST(now),
    });

    const maskedEmail = user.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '*'.repeat(b.length) + c);

    return res.status(200).json({
      success: true,
      requiresVerification: true,
      email: user.email,
      facultyId: user.facultyId,
      maskedEmail,
      message: 'A 6-character Email Verification Code has been sent to your registered official email.',
      // In development mode only: provide code for instant verification testing
      devCode: config.nodeEnv === 'development' ? code : undefined,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyCode = async (req, res, next) => {
  try {
    const { identifier, code } = req.body;

    if (!identifier || !code) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DATA',
        message: 'Please provide email or Faculty ID, and the 6-character Email Verification Code.',
      });
    }

    const trimmedCode = code.trim().toUpperCase();
    if (trimmedCode.length !== 6) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_FORMAT',
        message: 'The Email Verification Code must be exactly 6 characters.',
      });
    }

    const user = await User.findOne({
      $or: [
        { email: identifier.trim().toLowerCase() },
        { facultyId: identifier.trim().toUpperCase() },
      ],
    });

    if (!user || (!user.isActive && user.accountStatus !== 'PENDING_VERIFICATION')) {
      return res.status(401).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User account not found or deactivated.',
      });
    }

    const now = new Date();

    // Check code existence
    if (!user.verificationCodeHash) {
      return res.status(400).json({
        success: false,
        error: 'NO_ACTIVE_CODE',
        message: 'No verification code requested. Please log in first.',
      });
    }

    // Check expiry: 5 minutes
    if (!user.verificationExpiresAt || user.verificationExpiresAt < now) {
      return res.status(400).json({
        success: false,
        error: 'EXPIRED_CODE',
        message: 'Your verification code has expired. Please request a new code.',
      });
    }

    // Check max attempts: 5 attempts
    if (user.verificationAttempts >= 5) {
      user.verificationCodeHash = null;
      user.verificationExpiresAt = null;
      await user.save();

      return res.status(429).json({
        success: false,
        error: 'MAX_ATTEMPTS_EXCEEDED',
        message: 'Maximum verification attempts exceeded. Please request a new code.',
      });
    }

    // Compare with hashed code
    const isCodeValid = await compareVerificationCode(trimmedCode, user.verificationCodeHash);

    if (!isCodeValid) {
      user.verificationAttempts += 1;
      await user.save();
      const remainingAttempts = 5 - user.verificationAttempts;

      return res.status(400).json({
        success: false,
        error: 'INVALID_CODE',
        message: `Invalid verification code. ${remainingAttempts} attempt(s) remaining.`,
        remainingAttempts,
      });
    }

    // Valid code: Invalidate immediately (single-use protection) and activate account
    const wasPending = user.accountStatus === 'PENDING_VERIFICATION';
    user.verificationCodeHash = null;
    user.verificationExpiresAt = null;
    user.verificationAttempts = 0;
    user.accountStatus = 'ACTIVE';
    user.isActive = true;
    await user.save();

    // Issue JWT token
    const token = generateToken(user);

    // Record audit log
    await AuditLog.create({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: wasPending ? 'FACULTY_REGISTRATION_VERIFIED' : 'VERIFY_CODE',
      entity: 'User',
      entityId: user._id.toString(),
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: formatIST(now),
    });

    return res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        facultyId: user.facultyId,
        role: user.role,
        department: user.department,
        designation: user.designation,
        phoneNumber: user.phoneNumber,
      },
      message: 'Authentication successful.',
    });
  } catch (error) {
    next(error);
  }
};

export const resendCode = async (req, res, next) => {
  try {
    const { identifier } = req.body;

    if (!identifier) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DATA',
        message: 'Please provide email or Faculty ID.',
      });
    }

    const user = await User.findOne({
      $or: [
        { email: identifier.trim().toLowerCase() },
        { facultyId: identifier.trim().toUpperCase() },
      ],
    });

    if (!user || (!user.isActive && user.accountStatus !== 'PENDING_VERIFICATION')) {
      return res.status(404).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User account not found or deactivated.',
      });
    }

    const now = new Date();

    // Check 60-second cooldown
    if (user.lastVerificationCodeSentAt) {
      const elapsedSeconds = Math.floor((now - user.lastVerificationCodeSentAt) / 1000);
      if (elapsedSeconds < 60) {
        const remainingCooldown = 60 - elapsedSeconds;
        return res.status(429).json({
          success: false,
          error: 'COOLDOWN_ACTIVE',
          message: `Please wait ${remainingCooldown} seconds before requesting a new code.`,
          remainingCooldown,
        });
      }
    }

    // Generate new code (invalidates previous code)
    const newCode = generateVerificationCode();
    const codeHash = await hashVerificationCode(newCode);

    user.verificationCodeHash = codeHash;
    user.verificationExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.verificationAttempts = 0;
    user.lastVerificationCodeSentAt = now;
    await user.save();

    // Send email
    await sendVerificationEmail({
      toEmail: user.email,
      recipientName: user.name,
      code: newCode,
    });

    return res.status(200).json({
      success: true,
      message: 'A new 6-character Email Verification Code has been sent to your registered email.',
      devCode: config.nodeEnv === 'development' ? newCode : undefined,
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = req.user;

    // Fetch active allocation if faculty
    let activeAllocation = null;
    if (user.role === 'FACULTY') {
      activeAllocation = await Allocation.findOne({
        facultyId: user._id,
        status: 'CONFIRMED',
      })
        .populate('subjectId')
        .populate('programId')
        .populate('semesterId');
    }

    // Fetch active allocation window
    const activeWindow = await AllocationWindow.findOne({
      status: { $in: ['UPCOMING', 'OPEN', 'CLOSING_SOON'] },
    }).sort({ startTime: -1 });

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        facultyId: user.facultyId,
        role: user.role,
        department: user.department,
        designation: user.designation,
        phoneNumber: user.phoneNumber,
      },
      activeAllocation,
      activeWindow,
    });
  } catch (error) {
    next(error);
  }
};
