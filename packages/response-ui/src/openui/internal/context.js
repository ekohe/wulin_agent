import {createContext, useContext} from "react";

export const ResultSourcesContext = createContext({});
export const ResultLayoutContext = createContext({views: []});
export const useResultSource = (id) => useContext(ResultSourcesContext)[id];
// Sources a panel already discloses through an owning component.
export const PanelSourcesContext = createContext(new Set());
