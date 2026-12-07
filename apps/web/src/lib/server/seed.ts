import { desc, eq } from "drizzle-orm";
import { db, jobs as jobsT, payouts, uid } from "@fourgo/db";
import { PLACES, CITY_CENTERS, placeById, type LatLng } from "@fourgo/core/geo";
import { DEFAULT_SETTINGS, quote } from "@fourgo/core/pricing";
import type { Driver, DriverDocs, Job, JobStatus, Stop, VanSize } from "@fourgo/core/types";
import { VAN_SPECS } from "@fourgo/core/types";
import { addMessage, createUser, insertDispute, insertDriver, insertJob, insertRoute, notify, saveSettings } from "./repo";

/** Demo phone numbers in E.164 (+213 5/6/7 + 8 digits), the format the login normalises to. */
const ph = (local: string) => `+213${local.replace(/^0/, "").padEnd(9, "0").slice(0, 9)}`;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261201);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const between = (a: number, b: number) => a + rand() * (b - a);
const int = (a: number, b: number) => Math.floor(between(a, b + 1));

const FIRST = ["Yacine", "Karim", "Sofiane", "Walid", "Mehdi", "Nassim", "Amine", "Bilal", "Riad", "Hichem", "Samir", "Farid", "Mourad", "Nabil", "Rachid", "Djamel", "Lotfi", "Adel", "Islam", "Ayoub", "Hamza", "Zakaria", "Toufik", "Redouane", "Omar", "Khaled", "Fares", "Anis"];
const FIRST_F = ["Amina", "Nadia", "Sarah", "Lina", "Meriem", "Yasmine", "Imane", "Rania", "Kenza", "Houda", "Selma", "Asma", "Feriel", "Ines"];
const LAST = ["Benali", "Haddad", "Mansouri", "Boudiaf", "Belkacem", "Cherif", "Saidi", "Kaci", "Ouali", "Brahimi", "Hamidi", "Rahmani", "Djebbar", "Meziane", "Ait Ahmed", "Zerrouki", "Bensalem", "Khelifi", "Larbi", "Toumi"];
const VANS: Record<VanSize, string[]> = {
  S: ["Renault Kangoo", "Peugeot Partner", "Citroën Berlingo", "Dacia Dokker"],
  M: ["Peugeot Boxer", "Hyundai H-1", "Renault Trafic", "Fiat Ducato"],
  L: ["Renault Master", "Iveco Daily", "Mercedes Sprinter", "Hyundai H350"],
};
const COLORS = ["White", "White", "Silver", "Blue", "Grey", "Red"];

const docsApproved = (): DriverDocs => ({
  identity: { status: "approved" },
  licence: { status: "approved", expires: "2029-03-01" },
  registration: { status: "approved" },
  insurance: { status: "approved", expires: "2027-01-10" },
  photos: { status: "approved" },
});

function docFile(label: string, hue: number) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='480' height='300'><rect width='480' height='300' rx='18' fill='hsl(${hue},40%,94%)'/><rect x='24' y='24' width='120' height='150' rx='10' fill='hsl(${hue},30%,80%)'/><circle cx='84' cy='80' r='28' fill='hsl(${hue},25%,65%)'/><rect x='52' y='118' width='64' height='40' rx='20' fill='hsl(${hue},25%,65%)'/><text x='170' y='60' font-family='Arial' font-size='20' font-weight='700' fill='hsl(${hue},40%,25%)'>${label}</text><rect x='170' y='84' width='250' height='12' rx='6' fill='hsl(${hue},20%,80%)'/><rect x='170' y='108' width='210' height='12' rx='6' fill='hsl(${hue},20%,80%)'/><rect x='170' y='132' width='230' height='12' rx='6' fill='hsl(${hue},20%,80%)'/><rect x='24' y='210' width='432' height='14' rx='7' fill='hsl(${hue},20%,84%)'/><rect x='24' y='236' width='360' height='14' rx='7' fill='hsl(${hue},20%,84%)'/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function stopFrom(id: string, floor = 0, lift = false, notes = ""): Stop {
  const p = placeById(id)!;
  return { lat: p.lat, lng: p.lng, label: p.name, area: p.area, floor, lift, notes };
}
function jitter(s: Stop, km = 1.2): Stop {
  const d = km / 111;
  return { ...s, lat: s.lat + between(-d, d), lng: s.lng + between(-d, d) };
}

const DAY = 86400000;
const HOUR = 3600000;

/** Idempotent demo data: does nothing when users exist. */
export async function seed() {
  const [any] = await db().select({ id: jobsT.id }).from(jobsT).limit(1);
  if (any) return false;
  const now = Date.now();
  await saveSettings(DEFAULT_SETTINGS);

  /* ---------- core accounts ---------- */
  const amina = await createUser({
    phone: ph("0550000001"), name: "Amina Benali", role: "customer", lang: "en", rating: 4.9, ratingCount: 6, wallet: 1500,
    savedPlaces: [
      { label: "Home", place: stopFrom("hydra", 3, false, "Building B, blue door") },
      { label: "Work", place: stopFrom("bab-ezzouar", 0, true) },
    ],
    createdAt: now - 120 * DAY,
  });
  const karim = await createUser({ phone: ph("0550000002"), name: "Karim Haddad", role: "customer", company: "Meubles Haddad", rating: 4.8, ratingCount: 41, createdAt: now - 200 * DAY });
  await createUser({ phone: ph("0770000001"), name: "Sofiane Ops", role: "admin", createdAt: now - 300 * DAY });

  const extraCustomers = [];
  for (let i = 0; i < 34; i++) extraCustomers.push(await createUser({
      phone: ph(`0551${String(100000 + i).slice(1)}`),
      name: `${i % 2 ? pick(FIRST_F) : pick(FIRST)} ${pick(LAST)}`,
      role: "customer",
      rating: Math.round(between(4.5, 5) * 10) / 10,
      ratingCount: int(1, 12),
      createdAt: now - int(5, 160) * DAY,
    }));
  const annabaElectro = await createUser({ phone: ph("0552000001"), name: "Annaba Electro", role: "customer", company: "Annaba Electro SARL", createdAt: now - 90 * DAY });
  const nadia = await createUser({ phone: ph("0552000002"), name: "Nadia Kaci", role: "customer", createdAt: now - 30 * DAY });
  const rachid = await createUser({ phone: ph("0552000003"), name: "Rachid Saidi", role: "customer", createdAt: now - 40 * DAY });

  /* ---------- drivers ---------- */
  async function addDriver(o: {
    phone: string; name: string; at: LatLng; home: LatLng & { label: string }; size: VanSize; online: boolean; sim: boolean;
    status?: Driver["status"]; docs?: DriverDocs; jobsDone?: number; rating?: number; intercity?: boolean; corridors?: string[];
    cashOwed?: number; balance?: number; createdAt?: number;
  }) {
    const u = await createUser({
      phone: o.phone, name: o.name, role: "driver", rating: o.rating ?? Math.round(between(4.55, 4.98) * 100) / 100,
      ratingCount: o.jobsDone ?? 0, createdAt: o.createdAt ?? now - int(30, 400) * DAY,
    });
    await insertDriver({
      userId: u.id, status: o.status ?? "approved", vanSize: o.size, vanModel: pick(VANS[o.size]),
      plate: `${int(10000, 99999)}-${int(110, 125)}-${String(int(1, 48)).padStart(2, "0")}`, vanColor: pick(COLORS),
      capacityM3: VAN_SPECS[o.size].m3, online: o.online, lat: o.at.lat, lng: o.at.lng, heading: between(0, 360), home: o.home,
      jobsDone: o.jobsDone ?? int(40, 900), acceptance: Math.round(between(0.82, 0.99) * 100) / 100, cashOwed: o.cashOwed ?? int(0, 6000),
      balance: o.balance ?? int(2000, 30000), docs: o.docs ?? docsApproved(), sim: o.sim, corridors: o.corridors ?? [],
      intercity: o.intercity ?? false, createdAt: o.createdAt ?? now - int(30, 400) * DAY,
    });
    return u;
  }

  const annaba = placeById("annaba")!;
  const abderrahman = await addDriver({
    phone: ph("0660000001"), name: "Abderrahman Bouzid", at: { lat: annaba.lat, lng: annaba.lng },
    home: { lat: annaba.lat, lng: annaba.lng, label: "Annaba" }, size: "L", online: false, sim: false, jobsDone: 312, rating: 4.93,
    intercity: true, corridors: ["Annaba>Algiers", "Algiers>Oran", "Oran>Annaba"], cashOwed: 4200, balance: 18600, createdAt: now - 380 * DAY,
  });
  const kouba = placeById("kouba")!;
  const yacine = await addDriver({
    phone: ph("0660000002"), name: "Yacine Mansouri", at: { lat: kouba.lat + 0.004, lng: kouba.lng - 0.006 },
    home: { lat: kouba.lat, lng: kouba.lng, label: "Kouba, Algiers" }, size: "M", online: false, sim: false, jobsDone: 148, rating: 4.88,
    cashOwed: 2600, balance: 9400, createdAt: now - 210 * DAY,
  });

  const algiersSpots = PLACES.filter((p) => p.city === "Algiers");
  const simDrivers: string[] = [];
  for (let i = 0; i < 26; i++) {
    const spot = pick(algiersSpots);
    const size: VanSize = i % 5 === 0 ? "S" : i % 3 === 0 ? "L" : "M";
    const u = await addDriver({
      phone: ph(`0661${String(100000 + i).slice(1)}`), name: `${pick(FIRST)} ${pick(LAST)}`,
      at: { lat: spot.lat + between(-0.012, 0.012), lng: spot.lng + between(-0.015, 0.015) },
      home: { lat: spot.lat, lng: spot.lng, label: `${spot.name}, Algiers` }, size, online: i < 21, sim: true,
    });
    simDrivers.push(u.id);
  }
  const intercityDrivers: Record<string, string> = {};
  for (const [i, city] of ["Oran", "Oran", "Constantine", "Sétif", "Annaba", "Blida", "Béjaïa"].entries()) {
    const c = CITY_CENTERS[city];
    const u = await addDriver({
      phone: ph(`0662${String(100000 + i).slice(1)}`), name: `${pick(FIRST)} ${pick(LAST)}`,
      at: { lat: c.lat + between(-0.02, 0.02), lng: c.lng + between(-0.02, 0.02) }, home: { ...c, label: city },
      size: i % 2 ? "M" : "L", online: true, sim: true, intercity: true,
    });
    intercityDrivers[`${city}${i}`] = u.id;
  }

  // Applicants waiting for verification
  for (let i = 0; i < 5; i++) {
    const spot = pick(algiersSpots);
    const statuses: DriverDocs[keyof DriverDocs]["status"][] = ["review", "review", "review", i === 3 ? "rejected" : "review", i === 4 ? "todo" : "review"];
    await addDriver({
      phone: ph(`0663${String(100000 + i).slice(1)}`), name: `${pick(FIRST)} ${pick(LAST)}`, at: { lat: spot.lat, lng: spot.lng },
      home: { lat: spot.lat, lng: spot.lng, label: `${spot.name}, Algiers` }, size: pick(["S", "M", "L"] as VanSize[]), online: false, sim: true,
      status: "pending", jobsDone: 0, rating: 5, cashOwed: 0, balance: 0, createdAt: now - int(0, 5) * DAY - int(1, 20) * HOUR,
      docs: {
        identity: { status: statuses[0], file: docFile("National ID", 210) },
        licence: { status: statuses[1], file: docFile("Driving licence", 160), expires: "2028-06-30" },
        registration: { status: statuses[2], file: docFile("Carte grise", 30) },
        insurance: { status: statuses[3], file: docFile("Insurance", 280), expires: i === 3 ? "2026-12-09" : "2027-08-15", reason: i === 3 ? "Document expires in less than 30 days" : undefined },
        photos: { status: statuses[4], file: statuses[4] === "todo" ? undefined : docFile("Van photos", 100) },
      },
    });
  }

  /* ---------- jobs ---------- */
  const settings = DEFAULT_SETTINGS;
  let codeN = 48210;
  async function makeJob(o: {
    customerId: string; driverId: string | null; pickup: Stop; dropoff: Stop; size: VanSize; helpers: number; status: JobStatus;
    createdAt: number; mode?: Job["mode"]; category?: string; windowDays?: number; windowStart?: number | null; windowEnd?: number | null;
    scheduledAt?: number | null; rating?: number | null; tags?: string[]; tip?: number; payment?: Job["payment"]; items?: Job["items"];
    volume?: number; shared?: boolean; intercity?: boolean;
  }): Promise<Job> {
    const mode = o.mode ?? "now";
    const price = quote(
      { pickup: o.pickup, dropoff: o.dropoff, vanSize: o.size, helpers: o.helpers, mode, windowDays: o.windowDays, shared: o.shared, volumeM3: o.volume },
      settings,
    );
    const log: Job["statusLog"] = [];
    let t = o.createdAt;
    if (o.status === "completed") {
      const steps: JobStatus[] = ["searching", "accepted", "arriving", "arrived", "loading", "in_transit", "unloading", "completed"];
      for (const s of steps) {
        log.push({ status: s, at: t });
        t += s === "in_transit" ? price.durationMin * 60000 : s === "searching" ? int(30, 150) * 1000 : int(4, 20) * 60000;
      }
    } else {
      log.push({ status: o.status, at: t });
    }
    const job: Job = {
      id: uid("j_"), code: `FG-${codeN++}`, customerId: o.customerId, driverId: o.driverId, mode, status: o.status, vanSize: o.size,
      helpers: o.helpers, category: o.category ?? pick(["boxes", "item", "studio", "flat2"]), items: o.items ?? [], photos: [], pickup: o.pickup,
      dropoff: o.dropoff, stops: [], scheduledAt: o.scheduledAt ?? null, windowStart: o.windowStart ?? null, windowEnd: o.windowEnd ?? null,
      price, total: price.total, payment: o.payment ?? (rand() < 0.68 ? "cash" : "card"), promo: null, statusLog: log,
      pin: String(int(1000, 9999)), proof: { pickup: [], dropoff: [] }, rating: o.rating ?? null, ratingTags: o.tags ?? [], tip: o.tip ?? 0,
      driverRatingOfCustomer: o.status === "completed" ? 5 : null, offer: null, chainId: null, routeId: null, shareToken: uid("s"),
      extras: [], waitingStartedAt: null, cancelReason: null, volumeM3: o.volume ?? 0, intercity: o.intercity ?? false, startPos: null,
      createdAt: o.createdAt, updatedAt: t,
    };
    await insertJob(job);
    return job;
  }

  const TAGS = ["On time", "Careful with items", "Friendly", "Clean van", "Great helpers"];
  const allCustomers = [amina, karim, ...extraCustomers];
  // History over 21 days: drives analytics, earnings, ratings
  for (let i = 0; i < 190; i++) {
    const daysAgo = between(0.2, 21);
    const created = now - daysAgo * DAY;
    const a = jitter(stopFrom(pick(algiersSpots).id, int(0, 5), rand() < 0.4));
    let b = jitter(stopFrom(pick(algiersSpots).id, int(0, 5), rand() < 0.4));
    if (Math.abs(a.lat - b.lat) < 0.01) b = jitter(stopFrom("rouiba", 1, false));
    const driverId = i % 9 === 0 ? yacine.id : pick(simDrivers);
    const cancelled = rand() < 0.06;
    const rating = cancelled ? null : rand() < 0.82 ? (rand() < 0.8 ? 5 : 4) : null;
    await makeJob({
      customerId: pick(allCustomers).id, driverId: cancelled ? null : driverId, pickup: a, dropoff: b, size: pick(["S", "M", "M", "L"] as VanSize[]),
      helpers: int(0, 2), status: cancelled ? "cancelled" : "completed", createdAt: created, rating,
      tags: rating === 5 ? [pick(TAGS), pick(TAGS)].filter((v, k, arr) => arr.indexOf(v) === k) : [], tip: rating === 5 && rand() < 0.3 ? pick([200, 300, 500]) : 0,
    });
  }
  // Amina's own history
  const aminaPast = await makeJob({
    customerId: amina.id, driverId: yacine.id, pickup: stopFrom("hydra", 3, false, "Building B"), dropoff: stopFrom("cheraga", 1, true),
    size: "M", helpers: 1, status: "completed", createdAt: now - 9 * DAY, rating: 5, tags: ["Careful with items", "On time"], tip: 300, category: "studio",
    items: [{ id: "sofa", label: "Sofa", qty: 1, m3: 1.4 }, { id: "box", label: "Box", qty: 12, m3: 0.08 }],
  });
  await addMessage(aminaPast.id, yacine.id, "Hello, I'm 5 minutes away.", null, now - 9 * DAY + 10 * 60000);
  await addMessage(aminaPast.id, amina.id, "Great, the building has no lift, 3rd floor.", null, now - 9 * DAY + 11 * 60000);
  await addMessage(aminaPast.id, yacine.id, "No problem, I'm with my helper.", null, now - 9 * DAY + 12 * 60000);
  await makeJob({ customerId: amina.id, driverId: pick(simDrivers), pickup: stopFrom("ardis"), dropoff: stopFrom("hydra", 3, false), size: "S", helpers: 0, status: "completed", createdAt: now - 34 * DAY, rating: 5, tags: ["Friendly"], category: "item" });
  await makeJob({ customerId: amina.id, driverId: pick(simDrivers), pickup: stopFrom("bab-ezzouar-mall"), dropoff: stopFrom("hydra", 3, false), size: "S", helpers: 1, status: "completed", createdAt: now - 61 * DAY, rating: 4, category: "item" });
  await makeJob({
    customerId: amina.id, driverId: null, pickup: stopFrom("hydra", 3, false), dropoff: stopFrom("bordj-el-kiffan", 2, true), size: "L", helpers: 2,
    status: "scheduled", createdAt: now - 1 * DAY, mode: "scheduled", scheduledAt: new Date(now + 3 * DAY).setHours(9, 30, 0, 0), category: "flat2",
  });
  // Karim (SME) deliveries
  for (let i = 0; i < 14; i++) {
    await makeJob({
      customerId: karim.id, driverId: pick(simDrivers), pickup: stopFrom("el-harrach", 0, true, "Meubles Haddad showroom"),
      dropoff: jitter(stopFrom(pick(algiersSpots).id, int(0, 6), rand() < 0.5)), size: pick(["M", "L"] as VanSize[]), helpers: 1,
      status: "completed", createdAt: now - between(0.5, 28) * DAY, rating: 5, category: "item", payment: "card",
    });
  }

  /* ---------- flexible intercity jobs (route chaining) ---------- */
  const city = (id: string, label?: string, floor = 0, lift = true): Stop => ({ ...jitter(stopFrom(id, floor, lift), 3), label: label ?? placeById(id)!.name });
  const flex = async (customerId: string, from: Stop, to: Stop, size: VanSize, startInDays: number, widthDays: number, category: string, items: Job["items"], volume = 0, shared = false) =>
    await makeJob({
      customerId, driverId: null, pickup: from, dropoff: to, size, helpers: category === "boxes" ? 0 : 1, status: "open", createdAt: now - int(1, 30) * HOUR,
      mode: "flexible", windowDays: widthDays, windowStart: now + startInDays * DAY, windowEnd: now + (startInDays + widthDays) * DAY, category, items,
      volume, shared, intercity: true,
    });
  await flex(annabaElectro.id, city("annaba", "Annaba Electro warehouse"), city("bab-ezzouar", "Electro shop, Bab Ezzouar"), "L", 0.3, 2, "boxes",
    [{ id: "box", label: "Appliance boxes", qty: 40, m3: 0.2 }], 8);
  await flex(nadia.id, city("hydra", "Hydra", 4, false), city("oran", "Oran, Bir El Djir", 2, true), "L", 1.5, 2, "flat2",
    [{ id: "sofa", label: "Sofa", qty: 1, m3: 1.4 }, { id: "bed", label: "Bed", qty: 2, m3: 1.6 }, { id: "wardrobe", label: "Wardrobe", qty: 1, m3: 1.8 }, { id: "box", label: "Box", qty: 20, m3: 0.08 }], 9);
  await flex(rachid.id, city("oran", "Oran, Es Senia"), city("annaba", "Annaba, El Bouni"), "L", 3, 3, "boxes", [{ id: "box", label: "Box", qty: 30, m3: 0.08 }], 3.5, true);
  await flex(pick(extraCustomers).id, city("constantine"), city("alg-centre", "Alger Centre", 2, true), "M", 1, 3, "item", [{ id: "fridge", label: "Fridge", qty: 1, m3: 0.9 }, { id: "washer", label: "Washing machine", qty: 1, m3: 0.5 }], 1.6, true);
  await flex(pick(extraCustomers).id, city("kouba", "Kouba"), city("constantine"), "M", 2, 3, "studio", [{ id: "bed", label: "Bed", qty: 1, m3: 1.6 }, { id: "box", label: "Box", qty: 15, m3: 0.08 }], 4);
  await flex(pick(extraCustomers).id, city("setif"), city("oran"), "L", 1, 4, "flat2", [{ id: "wardrobe", label: "Wardrobe", qty: 2, m3: 1.8 }], 10);
  await flex(pick(extraCustomers).id, city("oran"), city("dely-ibrahim", "Dely Ibrahim"), "M", 0.5, 2, "item", [{ id: "table", label: "Table", qty: 1, m3: 0.7 }, { id: "chair", label: "Chair", qty: 6, m3: 0.2 }], 2.2, true);
  await flex(pick(extraCustomers).id, city("bab-ezzouar"), city("annaba"), "M", 0.2, 2, "boxes", [{ id: "box", label: "Box", qty: 25, m3: 0.08 }], 2, true);
  await flex(pick(extraCustomers).id, city("annaba"), city("constantine"), "S", 1, 2, "item", [{ id: "fridge", label: "Fridge", qty: 1, m3: 0.9 }], 0.9, true);
  await flex(pick(extraCustomers).id, city("blida"), city("oran"), "M", 2, 2, "studio", [{ id: "sofa", label: "Sofa", qty: 1, m3: 1.4 }], 4);
  await flex(pick(extraCustomers).id, city("bejaia"), city("alg-centre"), "M", 1, 3, "item", [{ id: "washer", label: "Washing machine", qty: 2, m3: 0.5 }], 1, true);

  /* ---------- posted routes ---------- */
  const oranDriver = Object.entries(intercityDrivers).find(([k]) => k.startsWith("Oran"))![1];
  const constDriver = Object.entries(intercityDrivers).find(([k]) => k.startsWith("Constantine"))![1];
  const setifDriver = Object.entries(intercityDrivers).find(([k]) => k.startsWith("Sétif"))![1];
  const annabaDriver = Object.entries(intercityDrivers).find(([k]) => k.startsWith("Annaba"))![1];
  const routeStop = (id: string) => ({ ...stopFrom(id, 0, true), city: placeById(id)!.city });
  await insertRoute({ id: uid("r_"), driverId: oranDriver, from: routeStop("oran"), to: routeStop("alg-centre"), departAt: now + 1 * DAY + 6 * HOUR, freeM3: 6, status: "open", createdAt: now - 5 * HOUR });
  await insertRoute({ id: uid("r_"), driverId: constDriver, from: routeStop("constantine"), to: routeStop("alg-centre"), departAt: now + 2 * DAY + 7 * HOUR, freeM3: 4, status: "open", createdAt: now - 8 * HOUR });
  await insertRoute({ id: uid("r_"), driverId: annabaDriver, from: routeStop("alg-centre"), to: routeStop("annaba"), departAt: now + 1 * DAY + 14 * HOUR, freeM3: 7, status: "open", createdAt: now - 2 * HOUR });
  await insertRoute({ id: uid("r_"), driverId: setifDriver, from: routeStop("setif"), to: routeStop("alg-centre"), departAt: now + 3 * DAY + 5 * HOUR, freeM3: 3, status: "open", createdAt: now - 1 * HOUR });
  await insertRoute({ id: uid("r_"), driverId: oranDriver, from: routeStop("alg-centre"), to: routeStop("tlemcen"), departAt: now + 4 * DAY + 8 * HOUR, freeM3: 5, status: "open", createdAt: now - 1 * HOUR });

  /* ---------- disputes ---------- */
  const recent = (await db().select({ id: jobsT.id, customer_id: jobsT.customerId }).from(jobsT).where(eq(jobsT.status, "completed")).orderBy(desc(jobsT.createdAt)).limit(12));
  await insertDispute({ jobId: recent[1].id, userId: recent[1].customer_id, kind: "damage", body: "The glass top of the coffee table has a crack that was not there before loading.", photos: [docFile("Photo: cracked glass", 0)] });
  await insertDispute({ jobId: recent[4].id, userId: recent[4].customer_id, kind: "overcharge", body: "Driver asked for 500 DA extra in cash for the stairs, which was already in the price.", photos: [] });
  await insertDispute({ jobId: recent[7].id, userId: recent[7].customer_id, kind: "late", body: "Driver arrived 45 minutes after the ETA without any message.", photos: [] });

  /* ---------- payouts ---------- */
  for (const d of [yacine.id, abderrahman.id]) {
    for (let w = 1; w <= 6; w++) {
      await db().insert(payouts).values({ id: uid("p_"), driverId: d, amount: int(14000, 42000), method: "CCP", status: "paid", createdAt: now - w * 7 * DAY });
    }
  }

  await notify(amina.id, "Welcome to Fourgo", "Book a van in under a minute. Use WELCOME for 500 DA off.", "/app");
  await notify(abderrahman.id, "3 return jobs near Algiers", "Plan your week to turn your next trip into a paid loop.", "/driver/plan");
  return true;
}
