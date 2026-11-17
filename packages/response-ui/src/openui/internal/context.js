import {createContext, useContext} from "react";
import {defaultVocabulary} from "./vocabulary.js";

export const ResultSourcesContext = createContext({});
export const ResultLayoutContext = createContext({views: []});
export const useResultSource = (id) => useContext(ResultSourcesContext)[id];
// Sources a panel already discloses through an owning component.
export const PanelSourcesContext = createContext(new Set());
// The vocabulary the rendered layout was built from.
export const VocabularyContext = createContext(defaultVocabulary);
