import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src");

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".js") ? [join(dir, e.name)] : [],
  );
}

function imports(file) {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(/(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)].map(
    (m) => m[1] ?? m[2],
  );
}

function layer(file) {
  const rel = relative(root, file).split(sep);
  return rel.length > 1 ? rel[0] : "root";
}

const coreFiles = files(join(root, "core"));
const adapterFiles = files(join(root, "adapters"));

test("source tree has core and adapters", () => {
  assert.ok(coreFiles.length >= 5, "core files found");
  assert.ok(adapterFiles.length >= 4, "adapter files found");
});

// Coverage only counts modules that were loaded; importing all of them keeps an
// untested file from slipping past the thresholds.
test("every source module loads", async () => {
  for (const f of files(root)) {
    await import(pathToFileURL(f).href);
  }
});

test("the core modules of spec 002 exist and fall under the core rules", () => {
  const names = coreFiles.map((f) => relative(join(root, "core"), f));
  for (const n of ["stats.js", "facts.js", "online.js", "names.js", "diff.js"]) assert.ok(names.includes(n), n);
});

test("the core module of spec 005 exists and falls under the core rules", () => {
  const names = coreFiles.map((f) => relative(join(root, "core"), f));
  assert.ok(names.includes("roles.js"), "roles.js");
});

test("core imports only core modules", () => {
  for (const f of coreFiles) {
    for (const spec of imports(f)) {
      assert.ok(spec.startsWith("./") || spec.startsWith("../"), `${f}: package import ${spec}`);
      const target = resolve(dirname(f), spec);
      assert.equal(layer(target), "core", `${relative(root, f)} imports ${spec}`);
    }
  }
});

test("core has no I/O, clock, randomness or crypto calls", () => {
  const forbidden = [
    /\bfetch\s*\(/,
    /\bDate\.now\b/,
    /new\s+Date\s*\(\s*\)/,
    /\bperformance\./,
    /\bMath\.random\b/,
    /\bcrypto\b/,
    /\bcaches\b/,
    /\bsetTimeout\b|\bsetInterval\b/,
    /\bconsole\./,
    /\bprocess\./,
    /\bglobalThis\b/,
  ];
  for (const f of coreFiles) {
    const src = readFileSync(f, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const re of forbidden) assert.doesNotMatch(src, re, `${relative(root, f)} uses ${re}`);
  }
});

test("adapters depend only on core, never on the app or other adapters' wiring", () => {
  for (const f of adapterFiles) {
    for (const spec of imports(f)) {
      if (!spec.startsWith(".")) continue;
      const target = resolve(dirname(f), spec);
      assert.notEqual(layer(target), "root", `${relative(root, f)} imports ${spec}`);
    }
  }
});
