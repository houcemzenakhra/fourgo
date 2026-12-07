export type LatLng = { lat: number; lng: number };

export type Place = {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  kind: "district" | "landmark" | "city";
  city: string;
};

/** Curated places for search. Production swaps this for Google Places / Nominatim. */
export const PLACES: Place[] = [
  // Algiers districts
  { id: "alg-centre", name: "Alger Centre", area: "Algiers", lat: 36.7731, lng: 3.0588, kind: "district", city: "Algiers" },
  { id: "hydra", name: "Hydra", area: "Algiers", lat: 36.7442, lng: 3.0372, kind: "district", city: "Algiers" },
  { id: "el-biar", name: "El Biar", area: "Algiers", lat: 36.7667, lng: 3.0303, kind: "district", city: "Algiers" },
  { id: "ben-aknoun", name: "Ben Aknoun", area: "Algiers", lat: 36.7581, lng: 3.0108, kind: "district", city: "Algiers" },
  { id: "kouba", name: "Kouba", area: "Algiers", lat: 36.7303, lng: 3.0856, kind: "district", city: "Algiers" },
  { id: "bab-ezzouar", name: "Bab Ezzouar", area: "Algiers", lat: 36.7208, lng: 3.1825, kind: "district", city: "Algiers" },
  { id: "bab-el-oued", name: "Bab El Oued", area: "Algiers", lat: 36.7914, lng: 3.0489, kind: "district", city: "Algiers" },
  { id: "hussein-dey", name: "Hussein Dey", area: "Algiers", lat: 36.7436, lng: 3.0989, kind: "district", city: "Algiers" },
  { id: "bir-mourad-rais", name: "Bir Mourad Raïs", area: "Algiers", lat: 36.7339, lng: 3.0503, kind: "district", city: "Algiers" },
  { id: "cheraga", name: "Chéraga", area: "Algiers", lat: 36.7569, lng: 2.9564, kind: "district", city: "Algiers" },
  { id: "dely-ibrahim", name: "Dely Ibrahim", area: "Algiers", lat: 36.7536, lng: 2.9842, kind: "district", city: "Algiers" },
  { id: "draria", name: "Draria", area: "Algiers", lat: 36.7167, lng: 2.9917, kind: "district", city: "Algiers" },
  { id: "birkhadem", name: "Birkhadem", area: "Algiers", lat: 36.7144, lng: 3.0500, kind: "district", city: "Algiers" },
  { id: "el-harrach", name: "El Harrach", area: "Algiers", lat: 36.7194, lng: 3.1367, kind: "district", city: "Algiers" },
  { id: "bordj-el-kiffan", name: "Bordj El Kiffan", area: "Algiers", lat: 36.7472, lng: 3.1931, kind: "district", city: "Algiers" },
  { id: "dar-el-beida", name: "Dar El Beïda", area: "Algiers", lat: 36.7139, lng: 3.2125, kind: "district", city: "Algiers" },
  { id: "rouiba", name: "Rouiba", area: "Algiers", lat: 36.7389, lng: 3.2808, kind: "district", city: "Algiers" },
  { id: "mohammadia", name: "Mohammadia", area: "Algiers", lat: 36.7333, lng: 3.1500, kind: "district", city: "Algiers" },
  { id: "ouled-fayet", name: "Ouled Fayet", area: "Algiers", lat: 36.7333, lng: 2.9500, kind: "district", city: "Algiers" },
  { id: "staoueli", name: "Staouéli", area: "Algiers", lat: 36.7550, lng: 2.8836, kind: "district", city: "Algiers" },
  { id: "zeralda", name: "Zéralda", area: "Algiers", lat: 36.7117, lng: 2.8425, kind: "district", city: "Algiers" },
  { id: "ain-benian", name: "Aïn Benian", area: "Algiers", lat: 36.8025, lng: 2.9219, kind: "district", city: "Algiers" },
  { id: "bouzareah", name: "Bouzaréah", area: "Algiers", lat: 36.7897, lng: 3.0172, kind: "district", city: "Algiers" },
  { id: "baba-hassen", name: "Baba Hassen", area: "Algiers", lat: 36.6964, lng: 2.9750, kind: "district", city: "Algiers" },
  { id: "saoula", name: "Saoula", area: "Algiers", lat: 36.7006, lng: 3.0236, kind: "district", city: "Algiers" },
  // Algiers landmarks
  { id: "ardis", name: "Ardis Mall", area: "Mohammadia, Algiers", lat: 36.7349, lng: 3.1577, kind: "landmark", city: "Algiers" },
  { id: "bab-ezzouar-mall", name: "Bab Ezzouar Shopping Center", area: "Bab Ezzouar, Algiers", lat: 36.7243, lng: 3.1840, kind: "landmark", city: "Algiers" },
  { id: "grande-poste", name: "Grande Poste", area: "Alger Centre", lat: 36.7724, lng: 3.0590, kind: "landmark", city: "Algiers" },
  { id: "airport-alg", name: "Houari Boumediene Airport", area: "Dar El Beïda, Algiers", lat: 36.6910, lng: 3.2154, kind: "landmark", city: "Algiers" },
  { id: "port-alg", name: "Port of Algiers", area: "Alger Centre", lat: 36.7742, lng: 3.0700, kind: "landmark", city: "Algiers" },
  { id: "usthb", name: "USTHB University", area: "Bab Ezzouar, Algiers", lat: 36.7130, lng: 3.1790, kind: "landmark", city: "Algiers" },
  { id: "makam", name: "Maqam Echahid", area: "El Madania, Algiers", lat: 36.7458, lng: 3.0700, kind: "landmark", city: "Algiers" },
  // Cities
  { id: "oran", name: "Oran", area: "Oran", lat: 35.6971, lng: -0.6308, kind: "city", city: "Oran" },
  { id: "constantine", name: "Constantine", area: "Constantine", lat: 36.3650, lng: 6.6147, kind: "city", city: "Constantine" },
  { id: "annaba", name: "Annaba", area: "Annaba", lat: 36.9000, lng: 7.7667, kind: "city", city: "Annaba" },
  { id: "blida", name: "Blida", area: "Blida", lat: 36.4700, lng: 2.8277, kind: "city", city: "Blida" },
  { id: "setif", name: "Sétif", area: "Sétif", lat: 36.1911, lng: 5.4137, kind: "city", city: "Sétif" },
  { id: "bejaia", name: "Béjaïa", area: "Béjaïa", lat: 36.7509, lng: 5.0567, kind: "city", city: "Béjaïa" },
  { id: "tlemcen", name: "Tlemcen", area: "Tlemcen", lat: 34.8783, lng: -1.3150, kind: "city", city: "Tlemcen" },
  { id: "tizi-ouzou", name: "Tizi Ouzou", area: "Tizi Ouzou", lat: 36.7169, lng: 4.0497, kind: "city", city: "Tizi Ouzou" },
  { id: "batna", name: "Batna", area: "Batna", lat: 35.5550, lng: 6.1741, kind: "city", city: "Batna" },
  { id: "boumerdes", name: "Boumerdès", area: "Boumerdès", lat: 36.7664, lng: 3.4772, kind: "city", city: "Boumerdès" },
  { id: "medea", name: "Médéa", area: "Médéa", lat: 36.2642, lng: 2.7539, kind: "city", city: "Médéa" },
  { id: "mostaganem", name: "Mostaganem", area: "Mostaganem", lat: 35.9312, lng: 0.0892, kind: "city", city: "Mostaganem" },
  { id: "chlef", name: "Chlef", area: "Chlef", lat: 36.1653, lng: 1.3345, kind: "city", city: "Chlef" },
  { id: "skikda", name: "Skikda", area: "Skikda", lat: 36.8762, lng: 6.9092, kind: "city", city: "Skikda" },
  { id: "jijel", name: "Jijel", area: "Jijel", lat: 36.8200, lng: 5.7667, kind: "city", city: "Jijel" },
  { id: "bba", name: "Bordj Bou Arréridj", area: "Bordj Bou Arréridj", lat: 36.0731, lng: 4.7611, kind: "city", city: "Bordj Bou Arréridj" },
  { id: "ghardaia", name: "Ghardaïa", area: "Ghardaïa", lat: 32.4909, lng: 3.6735, kind: "city", city: "Ghardaïa" },
  { id: "biskra", name: "Biskra", area: "Biskra", lat: 34.8500, lng: 5.7333, kind: "city", city: "Biskra" },
];

export const CITY_CENTERS: Record<string, LatLng> = Object.fromEntries(
  PLACES.filter((p) => p.kind === "city").map((p) => [p.city, { lat: p.lat, lng: p.lng }]),
);
CITY_CENTERS["Algiers"] = { lat: 36.7538, lng: 3.0588 };

export function placeById(id: string) {
  return PLACES.find((p) => p.id === id);
}

export function searchPlaces(q: string, limit = 8): Place[] {
  const n = normalize(q);
  if (!n) return PLACES.filter((p) => p.kind !== "city").slice(0, limit);
  return PLACES.map((p) => {
    const name = normalize(p.name);
    const area = normalize(p.area);
    let score = 0;
    if (name.startsWith(n)) score = 3;
    else if (name.includes(n)) score = 2;
    else if (area.includes(n)) score = 1;
    return { p, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, "")
    .trim();
}

const R = 6371;
export function haversineKm(a: LatLng, b: LatLng) {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Road distance estimate. Production: Google Distance Matrix. */
export function roadKm(a: LatLng, b: LatLng) {
  const d = haversineKm(a, b);
  const factor = d < 20 ? 1.4 : d < 100 ? 1.3 : 1.22;
  return Math.max(1, Math.round(d * factor * 10) / 10);
}

/** Average speed by distance band, km/h. */
export function driveMinutes(km: number) {
  const speed = km < 15 ? 24 : km < 60 ? 45 : 75;
  return Math.max(4, Math.round((km / speed) * 60));
}

/** Smooth, deterministic curve between two points (quadratic Bézier). Shared by server simulation and client maps. */
export function curve(a: LatLng, b: LatLng, steps = 48): LatLng[] {
  const mx = (a.lat + b.lat) / 2;
  const my = (a.lng + b.lng) / 2;
  const dx = b.lat - a.lat;
  const dy = b.lng - a.lng;
  const bend = 0.18;
  const c = { lat: mx - dy * bend, lng: my + dx * bend };
  const pts: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      lat: u * u * a.lat + 2 * u * t * c.lat + t * t * b.lat,
      lng: u * u * a.lng + 2 * u * t * c.lng + t * t * b.lng,
    });
  }
  return pts;
}

export function pointAlong(path: LatLng[], t: number): LatLng & { heading: number } {
  const tt = Math.min(1, Math.max(0, t));
  const idx = tt * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(idx));
  const f = idx - i;
  const a = path[i];
  const b = path[i + 1];
  const heading = (Math.atan2(b.lng - a.lng, b.lat - a.lat) * 180) / Math.PI;
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, heading };
}

export function cityOf(p: LatLng): string {
  let best = "Algiers";
  let bestD = Infinity;
  for (const [city, c] of Object.entries(CITY_CENTERS)) {
    const d = haversineKm(p, c);
    if (d < bestD) {
      bestD = d;
      best = city;
    }
  }
  return best;
}
