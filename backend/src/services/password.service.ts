import bcrypt from 'bcryptjs';
import { config } from '../config/config';
import { logger } from '../utils/logger';

export interface PasswordStrengthResult {
  isValid: boolean;
  score: number; // 0-4, where 4 is strongest
  feedback: string[];
}

export class PasswordService {
  /**
   * Hash a password using bcrypt
   */
  static async hashPassword(password: string): Promise<string> {
    try {
      const saltRounds = config.security.bcryptRounds;
      return await bcrypt.hash(password, saltRounds);
    } catch (error) {
      logger.error('Error hashing password:', error);
      throw new Error('Failed to hash password');
    }
  }

  /**
   * Verify a password against its hash
   */
  static async verifyPassword(password: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      logger.error('Error verifying password:', error);
      throw new Error('Failed to verify password');
    }
  }

  /**
   * Check password strength
   */
  static checkPasswordStrength(password: string): PasswordStrengthResult {
    const feedback: string[] = [];
    let score = 0;

    // Check length
    if (password.length < 8) {
      feedback.push('Password must be at least 8 characters long');
    } else if (password.length >= 12) {
      score += 1;
    } else {
      score += 0.5;
    }

    // Check for lowercase letters
    if (/[a-z]/.test(password)) {
      score += 0.5;
    } else {
      feedback.push('Password must contain lowercase letters');
    }

    // Check for uppercase letters
    if (/[A-Z]/.test(password)) {
      score += 0.5;
    } else {
      feedback.push('Password must contain uppercase letters');
    }

    // Check for numbers
    if (/\d/.test(password)) {
      score += 0.5;
    } else {
      feedback.push('Password must contain numbers');
    }

    // Check for special characters
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      score += 0.5;
    } else {
      feedback.push('Password must contain special characters');
    }

    // Check for common patterns
    const commonPatterns = [
      /123456/,
      /password/i,
      /qwerty/i,
      /abc123/i,
      /admin/i,
      /letmein/i,
      /welcome/i,
    ];

    for (const pattern of commonPatterns) {
      if (pattern.test(password)) {
        score -= 1;
        feedback.push('Password contains common patterns that are easy to guess');
        break;
      }
    }

    // Check for repeated characters
    if (/(.)\1{2,}/.test(password)) {
      score -= 0.5;
      feedback.push('Password contains repeated characters');
    }

    // Check for sequential characters
    if (/(?:abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz|012|123|234|345|456|567|678|789|890)/i.test(password)) {
      score -= 0.5;
      feedback.push('Password contains sequential characters');
    }

    // Normalize score to 0-4 range
    score = Math.max(0, Math.min(4, score));

    const isValid = score >= 2 && feedback.length === 0;

    return {
      isValid,
      score: Math.round(score * 2) / 2, // Round to nearest 0.5
      feedback,
    };
  }

  /**
   * Generate a random password
   */
  static generateRandomPassword(length: number = 12): string {
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const numbers = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';

    const allChars = lowercase + uppercase + numbers + symbols;

    let password = '';

    // Ensure at least one character from each category
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += symbols[Math.floor(Math.random() * symbols.length)];

    // Fill the rest
    for (let i = 4; i < length; i++) {
      password += allChars[Math.floor(Math.random() * allChars.length)];
    }

    // Shuffle the password
    return password.split('').sort(() => Math.random() - 0.5).join('');
  }

  /**
   * Validate password against security requirements
   */
  static validatePasswordRequirements(password: string): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long');
    }

    if (password.length > 128) {
      errors.push('Password must be less than 128 characters long');
    }

    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    // Check for whitespace
    if (/\s/.test(password)) {
      errors.push('Password cannot contain whitespace');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Check if password has been compromised (basic check against common patterns)
   */
  static isPasswordCompromised(password: string): boolean {
    const commonPasswords = [
      '123456', '123456789', 'qwerty', 'password', '1234567',
      '12345678', '12345', 'iloveyou', '111111', '123123',
      'abc123', 'qwerty123', '1q2w3e4r', 'admin', 'qwertyuiop',
      'password1', '1234', '1234567890', '1234567890', 'letmein',
      'dragon', 'master', 'hello', 'freedom', 'whatever',
      'qazwsx', 'trustno1', '123qwe', '1qaz2wsx', 'zxcvbnm',
    ];

    const lowerPassword = password.toLowerCase();

    // Check if password is in common passwords list
    if (commonPasswords.includes(lowerPassword)) {
      return true;
    }

    // Check for common variations
    for (const commonPwd of commonPasswords) {
      if (lowerPassword.includes(commonPwd) || commonPwd.includes(lowerPassword)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get password strength description
   */
  static getPasswordStrengthDescription(score: number): string {
    switch (score) {
      case 0:
      case 0.5:
        return 'Very Weak';
      case 1:
      case 1.5:
        return 'Weak';
      case 2:
      case 2.5:
        return 'Fair';
      case 3:
      case 3.5:
        return 'Good';
      case 4:
        return 'Strong';
      default:
        return 'Unknown';
    }
  }

  /**
   * Get password strength color (for UI)
   */
  static getPasswordStrengthColor(score: number): string {
    switch (score) {
      case 0:
      case 0.5:
        return '#dc2626'; // Red
      case 1:
      case 1.5:
        return '#ea580c'; // Orange
      case 2:
      case 2.5:
        return '#ca8a04'; // Yellow
      case 3:
      case 3.5:
        return '#16a34a'; // Light Green
      case 4:
        return '#15803d'; // Green
      default:
        return '#6b7280'; // Gray
    }
  }
}

export default PasswordService;