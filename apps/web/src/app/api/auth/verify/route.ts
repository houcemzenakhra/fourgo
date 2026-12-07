import { otpVerify } from "@fourgo/core/contract";
import { CITY_CENTERS } from "@fourgo/core/geo";
import { VAN_SPECS } from "@fourgo/core/types";
import { checkCode } from "@fourgo/services/sms";
import { kv } from "@fourgo/services/redis";
import { api, createSession, parse, setSessionCookie } from "@/lib/server/http";
import { createUser, getDriver, getUserByPhone, insertDriver } from "@/lib/server/repo";
import { transaction } from "@/lib/server/live";

/**
 * Exchange an SMS code for a session. New numbers must also send a name.
 * transport "cookie" (web) sets an httpOnly cookie; "token" (mobile apps) returns the bearer token once.
 */
export const POST = api(async (req) => {
  const b = await parse(req, otpVerify);
  // A new number verifies once, then sends its name with the same code within 10 minutes.
  const verifiedKey = `otp:verified:${b.phone}:${b.code}`;
  if (!(await kv.get(verifiedKey))) await checkCode(b.phone, b.code);
  let user = await getUserByPhone(b.phone);
  if (!user && !b.name) {
    await kv.set(verifiedKey, "1", 600);
    return { needsName: true };
  }
  await kv.del(verifiedKey);
  if (!user) {
    user = await transaction(async (t) => {
      const u = await createUser({ phone: b.phone, name: b.name!, role: b.role }, t);
      if (b.role === "driver") {
        const c = CITY_CENTERS["Algiers"];
        await insertDriver({
          userId: u.id, status: "pending", vanSize: "M", vanModel: "", plate: "", vanColor: "White", capacityM3: VAN_SPECS.M.m3, online: false,
          lat: c.lat, lng: c.lng, heading: 0, home: { ...c, label: "Algiers" }, jobsDone: 0, acceptance: 1, cashOwed: 0, balance: 0,
          docs: { identity: { status: "todo" }, licence: { status: "todo" }, registration: { status: "todo" }, insurance: { status: "todo" }, photos: { status: "todo" } },
          sim: false, corridors: [], intercity: false, createdAt: Date.now(),
        }, t);
      }
      return u;
    });
  }
  const client = b.transport === "token" ? (user.role === "driver" ? "driver_app" : "customer_app") : "web";
  const token = await createSession(user.id, client);
  if (b.transport === "cookie") await setSessionCookie(token);
  const driver = user.role === "driver" ? await getDriver(user.id) : null;
  const home = user.role === "admin" ? "/admin" : user.role === "driver" ? (driver?.status === "approved" ? "/driver" : "/driver/onboarding") : "/app";
  return { user, driver, home, token: b.transport === "token" ? token : undefined };
});
