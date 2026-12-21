#!/usr/bin/env bun
/**
 * Browser module boundary — eagerly loaded client modules must not statically
 * import Node built-ins. Dynamic imports remain allowed for explicit
 * server-only code paths.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dir, "..");
const entry = resolve(ROOT, "src/routeTree.gen.ts");
const visited = new Set<string>();
const violations: string[] = [];

function resolveSource(from: string, specifier: string): string | null {
  const cleanSpecifier = specifier.split("?")[0]!;
  if (/\.(?:css|svg|png|jpe?g|webp|woff2?)$/.test(cleanSpecifier)) return null;
  const base = cleanSpecifier.startsWith("@/")
    ? resolve(ROOT, "src", cleanSpecifier.slice(2))
    : cleanSpecifier.startsWith(".")
      ? resolve(dirname(from), cleanSpecifier)
      : null;
  if (!base) return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    resolve(base, "index.ts"),
    resolve(base, "index.tsx"),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`browser boundary: cannot resolve ${specifier} from ${from}`);
}

function walk(file: string, chain: string[]): void {
  if (visited.has(file)) return;
  visited.add(file);
  const source = readFileSync(file, "utf8");
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);

  for (const statement of parsed.statements) {
    const declaration =
      ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement) ? statement : null;
    if (!declaration?.moduleSpecifier || !ts.isStringLiteral(declaration.moduleSpecifier)) continue;
    if (
      (ts.isImportDeclaration(declaration) && declaration.importClause?.isTypeOnly) ||
      (ts.isExportDeclaration(declaration) && declaration.isTypeOnly)
    ) {
      continue;
    }

    const specifier = declaration.moduleSpecifier.text;
    if (specifier.startsWith("node:")) {
      violations.push(
        [...chain, file, specifier].map((part) => part.replace(`${ROOT}/`, "")).join(" → "),
      );
      continue;
    }
    const next = resolveSource(file, specifier);
    if (next) walk(next, [...chain, file]);
  }
}

walk(entry, []);

if (violations.length > 0) {
  console.error("═══ FAIL — browser graph statically imports Node built-ins ═══");
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}

console.log(`═══ PASS — ${visited.size} browser modules contain no eager node: imports ═══`);
