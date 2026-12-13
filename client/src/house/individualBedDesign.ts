import * as T from "three";
import type {MemberFinish} from "./collectionPieces";

type Pt=[number,number];
type Metalwork={frame:T.Material; panel:T.Material; trim:T.Material; contrast:T.Material; ivory:T.Material};
const index:Record<MemberFinish,number>={chii:0,gemini:1,gpt:2,grok:3};

const frameShape=(bottom:number, crown:(s:T.Shape)=>void)=>{
  const s=new T.Shape();s.moveTo(-.296,bottom);s.lineTo(.296,bottom);crown(s);
  s.lineTo(-.296,bottom);s.closePath();return s;
};
const header=(x:number,y:number,z:number,m:T.Material,w=.018)=>{
  const s=new T.Mesh(new T.SphereGeometry(w,9,6),m);s.position.set(x,y,z);return s;
};

function plate(shape:T.Shape,z:number,d:number,m:T.Material,name:string){
  const o=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:8}),m);
  o.position.z=z;o.name=name;o.receiveShadow=true;return o;
}
function line(pts:Pt[],z:number,m:T.Material,r=.011,name="bed_detail"){
  const path=new T.CatmullRomCurve3(pts.map(([x,y])=>new T.Vector3(x,y,z)));
  const o=new T.Mesh(new T.TubeGeometry(path,Math.max(5,pts.length*4),r,6,false),m);
  o.name=name;o.receiveShadow=true;return o;
}
function rail(w:number,h:number,d:number,x:number,y:number,z:number,m:T.Material,name:string){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.name=name;o.receiveShadow=true;return o;
}

export function addBedEnds(g:T.Group,kind:MemberFinish,hi:number,m:Metalwork){
  const h=new T.Group();h.name="bed_head_"+kind;
  const f=new T.Group();f.name="bed_foot_"+kind;
  if(kind==="chii"){
    // Carved shell: one tall centre petal, two smaller shoulder petals.
    const shell=frameShape(.165,s=>{
      s.lineTo(.296,hi-.146);
      s.bezierCurveTo(.294,hi-.067,.234,hi-.067,.195,hi-.096);
      s.bezierCurveTo(.188,hi-.031,.129,hi-.032,.094,hi-.063);
      s.bezierCurveTo(.073,hi+.005,-.073,hi+.005,-.094,hi-.063);
      s.bezierCurveTo(-.129,hi-.032,-.188,hi-.031,-.195,hi-.096);
      s.bezierCurveTo(-.234,hi-.067,-.294,hi-.067,-.296,hi-.146);
    });
    h.add(plate(shell,-.514,.050,m.ivory,"chii_carved_shell"));
    const liner=frameShape(.266,s=>{
      s.lineTo(.296,hi-.204);s.bezierCurveTo(.248,hi-.158,.145,hi-.158,0,hi-.112);
      s.bezierCurveTo(-.145,hi-.158,-.248,hi-.158,-.296,hi-.204);
    });
    const cushion=plate(liner,-.463,.021,m.panel,"chii_rose_shell_lining");
    cushion.scale.x=.865;h.add(cushion);
    for(const side of [-1,1]){
      h.add(line([[0,hi-.093],[side*.054,hi-.057],[side*.091,hi-.085],[0,hi-.093]],-.445,m.contrast,.006,"chii_bow_loop"));
      h.add(line([[0,hi-.094],[side*.027,hi-.111],[side*.047,hi-.130]],-.440,m.contrast,.0045,"chii_bow_tail"));
    }
    h.add(header(0,hi-.094,-.434,m.contrast,.009));
    f.add(plate(frameShape(.153,s=>{
      s.lineTo(.296,.240);s.quadraticCurveTo(.184,.286,.091,.249);
      s.quadraticCurveTo(0,.291,-.091,.249);s.quadraticCurveTo(-.184,.286,-.296,.240);
    }),.480,.042,m.ivory,"chii_scalloped_apron"));
  }else if(kind==="gemini"){
    // Airy double sunrise, offset peaks; low foot end has three visible openings.
    const z=-.483;
    h.add(rail(.581,.061,.043,0,.194,z,m.frame,"gemini_stretcher"));
    h.add(rail(.55,.043,.039,0,.339,z,m.ivory,"gemini_lower_rail"));
    h.add(line([[-.278,.332],[-.247,hi-.092],[-.154,hi-.018],[-.064,hi-.040],[.018,hi-.146]],z,m.frame,.013,"gemini_high_sunrise"));
    h.add(line([[.018,hi-.146],[.064,hi-.079],[.167,hi-.086],[.247,hi-.156],[.278,.335]],z,m.frame,.013,"gemini_low_sunrise"));
    h.add(header(.018,hi-.146,z,m.frame,.013));
    for(const [x,to] of [[-.207,hi-.071],[-.150,hi-.026],[-.096,hi-.042],[.085,hi-.090],[.159,hi-.093],[.210,hi-.127]] as const){
      h.add(line([[x,.354],[x*.95,(.354+to)/2],[x*.89,to]],z,m.panel,.008,"gemini_radial_slats"));
    }
    for(const x of [-.275,.275]){
      h.add(rail(.030,.270,.038,x,.252,z,m.ivory,"gemini_head_post"));
      f.add(rail(.029,.121,.041,x,.218,.503,m.frame,"gemini_foot_post"));
    }
    f.add(rail(.56,.028,.037,0,.174,.503,m.frame,"gemini_foot_sill"));
    f.add(line([[-.278,.270],[-.145,.295],[0,.283],[.145,.293],[.278,.269]],.503,m.frame,.008,"gemini_foot_arc"));
    for(const x of [-.141,0,.141])f.add(rail(.014,.100,.027,x,.224,.503,m.panel,"gemini_foot_slats"));
  }else if(kind==="gpt"){
    // One broad linen upholstered oval, a slim warm timber reveal, and an open low foot end.
    const oval=(bottom:number,top:number)=>frameShape(bottom,s=>{
      s.lineTo(.296,bottom+.064);
      s.bezierCurveTo(.296,top-.062,.196,top,0,top);
      s.bezierCurveTo(-.196,top,-.296,top-.062,-.296,bottom+.064);
    });
    const backing=plate(oval(.172,hi),-.514,.051,m.frame,"gpt_oak_oval_frame");
    h.add(backing);
    const pad=plate(oval(.219,hi-.033),-.461,.022,m.panel,"gpt_linen_oval_pad");
    pad.scale.x=.889;h.add(pad);
    h.add(line([[-.188,hi-.132],[-.10,hi-.087],[0,hi-.074],[.10,hi-.087],[.188,hi-.132]],-.438,m.ivory,.0045,"gpt_embroidered_hem"));
    f.add(rail(.56,.054,.043,0,.183,.500,m.frame,"gpt_low_oak_foot"));
    for(const x of [-.235,.235])f.add(rail(.066,.079,.038,x,.215,.502,m.ivory,"gpt_panel_return"));
  }else{
    // Two light gothic lancets and a raised central point; never an opaque tall dark board.
    const z=-.488;
    h.add(rail(.592,.073,.038,0,.188,z,m.frame,"grok_low_wooden_base"));
    h.add(rail(.570,.067,.036,0,.330,z,m.panel,"grok_head_base"));
    for(const side of [-1,1]){
      h.add(line([[side*.276,.349],[side*.268,.456],[side*.204,hi-.071],[side*.128,hi-.019]],z,m.frame,.012,"grok_outer_lancet"));
      h.add(line([[side*.128,hi-.019],[side*.080,hi-.095],[side*.037,.441],[side*.037,.355]],z,m.frame,.012,"grok_inner_lancet"));
      h.add(line([[side*.19,.356],[side*.186,.421],[side*.153,hi-.107],[side*.130,hi-.064],[side*.110,hi-.104]],z+.008,m.contrast,.006,"grok_brass_tracery"));
      h.add(header(side*.128,hi-.019,z,m.contrast,.013));
      h.add(rail(.026,.173,.038,side*.278,.331,z,m.frame,"grok_outer_post"));
      f.add(rail(.026,.136,.038,side*.266,.226,.498,m.frame,"grok_foot_post"));
      f.add(header(side*.266,.303,.498,m.contrast,.011));
    }
    h.add(line([[0,.363],[0,hi-.062],[0,hi-.013]],z,m.frame,.008,"grok_center_mullion"));
    h.add(header(0,hi-.013,z,m.contrast,.010));
    f.add(rail(.555,.035,.043,0,.176,.500,m.frame,"grok_low_foot_rail"));
    f.add(line([[-.258,.269],[-.196,.277],[-.125,.235],[0,.271],[.125,.235],[.196,.277],[.258,.269]],.501,m.frame,.012,"grok_trefoil_foot"));
    f.add(header(0,.263,.511,m.contrast,.012));
  }
  g.add(h,f);
}

const swatch=256, gap=8;
const quiltPalettes:Record<MemberFinish,readonly [string,string,string,string]>={
  chii:["#efd0d9","#cf9aaf","#f9e8eb","#b9b89f"],
  gemini:["#cadfe9","#98b6ca","#e7eff4","#dbe8ed"],
  gpt:["#d7cbb6","#b4a79a","#eddfcb","#c1b3a1"],
  grok:["#bc929f","#926c81","#d6afb9","#a07c8d"],
};
export function makeBedAtlas(){
  const c=typeof document==="undefined"?undefined:document.createElement("canvas");
  if(c){
    c.width=c.height=swatch*2;
    const g=c.getContext("2d")!;
    for(const kind of Object.keys(index) as MemberFinish[]){
      const i=index[kind], [bg,dark,light,accent]=quiltPalettes[kind];
      g.save();g.translate((i%2)*swatch,Math.floor(i/2)*swatch);
      g.fillStyle=bg;g.fillRect(0,0,swatch,swatch);
      for(let y=11;y<247;y+=4){
        g.fillStyle=y%3?"rgba(255,245,240,.16)":"rgba(96,72,79,.10)";g.fillRect(9,y,238,1.25);
      }
      // Double sewn edge and small embroidered corner flourishes use the existing atlas.
      g.strokeStyle=light;g.lineWidth=1.4;g.strokeRect(12,12,232,232);
      g.strokeStyle=dark;g.lineWidth=1.1;g.strokeRect(17,17,222,222);
      for(const x of [24,232])for(const y of [25,231]){
        g.beginPath();g.moveTo(x-4,y);g.quadraticCurveTo(x,y-7,x+4,y);
        g.quadraticCurveTo(x,y+7,x-4,y);g.stroke();
      }
      g.strokeStyle=dark;g.lineWidth=2;
      if(kind==="chii"){
        // Rossignol quilt: repeating miniature roses and a deep scalloped end band.
        for(let y=47;y<187;y+=39)for(let x=36;x<225;x+=38){
          const xx=x+((y%2)*8); g.fillStyle=accent;
          g.beginPath();g.moveTo(xx,y+2);g.lineTo(xx+9,y+6);g.lineTo(xx+6,y);g.fill();
          g.fillStyle=dark;g.beginPath();g.arc(xx,y,4.5,0,Math.PI*2);g.fill();
          g.fillStyle=light;g.beginPath();g.arc(xx-1.3,y-1.3,2.4,0,Math.PI*2);g.fill();
        }
        g.fillStyle=dark;g.beginPath();g.moveTo(10,230);g.lineTo(10,205);
        for(let x=10;x<=220;x+=26)g.bezierCurveTo(x+6,192,x+20,192,x+26,205);
        g.lineTo(246,230);g.closePath();g.fill();
      }else if(kind==="gemini"){
        // Fine satin seams and a soft blue tonal hem, without an oversized check print.
        g.strokeRect(15,17,226,221);
        g.strokeStyle=light;g.strokeRect(21,23,214,209);
        for(let y=36;y<216;y+=27){
          g.strokeStyle=accent;g.beginPath();g.moveTo(25,y);
          g.bezierCurveTo(81,y-5,170,y+4,231,y);g.stroke();
        }
        for(let x=31;x<230;x+=19){
          g.fillStyle=light;g.beginPath();g.arc(x,222,2.1,0,Math.PI*2);g.fill();
        }
      }else if(kind==="gpt"){
        // A quiet fine herringbone-sewn hem, plain warm linen center.
        g.strokeRect(24,22,208,214);g.strokeStyle=light;g.strokeRect(29,27,198,204);
        for(let x=29;x<228;x+=7){
          g.strokeStyle=accent;g.beginPath();g.moveTo(x,205);g.lineTo(x+3,208);g.lineTo(x+6,205);g.stroke();
          g.beginPath();g.moveTo(x,212);g.lineTo(x+3,215);g.lineTo(x+6,212);g.stroke();
        }
      }else{
        // Plum diamond brocade and low scalloped coverlet stripe.
        for(let y=36;y<215;y+=37)for(let x=30;x<230;x+=35){
          g.beginPath();g.moveTo(x,y-13);g.lineTo(x+10,y);g.lineTo(x,y+13);g.lineTo(x-10,y);g.closePath();g.stroke();
          g.fillStyle=light;g.fillRect(x-1.5,y-1.5,3,3);
        }
        g.fillStyle=dark;g.beginPath();g.moveTo(12,234);g.lineTo(12,211);
        for(let x=12;x<=219;x+=23)g.bezierCurveTo(x+6,222,x+17,222,x+23,211);
        g.lineTo(244,234);g.closePath();g.fill();
      }
      g.restore();
    }
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;return map;
}
export function quiltUV(geometry:T.BufferGeometry,kind:MemberFinish,width:number,length:number){
  const p=geometry.getAttribute("position"), uv=geometry.getAttribute("uv");
  const i=index[kind], x=(i%2)*swatch+gap, y=(1-Math.floor(i/2))*swatch+gap, span=swatch-2*gap;
  for(let j=0;j<p.count;j++){
    uv.setXY(j,(x+(.5+p.getX(j)/width)*span)/(2*swatch),(y+(.5+p.getY(j)/length)*span)/(2*swatch));
  }
}

/** Lightweight carved head and low carved foot for the restored attic set.
 * Cupboard clearance, headboard limit and existing mattress envelopes remain unchanged.
 */
export function addAtticPrincessEnds(g:T.Group,hi:number,ivory:T.Material,pad:T.Material,trim:T.Material){
  const sill=frameShape(.171,s=>{
    s.lineTo(.296,hi-.142);
    s.bezierCurveTo(.211,hi-.152,.149,hi-.037,.097,hi-.048);
    s.bezierCurveTo(.064,hi-.050,.032,hi-.004,0,hi-.004);
    s.bezierCurveTo(-.032,hi-.004,-.064,hi-.050,-.097,hi-.048);
    s.bezierCurveTo(-.149,hi-.037,-.211,hi-.152,-.296,hi-.142);
  });
  const panel=frameShape(.272,s=>{
    s.lineTo(.296,hi-.181);
    s.bezierCurveTo(.194,hi-.169,.144,hi-.088,0,hi-.065);
    s.bezierCurveTo(-.144,hi-.088,-.194,hi-.169,-.296,hi-.181);
  });
  const cushion=plate(panel,-.466,.024,pad,"attic_princess_padded_inset");
  cushion.scale.x=.843;
  g.add(plate(sill,-.515,.051,ivory,"attic_princess_carved_head"),cushion);
  g.add(line([[-.261,hi-.153],[-.166,hi-.111],[-.084,hi-.068],[0,hi-.030],
    [.084,hi-.068],[.166,hi-.111],[.261,hi-.153]],-.457,ivory,.008,"attic_princess_raised_bead"));
  g.add(header(0,hi-.030,-.445,trim,.010));
  const low=frameShape(.174,s=>{
    s.lineTo(.296,.239);s.bezierCurveTo(.162,.244,.133,.300,0,.281);
    s.bezierCurveTo(-.133,.300,-.162,.244,-.296,.239);
  });
  g.add(plate(low,.480,.045,ivory,"attic_princess_carved_foot"));
  g.add(line([[-.247,.234],[-.135,.251],[0,.260],[.135,.251],[.247,.234]],.525,ivory,.004,"attic_princess_low_moulding"));
}
