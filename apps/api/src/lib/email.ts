import "dotenv/config";
import { Resend } from "resend";

export type EmailMsg = { to: string; subject: string; html: string; text?: string };

const outbox: EmailMsg[] = [];

/** Test-only: emails captured instead of sent (NODE_ENV=test). */
export const getOutbox = (): EmailMsg[] => outbox;
export const clearOutbox = (): void => {
  outbox.length = 0;
};

const DEFAULT_FROM = "Eartone <onboarding@resend.dev>";

let resend: Resend | undefined;

/** "alice@example.com" -> "a***@example.com" for log lines. */
const redact = (email: string) => email.replace(/^(.).*(@.*)$/, "$1***$2");

/**
 * Sends via Resend when RESEND_API_KEY is set (non-empty), otherwise logs to the
 * console. In NODE_ENV=test it only records to the outbox, never calling Resend.
 */
export async function sendEmail(msg: EmailMsg): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    outbox.push(msg);
    return;
  }
  try {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      // The body holds reset/verify tokens: print it only outside production.
      if (process.env.NODE_ENV === "production") {
        console.error(`[email] RESEND_API_KEY missing; not sent to=${redact(msg.to)} subject=${msg.subject}`);
        return;
      }
      console.log(`[email] (no RESEND_API_KEY) to=${msg.to} subject=${msg.subject}
${msg.text ?? msg.html}`);
      return;
    }
    resend ??= new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM?.trim() || DEFAULT_FROM,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    if (error) console.error("[email] Resend failed:", error);
  } catch (err) {
    // Callers are fire-and-forget; a rejection would be an unhandledRejection.
    console.error(`[email] send failed to=${redact(msg.to)}`, err);
  }
}
