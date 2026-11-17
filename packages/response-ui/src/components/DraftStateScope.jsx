import {createContext, useContext, useEffect, useMemo} from "react";
import {DraftControllers} from "../draftController.js";

const Controllers = createContext(null);
export function DraftStateScope({scope, children}) {
  const controllers = useMemo(() => new DraftControllers(), [scope]);
  useEffect(() => { controllers.activate(); return () => controllers.dispose(); }, [controllers]);
  return <Controllers.Provider value={controllers}>{children}</Controllers.Provider>;
}
export function useDraftControllers() {
  const inherited = useContext(Controllers);
  const local = useMemo(() => inherited || new DraftControllers(), [inherited]);
  useEffect(() => {
    if (!inherited) local.activate();
    return () => { if (!inherited) local.dispose(); };
  }, [inherited, local]);
  return inherited || local;
}
