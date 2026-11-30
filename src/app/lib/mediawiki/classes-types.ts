export type LeaseGuard = {
  fencingToken: bigint;
  signal: AbortSignal;
  isValid: () => boolean;
  throwIfLostLocally: () => void;
  assertActiveInDb: () => Promise<void>;
};

export type FlowResult = {
  status: number;
  body: Record<string, unknown>;
};
