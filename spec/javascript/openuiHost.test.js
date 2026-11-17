import {test, before} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";

// A host outside this repository: it installs the built package, declares its
// own components, a source kind and a renderer override, and builds its
// vocabulary with the package's CLI.
const repo = resolve(".");
const cli = join(repo, "packages/response-ui/bin/response-ui.mjs");
const env = {...process.env, NODE_PATH: join(repo, "spec/dummy/node_modules"), OPENUI_TELEMETRY_DISABLED: "1"};
let host;
const run = (args, options = {}) => spawnSync(process.execPath, args, {cwd: host, env, encoding: "utf8", ...options});

before(() => {
  const built = spawnSync(process.execPath, ["script/build-response-ui.mjs"], {cwd: repo, env, encoding: "utf8"});
  assert.equal(built.status, 0, built.stderr);
  host = mkdtempSync(join(tmpdir(), "openui-host-"));
  cpSync(join(repo, "spec/fixtures/openui-host"), host, {recursive: true});
  mkdirSync(join(host, "node_modules/@wulin"), {recursive: true});
  symlinkSync(join(repo, "packages/response-ui"), join(host, "node_modules/@wulin/response-ui"));
  const generated = run([cli, "openui", "build"]);
  assert.equal(generated.status, 0, generated.stderr);
});

test("a host's components and source kinds reach the prompt and manifest", () => {
  const prompt = readFileSync(join(host, "server/openui/prompt.txt"), "utf8");
  assert.match(prompt, /Callout\(text: string\)/);
  assert.match(prompt, /Ticket\(source: string\)/);
  assert.match(prompt, /Analysis\(source: string\)/);
  const manifest = JSON.parse(readFileSync(join(host, "server/openui/manifest.json"), "utf8"));
  assert.deepEqual(manifest.source_kinds, ["analysis", "draft", "ticket"]);
});

test("the host's server validator accepts its components and rejects unknown ones", () => {
  const validate = (ui, sources) => JSON.parse(run([join(host, "server/openui/validator.cjs")], {input: JSON.stringify({ui, sources})}).stdout);
  const sources = {t: {display: "ticket", id: "T-1"}};
  assert.deepEqual(validate('root = Stack([c, t])\nc = Callout("Check the ticket")\nt = Ticket("t")', sources).errors, []);
  assert.equal(validate('root = Stack([t])\nt = Ticket("t")', {t: {display: "ticket"}}).valid, false);
  assert.equal(validate('root = Stack([x])\nx = Missing("t")', sources).valid, false);
});

test("the host renders its components and overrides through the shared library", () => {
  writeFileSync(join(host, "render.jsx"), `
import {renderToStaticMarkup} from "react-dom/server";
import {OpenUILayout, createResponseLibrary} from "@wulin/response-ui/openui";
import vocabulary from "./src/openui/generated/vocabulary.js";
import renderers from "./src/openui/generated/renderers.js";
import overrides from "./src/openui/generated/overrides.js";
const result = {display: "openui", version: 1, library: "wulin-ui",
  ui: 'root = Stack([c, n, t])\\nc = Callout("Check the ticket")\\nn = Text("Opened today")\\nt = Ticket("t")',
  sources: {t: {display: "ticket", id: "T-1"}}};
const library = createResponseLibrary(overrides, {vocabulary, renderers});
process.stdout.write(renderToStaticMarkup(<OpenUILayout responseId="r" result={result} inspection={vocabulary.inspectPresentation(result)} library={library} />));
`);
  const bundled = spawnSync(join(repo, "spec/dummy/node_modules/.bin/esbuild"), ["render.jsx", "--bundle", "--platform=node", "--jsx=automatic",
    "--outfile=render.cjs", "--log-level=warning"], {cwd: host, env, encoding: "utf8"});
  assert.equal(bundled.status, 0, bundled.stderr);
  const html = run(["render.cjs"]).stdout;
  assert.match(html, /class="fixture-callout"/);
  assert.match(html, /class="fixture-text">Opened today</);
  assert.match(html, /class="fixture-ticket">T-1</);
});

test("--check passes on fresh output and fails on a stale or forbidden file", () => {
  assert.equal(run([cli, "openui", "build", "--check"]).status, 0);
  writeFileSync(join(host, "server/openui/prompt.txt"), "stale\n");
  const stale = run([cli, "openui", "build", "--check"]);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /server\/openui\/prompt.txt/);
  const contract = join(host, "src/openui/components/Callout/contract.js");
  writeFileSync(contract, `import React from "react";\n${readFileSync(contract, "utf8")}`);
  assert.match(run([cli, "openui", "build"]).stderr, /Callout\/contract.js imports react/);
});
