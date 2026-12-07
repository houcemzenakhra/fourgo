/**
 * Phone verification by SMS code.
 *
 * SMS_PROVIDER=twilio   Twilio Verify (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SID).
 *                       Twilio generates, sends and checks the code; we only rate-limit.
 * SMS_PROVIDER=console  Development: the code is logged and is SMS_DEV_CODE (default 123456).
 *                       Refused when NODE_ENV=production unless ALLOW_CONSOLE_SMS=1 (staging demos).
 */
import crypto from "node:crypto";
import { kv, rateLimit } from "./redis";

export class SmsError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface SmsVerifier {
  readonly name: string;
  start(phone: string): Promise<void>;
  check(phone: string, code: string): Promise<boolean>;
}

const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

class ConsoleVerifier implements SmsVerifier {
  readonly name = "console";
  async start(phone: string) {
    const code = process.env.SMS_DEV_CODE ?? "123456";
    await kv.set(`otp:${phone}`, hash(`${phone}:${code}`), 300);
    console.info(`[sms:console] code for ${phone}: ${code}`);
  }
  async check(phone: string, code: string) {
    const stored = await kv.get(`otp:${phone}`);
    if (!stored) return false;
    const ok = crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(hash(`${phone}:${code}`)));
    if (ok) await kv.del(`otp:${phone}`);
    return ok;
  }
}

class TwilioVerifier implements SmsVerifier {
  readonly name = "twilio";
  private base = `https://verify.twilio.com/v2/Services/${process.env.TWILIO_VERIFY_SID}`;
  private auth = "Basic " + Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");

  private async post(path: string, form: Record<string, string>) {
    const res = await fetch(`${this.base}${path}`, {
      method: "POST",
      headers: { Authorization: this.auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as { status?: string; message?: string; code?: number };
    if (!res.ok) {
      // 20404: no pending verification (expired or already approved)
      if (json.code === 20404) return { status: "expired" };
      console.error("[sms:twilio]", res.status, json.message);
      throw new SmsError(502, "We couldn't send the SMS. Try again in a minute.");
    }
    return json;
  }
  async start(phone: string) {
    await this.post("/Verifications", { To: phone, Channel: "sms" });
  }
  async check(phone: string, code: string) {
    const r = await this.post("/VerificationCheck", { To: phone, Code: code });
    return r.status === "approved";
  }
}

export function smsVerifier(): SmsVerifier {
  const p = process.env.SMS_PROVIDER ?? "console";
  if (p === "twilio") {
    for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VERIFY_SID"]) if (!process.env[k]) throw new Error(`${k} is not set`);
    return new TwilioVerifier();
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_CONSOLE_SMS !== "1") {
    throw new Error("SMS_PROVIDER=console is not allowed in production. Set SMS_PROVIDER=twilio.");
  }
  return new ConsoleVerifier();
}

/** Start a verification with abuse limits: 1 SMS / 30 s and 5 / hour per number, 20 / hour per IP. */
export async function sendCode(phone: string, ip: string) {
  if (!(await rateLimit(`otp:30s:${phone}`, 1, 30))) throw new SmsError(429, "Wait 30 seconds before asking for another code.");
  if (!(await rateLimit(`otp:1h:${phone}`, 5, 3600))) throw new SmsError(429, "Too many codes for this number. Try again in an hour.");
  if (!(await rateLimit(`otp:ip:${ip}`, 20, 3600))) throw new SmsError(429, "Too many requests. Try again later.");
  const v = smsVerifier();
  await v.start(phone);
  return { provider: v.name };
}

/** Check a code; 5 wrong attempts lock the number for 15 minutes. */
export async function checkCode(phone: string, code: string) {
  const fails = Number((await kv.get(`otp:fail:${phone}`)) ?? 0);
  if (fails >= 5) throw new SmsError(429, "Too many wrong codes. Try again in 15 minutes.");
  const ok = await smsVerifier().check(phone, code);
  if (!ok) {
    await kv.incr(`otp:fail:${phone}`, 900);
    throw new SmsError(400, "Wrong or expired code. Check the SMS and try again.");
  }
  await kv.del(`otp:fail:${phone}`);
  return true;
}
