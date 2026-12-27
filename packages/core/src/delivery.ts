export interface Point { lat: number; lng: number }

export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function etaMinutes(prepMinutes: number, from: Point, to: Point): number {
  const speed = Number(process.env.DELIVERY_SPEED_KMH ?? 20);
  return Math.ceil(prepMinutes + (distanceKm(from, to) / speed) * 60);
}

/** Used for users without an address, such as eval users. */
export function centre(points: Point[]): Point {
  if (!points.length) throw new Error("no points");
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** hours is "HH:MM-HH:MM" in IST and may cross midnight. */
export function withinHours(hours: string, now: Date): boolean {
  const [open, close] = hours.split("-").map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  });
  const ist = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  return open <= close ? ist >= open && ist < close : ist >= open || ist < close;
}

export function acceptsOrders(r: { isOpen: boolean; openHours: string }, now = new Date()): boolean {
  if (!r.isOpen) return false;
  return process.env.ENFORCE_HOURS === "true" ? withinHours(r.openHours, now) : true;
}
