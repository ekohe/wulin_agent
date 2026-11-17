import LatticeLoader from "./vendor/reactbits/LatticeLoader";
import StatusMark from "./vendor/reactbits/StatusMark";

export const ActivityStatus = ({status, phase, label}) => <span className={`wulin-agent-status wulin-agent-status--${status}`}>
  <span aria-hidden="true"><StatusMark status={phase} color="var(--wulin-agent-status-tone)" doneColor="var(--wulin-agent-status-tone)" errorColor="var(--wulin-agent-status-tone)" /></span>{label}
</span>;
export const WorkingIndicator = ({label}) => <div className="wulin-agent-thread__working"><LatticeLoader label={label} /></div>;
