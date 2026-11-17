import {FormSurface as SharedFormSurface} from "../../../../packages/response-ui/src/components/FormSurface.jsx";
import {formControls} from "../ui/formControls";
export function FormSurface(props) { return <SharedFormSurface {...props} components={formControls} />; }
