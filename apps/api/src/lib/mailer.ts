import { config } from '../config.js';

export type Mail = { to: string; subject: string; text: string; html?: string };

/** True when emails really leave the building; otherwise they are only logged. */
export function mailConfigured(): boolean {
  return !!config.resendApiKey;
}

export async function sendMail(mail: Mail): Promise<void> {
  if (!mailConfigured()) {
    console.info(`[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
  });
  if (!res.ok) {
    // The caller's answer must not depend on delivery (no account enumeration); log and move on.
    console.error(`[mail] send failed ${res.status}: ${await res.text().catch(() => '')}`);
  }
}

/** sel***@gmail.com */
export function maskEmail(email: string): string {
  const [name = '', domain = ''] = email.split('@');
  return `${name.slice(0, Math.min(3, Math.max(1, name.length - 1)))}***@${domain}`;
}
