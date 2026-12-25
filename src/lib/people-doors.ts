/**
 * Plain people doors — ordinary words, one primary button each.
 * Lab only. Claims stay inside PATH gates: no hosting, no DNS takeover,
 * no production failover.
 */

export const SHOP_DOOR = {
  title: "Keep your page",
  line: "Your shop keeps the page it already has. If that page goes dark, a customer can still pay and get a receipt.",
  honesty: "Lab only. Pixel does not host your shop or take over DNS.",
  to: "/shop" as const,
  cta: "Open the booth",
} as const;

export const SHINE_DOOR = {
  title: "Keep what you already have",
  line: "Shine in a site or a file. See the fingerprint. No rewrite.",
  honesty: "Lab only. Keep the site or file you already have.",
  to: "/shine" as const,
  cta: "Shine in",
} as const;

export const PEOPLE_FRONT_DOORS = [SHOP_DOOR, SHINE_DOOR] as const;
