// Code review C7: the addon folder holds package files, tests and node_modules for npm test;
// gmad must not pack them (and would fail on them).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const addonDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(addonDir, "addon.json"), "utf8"));

test("addon.json ignores everything outside lua/ that npm test needs", () => {
  const ignore = manifest.ignore;
  for (const pattern of ["package*.json", "test/*", "node_modules/*"]) {
    assert.ok(ignore.includes(pattern), "ignore lacks " + pattern);
  }
});

test("the top level of the addon folder holds only what addon.json packs or ignores", () => {
  const top = readdirSync(addonDir).filter((name) => name !== "lua" && name !== "addon.json");
  const known = new Set(["package.json", "package-lock.json", "test", "node_modules", "coverage"]);
  for (const name of top) assert.ok(known.has(name), "unexpected top-level entry: " + name);
});
