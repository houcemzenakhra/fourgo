import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, quote } from "../src/pricing";
import { otpVerify, phone, driverAction } from "../src/contract";

const kouba = { lat: 36.7364, lng: 3.0872, label: "Kouba", floor: 2, lift: false };
const ardis = { lat: 36.7235, lng: 3.1515, label: "Ardis", floor: 0, lift: true };

describe("quote", () => {
  it("prices bigger vans higher and the driver gets total minus commission and fee", () => {
    const s = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "S", helpers: 0, mode: "now" }, DEFAULT_SETTINGS);
    const l = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "L", helpers: 0, mode: "now" }, DEFAULT_SETTINGS);
    expect(l.total).toBeGreaterThan(s.total);
    expect(s.driverNet + s.commission + s.bookingFee).toBeGreaterThanOrEqual(s.total - 10);
    expect(s.total % 10).toBe(0);
  });
  it("uses the measured road route when given", () => {
    const est = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "M", helpers: 0, mode: "now" }, DEFAULT_SETTINGS);
    const road = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "M", helpers: 0, mode: "now", route: { km: 25, minutes: 40 } }, DEFAULT_SETTINGS);
    expect(road.distanceKm).toBe(25);
    expect(road.durationMin).toBe(40);
    expect(road.total).toBeGreaterThan(est.total);
  });
  it("flexible windows are cheaper than now", () => {
    const now = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "M", helpers: 0, mode: "now" }, DEFAULT_SETTINGS);
    const flex = quote({ pickup: kouba, dropoff: ardis, stops: [], vanSize: "M", helpers: 0, mode: "flexible", windowDays: 4 }, DEFAULT_SETTINGS);
    expect(flex.total).toBeLessThan(now.total);
  });
});

describe("contract", () => {
  it("normalises Algerian mobile numbers to E.164", () => {
    expect(phone.parse("0550 12 34 56")).toBe("+213550123456");
    expect(phone.parse("+213770000001")).toBe("+213770000001");
    expect(phone.safeParse("0450123456").success).toBe(false);
    expect(phone.safeParse("055012").success).toBe(false);
  });
  it("defaults the login transport to cookie", () => {
    expect(otpVerify.parse({ phone: "0550123456", code: "123456" }).transport).toBe("cookie");
  });
  it("requires a 4-digit PIN and two photos to complete", () => {
    expect(driverAction.safeParse({ action: "complete", jobId: "j_123", pin: "12", photos: ["a", "b"] }).success).toBe(false);
    expect(driverAction.safeParse({ action: "complete", jobId: "j_123", pin: "1234", photos: ["a"] }).success).toBe(false);
    expect(driverAction.safeParse({ action: "complete", jobId: "j_123", pin: "1234", photos: ["a", "b"] }).success).toBe(true);
  });
});
