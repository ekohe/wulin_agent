import {mkdir, writeFile, copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {contractLibrary, LIBRARY_ID, OPENUI_VERSION} from '@wulin/response-ui/openui-contract';
const destination = new URL('./artifacts/openui/', import.meta.url);
await mkdir(destination, {recursive: true});
await writeFile(new URL('prompt.txt', destination), contractLibrary.prompt({preamble: 'Write OpenUI Lang in the present_openui ui argument, not in ordinary chat text.'}));
await writeFile(new URL('manifest.json', destination), JSON.stringify({library: LIBRARY_ID, runtime_version: OPENUI_VERSION}));
await copyFile(fileURLToPath(import.meta.resolve('@wulin/response-ui/openui-validator')), new URL('validator.cjs', destination));
