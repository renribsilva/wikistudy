export type LeaseGuard = {
  fencingToken: bigint;
  signal: AbortSignal;
  isValid: () => boolean;
  throwIfLostLocally: () => void;
  assertActiveInDb: () => Promise<void>;
};

export type FlowSuccess = {
  ok: true;
  code: "ACCOUNT_CREATED" | "ACCOUNT_ALREADY_LINKED" | "ACCOUNT_RECOVERED";
  message: string;
  username: string;
  role: string;
  alreadyExists: boolean;
  recovered: boolean;
  authenticated: boolean;
  mwUserId?: number;
};

export type FlowFailure = {
  ok: false;
  code: string;
  error: string;
};

export type FlowResult = {
  status: number;
  body: FlowSuccess | FlowFailure;
};
