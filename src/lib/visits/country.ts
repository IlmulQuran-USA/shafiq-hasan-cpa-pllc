export const UNKNOWN_COUNTRY = "ZZ";
/** Two capital letters from Vercel's header, or "ZZ". The database checks it against its own list. */
export function countryOf(h: Headers): string {
  const value = h.get("x-vercel-ip-country") ?? "";
  return /^[A-Z]{2}$/.test(value) ? value : UNKNOWN_COUNTRY;
}
