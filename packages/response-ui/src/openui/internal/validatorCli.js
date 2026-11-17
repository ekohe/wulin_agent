import {normalizeResultNumbers} from "../../analysisNumbers.js";

// The server validator: reads {ui, sources} JSON on stdin and writes the
// inspection. `response-ui openui build` bundles it with the host's vocabulary.
export async function serveValidator(vocabulary) {
  let input = "";
  try {
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 2000000) throw new Error("UI validation input too large.");
    }
    const {ui, sources} = JSON.parse(input);
    // Sources may carry exact decimal strings; read them with the same bounded
    // adapter as browser ingestion.
    const normalized = normalizeResultNumbers({display: "openui", version: 1, sources});
    process.stdout.write(JSON.stringify(vocabulary.inspectProgram(ui, normalized.sources)));
  } catch (e) {
    process.stdout.write(JSON.stringify({valid: false, errors: [e.message], refs: []}));
    process.exitCode = 1;
  }
}
