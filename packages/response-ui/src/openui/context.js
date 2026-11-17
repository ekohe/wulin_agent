import {createContext, useContext} from "react";

export const ResultSourcesContext = createContext({});
export const ResultLayoutContext = createContext({views: []});
export const useResultSource = (id) => useContext(ResultSourcesContext)[id];
