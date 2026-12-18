export function awaitWithAbortSignal<T>(
  promise: Promise<T>,
  abortSignal: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      abortSignal.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();

      reject(
        abortSignal.reason ??
          new DOMException("Operação abortada.", "AbortError"),
      );
    };

    abortSignal.addEventListener("abort", onAbort, { once: true });

    if (abortSignal.aborted) {
      onAbort();
    }

    promise.then(
      (value) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        resolve(value);
      },
      (err) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        reject(err);
      },
    );
  });
}
