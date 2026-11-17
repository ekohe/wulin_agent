import {build} from "../spec/dummy/node_modules/esbuild/lib/main.js";
import {writeFile, mkdir, copyFile} from "node:fs/promises";
import {resolve} from "node:path";
const destination = resolve("lib/wulin_agent/openui");
await mkdir(destination, {recursive: true});
const bundled = await build({stdin: {contents: 'export {contractLibrary,sourceKinds,LIBRARY_ID,OPENUI_VERSION} from "./app/javascript/wulin_agent/openui/contract.js";', resolveDir: process.cwd()},
  bundle: true, platform: "node", format: "esm", write: false, nodePaths: [resolve("spec/dummy/node_modules")], logLevel: "silent"});
const {contractLibrary,sourceKinds,LIBRARY_ID,OPENUI_VERSION} = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`);
await writeFile(`${destination}/manifest.json`,JSON.stringify({library:LIBRARY_ID,runtime_version:OPENUI_VERSION,source_displays:Object.values(sourceKinds).map(kind=>kind.display)},null,2)+'\n');
const prompt = contractLibrary.prompt({preamble: "Write OpenUI Lang inside the present_openui ui argument. The syntax below applies only to that argument, not to ordinary chat text."});
await writeFile(`${destination}/prompt.txt`, prompt + "\n");
await writeFile(`${destination}/schema.json`, JSON.stringify(contractLibrary.toJSONSchema(), null, 2) + "\n");
await build({entryPoints: ["script/validate-openui.js"], bundle: true, platform: "node", format: "cjs", minify: true,
  outfile: `${destination}/validator.cjs`, nodePaths: [resolve("spec/dummy/node_modules")], logLevel: "silent"});
await copyFile("spec/dummy/node_modules/@openuidev/lang-core/LICENSE", `${destination}/LICENSE-openui`);
await copyFile("spec/dummy/node_modules/zod/LICENSE", `${destination}/LICENSE-zod`);
console.log("Generated the OpenUI prompt, schema and standalone server validator.");
