import { TtlCache } from "@doordelee/shared";

/** One in-memory read cache for the app (cleared on reload). Keys start with a kind and the business id, e.g. `rates:{bid}`. */
export const readCache = new TtlCache();

export const MINUTE = 60_000;
