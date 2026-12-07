import { sql } from "drizzle-orm";
import { db, drivers } from "@fourgo/db";
import { driverAction } from "@fourgo/core/contract";
import { driveMinutes } from "@fourgo/core/geo";
import { api, HttpError, parse, requireDriver } from "@/lib/server/http";
import { acceptOffer, autoOnwardCapacity, declineOffer, driverAdvance, jobView, recordGps, setStatus } from "@/lib/server/engine";
import { audit, getJob, insertIncident, insertPayout, lockJob, notify, saveJob, updateDriver } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";

export const POST = api(async (req) => {
  const { user, driver } = await requireDriver();
  const b = await parse(req, driverAction);

  switch (b.action) {
    case "online":
      if (driver.status !== "approved") throw new HttpError(403, "Your account is still being verified");
      await updateDriver(user.id, { online: true, lat: driver.lat, lng: driver.lng });
      return { ok: true };
    case "offline":
      await updateDriver(user.id, { online: false });
      return { ok: true };
    case "gps":
      await recordGps(user.id, b);
      return { ok: true };
    case "accept": {
      const job = await acceptOffer(b.jobId, driver);
      return { job: await jobView(job, user.id) };
    }
    case "decline":
      await declineOffer(b.jobId, user.id);
      return { ok: true };
    case "claim": {
      const job = await transaction(async (t) => {
        const job = await lockJob(b.jobId, t);
        if (!job || job.driverId || !["scheduled", "open"].includes(job.status)) throw new HttpError(409, "This job was just taken");
        job.driverId = user.id;
        const at = job.scheduledAt ?? job.windowStart ?? Date.now();
        job.scheduledAt = at;
        setStatus(job, "assigned", "Claimed from job board");
        await saveJob(job, t);
        await notify(job.customerId, "Driver confirmed", `${driver.name} will handle your move.`, `/app/track/${job.id}`, t);
        if (job.intercity) await autoOnwardCapacity(driver, job, at + driveMinutes(job.price.distanceKm) * 60_000 + 3_600_000, t);
        return job;
      });
      return { job: await jobView(job, user.id) };
    }
    case "start_assigned": {
      const job = await transaction(async (t) => {
        const job = await lockJob(b.jobId, t);
        if (!job || job.driverId !== user.id || job.status !== "assigned") throw new HttpError(400, "This job can't be started");
        job.startPos = { lat: driver.lat, lng: driver.lng };
        setStatus(job, "accepted");
        setStatus(job, "arriving");
        await saveJob(job, t);
        await notify(job.customerId, "Your driver is on the way", `${driver.name} has started your move.`, `/app/track/${job.id}`, t);
        return job;
      });
      return { job: await jobView(job, user.id) };
    }
    case "sos": {
      const job = b.jobId ? await getJob(b.jobId) : null;
      await insertIncident({ jobId: job?.id ?? null, userId: user.id, kind: b.kind ?? "sos", lat: driver.lat, lng: driver.lng });
      await audit(user.id, "sos", job?.id ?? user.id, { kind: b.kind });
      return { ok: true };
    }
    case "settle_cash": {
      // Single UPDATE so a double tap can't settle twice.
      const [r] = await db().update(drivers)
        .set({ cashOwed: sql`${drivers.cashOwed} - least(${drivers.cashOwed}, ${drivers.balance})`, balance: sql`${drivers.balance} - least(${drivers.cashOwed}, ${drivers.balance})` })
        .where(sql`${drivers.userId} = ${user.id} and least(${drivers.cashOwed}, ${drivers.balance}) > 0`)
        .returning({ cashOwed: drivers.cashOwed });
      if (!r) throw new HttpError(400, "Nothing to settle from your balance. Pay at a partner point.");
      return { settled: driver.cashOwed - r.cashOwed };
    }
    case "instant_payout": {
      const paid = await transaction(async (t) => {
        const [r] = await t.update(drivers).set({ balance: 0 })
          .where(sql`${drivers.userId} = ${user.id} and ${drivers.balance} >= 1000`).returning({ userId: drivers.userId });
        if (!r) throw new HttpError(400, "You need at least 1,000 DA to cash out");
        const fee = Math.round(driver.balance * 0.02);
        await insertPayout({ driverId: user.id, amount: driver.balance - fee, method: "Instant · CCP", status: "processing" }, t);
        return { paid: driver.balance - fee, fee };
      });
      return paid;
    }
    case "preferences":
      await updateDriver(user.id, { corridors: b.corridors ?? driver.corridors, intercity: b.intercity ?? driver.intercity });
      return { ok: true };
    default: {
      const job = await driverAdvance(b.jobId, driver, b.action, b as Record<string, unknown>);
      return { job: await jobView(job, user.id) };
    }
  }
});
