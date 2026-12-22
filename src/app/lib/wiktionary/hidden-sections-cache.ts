import "server-only";

import { wiktionaryDb } from "@/app/lib/databases/wiktionary-database/db";
import { wiktionaryHiddenSections } from "@/app/lib/databases/wiktionary-database/schema";

let cachedSections: Set<string> | null = null;
let pendingRequest: Promise<Set<string>> | null = null;

export async function getHiddenSections(): Promise<Set<string>> {
  if (cachedSections) {
    return cachedSections;
  }

  if (pendingRequest) {
    return pendingRequest;
  }

  const request = (async () => {
    const sections = await wiktionaryDb
      .select({
        normalizedName: wiktionaryHiddenSections.normalizedName,
      })
      .from(wiktionaryHiddenSections);

    const result = new Set(sections.map((section) => section.normalizedName));

    if (pendingRequest === request) {
      cachedSections = result;
      pendingRequest = null;
    }

    return result;
  })();

  pendingRequest = request;

  try {
    return await request;
  } catch (error) {
    if (pendingRequest === request) {
      pendingRequest = null;
    }

    throw error;
  }
}

/**
 * Nomes de exibição das seções ocultadas, em ordem alfabética (pt-BR).
 * Usado pela página /sobre; não passa pelo cache porque a lista precisa
 * refletir ocultações recentes e a página tem pouco tráfego.
 */
export async function listHiddenSectionNames(): Promise<string[]> {
  const sections = await wiktionaryDb
    .select({ name: wiktionaryHiddenSections.name })
    .from(wiktionaryHiddenSections);

  return sections
    .map((section) => section.name)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function invalidateHiddenSectionsCache(): void {
  cachedSections = null;
  pendingRequest = null;
}
