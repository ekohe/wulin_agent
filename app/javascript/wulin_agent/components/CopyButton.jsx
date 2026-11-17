import {Copy} from "lucide-react";
import {Button} from "../ui/primitives";
import {useEffect, useRef, useState} from "react";
import {strings} from "../strings";

const RESULT_MS = 3000;

export function CopyButton({text, getText, label}) {
  const [result, setResult] = useState(null);
  const timer = useRef(null);
  const mounted = useRef(true);
  const pending = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    if (pending.current) return;
    pending.current = true;
    clearTimeout(timer.current);
    setResult("copying");
    let outcome = "copied";
    try {
      if (!navigator.clipboard) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(getText ? await getText() : text);
    } catch {
      outcome = "failed";
    } finally {
      pending.current = false;
    }
    // Navigation can remove the reply while an authorized read is pending.
    if (!mounted.current) return;

    setResult(outcome);
    // Keep failure feedback until the next attempt.
    if (outcome === "copied")
      timer.current = setTimeout(() => setResult(null), RESULT_MS);
  }

  return (
    <div className="wulin-agent-turn-copy">
      <Button variant="outline" size="sm"
        type="button"
        className="wulin-agent-turn-copy__button"
        title={label || strings.copy}
        aria-label={strings.copy}
        disabled={result === "copying"}
        aria-busy={result === "copying"}
        onClick={copy}
      >
        <Copy className="wulin-agent-turn-copy__icon" aria-hidden="true" />{strings.copy}
      </Button>
      <span
        role="status"
        className={`wulin-agent-turn-copy__result${result === "failed" ? " wulin-agent-turn-copy__result--failed" : ""}`}
      >
        {result === "copying"
          ? strings.copying
          : result === "copied"
            ? strings.copied
            : result === "failed"
              ? strings.copyFailed
              : ""}
      </span>
    </div>
  );
}
