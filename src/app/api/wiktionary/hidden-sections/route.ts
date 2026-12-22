import { NextResponse } from "next/server";

import { wiktionaryDb } from "@/app/lib/databases/wiktionary-database/db";
import { wiktionaryHiddenSections } from "@/app/lib/databases/wiktionary-database/schema";
import { normalizar } from "@/app/lib/wiktionary/text";
import { invalidateHiddenSectionsCache } from "@/app/lib/wiktionary/hidden-sections-cache";
import { getUser } from "@/app/lib/authorization/dal";

export async function POST(request: Request) {
  const user = await getUser();

  if (user.role !== "admin") {
    return NextResponse.json(
      { erro: "Você não tem permissão para ocultar seções." },
      { status: 403 },
    );
  }

  try {
    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("name" in body) ||
      typeof body.name !== "string"
    ) {
      return NextResponse.json(
        { erro: "Nome da seção inválido." },
        { status: 400 },
      );
    }

    const name = body.name.trim();

    if (!name || name.length > 255) {
      return NextResponse.json(
        { erro: "Nome da seção inválido." },
        { status: 400 },
      );
    }

    const normalizedName = normalizar(name)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();

    const inserted = await wiktionaryDb
      .insert(wiktionaryHiddenSections)
      .values({
        name,
        normalizedName,
      })
      .onConflictDoNothing()
      .returning({
        id: wiktionaryHiddenSections.id,
      });

    if (inserted.length > 0) {
      invalidateHiddenSectionsCache();
    }

    return NextResponse.json({
      sucesso: true,
      name,
    });
  } catch (error) {
    console.error("[wiktionary-hidden-sections] erro:", error);

    return NextResponse.json(
      { erro: "Não foi possível ocultar a seção." },
      { status: 500 },
    );
  }
}
