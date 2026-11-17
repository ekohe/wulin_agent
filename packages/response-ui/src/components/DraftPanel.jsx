import {formComponents} from "../formComponents.jsx";
import {canConfirmDraft, isTerminalDraft, sameFormValues} from "../draft.js";
import {formFields, fieldError} from "../structuredForm.js";
import {StructuredForm} from "./StructuredForm.jsx";
import {strings} from "../strings.js";
import {FormSurface} from "./FormSurface.jsx";
import {ChangePreview} from "./ChangePreview.jsx";
import {formatScalar} from "../presentationFormat.js";

// Controlled presentation. Loading, revisions and writes belong to the host;
// this component has no dependency on a chat runtime or transport.
export function DraftPanel({
  draft,
  values,
  busy,
  loaded,
  error,
  editing,
  onEdit,
  onChange,
  onAction,
  components,
}) {
  const {Button, Badge} = formComponents(components);
  const fields = formFields(draft.form, values);
  if (!fields) return <p role="status">{strings.draftUnsupported}</p>;
  const terminal = isTerminalDraft(draft);
  const dirty = !sameFormValues(values, draft.values);
  const review = !editing && canConfirmDraft(draft, values);
  const invalid = fields.some((field) => fieldError(field, strings));
  const status = dirty
    ? strings.draftUnsaved
    : strings.draftStateLabels[!terminal && !review ? "draft" : draft.status];
  return (
    <FormSurface
      components={components}
      className={`wulin-agent-draft-panel${terminal ? " is-terminal" : ""}`}
      aria-label={draft.title}
      aria-busy={busy}
    >
      <header className="wulin-agent-result-header">
        <div>
          <p className="wulin-agent-result-eyebrow">
            {terminal ? strings.draftChangeLabel : strings.draftEditLabel}
          </p>
          <h3>{draft.title}</h3>
        </div>
        <Badge
          className={`wulin-agent-state wulin-agent-state--${terminal ? draft.status : review ? "validated" : "draft"}`}
          role="status"
        >
          {status}
        </Badge>
      </header>
      {!terminal && (
        <ol
          className="wulin-agent-draft-steps"
          aria-label={strings.draftProgress}
        >
          {strings.draftSteps.map((step, i) => (
            <li
              key={step}
              aria-current={(review ? 1 : 0) === i ? "step" : undefined}
            >
              <span>{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p role="alert" className="wulin-agent-draft-alert is-error">
          {error}
        </p>
      )}
      {terminal ? (
        <p
          className={`wulin-agent-draft-alert${draft.status === "committed" ? " is-success" : ""}`}
          role="status"
        >
          {draft.status === "committed"
            ? strings.draftCommitted
            : draft.status === "cancelled"
              ? strings.draftCancelled
              : strings.draftExpired}
        </p>
      ) : review ? (
        <p className="wulin-agent-result-description">
          {strings.draftValidated}
        </p>
      ) : (
        <fieldset disabled={busy || !loaded}>
          <legend className="wulin-agent-sr-only">{strings.draftFields}</legend>
          <StructuredForm
            components={components}
            fields={fields}
            value={values}
            onChange={onChange}
            errors={dirty ? {} : draft.field_errors}
            preserveEmpty
          />
        </fieldset>
      )}
      {!dirty && draft.changes.length > 0 && (review || terminal) && (
        <ChangePreview changes={draft.changes} fields={fields} submitted={draft.status === "committed"} />
      )}
      {review && draft.changes.length === 0 && (
        <p className="wulin-agent-result-description">
          {strings.draftNoChanges}
        </p>
      )}
      {terminal && draft.status !== "committed" && (
        <details className="wulin-agent-result-details">
          <summary>{strings.draftProposedValues}</summary>
          <dl>
            {fields.map((field) => (
              <div key={field.path.join(".")}>
                <dt>{field.title || field.path.join(".")}</dt>
                <dd>{formatScalar(field.value, field)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {!dirty &&
        Object.entries(draft.field_errors)
          .filter(
            ([key]) => !fields.some((field) => field.path.join(".") === key),
          )
          .map(([key, messages]) => (
            <p
              role="alert"
              className="wulin-agent-draft-alert is-error"
              key={key}
            >
              {key}: {Array.isArray(messages) ? messages.join("; ") : messages}
            </p>
          ))}
      {!terminal && (
        <footer className="wulin-agent-draft-footer">
          <p className="wulin-agent-result-description">
            {review ? strings.draftReviewHint : strings.draftEditHint}
          </p>
          <div className="wulin-agent-draft-actions">
            <Button
              type="button"
              variant="ghost"
              disabled={busy || !loaded}
              onClick={() => onAction("cancel")}
            >
              {strings.draftCancel}
            </Button>
            {review ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !loaded}
                  onClick={onEdit}
                >
                  {strings.draftContinue}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || !loaded || !canConfirmDraft(draft, values)}
                  onClick={() => onAction("commit")}
                >
                  {strings.draftConfirm}
                </Button>
              </>
            ) : (
              <>
                {dirty && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || !loaded}
                    onClick={() => onAction("save")}
                  >
                    {strings.draftSave}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || !loaded || invalid}
                  onClick={() => onAction("validate")}
                >
                  {strings.draftValidate}
                </Button>
              </>
            )}
          </div>
        </footer>
      )}
      <details className="wulin-agent-result-details">
        <summary>
          {terminal ? strings.draftRequestDetails : strings.draftDetails}
        </summary>
        <p>{strings.draftRevision(draft.revision, dirty)}</p>
        {!terminal && <p>{strings.draftNoWrite}</p>}
        {!terminal && <p>{strings.draftExpiry(draft.expires_at)}</p>}
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => onAction(null)}
        >
          {strings.draftReload}
        </Button>
      </details>
    </FormSurface>
  );
}
