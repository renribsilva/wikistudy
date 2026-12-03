export type MwLoginResult =
  | { ok: true }
  | { ok: false; status: number; error: string };
