import type {Group, Material, Texture} from "three";
import {createSpatialSlots, type SpatialSlots} from "./spatialSlots";
import type {ArchitectureMount} from "./architectureMounts";
import {buildShell, type GroupMap, type ShellOptions} from "./shell";
import {buildRoof} from "./roof";
import {buildElevator} from "./elevator";
import {buildVillaPlinth, buildCourtyard} from "./courtyard";
import {buildCourtyardDecor} from "./courtyardDecor";
import {buildFurniture} from "./furniture";
import {buildExterior} from "./exterior";
import type {Materials} from "./materials";
import {createViewController} from "./views";
import {captureRoomFixtures} from "./roomLightBudget";
import {installIndoorLampFinish} from "./indoorLampFinish";
import {installGardenLights} from "./gardenNightLights";
import {bindRoomBounce} from "./roomBounce";
import type {PhaseWeights} from "./continuousEnvironment";
import type {DayPhase} from "../houseConfig";

export type FurniturePreview = NonNullable<Parameters<typeof buildFurniture>[1]>;
export type VillaStructure = (m:Materials, options:ShellOptions) => GroupMap;
export type VillaLayer = Readonly<{
  groups:GroupMap;
  extraMaterials?:readonly Material[];
  extraTextures?:readonly Texture[];
}>;
type LayerFactory = (m:Materials,style:FurniturePreview,context:VillaLayerContext) => VillaLayer;
type LayerToggle = false | LayerFactory;
export type VillaLayerContext = Readonly<{
  /** Live authoring frames; valid until render batching. */
  groups:Readonly<GroupMap>;
  spatialSlots:SpatialSlots;
  mounts:ReadonlyMap<string,Readonly<{support:Group;mount:ArchitectureMount}>>;
}>;
type PhaseMix = (phase:DayPhase | PhaseWeights,awake?:number)=>void;
export type VillaLightingKit = {
  prepare?: (root:Group,m:Materials)=>{setMix:(weights:PhaseWeights,awake?:number)=>void};
  bind?: (root:Group)=>PhaseMix;
  garden?: typeof installGardenLights;
};
export type VillaAssembly = {
  /** Alternate structure supplies its own rooms and roof (and foundation, if needed). */
  structure?:VillaStructure;
  /** Independent style and placement providers; false skips construction entirely. */
  furnishings?:LayerToggle;
  landscape?:LayerToggle;
  world?:LayerToggle;
  lighting?:VillaLightingKit | false;
  /** Substitute view rules for a layout that doesn't use the original villa's group roles. */
  viewController?:typeof createViewController;
};

export const pinkVillaLighting:VillaLightingKit = {
  prepare(root,m) {
    captureRoomFixtures(root);
    return installIndoorLampFinish(root,m);
  },
  bind:bindRoomBounce,
  garden:installGardenLights,
};
export const islandWorld:LayerFactory = (m)=>({groups:buildExterior(m)});

function addDefaultStructure(m:Materials,options:ShellOptions,add:(part:GroupMap)=>void) {
  add(buildShell(m,options));
  add(buildRoof(m));
  add(buildElevator(m));
}

/** Select and assemble the requested authoring layers before any geometry is batched.
 * Existing default builder order is intentionally unchanged. */
export function assembleVillaContent(
  m:Materials, shell:ShellOptions, style:FurniturePreview, architectureOnly:boolean,
  kit:VillaAssembly|undefined, groups:GroupMap, add:(part:GroupMap)=>void,
) {
  const custom=!!kit?.structure;
  const mounts=new Map<string,{support:Group;mount:ArchitectureMount}>();
  const spatialSlots=createSpatialSlots();
  const context:VillaLayerContext={groups,mounts,spatialSlots};
  const register=(support:Group,mount:ArchitectureMount)=>{
    if(mounts.has(mount.id))throw Error("Duplicate villa mount: "+mount.id);
    mounts.set(mount.id,{support,mount});
    shell.onMount?.(support,mount);
  };
  const shellOptions={...shell,onMount:register};
  const extraMaterials:Material[]=[], extraTextures:Texture[]=[];
  const collect=(layer:VillaLayer)=>{
    extraMaterials.push(...layer.extraMaterials??[]);
    extraTextures.push(...layer.extraTextures??[]);
  };
  const use=(layer:VillaLayer)=>{ add(layer.groups);collect(layer); };
  let hasLandscape=false;
  if(kit?.structure) add(kit.structure(m,shellOptions));
  else addDefaultStructure(m,shellOptions,add);
  const landscape=architectureOnly ? false : kit?.landscape ?? !custom;
  if(landscape===true) {
    add(buildCourtyard(m,style.fullCollection,register));
    use(buildCourtyardDecor(m,style.fullCollection));
    hasLandscape=true;
  } else {
    // Landscape selection must not remove the original building's base.
    if(!custom) add({plinth_base:buildVillaPlinth(m)});
    if(landscape){use(landscape(m,style,context));hasLandscape=true;}
  }
  const world=architectureOnly ? false : kit?.world ?? !custom;
  if(world)use((world===true ? islandWorld : world)(m,style,context));

  const furniture=architectureOnly ? false : kit?.furnishings ?? !custom;
  if(furniture) {
    const layer=furniture===true ? buildFurniture(m,style,spatialSlots) : furniture(m,style,context);
    for(const tex of layer.extraTextures??[])tex.anisotropy=Math.min(tex.anisotropy,m.roof.map!.anisotropy);
    // The original light stays tied to its roof, even when a different
    // furniture provider omits the legacy first-floor batch.
    const pendant=groups.tea_pendant, floor=layer.groups.furn_1f;
    if(pendant && floor && pendant.parent!==floor) {
      floor.attach(pendant);
      delete groups.tea_pendant;
    }
    use(layer);
  }
  const lighting=kit?.lighting===false ? undefined : kit?.lighting ?? (custom ? undefined : pinkVillaLighting);
  return {extraMaterials,extraTextures,lighting,hasLandscape,spatialSlots};
}
