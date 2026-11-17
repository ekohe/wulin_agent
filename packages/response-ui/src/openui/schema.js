// What a component contract may import. It must stay free of React: the
// server validator is bundled from the contracts.
import {z} from "zod/v4";

export {z};
export const sourceRef = z.string().min(1).max(200);
// A schema object identifies its component, so each call returns a new one.
export const fromSource = () => z.object({source: sourceRef});
