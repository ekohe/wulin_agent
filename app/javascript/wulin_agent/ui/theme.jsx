// Overlays render inside the chat root so they inherit its scoped styles.
export const usePortalContainer = () => typeof document === "undefined" ? undefined : document.getElementById("wulin-agent-root");
