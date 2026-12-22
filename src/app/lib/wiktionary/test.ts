import { extrairVerbetePT } from "./extractor";

async function main() {
  const resultado = await extrairVerbetePT("correr");

  console.dir(resultado, { depth: null });
}

main().catch(console.error);
