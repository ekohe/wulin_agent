import {receiptText} from "../operationReceipt";
import {strings} from "../strings";
export function OperationReceipt({result}) {
  return (
    <div
      className="wulin-agent-operation-receipt"
      aria-label={strings.operationResult}
    >
      <span aria-hidden="true" className="wulin-agent-operation-receipt__mark">
        ✓
      </span>
      <p role="status">{receiptText(result)}</p>
    </div>
  );
}
