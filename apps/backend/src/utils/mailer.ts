import { env } from '../config/env';
import { logger } from '../config/logger';

interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Sends transactional email through Resend when configured. Without an API key
 * (local development), the message is logged so the flow can still be tested.
 */
export async function sendMail(input: MailInput): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    if (env.isProduction) {
      logger.warn('Email delivery is unavailable because RESEND_API_KEY is not configured.');
      return false;
    }
    logger.info({ to: input.to, subject: input.subject, text: input.text }, 'Email (dev mode)');
    return false;
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });
    if (!response.ok) {
      const body = await response.text();
      logger.error({ status: response.status, body }, 'Resend email failed');
      return false;
    }
    return true;
  } catch (error) {
    logger.error({ err: error }, 'Resend email request failed');
    return false;
  }
}

export async function sendPasswordResetEmail(to: string, name: string, token: string): Promise<boolean> {
  return sendMail({
    to,
    subject: 'Reset your HostelMate password',
    text: `Hi ${name},\n\nUse this code to reset your HostelMate password: ${token}\n\nIt expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes. If you did not request this, you can safely ignore this email.\n\n— HostelMate`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:32px;background:#F7F5FB;border-radius:24px">
      <h2 style="color:#171A2B">Reset your password</h2>
      <p style="color:#5C6075">Hi ${name}, use the code below to reset your HostelMate password.</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:4px;padding:16px;background:#fff;border-radius:16px;text-align:center;color:#6C4EF6">${token}</div>
      <p style="color:#83879B;font-size:13px">This code expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>
    </div>`,
  });
}
