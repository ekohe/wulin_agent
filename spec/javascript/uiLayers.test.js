import {test} from "node:test";
import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {dirname, join, relative, resolve} from "node:path";

const root = resolve("app/javascript/wulin_agent");
const ui = join(root, "ui");
const vendor = join(ui, "vendor");

function sources(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.jsx?$/.test(entry.name) ? [path] : [];
  });
}

// Vendored components are reached only through the semantic views in ui/, so a
// visual swap stays in one place.
test("only ui/ semantic views import vendored components", () => {
  const violations = [];
  for (const file of sources(root)) {
    if (file.startsWith(vendor + "/") || dirname(file) === ui) continue;
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
      if (specifier.startsWith(".") && resolve(dirname(file), specifier).startsWith(vendor + "/")) {
        violations.push(`${relative(root, file)} imports ${specifier}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});
