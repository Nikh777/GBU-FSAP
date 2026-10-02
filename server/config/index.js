import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gbu_fsap',
  jwtSecret: process.env.JWT_SECRET || 'gbu_fsap_jwt_secure_secret_key_2026_institutional',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'GBU Faculty Allocation Portal <noreply@gbu.ac.in>',
  },
  superAdmin: {
    name: process.env.SUPER_ADMIN_NAME || 'GBU Super Administrator',
    email: process.env.SUPER_ADMIN_EMAIL || 'admin@gbu.ac.in',
    facultyId: process.env.SUPER_ADMIN_FACULTY_ID || 'GBU-ADMIN-01',
    password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@GBU2026',
  },
  testFacultyPassword: process.env.TEST_FACULTY_PASSWORD || 'Faculty@GBU2026',
  registration: {
    allowNonGbuRegistration: process.env.ALLOW_NON_GBU_REGISTRATION === 'true',
    allowedEmailDomains: (process.env.ALLOWED_FACULTY_EMAIL_DOMAINS || 'gbu.ac.in')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
  },
};
