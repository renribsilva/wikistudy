"use client";

export async function resolveVerbByAPI(verb: string) {
  const fallback = {
    originalVerb: null,
    variationVerb: null,
    conjugation: null,
  };

  try {
    const params = new URLSearchParams({ verb });
    const response = await fetch(`/api/resolveVerb?${params.toString()}`);

    if (response.ok) {
      return await response.json();
    }
  } catch {
    // Rede e Service Worker falharam.
  }

  return fallback;
}
