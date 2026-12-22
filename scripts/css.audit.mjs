#!/usr/bin/env node

// Varredura de CSS Modules.
// Uso: node css-audit.mjs [raiz-do-projeto] [--all]
// (padrão: pasta atual; precisa ter ./src)
// Por padrão mostra só os arquivos com divergência; --all mostra todos.
//
// Relata, por arquivo .module.css:
//   1. classes declaradas que nenhum TSX/TS usa (nem via composes)
//   2. classes usadas (styles.x) que não existem no CSS
//   3. regras vazias .x { }
//   4. CSS que ninguém importa nem compõe
//   5. composes inválidos (módulo ou classe inexistente)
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
const blank = (s) => s.replace(/[^\n]/g, " ");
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
    .replace(/url\([^)]*\)/g, blank);
}

function resolveImport(fromFile, spec) {
  let target;

  if (spec.startsWith("@/")) {
    target = path.join(srcDir, spec.slice(2));
  } else if (spec.startsWith(".")) {
    target = path.resolve(path.dirname(fromFile), spec);
  } else {
    return null;
  }

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    return target;
  }

  if (!path.extname(target)) {
    const candidates = [`${target}.css`, path.join(target, "index.css")];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  return target;
}

function parseCss(file) {
  const css = cleanCss(read(file));

  const classes = new Map();
  const composes = [];
  const empty = [];

  let match;

  const ruleRe = /([^{};]+)\{([^{}]*)\}/g;

  while ((match = ruleRe.exec(css))) {
    const prelude = match[1].trim();
    const body = match[2];

    const classNames = [];

    if (!prelude.startsWith("@")) {
      const cleanPrelude = prelude.replace(/:global\([^)]*\)/g, blank);
      const classRe = /\.(-?[_a-zA-Z][\w-]*)/g;

      let classMatch;

      while ((classMatch = classRe.exec(cleanPrelude))) {
        const className = classMatch[1];

        if (!classes.has(className)) {
          classes.set(className, []);
        }

        classes
          .get(className)
          .push(lineOf(css, match.index + classMatch.index));

        classNames.push(className);
      }
    }

    // Uma declaração composes pertence à classe da própria regra.
    if (classNames.length) {
      const bodyOffset = match.index + match[1].length + 1;
      const composeRe = /composes\s*:\s*([^;]+);?/gi;

      let composeMatch;

      while ((composeMatch = composeRe.exec(body))) {
        const rawValue = composeMatch[1].trim();

        const fromMatch = rawValue.match(
          /^(.+?)\s+from\s+["']([^"']+)["']\s*$/i,
        );

        const namesPart = fromMatch ? fromMatch[1] : rawValue;
        const fromSpec = fromMatch ? fromMatch[2] : null;

        const names = namesPart
          .replace(/global\([^)]+\)/gi, " ")
          .split(/\s+/)
          .map((name) => name.trim())
          .filter(Boolean);

        const globalNames = [...namesPart.matchAll(/global\(([^)]+)\)/gi)].map(
          (item) => item[1],
        );

        const line = lineOf(css, bodyOffset + composeMatch.index);

        for (const className of classNames) {
          composes.push({
            className,
            names,
            globalNames,
            from: fromSpec,
            line,
          });
        }
      }
    }
  }

  const emptyRe = /([^{};]+)\{\s*\}/g;

  while ((match = emptyRe.exec(css))) {
    if (match[1].trim().startsWith("@")) continue;

    empty.push({
      selector: match[1].trim().replace(/\s+/g, " "),
      line: lineOf(css, match.index + match[1].search(/\S/)),
    });
  }

  return { classes, composes, empty };
}

// ---------- Resolução de composes ----------

const parsedModules = new Map();

for (const css of moduleCss) {
  parsedModules.set(css, parseCss(css));
}

const composedBy = new Map();
const composedImports = new Map();
const composeErrors = new Map();

function addComposeError(cssPath, msg) {
  if (!composeErrors.has(cssPath)) {
    composeErrors.set(cssPath, new Set());
  }

  composeErrors.get(cssPath).add(msg);
}

function addComposedUsage(targetCss, className, originLabel) {
  if (!composedBy.has(targetCss)) {
    composedBy.set(targetCss, new Map());
  }

  const map = composedBy.get(targetCss);

  if (!map.has(className)) {
    map.set(className, new Set());
  }

  map.get(className).add(originLabel);
}

function addComposedImport(targetCss, originCss) {
  if (!composedImports.has(targetCss)) {
    composedImports.set(targetCss, new Set());
  }

  composedImports.get(targetCss).add(rel(originCss));
}

function resolveClassComposition(css, className, origin, visited = new Set()) {
  const key = `${css}::${className}`;

  if (visited.has(key)) {
    addComposeError(
      origin.css,
      `Ciclo de composes detectado envolvendo \`${className}\` em ${rel(css)}`,
    );

    return;
  }

  const parsed = parsedModules.get(css);

  if (!parsed) return;

  if (!parsed.classes.has(className)) {
    addComposeError(
      origin.css,
      `\`composes: ${className}\` inexistente em ${rel(css)} (${rel(origin.css)}:${origin.line})`,
    );

    return;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(key);

  for (const comp of parsed.composes) {
    if (comp.className !== className) continue;

    const targetCss = comp.from ? resolveImport(css, comp.from) : css;
    const composeOrigin = `${rel(css)}:${comp.line}`;

    if (!targetCss || !parsedModules.has(targetCss)) {
      addComposeError(
        css,
        `\`composes\` de \`${comp.from ?? ""}\` não resolvido em ${composeOrigin}`,
      );

      continue;
    }

    if (comp.from) {
      addComposedImport(targetCss, css);
    }

    for (const name of comp.names) {
      addComposedUsage(targetCss, name, composeOrigin);

      resolveClassComposition(
        targetCss,
        name,
        {
          css,
          line: comp.line,
        },
        nextVisited,
      );
    }
  }
}

// Cada classe que contém composes é processada uma única vez.
for (const [css, parsed] of parsedModules) {
  const owners = new Set(parsed.composes.map((comp) => comp.className));

  for (const className of owners) {
    const comp = parsed.composes.find((item) => item.className === className);

    resolveClassComposition(css, className, {
      css,
      line: comp.line,
    });
  }
}

// ---------- TSX/TS ----------

const used = new Map();
const dynamicUse = new Map();
const indirectUse = new Map();
const importedBy = new Map();

for (const f of codeFiles) {
  const src = read(f);

  const importRe =
    /import\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+\.module\.css)["']/g;

  let im;

  while ((im = importRe.exec(src))) {
    const id = im[1];
    const target = resolveImport(f, im[2]);

    if (!target || !parsedModules.has(target)) continue;

    if (!used.has(target)) {
      used.set(target, new Map());
    }

    if (!importedBy.has(target)) {
      importedBy.set(target, []);
    }

    importedBy.get(target).push(rel(f));

    const map = used.get(target);
    const ignore = [[im.index, im.index + im[0].length]];
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const add = (name, idx) => {
      if (!map.has(name)) map.set(name, []);

      map.get(name).push(`${rel(f)}:${lineOf(src, idx)}`);
    };

    // styles.nome
    for (const match of src.matchAll(
      new RegExp(`\\b${esc}\\.([A-Za-z_$][\\w$]*)`, "g"),
    )) {
      add(match[1], match.index);
    }

    // styles["nome"]
    for (const match of src.matchAll(
      new RegExp(`\\b${esc}\\[\\s*["']([^"']+)["']\\s*\\]`, "g"),
    )) {
      add(match[1], match.index);
    }

    // styles[expressao]
    for (const match of src.matchAll(
      new RegExp(`\\b${esc}\\[\\s*(?!["'])`, "g"),
    )) {
      if (!dynamicUse.has(target)) {
        dynamicUse.set(target, []);
      }

      dynamicUse.get(target).push(`${rel(f)}:${lineOf(src, match.index)}`);
    }

    // const { nome } = styles
    for (const match of src.matchAll(
      new RegExp(`const\\s*\\{([^}]*)\\}\\s*=\\s*${esc}\\b`, "g"),
    )) {
      ignore.push([match.index, match.index + match[0].length]);

      for (const part of match[1].split(",")) {
        const name = part.split(":")[0].trim();

        if (name) add(name, match.index);
      }
    }

    // Objeto styles passado inteiro para outra função.
    for (const match of src.matchAll(
      new RegExp(`\\b${esc}\\b(?!\\s*[.\\[])`, "g"),
    )) {
      if (ignore.some(([a, b]) => match.index >= a && match.index < b)) {
        continue;
      }

      if (!indirectUse.has(target)) {
        indirectUse.set(target, []);
      }

      indirectUse.get(target).push(`${rel(f)}:${lineOf(src, match.index)}`);
    }
  }
}

// ---------- Relatório ----------

const out = [];
const p = (s = "") => out.push(s);

let totUnused = 0;
let totUndef = 0;
let totEmpty = 0;
let totOrphan = 0;
let totComposeErr = 0;
let cleanModules = 0;

p("# Varredura de CSS Modules\n");

for (const css of moduleCss) {
  const { classes, empty } = parsedModules.get(css);

  const usedMap = used.get(css);
  const compMap = composedBy.get(css);

  const usedNames = new Set([
    ...(usedMap?.keys() ?? []),
    ...(compMap?.keys() ?? []),
  ]);

  const importers = [
    ...new Set([
      ...(importedBy.get(css) ?? []),
      ...(composedImports.get(css) ?? []),
    ]),
  ];

  const defined = new Set(classes.keys());

  const unused = [...defined].filter((name) => !usedNames.has(name));
  const undef = [...usedNames].filter((name) => !defined.has(name));

  const issues = [];

  if (!importers.length) {
    totOrphan++;

    issues.push(
      "- ⚠ Nenhum arquivo importa ou compõe este CSS (arquivo órfão).",
    );
  }

  if (unused.length && importers.length) {
    totUnused += unused.length;

    issues.push(`- Declaradas e nunca usadas (${unused.length}):`);

    for (const name of unused) {
      issues.push(`  - \`${name}\` (linha ${classes.get(name)[0]})`);
    }
  }

  if (undef.length) {
    totUndef += undef.length;

    issues.push(
      `- Usadas no código mas inexistentes no CSS (${undef.length}):`,
    );

    for (const name of undef) {
      const locs = [
        ...(usedMap?.get(name) ?? []),
        ...(compMap?.get(name) ?? []),
      ];

      issues.push(`  - \`${name}\` em ${locs.join(", ")}`);
    }
  }

  if (composeErrors.has(css)) {
    const errs = [...composeErrors.get(css)];

    totComposeErr += errs.length;

    for (const err of errs) {
      issues.push(`- ${err}`);
    }
  }

  if (empty.length) {
    totEmpty += empty.length;

    issues.push(`- Regras vazias (${empty.length}):`);

    for (const e of empty) {
      issues.push(`  - \`${e.selector}\` (linha ${e.line})`);
    }
  }

  if (dynamicUse.has(css)) {
    issues.push(
      `- Cuidado: acesso dinâmico \`styles[expr]\` em ${dynamicUse.get(css).join(", ")}; classes "não usadas" acima podem ser falso positivo.`,
    );
  }

  if (indirectUse.has(css)) {
    issues.push(
      `- Cuidado: o objeto de estilos é passado inteiro em ${indirectUse.get(css).join(", ")}; idem.`,
    );
  }

  if (!issues.length) {
    cleanModules++;

    if (!showAll) continue;
  }

  p(`## ${rel(css)}`);

  p(
    `${classes.size} classes declaradas, ${usedNames.size} usadas · referenciado por: ${importers.length ? importers.join(", ") : "ninguém"}`,
  );

  p(issues.length ? issues.join("\n") : "- OK");
  p();
}

// ---------- CSS global ----------

if (globalCss.length) {
  const allCode = codeFiles.map(read).join("\n");

  let globalHeader = false;

  for (const css of globalCss) {
    const { classes, empty } = parseCss(css);

    const notFound = [...classes.keys()].filter((name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`);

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

      for (const name of notFound) {
        p(`  - \`${name}\` (linha ${classes.get(name)[0]})`);
      }
    }

    if (empty.length) {
      p(`- Regras vazias (${empty.length}):`);

      for (const e of empty) {
        p(`  - \`${e.selector}\` (linha ${e.line})`);
      }
    }

    if (!notFound.length && !empty.length) {
      p("- OK");
    }

    p();
  }
}

// ---------- Resumo ----------

p("# Resumo");
p(`- Classes não usadas: ${totUnused}`);
p(`- Classes usadas sem declaração: ${totUndef}`);
p(`- Erros de composes: ${totComposeErr}`);
p(`- Regras vazias (módulos): ${totEmpty}`);
p(`- CSS órfãos: ${totOrphan}`);
p(`- Módulos sem divergência${showAll ? "" : " (omitidos)"}: ${cleanModules}`);

console.log(out.join("\n"));
