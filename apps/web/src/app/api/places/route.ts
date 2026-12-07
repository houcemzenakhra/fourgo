import { searchPlaces } from "@/lib/geo";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return Response.json({ places: searchPlaces(q, 8) });
}
