import { eq } from "drizzle-orm";
import { z } from "zod";
import { drivers as driversT } from "@fourgo/db";
import { api, HttpError, parse, requireUser, revokeAllSessions } from "@/lib/server/http";
import { adjustDriverMoney, audit, getDriver, listDrivers, notify, updateDriver } from "@/lib/server/repo";

export const GET = api(async (req) => {
  await requireUser("admin");
  const status = new URL(req.url).searchParams.get("status");
  const list = await listDrivers(status && status !== "all" ? eq(driversT.status, status as "approved") : undefined);
  return { drivers: list.sort((a, b) => b.createdAt - a.createdAt).map((d) => ({ ...d, cancels: 0 })) };
});

const schema = z.object({
  driverId: z.string(),
  action: z.enum(["approve_doc", "reject_doc", "approve", "reject", "suspend", "unsuspend", "adjust"]),
  doc: z.enum(["identity", "licence", "registration", "insurance", "photos"]).optional(),
  reason: z.string().max(200).optional(),
  amount: z.number().int().optional(),
});

export const POST = api(async (req) => {
  const admin = await requireUser("admin");
  const b = await parse(req, schema);
  const d = await getDriver(b.driverId);
  if (!d) throw new HttpError(404, "Driver not found");
  switch (b.action) {
    case "approve_doc":
    case "reject_doc": {
      if (!b.doc || !d.docs[b.doc]) throw new HttpError(400, "Pick a document");
      const docs = { ...d.docs, [b.doc]: { ...d.docs[b.doc], status: b.action === "approve_doc" ? "approved" as const : "rejected" as const, reason: b.action === "reject_doc" ? b.reason || "Unreadable photo" : undefined } };
      await updateDriver(d.userId, { docs });
      if (b.action === "reject_doc") await notify(d.userId, "A document needs attention", `${b.doc}: ${b.reason || "Unreadable photo"}. Upload it again.`, "/driver/onboarding");
      break;
    }
    case "approve": {
      const missing = Object.entries(d.docs).filter(([, v]) => v.status !== "approved").map(([k]) => k);
      if (missing.length) throw new HttpError(400, `Approve all documents first: ${missing.join(", ")}`);
      await updateDriver(d.userId, { status: "approved" });
      await notify(d.userId, "You're approved", "Go online to start receiving jobs.", "/driver");
      break;
    }
    case "reject":
      await updateDriver(d.userId, { status: "rejected", online: false });
      await notify(d.userId, "Application not approved", b.reason || "Contact support for details.", "/driver/onboarding");
      break;
    case "suspend":
      await updateDriver(d.userId, { status: "suspended", online: false });
      await revokeAllSessions(d.userId); // signs the driver out of every device
      break;
    case "unsuspend":
      await updateDriver(d.userId, { status: "approved" });
      break;
    case "adjust":
      if (!b.amount) throw new HttpError(400, "Enter an amount");
      await adjustDriverMoney(d.userId, { balance: b.amount });
      break;
  }
  await audit(admin.id, `driver.${b.action}`, d.userId, { doc: b.doc, reason: b.reason, amount: b.amount });
  return { driver: await getDriver(d.userId) };
});
