export type AuthenticateMediaWikiAccountParams = {
  username: string;
  password: string;
  cookieJar: Map<string, string>;
  externalSignal?: AbortSignal;
  timeoutMs?: number;
};

export type MediaWikiAccountDetails = {
  username: string;
  password: string;
  mwUserId: number | null;
  alreadyVerified?: boolean;
  recovered?: boolean;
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
      status: number;
    };

export type MediaWikiAccountCreationResult =
  | {
      ok: true;
      account: MediaWikiAccountDetails;
      authenticatedUsername: string;
    }
  | {
      ok: false;
      stage: "token" | "login";
      failure: "timeout" | "transport" | "http" | "missing-token" | "rejected";
      error: string;
      status: number;
    };
