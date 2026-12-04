export type MwLoginResult =
  | { ok: true }
  | {
      ok: false;
      status: number;
      error: string;
      failure:
        | "timeout"
        | "transport"
        | "missing-token"
        | "http"
        | "rejected"
        | "username-mismatch";
    };

export type HasSysopGroupResult =
  | { ok: true; hasSysop: boolean }
  | { ok: false; error: string; inconclusive: boolean };

export type MediaWikiUserLookupResult =
  | { status: "found"; userId: number | null }
  | { status: "not_found" }
  | { status: "inconclusive"; error: string };
