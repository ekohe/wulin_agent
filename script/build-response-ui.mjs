import {build} from "../spec/dummy/node_modules/esbuild/lib/main.js";
import {mkdir, copyFile, rm} from "node:fs/promises";
import {resolve} from "node:path";

const root = resolve(import.meta.dirname, "../packages/response-ui");
await rm(`${root}/dist`, {recursive: true, force: true});
await mkdir(`${root}/dist`, {recursive: true});
await build({entryPoints: {index: `${root}/src/index.js`, core: `${root}/src/core.js`, openui: `${root}/src/openui/index.js`, "openui-contract": `${root}/src/openui/contract-entry.js`,
  "openui-schema": `${root}/src/openui/schema.js`, "openui-kit": `${root}/src/openui/kit.jsx`},
  outdir: `${root}/dist`, bundle: true, splitting: true, format: "esm", platform: "neutral", jsx: "automatic", packages: "external", logLevel: "info"});
await copyFile(`${root}/src/contracts.d.ts`, `${root}/dist/contracts.d.ts`);
console.log("Built standalone ESM entries; runtime dependencies remain external.");
for (const [dependency, name] of [["@openuidev/lang-core", "openui"], ["zod", "zod"]])
  await copyFile(resolve(`spec/dummy/node_modules/${dependency}/LICENSE`), `${root}/dist/LICENSE-${name}`);
