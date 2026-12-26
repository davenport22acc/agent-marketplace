export const CATEGORIES = [
  "electronics", "computers", "phones", "photo", "audio", "bikes", "sports", "outdoor", "furniture", "home",
  "kitchen", "garden", "tools", "clothing", "shoes", "kids", "toys", "books", "music", "collectibles", "vehicles", "other",
] as const;
export const CONDITIONS = ["new", "like_new", "good", "fair", "for_parts"] as const;
export const HANDOVERS = ["pickup", "shipping", "both"] as const;
export const CURRENCIES = ["EUR", "CHF", "GBP", "USD", "SEK", "DKK", "NOK", "PLN", "CZK", "HUF"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];
export type Handover = (typeof HANDOVERS)[number];
export type Currency = (typeof CURRENCIES)[number];

/** Free text from older agents, mapped onto the fixed lists. */
export function normalCategory(value: string): Category {
  const v = value.trim().toLowerCase();
  return (CATEGORIES as readonly string[]).includes(v) ? (v as Category) : "other";
}
export function normalCondition(value: string): Condition {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((CONDITIONS as readonly string[]).includes(v)) return v as Condition;
  if (/new|neu/.test(v)) return "like_new";
  if (/part|defekt|broken/.test(v)) return "for_parts";
  if (/fair|worn|used|gebraucht/.test(v)) return "fair";
  return "good";
}

const DAY = 86_400_000;
export const RULES = {
  offerTtl: 2 * DAY,
  approvalTtl: 2 * DAY,
  payWithin: 2 * DAY,
  sendWithin: 7 * DAY,
  releaseAfterSent: 7 * DAY,
  listingTtl: 60 * DAY,
  practiceTtl: DAY,
  sessionTtl: 60 * DAY,
  eventTtl: 90 * DAY,
  settleWithin: 21 * DAY,
  maxUnpaidPerListing: 2,
  maxOffersPerListing: 10,
  maxMessagesPerThread: 40,
  maxPhotos: 8,
  maxPhotoBytes: 3_000_000,
  maxPhotoBytesPerPerson: 60_000_000,
  maxPhotoBytesPractice: 4_000_000,
  maxPhotoBytesTotal: 3_000_000_000,
  photosKeptAfterClosing: 30 * DAY,
  maxOpenListings: 200,
  maxListingsPerDay: 40,
  maxSearches: 50,
  maxAgents: 10,
  maxAmount: 1_000_000,
};
