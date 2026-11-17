import {StructuredForm as SharedStructuredForm} from "../../../../packages/response-ui/src/components/StructuredForm.jsx";
import {formControls} from "../ui/formControls";
export function StructuredForm(props) { return <SharedStructuredForm {...props} components={formControls} />; }
