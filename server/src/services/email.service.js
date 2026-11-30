import nodemailer from 'nodemailer';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

let transporter = null;

/**
 * Check whether SMTP credentials are fully configured
 */
export const isEmailConfigured = () => {
  const configured = Boolean(config.email.smtpHost && config.email.smtpUser && config.email.smtpPass);
  return configured;
};

/**
 * Initialize or retrieve the nodemailer transporter
 */
const getTransporter = () => {
  if (transporter) return transporter;

  const configured = isEmailConfigured();
  logger.info(`[EmailService] Checking SMTP configuration: host=${config.email.smtpHost ? 'configured' : 'missing'}, port=${config.email.smtpPort}, user=${config.email.smtpUser ? 'configured' : 'missing'}, pass=${config.email.smtpPass ? 'configured' : 'missing'}, secure=${config.email.smtpSecure}`);

  if (configured) {
    try {
      transporter = nodemailer.createTransport({
        host: config.email.smtpHost,
        port: config.email.smtpPort,
        secure: config.email.smtpSecure,
        auth: {
          user: config.email.smtpUser,
          pass: config.email.smtpPass
        }
      });
      logger.info(`[EmailService] Nodemailer transport initialized for host ${config.email.smtpHost}:${config.email.smtpPort}`);
    } catch (initErr) {
      logger.error(`[EmailService] Failed to initialize Nodemailer transport: ${initErr.message}`);
      transporter = null;
    }
  } else {
    logger.info('[EmailService] SMTP credentials not fully configured. Email service will run in simulated mode.');
  }

  return transporter;
};

// In-memory reference for local development/testing without log exposure
let lastDevResetUrl = null;

/**
 * Retrieve the latest generated reset URL in non-production environments
 * without exposing it to application logs or console streams.
 */
export const getLastDevResetUrl = () => {
  if (config.isProduction) return null;
  return lastDevResetUrl;
};

/**
 * Send password reset email with secure token link
 *
 * @param {object} options
 * @param {string} options.email - Recipient email address
 * @param {string} options.name - Recipient user name
 * @param {string} options.resetUrl - Full reset link pointing to frontend
 */
export const sendPasswordResetEmail = async ({ email, name, resetUrl }) => {
  const mailTransporter = getTransporter();

  const subject = 'EV-Share: Password Reset Request';
  const textContent = `Hello ${name || 'EV-Share Member'},

We received a request to reset your password for your EV-Share account.

To reset your password, visit the following link:
${resetUrl}

This link is valid for 15 minutes and can only be used once.

If you did not request a password reset, please ignore this email. Your account remains secure.

Best regards,
The EV-Share Team`;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #0f172a; }
        .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #064e3b 0%, #059669 100%); padding: 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }
        .content { padding: 32px 28px; line-height: 1.6; }
        .greeting { font-size: 16px; font-weight: 600; margin-bottom: 12px; }
        .btn-wrap { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background-color: #059669; color: #ffffff !important; padding: 12px 28px; font-size: 15px; font-weight: 600; text-decoration: none; border-radius: 8px; box-shadow: 0 2px 4px rgba(5, 150, 105, 0.3); }
        .btn:hover { background-color: #047857; }
        .link-box { background: #f1f5f9; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; font-size: 12px; word-break: break-all; color: #475569; }
        .note { font-size: 13px; color: #64748b; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
        .footer { padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; background: #fafbfc; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>EV-Share</h1>
        </div>
        <div class="content">
          <div class="greeting">Hello ${name || 'EV-Share Member'},</div>
          <p>We received a request to reset your password for your EV-Share account.</p>
          <p>Click the button below to choose a new password:</p>
          <div class="btn-wrap">
            <a href="${resetUrl}" class="btn">Reset Password</a>
          </div>
          <p style="font-size: 13px; color: #64748b;">If the button doesn't work, copy and paste this link into your browser:</p>
          <div class="link-box">${resetUrl}</div>
          <div class="note">
            <strong>Important:</strong> This password reset link expires in <strong>15 minutes</strong> and is strictly single-use.<br>
            If you did not request this, you can safely ignore this email. Your current password remains unchanged.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} EV-Share. Peer-to-Peer EV Charging Platform.
        </div>
      </div>
    </body>
    </html>
  `;

  // Cache in-memory for local testing/development inspection (omitted from logs)
  if (!config.isProduction) {
    lastDevResetUrl = resetUrl;
  }

  if (mailTransporter) {
    try {
      const info = await mailTransporter.sendMail({
        from: config.email.from,
        to: email,
        subject,
        text: textContent,
        html: htmlContent
      });

      logger.info(`Password reset email delivered to ${email} (MessageID: ${info.messageId})`);
      return { delivered: true, messageId: info.messageId };
    } catch (sendError) {
      logger.error(`Failed to dispatch SMTP email to ${email}: ${sendError.message}`);
      logger.warn(`Password reset email dispatch failed for recipient: ${email}. No tokens or URLs exposed in logs.`);
      return { delivered: false, error: sendError.message };
    }
  } else {
    // SMTP credentials not configured (development/sandbox mode)
    logger.info(`[EMAIL SERVICE NOTICE] SMTP credentials not configured in environment.`);
    logger.info(`[EMAIL SERVICE NOTICE] Password reset request processed for ${email} (delivery simulated). Token link omitted from logs for security.`);
    return { delivered: false, simulated: true };
  }
};

// In-memory reference for test runner verification in non-production environments
let lastDevOtp = null;

export const getLastDevOtp = () => {
  if (config.isProduction) return null;
  return lastDevOtp;
};

/**
 * Send password reset email with 6-digit OTP
 *
 * @param {object} options
 * @param {string} options.email - Recipient email address
 * @param {string} options.name - Recipient user name
 * @param {string} options.otp - 6-digit numeric OTP
 */
export const sendPasswordResetOtpEmail = async ({ email, name, otp }) => {
  const mailTransporter = getTransporter();

  const subject = 'EV-Share: Password Reset Verification Code';
  const textContent = `Hello ${name || 'EV-Share Member'},

We received a request to reset your password for your EV-Share account.

Your 6-digit verification code (OTP) is:
${otp}

This code is valid for 10 minutes and can only be used once. Never share this code with anyone.

If you did not request a password reset, please ignore this email. Your account remains secure.

Best regards,
The EV-Share Team`;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #0f172a; }
        .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #064e3b 0%, #059669 100%); padding: 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }
        .content { padding: 32px 28px; line-height: 1.6; }
        .greeting { font-size: 16px; font-weight: 600; margin-bottom: 12px; }
        .otp-box { text-align: center; margin: 28px 0; background: #f0fdf4; border: 2px dashed #059669; border-radius: 10px; padding: 20px; }
        .otp-code { font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #064e3b; font-family: monospace; }
        .note { font-size: 13px; color: #64748b; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
        .footer { padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; background: #fafbfc; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>EV-Share</h1>
        </div>
        <div class="content">
          <div class="greeting">Hello ${name || 'EV-Share Member'},</div>
          <p>We received a request to reset your password for your EV-Share account.</p>
          <p>Use the following 6-digit verification code to complete your password reset:</p>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
          </div>
          <div class="note">
            <strong>Important:</strong> This verification code expires in <strong>10 minutes</strong>. Do not share this code with anyone.<br>
            If you did not request this, you can safely ignore this email. Your password remains unchanged.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} EV-Share. Peer-to-Peer EV Charging Platform.
        </div>
      </div>
    </body>
    </html>
  `;

  // Store in-memory for testing in non-production environments
  if (!config.isProduction) {
    lastDevOtp = otp;
  }

  const destDomain = email.split('@')[1] || 'unknown';
  logger.info(`[EmailService] sendPasswordResetOtpEmail called for recipient domain @${destDomain}. Checking transporter...`);

  if (mailTransporter) {
    try {
      logger.info(`[EmailService] Attempting SMTP delivery via Nodemailer (From: ${config.email.from})...`);
      const info = await mailTransporter.sendMail({
        from: config.email.from,
        to: email,
        subject,
        text: textContent,
        html: htmlContent
      });

      logger.info(`[EmailService] Password reset OTP email delivered to recipient @${destDomain} (MessageID: ${info.messageId}, Response: ${info.response || 'OK'})`);
      return { delivered: true, messageId: info.messageId };
    } catch (sendError) {
      logger.error(`[EmailService] Failed to dispatch SMTP OTP email to recipient @${destDomain}: [${sendError.code || 'UNKNOWN'}] ${sendError.message}`);
      return { delivered: false, error: sendError.message, code: sendError.code };
    }
  } else {
    logger.info(`[EmailService NOTICE] SMTP credentials not configured. OTP generated for recipient @${destDomain} (delivery simulated). Real email not sent.`);
    return { delivered: false, simulated: true };
  }
};

export default {
  isEmailConfigured,
  sendPasswordResetEmail,
  sendPasswordResetOtpEmail,
  getLastDevResetUrl,
  getLastDevOtp
};
