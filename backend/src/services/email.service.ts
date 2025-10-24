import nodemailer from 'nodemailer';
import { config } from '../config/config';
import { logger } from '../utils/logger';

export interface EmailOptions {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}

export interface EmailVerificationData {
  name: string;
  verificationLink: string;
}

export interface PasswordResetData {
  name: string;
  resetLink: string;
  expiryHours: number;
}

export class EmailService {
  private static transporter: nodemailer.Transporter;

  /**
   * Initialize email transporter
   */
  static async initialize(): Promise<void> {
    try {
      this.transporter = nodemailer.createTransporter({
        host: config.email.smtp.host,
        port: config.email.smtp.port,
        secure: config.email.smtp.secure,
        auth: {
          user: config.email.smtp.auth.user,
          pass: config.email.smtp.auth.pass,
        },
      });

      // Verify connection configuration
      await this.transporter.verify();
      logger.info('Email service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize email service:', error);
      throw new Error('Email service initialization failed');
    }
  }

  /**
   * Send email
   */
  static async sendEmail(options: EmailOptions): Promise<void> {
    try {
      if (!this.transporter) {
        await this.initialize();
      }

      const mailOptions = {
        from: config.email.from,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      };

      const info = await this.transporter.sendMail(mailOptions);
      logger.info(`Email sent successfully to ${options.to}: ${info.messageId}`);
    } catch (error) {
      logger.error(`Failed to send email to ${options.to}:`, error);
      throw new Error(`Failed to send email: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Send email verification email
   */
  static async sendEmailVerification(
    email: string,
    data: EmailVerificationData
  ): Promise<void> {
    const subject = 'Verify your email address';

    const html = this.generateEmailVerificationHTML(data);
    const text = this.generateEmailVerificationText(data);

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Send password reset email
   */
  static async sendPasswordReset(
    email: string,
    data: PasswordResetData
  ): Promise<void> {
    const subject = 'Reset your password';

    const html = this.generatePasswordResetHTML(data);
    const text = this.generatePasswordResetText(data);

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Send account locked email
   */
  static async sendAccountLocked(
    email: string,
    name: string,
    lockReason: string,
    lockedUntil: Date
  ): Promise<void> {
    const subject = 'Account security alert - Account temporarily locked';

    const html = this.generateAccountLockedHTML(name, lockReason, lockedUntil);
    const text = this.generateAccountLockedText(name, lockReason, lockedUntil);

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Send welcome email
   */
  static async sendWelcomeEmail(
    email: string,
    name: string
  ): Promise<void> {
    const subject = 'Welcome to AI Training Platform';

    const html = this.generateWelcomeHTML(name);
    const text = this.generateWelcomeText(name);

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Generate email verification HTML template
   */
  private static generateEmailVerificationHTML(data: EmailVerificationData): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Email Verification</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            text-align: center;
            border-radius: 10px 10px 0 0;
          }
          .content {
            background: #f9f9f9;
            padding: 30px;
            border-radius: 0 0 10px 10px;
          }
          .button {
            display: inline-block;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 12px 30px;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .footer {
            text-align: center;
            margin-top: 30px;
            color: #666;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Email Verification</h1>
        </div>
        <div class="content">
          <p>Hi ${data.name},</p>
          <p>Thank you for signing up for AI Training Platform! Please verify your email address to complete your registration.</p>
          <p>Click the button below to verify your email:</p>
          <a href="${data.verificationLink}" class="button">Verify Email Address</a>
          <p>Or copy and paste this link into your browser:</p>
          <p>${data.verificationLink}</p>
          <p><strong>Note:</strong> This verification link will expire in 24 hours.</p>
        </div>
        <div class="footer">
          <p>If you didn't create an account, please ignore this email.</p>
          <p>&copy; 2024 AI Training Platform. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate email verification text template
   */
  private static generateEmailVerificationText(data: EmailVerificationData): string {
    return `
      Email Verification

      Hi ${data.name},

      Thank you for signing up for AI Training Platform! Please verify your email address to complete your registration.

      Click the link below to verify your email:
      ${data.verificationLink}

      Note: This verification link will expire in 24 hours.

      If you didn't create an account, please ignore this email.

      © 2024 AI Training Platform. All rights reserved.
    `;
  }

  /**
   * Generate password reset HTML template
   */
  private static generatePasswordResetHTML(data: PasswordResetData): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Password Reset</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            color: white;
            padding: 30px;
            text-align: center;
            border-radius: 10px 10px 0 0;
          }
          .content {
            background: #f9f9f9;
            padding: 30px;
            border-radius: 0 0 10px 10px;
          }
          .button {
            display: inline-block;
            background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            color: white;
            padding: 12px 30px;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .alert {
            background: #fff3cd;
            border: 1px solid #ffeaa7;
            color: #856404;
            padding: 15px;
            border-radius: 5px;
            margin: 20px 0;
          }
          .footer {
            text-align: center;
            margin-top: 30px;
            color: #666;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Password Reset</h1>
        </div>
        <div class="content">
          <p>Hi ${data.name},</p>
          <p>We received a request to reset your password for your AI Training Platform account.</p>
          <div class="alert">
            <strong>Important:</strong> This password reset link will expire in ${data.expiryHours} hours for security reasons.
          </div>
          <p>Click the button below to reset your password:</p>
          <a href="${data.resetLink}" class="button">Reset Password</a>
          <p>Or copy and paste this link into your browser:</p>
          <p>${data.resetLink}</p>
          <p><strong>Security Notice:</strong> If you didn't request this password reset, please ignore this email. Your password will remain unchanged.</p>
        </div>
        <div class="footer">
          <p>If you have any concerns about your account security, please contact our support team.</p>
          <p>&copy; 2024 AI Training Platform. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate password reset text template
   */
  private static generatePasswordResetText(data: PasswordResetData): string {
    return `
      Password Reset

      Hi ${data.name},

      We received a request to reset your password for your AI Training Platform account.

      Important: This password reset link will expire in ${data.expiryHours} hours for security reasons.

      Click the link below to reset your password:
      ${data.resetLink}

      Security Notice: If you didn't request this password reset, please ignore this email. Your password will remain unchanged.

      If you have any concerns about your account security, please contact our support team.

      © 2024 AI Training Platform. All rights reserved.
    `;
  }

  /**
   * Generate account locked HTML template
   */
  private static generateAccountLockedHTML(
    name: string,
    lockReason: string,
    lockedUntil: Date
  ): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Account Security Alert</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            background: linear-gradient(135deg, #ee5a6f 0%, #f47068 100%);
            color: white;
            padding: 30px;
            text-align: center;
            border-radius: 10px 10px 0 0;
          }
          .content {
            background: #f9f9f9;
            padding: 30px;
            border-radius: 0 0 10px 10px;
          }
          .alert {
            background: #f8d7da;
            border: 1px solid #f5c6cb;
            color: #721c24;
            padding: 15px;
            border-radius: 5px;
            margin: 20px 0;
          }
          .info {
            background: #d1ecf1;
            border: 1px solid #bee5eb;
            color: #0c5460;
            padding: 15px;
            border-radius: 5px;
            margin: 20px 0;
          }
          .footer {
            text-align: center;
            margin-top: 30px;
            color: #666;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Account Security Alert</h1>
        </div>
        <div class="content">
          <p>Hi ${name},</p>
          <div class="alert">
            <strong>Important:</strong> Your account has been temporarily locked for security reasons.
          </div>
          <p><strong>Reason:</strong> ${lockReason}</p>
          <p><strong>Account will be unlocked at:</strong> ${lockedUntil.toLocaleString()}</p>
          <div class="info">
            <p><strong>What happened?</strong></p>
            <p>Our security system detected unusual activity on your account and has temporarily locked it to protect your information.</p>
          </div>
          <p><strong>What should you do?</strong></p>
          <ul>
            <li>Wait for the automatic unlock at the time specified above</li>
            <li>Review your account activity for any unauthorized access</li>
            <li>Ensure your password is strong and unique</li>
            <li>Enable two-factor authentication if available</li>
          </ul>
          <p>If you believe this is an error or need immediate assistance, please contact our support team.</p>
        </div>
        <div class="footer">
          <p>&copy; 2024 AI Training Platform. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate account locked text template
   */
  private static generateAccountLockedText(
    name: string,
    lockReason: string,
    lockedUntil: Date
  ): string {
    return `
      Account Security Alert

      Hi ${name},

      IMPORTANT: Your account has been temporarily locked for security reasons.

      Reason: ${lockReason}
      Account will be unlocked at: ${lockedUntil.toLocaleString()}

      What happened?
      Our security system detected unusual activity on your account and has temporarily locked it to protect your information.

      What should you do?
      - Wait for the automatic unlock at the time specified above
      - Review your account activity for any unauthorized access
      - Ensure your password is strong and unique
      - Enable two-factor authentication if available

      If you believe this is an error or need immediate assistance, please contact our support team.

      © 2024 AI Training Platform. All rights reserved.
    `;
  }

  /**
   * Generate welcome HTML template
   */
  private static generateWelcomeHTML(name: string): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Welcome to AI Training Platform</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
            color: white;
            padding: 30px;
            text-align: center;
            border-radius: 10px 10px 0 0;
          }
          .content {
            background: #f9f9f9;
            padding: 30px;
            border-radius: 0 0 10px 10px;
          }
          .button {
            display: inline-block;
            background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
            color: white;
            padding: 12px 30px;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .features {
            background: white;
            padding: 20px;
            border-radius: 5px;
            margin: 20px 0;
          }
          .feature {
            margin: 15px 0;
          }
          .footer {
            text-align: center;
            margin-top: 30px;
            color: #666;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Welcome to AI Training Platform! 🎉</h1>
        </div>
        <div class="content">
          <p>Hi ${name},</p>
          <p>Welcome aboard! We're excited to have you join our AI Training Platform community.</p>
          <a href="${config.email.frontendUrl}" class="button">Get Started</a>
          <div class="features">
            <h3>What can you do with AI Training Platform?</h3>
            <div class="feature">
              <strong>📚 Learn:</strong> Access comprehensive AI and machine learning courses
            </div>
            <div class="feature">
              <strong>🎯 Practice:</strong> Hands-on exercises and real-world projects
            </div>
            <div class="feature">
              <strong>💬 Chat:</strong> Get help from AI-powered assistants
            </div>
            <div class="feature">
              <strong>📈 Track:</strong> Monitor your progress and earn certificates
            </div>
          </div>
          <p>Ready to start your AI learning journey? Click the button above to explore our platform!</p>
        </div>
        <div class="footer">
          <p>If you have any questions, feel free to reach out to our support team.</p>
          <p>&copy; 2024 AI Training Platform. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate welcome text template
   */
  private static generateWelcomeText(name: string): string {
    return `
      Welcome to AI Training Platform! 🎉

      Hi ${name},

      Welcome aboard! We're excited to have you join our AI Training Platform community.

      What can you do with AI Training Platform?

      📚 Learn: Access comprehensive AI and machine learning courses
      🎯 Practice: Hands-on exercises and real-world projects
      💬 Chat: Get help from AI-powered assistants
      📈 Track: Monitor your progress and earn certificates

      Ready to start your AI learning journey?
      Visit: ${config.email.frontendUrl}

      If you have any questions, feel free to reach out to our support team.

      © 2024 AI Training Platform. All rights reserved.
    `;
  }
}

export default EmailService;