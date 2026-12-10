import nodemailer from 'nodemailer';
import { getLogger } from '../config/logger.js';

const log = getLogger('emailService');

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10);
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASSWORD = process.env.SMTP_PASSWORD;
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER;
const SMTP_SECURE = process.env.SMTP_SECURE === 'true'; // true = TLS porta 465

const isConfigured = !!(SMTP_HOST && SMTP_USER && SMTP_PASSWORD);

let transporter = null;

function getTransporter() {
  if (!isConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    });
  }
  return transporter;
}

/**
 * Invia email di reset password.
 * Lancia eccezione se SMTP non configurato o invio fallisce.
 */
export async function sendPasswordResetEmail(to, rawToken, username) {
  const transport = getTransporter();

  if (!transport) {
    throw new Error('SMTP non configurato: impossibile inviare email di reset password. Imposta SMTP_HOST, SMTP_USER e SMTP_PASSWORD.');
  }

  const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${rawToken}`;

  const mailOptions = {
    from: `"DocuMind AI" <${SMTP_FROM}>`,
    to,
    subject: 'Reimposta la tua password — DocuMind AI',
    text: `Ciao ${username},\n\nHai richiesto il reset della password.\nClicca sul link seguente (valido 1 ora):\n\n${resetUrl}\n\nSe non hai richiesto il reset, ignora questa email.\n\nDocuMind AI`,
    html: `
      <p>Ciao <strong>${username}</strong>,</p>
      <p>Hai richiesto il reset della password.</p>
      <p><a href="${resetUrl}" style="background:#2563eb;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Reimposta password</a></p>
      <p style="color:#6b7280;font-size:12px;">Il link è valido per 1 ora. Se non hai richiesto il reset, ignora questa email.</p>
      <p style="color:#6b7280;font-size:12px;">DocuMind AI</p>
    `,
  };

  await transport.sendMail(mailOptions);
  log.info({ to, username }, 'Email reset password inviata');
}

export { isConfigured as isSmtpConfigured };
