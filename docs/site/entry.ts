// Bundles the real @domino/engine + Manchester scenario for the pitch site's live demo.
import { computeCascade, singlePointsOfFailure, restorationPlan } from "../../packages/engine/src/index";
import manchester from "../../packages/scenario/manchester.json";

(window as any).Domino = { computeCascade, singlePointsOfFailure, restorationPlan, scenario: manchester };
