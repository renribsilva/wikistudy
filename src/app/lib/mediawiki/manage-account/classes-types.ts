import { UserRole } from "../../databases/mediawiki-database/schema";

export type DisconnectResult =
  { ok: true; role: UserRole } | { ok: false; status: number; error: string };

export type ReactivateResult =
  | { ok: true; role: UserRole; mwUsername: string }
  | { ok: false; status: number; error: string };
