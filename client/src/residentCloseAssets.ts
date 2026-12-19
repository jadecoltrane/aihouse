import type { ResidentAssets, ResidentModelLoaderConfiguration } from "./villaResidents";
import chii from "./assets/models/chii-close.glb";
import gemini from "./assets/models/gemini-close.glb";
import gpt from "./assets/models/gpt-close.glb";
import grok from "./assets/models/grok-close.glb";

// Reviewed outfit-candidate close models (owner approved 2026-12-19).
// Same-origin bundled assets only; the GLB bodies stay out of git
// (*.glb is ignored, masters live in the private Drive) and no Drive
// link reaches the runtime. Only the focused resident's close model
// loads, on top of the far atlas; leaving focus releases it. The
// legacy GLBs in scene.tsx remain the fallback if a close load fails.
// Rollback: drop this module's wiring in scene.tsx (empty reviewedClose).
export const REVIEWED_CLOSE_ASSETS: ResidentAssets = { chii, gemini, gpt, grok };

// Approval token for the reviewed-close gate in residentFarLod:
// createResidentLoader already registers VRMC_materials_mtoon by
// default (owner-approved), so hair/cat-tail/dragon-tail/shoe cel
// shading and outlines render as authored. This callback must NOT
// register the plugin a second time; it exists so enabling the new
// close models is an explicit, reviewed choice, not a silent swap.
export const configureReviewedClose: ResidentModelLoaderConfiguration = () => {};
