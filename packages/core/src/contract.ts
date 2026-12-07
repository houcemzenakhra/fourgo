/**
 * The API contract shared by the web app, the API routes and (by hand-mirrored Dart models)
 * the Flutter driver app. Every request body is validated with these schemas on the server.
 */
import { z } from "zod";

export const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .transform((s) => (s.startsWith("0") ? `+213${s.slice(1)}` : s))
  .refine((s) => /^\+213[5-7]\d{8}$/.test(s), "Enter an Algerian mobile number, e.g. 0550 12 34 56");

export const otpRequest = z.object({ phone, role: z.enum(["customer", "driver"]).default("customer") });
export const otpVerify = z.object({
  phone,
  code: z.string().regex(/^\d{6}$/, "The code has 6 digits"),
  name: z.string().trim().min(2).max(60).optional(),
  role: z.enum(["customer", "driver"]).default("customer"),
  /** "cookie" for the web app, "token" for the mobile app (bearer). */
  transport: z.enum(["cookie", "token"]).default("cookie"),
});

export const stop = latLng.extend({
  label: z.string().min(1).max(120),
  area: z.string().max(120).optional(),
  floor: z.number().int().min(0).max(40).default(0),
  lift: z.boolean().default(false),
  notes: z.string().max(400).optional(),
});

export const gpsPing = latLng.extend({
  heading: z.number().min(0).max(360).optional(),
  speed: z.number().min(0).max(80).optional(),
  accuracy: z.number().min(0).max(5000).optional(),
  at: z.number().int().optional(),
});

const jobRef = { jobId: z.string().min(3).max(64) };
const photoList = z.array(z.string().max(2048)).min(2).max(6);
/** Every action the driver app can post to /api/driver/action. */
export const driverAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("online") }),
  z.object({ action: z.literal("offline") }),
  z.object({ action: z.literal("gps"), ...gpsPing.shape }),
  z.object({ action: z.literal("accept"), ...jobRef }),
  z.object({ action: z.literal("decline"), ...jobRef, reason: z.string().max(80).optional() }),
  z.object({ action: z.literal("claim"), ...jobRef }),
  z.object({ action: z.literal("start_assigned"), ...jobRef }),
  z.object({ action: z.literal("arrived"), ...jobRef }),
  z.object({ action: z.literal("start_loading"), ...jobRef, photos: photoList }),
  z.object({ action: z.literal("start_trip"), ...jobRef }),
  z.object({ action: z.literal("arrived_dropoff"), ...jobRef }),
  z.object({ action: z.literal("complete"), ...jobRef, pin: z.string().regex(/^\d{4}$/, "The PIN has 4 digits"), photos: photoList }),
  z.object({ action: z.literal("request_extra"), ...jobRef, label: z.string().min(2).max(80), amount: z.number().positive().max(20000), kind: z.enum(["item", "stop"]).optional() }),
  z.object({ action: z.literal("cancel"), ...jobRef, reason: z.string().max(200).optional() }),
  z.object({ action: z.literal("rate_customer"), ...jobRef, rating: z.number().int().min(1).max(5) }),
  z.object({ action: z.literal("sos"), jobId: z.string().optional(), kind: z.string().max(40).optional() }),
  z.object({ action: z.literal("settle_cash") }),
  z.object({ action: z.literal("instant_payout") }),
  z.object({ action: z.literal("preferences"), corridors: z.array(z.string().max(60)).max(12).optional(), intercity: z.boolean().optional() }),
]);
export type DriverAction = z.infer<typeof driverAction>;

export const uploadRequest = z.object({
  kind: z.enum(["proof", "item", "doc", "chat", "dispute"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  size: z.number().int().positive().max(8 * 1024 * 1024),
});

/* ---------- realtime ---------- */

/** Channels a client may subscribe to over the WebSocket. Authorization is checked on the server. */
export type Channel = `job:${string}` | `driver:${string}` | `user:${string}` | "ops";

export type LiveEvent =
  | { type: "job.updated"; jobId: string; status: string; at: number }
  | { type: "job.position"; jobId: string; lat: number; lng: number; heading: number; etaMin: number | null; progress: number; at: number }
  | { type: "job.message"; jobId: string; id: string; senderId: string; body: string; image: string | null; at: number }
  | { type: "offer.new"; jobId: string; expiresAt: number; earn: number; pickup: string; dropoff: string; km: number; at: number }
  | { type: "offer.revoked"; jobId: string; at: number }
  | { type: "driver.position"; driverId: string; lat: number; lng: number; heading: number; busy: boolean; at: number }
  | { type: "notification"; title: string; body: string; link: string | null; at: number }
  | { type: "payment.updated"; jobId: string; status: string; at: number };

/** Messages a client sends over the socket. */
export const clientFrame = z.discriminatedUnion("type", [
  z.object({ type: z.literal("subscribe"), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal("unsubscribe"), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal("gps"), ...gpsPing.shape }),
  z.object({ type: z.literal("ping") }),
]);
export type ClientFrame = z.infer<typeof clientFrame>;
