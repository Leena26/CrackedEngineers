import type { Scenario } from "@domino/engine";
import data from "../manchester.json";

export { validateScenario } from "./validate";

/** Fictional Manchester. ILLUSTRATIVE: not real infrastructure data. */
export const manchester: Scenario = data as Scenario;
