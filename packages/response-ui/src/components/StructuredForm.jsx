import {formComponents} from "../formComponents.jsx";
import {useId} from "react";
import {
  fieldError,
  parseChoiceValue,
  parseFieldValue,
  setFormValue,
} from "../structuredForm.js";
import {strings} from "../strings.js";

export function StructuredForm({
  fields,
  value,
  onChange,
  errors = {},
  preserveEmpty = false,
  components,
}) {
  const id = useId();
  const {Input, ChoiceInput} = formComponents(components);
  return (
    <div className="wulin-agent-form">
      {fields.map((field, index) => {
        const key = `${id}-${index}`;
        const serverError = errors[field.path.join(".")];
        const error =
          fieldError(field, strings) ||
          (Array.isArray(serverError) ? serverError.join("; ") : serverError);
        const change = (next) =>
          onChange(setFormValue(value, field.path, next));
        const choices =
          field.enum || (field.type === "boolean" ? [true, false] : null);
        const unsupportedChoice =
          choices && field.value != null && !choices.includes(field.value);
        const describedBy = [
          field.description && `${key}-description`,
          error && `${key}-error`,
        ]
          .filter(Boolean)
          .join(" ");
        const props = {
          id: key,
          disabled: Boolean(field.readOnly),
          "aria-invalid": Boolean(error),
          "aria-describedby": describedBy || undefined,
        };
        return (
          <div className="wulin-agent-form__field" key={field.path.join(".")}>
            <label htmlFor={key}>
              {field.title || field.path.join(" · ")}
              {field.required ? " *" : ""}
            </label>
            {choices ? (
              <ChoiceInput
                {...props}
                value={field.value == null ? "" : String(choices.indexOf(field.value))}
                onValueChange={(value) => change(parseChoiceValue(field, value, {preserveEmpty}))}
                options={[
                  {value: "", label: strings.formChoose},
                  ...(unsupportedChoice ? [{value: "-1", disabled: true, label: strings.formUnsupportedChoice(String(field.value))}] : []),
                  ...choices.map((choice, i) => ({value: String(i), label: String(choice)})),
                ]}
              />
            ) : (
              <Input
                {...props}
                type={field.format === "date" ? "date" : "text"}
                inputMode={
                  field.type === "integer"
                    ? "numeric"
                    : field.type === "number" || field.format === "decimal"
                      ? "decimal"
                      : undefined
                }
                value={field.value ?? ""}
                onChange={(event) =>
                  change(
                    parseFieldValue(field, event.target.value, {preserveEmpty}),
                  )
                }
              />
            )}
            {field.description && (
              <span
                id={`${key}-description`}
                className="wulin-agent-chart__note"
              >
                {field.description}
              </span>
            )}
            {error && (
              <span
                id={`${key}-error`}
                className="wulin-agent-approval__error"
                role="alert"
              >
                {error}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
