import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from '@jest/globals';

// Mock nodemailer prima dell'import del servizio
const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'test-id' });
const mockCreateTransport = jest.fn().mockReturnValue({ sendMail: mockSendMail });

jest.unstable_mockModule('nodemailer', () => ({
  default: { createTransport: mockCreateTransport },
}));

jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));

let sendPasswordResetEmail;
let isSmtpConfigured;

beforeAll(async () => {
  // Imposta env SMTP prima dell'import (il modulo legge le env al load)
  process.env.SMTP_HOST = 'smtp.test.com';
  process.env.SMTP_USER = 'test@test.com';
  process.env.SMTP_PASSWORD = 'password';
  process.env.SMTP_FROM = 'noreply@test.com';
  process.env.FRONTEND_URL = 'http://localhost:3000';

  const mod = await import('../../src/services/emailService.js');
  sendPasswordResetEmail = mod.sendPasswordResetEmail;
  isSmtpConfigured = mod.isSmtpConfigured;
});

beforeEach(() => jest.clearAllMocks());

describe('emailService', () => {
  it('isSmtpConfigured è true quando SMTP_HOST, SMTP_USER e SMTP_PASSWORD sono impostati', () => {
    expect(isSmtpConfigured).toBe(true);
  });

  it('sendPasswordResetEmail chiama sendMail con i campi corretti', async () => {
    await sendPasswordResetEmail('dest@example.com', 'rawtoken123', 'mario');

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const mail = mockSendMail.mock.calls[0][0];

    expect(mail.to).toBe('dest@example.com');
    expect(mail.subject).toContain('password');
    expect(mail.text).toContain('mario');
    expect(mail.text).toContain('rawtoken123');
    expect(mail.html).toContain('http://localhost:3000/reset-password?token=rawtoken123');
  });

  it('sendPasswordResetEmail lancia eccezione se sendMail fallisce', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('SMTP connection refused'));

    await expect(
      sendPasswordResetEmail('dest@example.com', 'tok', 'mario')
    ).rejects.toThrow('SMTP connection refused');
  });
});
