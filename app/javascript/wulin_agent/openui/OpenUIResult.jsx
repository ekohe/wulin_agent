import {memo, useMemo} from "react";
import {OpenUILayout} from "../../../../packages/response-ui/src/openui/OpenUILayout.jsx";
import {inspectPresentation, inspectProgram} from "./validation";
import {uiLibrary} from "./library";

export const OpenUIResult = memo(function OpenUIResult({result, responseId, onFailure}) {
  const inspection = useMemo(() => result.streaming
    ? inspectProgram(result.ui, result.sources, {streaming: true})
    : inspectPresentation(result), [result]);
  return <OpenUILayout responseId={responseId} result={result} inspection={inspection} library={uiLibrary} onFailure={onFailure} />;
});
