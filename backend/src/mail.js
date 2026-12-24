import { createTransport } from 'nodemailer';

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Builds the plain and HTML versions of a message with one button. */
export function compose({ greeting, body, button, url, footer }) {
  const text = `${greeting}\n\n${body}\n\n${button}: ${url}\n\n${footer}\n`;
  const html = `<!doctype html><html><body style="margin:0;background:#f3f4f6;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:32px">
<p style="margin:0 0 24px;font-size:18px;font-weight:bold;color:#1a56db">SkillBridge</p>
<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${escape(greeting)}</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6">${escape(body)}</p>
<a href="${escape(url)}" style="display:inline-block;background:#1a56db;color:#fff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:6px">${escape(button)}</a>
<p style="margin:28px 0 0;font-size:13px;line-height:1.5;color:#4b5563">${escape(footer)}</p>
</div></body></html>`;
  return { text, html };
}

/** Sends through the SMTP server in the URL, e.g. smtps://user:password@smtp.example.com:465 */
export function smtpMailer(url, from) {
  const transport = createTransport(url);
  return {
    delivers: true,
    send: (message) => transport.sendMail({ from, ...message }),
  };
}

/** Without an email service, messages are printed so links can be opened while developing. */
export const consoleMailer = {
  delivers: false,
  send: async ({ to, subject, text }) => console.log(`\n--- Email to ${to}: ${subject}\n${text}---\n`),
};
