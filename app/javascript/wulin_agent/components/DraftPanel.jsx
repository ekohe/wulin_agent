import {DraftPanel as SharedDraftPanel} from "../../../../packages/response-ui/src/components/DraftPanel.jsx";
import {formControls} from "../ui/formControls";
export function DraftPanel(props) { return <SharedDraftPanel {...props} components={formControls} />; }
