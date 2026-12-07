import { z } from "zod";
import { placeById } from "@fourgo/core/geo";
import { VAN_SPECS } from "@fourgo/core/types";
import { api, HttpError, parse, requireDriver } from "@/lib/server/http";
import { audit, updateDriver } from "@/lib/server/repo";

export const GET = api(async () => {
  const { driver, user } = await requireDriver();
  return { driver, user };
});

const fileRef = z.string().max(2048).refine((s) => s.startsWith("https://") || s.startsWith("/api/files/") || s.startsWith("data:image/"), "Upload the document again");
const schema = z.object({
  doc: z.enum(["identity", "licence", "registration", "insurance", "photos"]).optional(),
  file: fileRef.or(z.string().startsWith("data:image/").max(600_000)).optional(),
  expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  vehicle: z.object({
    vanSize: z.enum(["S", "M", "L"]), vanModel: z.string().trim().min(2).max(40), plate: z.string().trim().min(4).max(20),
    vanColor: z.string().max(20).default("White"), home: z.string(),
  }).optional(),
});

export const POST = api(async (req) => {
  const { driver, user } = await requireDriver();
  const b = await parse(req, schema);
  if (b.doc) {
    if (!b.file) throw new HttpError(400, "Upload a photo of the document");
    const docs = { ...driver.docs, [b.doc]: { status: "review" as const, file: b.file, expires: b.expires } };
    await updateDriver(user.id, { docs });
    await audit(user.id, "doc_upload", user.id, { doc: b.doc });
  }
  if (b.vehicle) {
    const v = b.vehicle;
    const home = placeById(v.home);
    await updateDriver(user.id, {
      vanSize: v.vanSize, vanModel: v.vanModel, plate: v.plate.toUpperCase(), vanColor: v.vanColor,
      capacityM3: VAN_SPECS[v.vanSize].m3, ...(home ? { home: { lat: home.lat, lng: home.lng, label: home.name }, lat: home.lat, lng: home.lng } : {}),
    });
  }
  return { driver: (await requireDriver()).driver };
});
