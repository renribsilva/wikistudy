"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/database/db";
import { userPreferences } from "@/app/lib/database/schema";
import { getUser } from "../authorization/dal";

const ALLOWED_MEUTEMA_VARS = new Set([
  "--color-bg-primary-meutema",
  "--color-bg-secondary-meutema",
  "--color-txt-primary-meutema",
  "--color-txt-secondary-meutema",
  "--color-border-button-meutema",
  "--color-accent-meutema",
]);

function isValidHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function revalidateThemePaths() {
  revalidatePath("/", "layout");
  revalidatePath("/account/appearance", "layout");
  revalidatePath("/dashboard", "layout");
}

export interface SaveCustomThemeInput {
  name: string;
  description: string;
  colors: Record<string, string>;
  isActive?: boolean;
}

export async function saveCustomTheme(input: SaveCustomThemeInput) {
  const currentUser = await getUser();
  if (!currentUser?.id) {
    return { ok: false as const, error: "Não autenticado." };
  }

  const cleanName = typeof input.name === "string" ? input.name.trim() : "";
  if (!cleanName) {
    return { ok: false as const, error: "Informe um nome para o tema." };
  }
  if (cleanName.length > 40) {
    return {
      ok: false as const,
      error: "O nome deve ter no máximo 40 caracteres.",
    };
  }

  const cleanDescription =
    typeof input.description === "string"
      ? input.description.trim().slice(0, 140)
      : "";

  const sanitizedColors: Record<string, string> = {};
  if (input.colors && typeof input.colors === "object") {
    for (const [key, val] of Object.entries(input.colors)) {
      if (ALLOWED_MEUTEMA_VARS.has(key) && isValidHex(val)) {
        sanitizedColors[key] = val.trim().toLowerCase();
      }
    }
  }

  const shouldActivate = Boolean(input.isActive);

  const [saved] = await db
    .insert(userPreferences)
    .values({
      userId: currentUser.id,
      customThemeName: cleanName,
      customThemeDescription: cleanDescription,
      customThemeColors: sanitizedColors,
      isCustomThemeActive: shouldActivate,
      ...(shouldActivate ? { theme: null } : {}),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        customThemeName: cleanName,
        customThemeDescription: cleanDescription,
        customThemeColors: sanitizedColors,
        isCustomThemeActive: shouldActivate,
        ...(shouldActivate ? { theme: null } : {}),
        updatedAt: new Date(),
      },
    })
    .returning({
      customThemeName: userPreferences.customThemeName,
      customThemeDescription: userPreferences.customThemeDescription,
      customThemeColors: userPreferences.customThemeColors,
      isCustomThemeActive: userPreferences.isCustomThemeActive,
    });

  revalidateThemePaths();

  return {
    ok: true as const,
    customTheme: {
      name: saved?.customThemeName ?? cleanName,
      description: saved?.customThemeDescription ?? cleanDescription,
      colors: saved?.customThemeColors ?? sanitizedColors,
      isActive: saved?.isCustomThemeActive ?? shouldActivate,
    },
  };
}

export async function setCustomThemeActive(isActive: boolean) {
  const currentUser = await getUser();
  if (!currentUser?.id) {
    return { ok: false as const, error: "Não autenticado." };
  }

  const nextActive = Boolean(isActive);

  const [saved] = await db
    .insert(userPreferences)
    .values({
      userId: currentUser.id,
      isCustomThemeActive: nextActive,
      ...(nextActive ? { theme: null } : {}),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        isCustomThemeActive: nextActive,
        ...(nextActive ? { theme: null } : {}),
        updatedAt: new Date(),
      },
    })
    .returning({
      isCustomThemeActive: userPreferences.isCustomThemeActive,
    });

  revalidateThemePaths();

  return {
    ok: true as const,
    isActive: saved?.isCustomThemeActive ?? nextActive,
  };
}
