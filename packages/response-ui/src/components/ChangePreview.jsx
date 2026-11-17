import {strings} from "../strings.js";
import {formatScalar} from "../presentationFormat.js";

// Controlled values and field descriptors; independent of tools and OpenUI.
export function ChangePreview({changes, fields, submitted = false}) {
  return (
    <div className="wulin-agent-draft-diff">
      <table className="wulin-agent-grid-result__table">
        <caption>
          {submitted
            ? strings.draftSubmitted
            : strings.draftPreview}
        </caption>
        <thead>
          <tr>
            <th scope="col">{strings.draftField}</th>
            <th scope="col">{strings.draftBefore}</th>
            <th scope="col">{submitted ? strings.draftSubmittedValue : strings.draftAfter}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.field}>
              <th scope="row">{change.label}</th>
              <td>
                {formatScalar(
                  change.before,
                  fields.find((f) => f.path.join(".") === change.field),
                )}
              </td>
              <td className="wulin-agent-draft-diff__after">
                {formatScalar(
                  change.after,
                  fields.find((f) => f.path.join(".") === change.field),
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
