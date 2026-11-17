import SpotlightCard from "./vendor/reactbits/SpotlightCard";

const spotlight = {
  "--spotlight-card-surface": "var(--wulin-agent-bg)",
  "--spotlight-card-border": "var(--wulin-agent-border)",
  "--spotlight-card-shadow": "none",
};

export const Suggestion = ({label, onSelect}) => <SpotlightCard className="wulin-agent-suggestion" theme="light" spotlightColor="var(--wulin-agent-main)" style={spotlight}>
  <button type="button" className="wulin-agent-openui__follow-up" onClick={onSelect}>{label}</button>
</SpotlightCard>;
