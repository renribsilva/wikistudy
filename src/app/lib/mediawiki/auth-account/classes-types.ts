export type MwLoginResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export type HasSysopGroupResult =
  | { ok: true; hasSysop: boolean }
  | { ok: false; error: string; inconclusive: boolean };

export type MediaWikiUserLookupResult =
  | { status: "found"; userId: number | null }
  | { status: "not_found" }
  | { status: "inconclusive"; error: string };
