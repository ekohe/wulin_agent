import {FormSurface} from "./FormSurface";
import {formatScalar} from "../presentationFormat";
import {Button} from "../ui/primitives";
import {useEffect, useState} from "react";
import {
  isDestructiveToolName,
  isFlatApprovalArgs,
  parseApprovalDraft,
  setApprovalDraft,
} from "../approvalDrafts";
import {serverNow} from "../serverClock";
import {strings} from "../strings";
import {formFields, fieldError} from "../structuredForm";
import {StructuredForm} from "./StructuredForm";

const SOON_SECONDS = 60;

// Seconds left before the server stops accepting an answer, ticking once a
// second; null when the request carries no expiry (older stored messages).
function useSecondsLeft(expiresAt) {
  const deadline = expiresAt ? Date.parse(expiresAt) : NaN;
  const left = () => Math.max(0, Math.ceil((deadline - serverNow()) / 1000));
  const [seconds, setSeconds] = useState(() =>
    Number.isNaN(deadline) ? null : left(),
  );

  useEffect(() => {
    if (Number.isNaN(deadline)) return undefined;
    setSeconds(left());
    const timer = setInterval(() => {
      const next = left();
      setSeconds(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  return seconds;
}

export function ApprovalCard({toolName, args, approval, respondToApproval}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(args);
  const [draftText, setDraftText] = useState(() =>
    JSON.stringify(args ?? {}, null, 2),
  );
  const [parseError, setParseError] = useState("");
  const destructive = isDestructiveToolName(toolName);
  const hasArgs = args && Object.keys(args).length > 0;
  const flat = hasArgs && isFlatApprovalArgs(args);
  const secondsLeft = useSecondsLeft(approval?.expiresAt);
  const expired = secondsLeft === 0;
  const fields = formFields(approval?.form, draft);
  const invalid =
    Boolean(parseError) ||
    Boolean(fields?.some((field) => fieldError(field, strings)));

  useEffect(() => {
    setDraft(args);
    setDraftText(JSON.stringify(args ?? {}, null, 2));
    setParseError("");
  }, [args]);

  const handleApprove = () => {
    if (invalid || expired) return;
    if (approval?.id) setApprovalDraft(approval.id, draft);
    respondToApproval({approved: true});
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(args);
    setDraftText(JSON.stringify(args ?? {}, null, 2));
    setParseError("");
    setEditing(false);
  };

  const handleReject = () => {
    respondToApproval({approved: false, reason: "User declined"});
  };

  // The server records an answer to an expired request as expired; this only
  // lets the turn move on.
  const handleDismiss = () => {
    respondToApproval({approved: false, reason: "Expired"});
  };

  const handleDraftChange = (event) => {
    const next = event.target.value;
    setDraftText(next);
    const parsed = parseApprovalDraft(next);
    if (parsed.ok) {
      setDraft(parsed.value);
      setParseError("");
    } else {
      setParseError(strings.approvalJsonInvalid);
    }
  };

  const cardClass = [
    "wulin-agent-approval",
    "wulin-agent-approval--pending",
    destructive ? "wulin-agent-approval--destructive" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <FormSurface className={cardClass} aria-label={strings.approvalTitles[toolName] || toolName}>
      <header className="wulin-agent-result-header">
        <div><p className="wulin-agent-result-eyebrow">{strings.reviewRequest}</p>
        <h3>{strings.approvalTitles[toolName] || toolName}</h3></div>
        <span className="wulin-agent-state" role="status">{strings.reviewRequired}</span>
      </header>
      <p className="wulin-agent-result-description">{strings.approvalReviewHint}</p>
      {expired ? (
        <p className="wulin-agent-approval__expired" role="status">
          {strings.approvalExpired}
        </p>
      ) : (
        secondsLeft != null && (
          <p
            className={`wulin-agent-approval__expiry${secondsLeft <= SOON_SECONDS ? " wulin-agent-approval__expiry--soon" : ""}`}
          >
            {strings.approvalExpiresIn(secondsLeft)}
          </p>
        )
      )}
      {invalid && !expired && (
        <p className="wulin-agent-approval__error" role="alert">
          {strings.approvalNeedsCorrection}
        </p>
      )}
      {fields?.some((field) => field.readOnly) && <dl className="wulin-agent-approval__identity">
        {fields.filter((field) => field.readOnly).map((field) => <div key={field.path.join(".")}>
          <dt>{field.title || field.path.join(" · ")}</dt><dd>{String(field.value ?? "—")}</dd>
        </div>)}
      </dl>}
      {hasArgs &&
        (editing && !expired ? (
          <>
            {fields ? (
              <StructuredForm
                fields={fields.filter((field) => !field.readOnly)}
                value={draft}
                onChange={(value) => {
                  setDraft(value);
                  setDraftText(JSON.stringify(value, null, 2));
                }}
              />
            ) : (
              <textarea
                className="wulin-agent-approval__args wulin-agent-approval__textarea"
                value={draftText}
                aria-invalid={Boolean(parseError)}
                onChange={handleDraftChange}
              />
            )}
            {parseError && (
              <p className="wulin-agent-approval__error" role="alert">
                {parseError}
              </p>
            )}
          </>
        ) : fields ? (
          <dl className="wulin-agent-approval__fields">
            {fields.filter((field) => !field.readOnly).map((field) => <div key={field.path.join(".")}>
              <dt>{field.title || field.path.join(" · ")}</dt>
              <dd>{formatScalar(field.value, field)}</dd>
            </div>)}
          </dl>
        ) : flat ? (
          <dl className="wulin-agent-approval__fields">
            {Object.entries(args).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value == null || value === "" ? "—" : String(value)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <pre className="wulin-agent-approval__args">
            {JSON.stringify(args, null, 2)}
          </pre>
        ))}
      <footer className="wulin-agent-draft-footer"><div className="wulin-agent-draft-actions">
        {expired ? (
          <Button
            type="button"
            variant="ghost"
            onClick={handleDismiss}
          >
            {strings.dismiss}
          </Button>
        ) : !editing ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(true)}
            >
              {strings.edit}
            </Button>
            <Button
              type="button"
              variant={destructive ? "destructive" : "primary"}
              onClick={handleApprove}
              disabled={invalid}
            >
              {strings.approvalActions[toolName] || strings.approve}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleReject}
            >
              {strings.decline}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant={destructive ? "destructive" : "primary"}
              onClick={handleApprove}
              disabled={invalid}
            >
              {strings.approvalActions[toolName] || strings.saveAndApprove}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleCancel}
            >
              {strings.cancel}
            </Button>
          </>
        )}
      </div></footer>
    </FormSurface>
  );
}
