#!/usr/bin/env node
// Varredura de CSS Modules.
// Uso: node css-audit.mjs [raiz-do-projeto] [--all]
// (padrão: pasta atual; precisa ter ./src)
// Por padrão mostra só os arquivos com divergência; --all mostra todos.
//
// Relata, por arquivo .module.css:
//   1. classes declaradas que nenhum TSX/TS usa
//   2. classes usadas (styles.x) que não existem no CSS
//   3. regras vazias  .x { }
//   4. CSS que ninguém importa
// E, para CSS global (globals.css etc.):
// classes que não aparecem em nenhum código.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const showAll = args.includes("--all");
const root = path.resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const srcDir = path.join(root, "src");
if (!fs.existsSync(srcDir)) {
  console.error(`Pasta src não encontrada em ${root}`);
  process.exit(1);
}

const rel = (p) => path.relative(root, p);
const read = (p) => fs.readFileSync(p, "utf8");
const blank = (s) => s.replace(/[^\n]/g, " "); // preserva quebras de linha
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(srcDir);
const cssFiles = files.filter((f) => f.endsWith(".css"));
const moduleCss = cssFiles.filter((f) => f.endsWith(".module.css")).sort();
const globalCss = cssFiles.filter((f) => !f.endsWith(".module.css")).sort();
const codeFiles = files.filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f));

// ---------- CSS ----------
function cleanCss(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, blank)
    .replace(/url\([^)]*\)/g, blank);
}

function parseCss(file) {
  const css = cleanCss(read(file));
  const classes = new Map(); // nome -> [linhas]
  const empty = [];
  let m;

  const ruleRe = /([^{};]+)\{/g;
  while ((m = ruleRe.exec(css))) {
    if (m[1].trim().startsWith("@")) continue;
    const prelude = m[1].replace(/:global\([^)]*\)/g, blank);
    const classRe = /\.(-?[_a-zA-Z][\w-]*)/g;
    let c;
    while ((c = classRe.exec(prelude))) {
      if (!classes.has(c[1])) classes.set(c[1], []);
      classes.get(c[1]).push(lineOf(css, m.index + c.index));
    }
  }

  const emptyRe = /([^{};]+)\{\s*\}/g;
  while ((m = emptyRe.exec(css))) {
    if (m[1].trim().startsWith("@")) continue;
    empty.push({
      selector: m[1].trim().replace(/\s+/g, " "),
      line: lineOf(css, m.index + m[1].search(/\S/)),
    });
  }
  return { classes, empty };
}

// ---------- TSX/TS ----------
function resolveImport(fromFile, spec) {
  if (spec.startsWith("@/")) return path.join(srcDir, spec.slice(2));
  if (spec.startsWith(".")) return path.resolve(path.dirname(fromFile), spec);
  return null;
}

const used = new Map(); // cssPath -> Map(classe -> ["arquivo:linha"])
const dynamicUse = new Map(); // cssPath -> ["arquivo:linha"]
const indirectUse = new Map(); // cssPath -> ["arquivo:linha"]
const importedBy = new Map(); // cssPath -> [arquivos]

for (const f of codeFiles) {
  const src = read(f);
  const importRe =
    /import\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+\.module\.css)["']/g;
  let im;
  while ((im = importRe.exec(src))) {
    const id = im[1];
    const target = resolveImport(f, im[2]);
    if (!target) continue;

    if (!used.has(target)) used.set(target, new Map());
    if (!importedBy.has(target)) importedBy.set(target, []);
    importedBy.get(target).push(rel(f));
    const map = used.get(target);
    const ignore = [[im.index, im.index + im[0].length]];
    const esc = id.replace(/\$/g, "\\$");
    const add = (name, idx) => {
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(`${rel(f)}:${lineOf(src, idx)}`);
    };

    for (const m of src.matchAll(
      new RegExp(`\\b${esc}\\.([A-Za-z_$][\\w$]*)`, "g"),
    ))
      add(m[1], m.index);

    for (const m of src.matchAll(
      new RegExp(`\\b${esc}\\[\\s*["']([^"']+)["']\\s*\\]`, "g"),
    ))
      add(m[1], m.index);

    for (const m of src.matchAll(new RegExp(`\\b${esc}\\[\\s*(?!["'])`, "g"))) {
      if (!dynamicUse.has(target)) dynamicUse.set(target, []);
      dynamicUse.get(target).push(`${rel(f)}:${lineOf(src, m.index)}`);
    }

    for (const m of src.matchAll(
      new RegExp(`const\\s*\\{([^}]*)\\}\\s*=\\s*${esc}\\b`, "g"),
    )) {
      ignore.push([m.index, m.index + m[0].length]);
      for (const part of m[1].split(",")) {
        const name = part.split(":")[0].trim();
        if (name) add(name, m.index);
      }
    }

    for (const m of src.matchAll(
      new RegExp(`\\b${esc}\\b(?!\\s*[.\\[])`, "g"),
    )) {
      if (ignore.some(([a, b]) => m.index >= a && m.index < b)) continue;
      if (!indirectUse.has(target)) indirectUse.set(target, []);
      indirectUse.get(target).push(`${rel(f)}:${lineOf(src, m.index)}`);
    }
  }
}

// ---------- Relatório ----------
const out = [];
const p = (s = "") => out.push(s);
let totUnused = 0,
  totUndef = 0,
  totEmpty = 0,
  totOrphan = 0,
  cleanModules = 0;

p("# Varredura de CSS Modules\n");

for (const css of moduleCss) {
  const { classes, empty } = parseCss(css);
  const usedMap = used.get(css);
  const usedNames = new Set(usedMap?.keys() ?? []);
  const defined = new Set(classes.keys());
  const unused = [...defined].filter((n) => !usedNames.has(n));
  const undef = [...usedNames].filter((n) => !defined.has(n));
  const issues = [];

  if (!usedMap) {
    totOrphan++;
    issues.push("- ⚠ Nenhum arquivo importa este CSS (arquivo órfão).");
  }
  if (unused.length && usedMap) {
    totUnused += unused.length;
    issues.push(`- Declaradas e nunca usadas (${unused.length}):`);
    for (const n of unused)
      issues.push(`  - \`${n}\` (linha ${classes.get(n)[0]})`);
  }
  if (undef.length) {
    totUndef += undef.length;
    issues.push(
      `- Usadas no código mas inexistentes no CSS (${undef.length}):`,
    );
    for (const n of undef)
      issues.push(`  - \`${n}\` em ${usedMap.get(n).join(", ")}`);
  }
  if (empty.length) {
    totEmpty += empty.length;
    issues.push(`- Regras vazias (${empty.length}):`);
    for (const e of empty)
      issues.push(`  - \`${e.selector}\` (linha ${e.line})`);
  }
  if (dynamicUse.has(css))
    issues.push(
      `- Cuidado: acesso dinâmico \`styles[expr]\` em ${dynamicUse.get(css).join(", ")}; classes "não usadas" acima podem ser falso positivo.`,
    );
  if (indirectUse.has(css))
    issues.push(
      `- Cuidado: o objeto de estilos é passado inteiro em ${indirectUse.get(css).join(", ")}; idem.`,
    );

  if (!issues.length) {
    cleanModules++;
    if (!showAll) continue;
  }

  p(`## ${rel(css)}`);
  p(
    `${classes.size} classes declaradas, ${usedNames.size} usadas · importado por: ${(importedBy.get(css) ?? ["ninguém"]).join(", ")}`,
  );
  p(issues.length ? issues.join("\n") : "- OK");
  p();
}

// CSS global
if (globalCss.length) {
  const allCode = codeFiles.map(read).join("\n");
  let globalHeader = false;
  for (const css of globalCss) {
    const { classes, empty } = parseCss(css);
    const notFound = [...classes.keys()].filter((n) => {
      const re = new RegExp(`(?<![\\w-])${n.replace(/[-]/g, "\\-")}(?![\\w-])`);
      return !re.test(allCode);
    });

    if (!notFound.length && !empty.length && !showAll) continue;

    if (!globalHeader) {
      p("# CSS global\n");
      globalHeader = true;
    }
    p(`## ${rel(css)}`);
    p(`${classes.size} classes declaradas`);
    if (notFound.length) {
      p(
        `- Não aparecem em nenhum arquivo de código (${notFound.length}), pode ser falso positivo se forem usadas via string montada:`,
      );
      for (const n of notFound) p(`  - \`${n}\` (linha ${classes.get(n)[0]})`);
    }
    if (empty.length) {
      p(`- Regras vazias (${empty.length}):`);
      for (const e of empty) p(`  - \`${e.selector}\` (linha ${e.line})`);
    }
    if (!notFound.length && !empty.length) p("- OK");
    p();
  }
}

p("# Resumo");
p(`- Classes não usadas: ${totUnused}`);
p(`- Classes usadas sem declaração: ${totUndef}`);
p(`- Regras vazias (módulos): ${totEmpty}`);
p(`- CSS órfãos: ${totOrphan}`);
p(`- Módulos sem divergência${showAll ? "" : " (omitidos)"}: ${cleanModules}`);

console.log(out.join("\n"));
