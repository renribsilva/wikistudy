import { parseMediaWikiJsonResponse } from "../mw-http";

type ParseMediaWikiJsonResult = Awaited<
  ReturnType<typeof parseMediaWikiJsonResponse>
>;

type MediaWikiParseFailureKind = Extract<
  ParseMediaWikiJsonResult,
  { ok: false }
>["failure"];

export type AuthenticateMediaWikiAccountParams = {
  username: string;
  password: string;
  cookieJar: Map<string, string>;
  externalSignal?: AbortSignal;
  timeoutMs?: number;
};

export type MediaWikiAuthenticationResult =
  | {
      ok: true;
      authenticatedUsername: string;
    }
  | {
      ok: false;
      stage: "token" | "login";
      failure: "timeout" | "transport" | "http" | "missing-token" | "rejected";
      error: string;
      status?: number;
      details?: unknown;
      signal?: AbortSignal;
      context?: string;
      parseFailureKind?: MediaWikiParseFailureKind;
      result?: string;
      reason?: string;
      message?: string;
    };
