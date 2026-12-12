import "./canvas-stub.mjs";
import {strict as assert} from "node:assert";
import {Box3,Vector3} from "three";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";

const materials=[],textures=[];
const p=createCollection(materials,textures);
const names=["chii","gemini","gpt","grok"];
const head=["chii_carved_shell","gemini_high_sunrise","gpt_linen_oval_pad","grok_outer_lancet"];
const foot=["chii_scalloped_apron","gemini_foot_slats","gpt_low_oak_foot","grok_trefoil_foot"];
const close=(a,b)=>assert(Math.abs(a-b)<5e-6,`${a} differs from ${b}`);
const mapMaterials=new Set(),atlasQuadrants=new Set();
for(const [i,kind] of names.entries()){
 const bed=collectionBed(p,0,0,0,kind,kind!=="chii");
 bed.updateMatrixWorld(true);
 assert(bed.getObjectByName(head[i]),kind+" unique construction");
 assert(bed.getObjectByName(foot[i]),kind+" unique foot detail");
 const a=new Box3().setFromObject(bed,true);
 close(a.min.y,0);
 assert(a.min.x>=-.34 && a.max.x<=.34 && a.min.z>=-.515 && a.max.z<=.529,kind+" within original envelope");
 assert(a.max.y<=(kind==="chii"?.707:.610)+1e-6,kind+" below original headboard limit");
 const s=bed.getObjectByName("collection_sleep_surface"), b=new Box3().setFromObject(s,true);
 close(b.max.y,.360);close(b.min.y,.330);
 close(b.getSize(new Vector3()).x,.592);close(b.getSize(new Vector3()).z,.711);
 close(b.getCenter(new Vector3()).x,0);close(b.getCenter(new Vector3()).z,.087);
 const uv=s.geometry.getAttribute("uv");
 const quadrant=[Number(uv.getX(0)>.5),Number(uv.getY(0)>.5)].join("");
 for(let n=1;n<uv.count;n++)assert.equal([Number(uv.getX(n)>.5),Number(uv.getY(n)>.5)].join(""),quadrant);
 atlasQuadrants.add(quadrant);mapMaterials.add(s.material);
}
assert.equal(atlasQuadrants.size,4,"each member gets a separate print");
assert.equal(mapMaterials.size,1,"one atlas keeps batching");
assert.equal(textures.length,2,"one shared textile plus one shared bed atlas for disposal");
console.log("All four bed silhouettes and quilt UVs distinct; exact sleep surface preserved.");
