import { UserRole } from "../../database/schema";

export type DisconnectResult =
  | { ok: true; role: UserRole }
  | { ok: false; status: number; error: string };

export type ReactivateResult =
  | { ok: true; role: "colab"; mwUsername: string }
  | { ok: false; status: number; error: string };
