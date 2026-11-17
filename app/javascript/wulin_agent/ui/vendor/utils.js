import {clsx} from "clsx";
import {extendTailwindMerge} from "tailwind-merge";

const merge = extendTailwindMerge({prefix: "wui"});
export const cn = (...values) => merge(clsx(values));
