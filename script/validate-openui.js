import {inspectProgram} from "../packages/response-ui/src/openui/contract-entry.js";
import {normalizeResultNumbers} from "../packages/response-ui/src/analysisNumbers.js";

async function main() {
  let input = "";
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 2000000) throw new Error("UI validation input too large.");
  }
  try {
    const {ui, sources} = JSON.parse(input);
    // Sources may carry exact decimal strings; read them with the same bounded
    // adapter as browser ingestion.
    const normalized = normalizeResultNumbers({display: "openui", version: 1, sources});
    process.stdout.write(JSON.stringify(inspectProgram(ui, normalized.sources)));
  } catch (e) {
    process.stdout.write(JSON.stringify({valid: false, errors: [e.message], refs: []}));
    process.exitCode = 1;
  }
}
main().catch((e) => { process.stderr.write(e.message); process.exitCode = 1; });
