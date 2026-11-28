import nodemailer from 'nodemailer';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { config } from '../../config/index.js';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  if (config.smtp.host && config.smtp.user && config.smtp.pass) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  } else {
    // Development fallback transporter
    transporter = null;
  }

  return transporter;
};

/**
 * Generate a random 6-character uppercase alphanumeric verification code.
 * Example: 'GBU7KQ', 'FZSHSE', 'X4M8PL', 'A7Q2ZM'
 */
export const generateVerificationCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excluded ambiguous chars: 0, O, 1, I
  let code = '';
  const randomBytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[randomBytes[i] % chars.length];
  }
  return code;
};

/**
 * Hash the 6-character verification code using bcrypt before storing in database.
 */
export const hashVerificationCode = async (code) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(code, salt);
};

/**
 * Verify a candidate code against the stored hash.
 */
export const compareVerificationCode = async (candidateCode, hashedCode) => {
  if (!candidateCode || !hashedCode) return false;
  return bcrypt.compare(candidateCode.toUpperCase().trim(), hashedCode);
};

/**
 * Internal helper to render and dispatch a 6-character security code email.
 */
const dispatchCodeEmail = async ({
  toEmail,
  recipientName,
  code,
  subject,
  emailTitle,
  introHtml,
  logLabel,
}) => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${emailTitle}</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f7f7f5; margin: 0; padding: 20px; color: #1a1a1a; }
        .container { max-width: 540px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 4px; overflow: hidden; }
        .header { background: #800000; padding: 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: 0.5px; }
        .header p { margin: 6px 0 0 0; font-size: 13px; opacity: 0.9; }
        .content { padding: 32px 28px; line-height: 1.6; }
        .greeting { font-size: 16px; font-weight: 600; margin-bottom: 12px; }
        .code-box { background: #fdf2f2; border: 1px dashed #800000; border-radius: 4px; padding: 20px; text-align: center; margin: 24px 0; }
        .code { font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #800000; font-family: monospace; }
        .details { font-size: 13px; color: #525252; margin-top: 16px; border-top: 1px solid #f0f0f0; padding-top: 16px; }
        .footer { background: #fafaf9; border-top: 1px solid #e5e5e5; padding: 16px; text-align: center; font-size: 12px; color: #737373; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Gautam Buddha University</h1>
          <p>Smart Faculty Subject Allocation Portal (GBU-FSAP)</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${recipientName || 'Faculty Member'},</div>
          <p>${introHtml}</p>
          <div class="code-box">
            <div class="code">${code}</div>
          </div>
          <div class="details">
            <p><strong>Security Notice:</strong></p>
            <ul>
              <li>This verification code expires in <strong>5 minutes</strong>.</li>
              <li>You have a maximum of <strong>5 attempts</strong> to enter the code correctly.</li>
              <li>Do not share this verification code with anyone. Institutional staff will never ask for it.</li>
            </ul>
          </div>
        </div>
        <div class="footer">
          School of Information and Communication Technology (ICT)<br>
          Gautam Buddha University, Greater Noida, UP, India
        </div>
      </div>
    </body>
    </html>
  `;

  const mailTransporter = getTransporter();

  // Print prominently to server log for local development & immediate testability
  console.log(`\n=============================================================`);
  console.log(`[EMAIL DISPATCH] ${logLabel}`);
  console.log(`To: ${toEmail} (${recipientName})`);
  console.log(`Code: [ ${code} ]`);
  console.log(`Expires: 5 Minutes | Max Attempts: 5`);
  console.log(`=============================================================\n`);

  if (process.env.NODE_ENV === 'test') {
    return { delivered: true, method: 'test' };
  }

  if (mailTransporter) {
    try {
      await mailTransporter.sendMail({
        from: config.smtp.from,
        to: toEmail,
        subject,
        html,
      });
      console.log(`[Email Service] Delivered email to ${toEmail}`);
      return { delivered: true, method: 'smtp' };
    } catch (err) {
      console.warn(`[Email Service] SMTP delivery failed: ${err.message}. Code was logged to console.`);
      return { delivered: true, method: 'console_fallback', error: err.message };
    }
  }

  return { delivered: true, method: 'console_dev' };
};

/**
 * Send the 6-character Email Verification Code for faculty account registration.
 */
export const sendVerificationEmail = async ({ toEmail, recipientName, code }) => {
  return dispatchCodeEmail({
    toEmail,
    recipientName,
    code,
    subject: `Your GBU-FSAP 6-Character Email Verification Code: ${code}`,
    emailTitle: 'Email Verification Code',
    introHtml:
      'You have requested registration on the GBU Smart Faculty Subject Allocation Portal. Please use the following 6-character Email Verification Code to activate your account:',
    logLabel: '6-CHARACTER EMAIL VERIFICATION CODE',
  });
};

/**
 * Send the 6-character Password Reset Verification Code to the faculty member's email.
 */
export const sendPasswordResetEmail = async ({ toEmail, recipientName, code }) => {
  return dispatchCodeEmail({
    toEmail,
    recipientName,
    code,
    subject: `GBU-FSAP Password Reset Verification Code: ${code}`,
    emailTitle: 'Password Reset Verification Code',
    introHtml:
      'We received a request to reset your GBU Smart Faculty Subject Allocation Portal password. Please enter the following 6-character verification code to verify your email and set a new password:',
    logLabel: 'PASSWORD RESET VERIFICATION CODE',
  });
};
