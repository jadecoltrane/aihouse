import * as T from "three";
import type { PaintBatch } from "./malibu";

export const MALIBU_FLANK_HOMES=[
  {x:-9.65,z:2.54,angle:.116,w:1.98,d:1.32,hip:false,wall:0xb4d2bb,side:0xa8c7b2,roof:0x97aba6,door:0xd799a4,awning:0xe4b8b7},
  {x:12.67,z:-4.20,angle:-.14,w:2.10,d:1.38,hip:true,wall:0xf0dda7,side:0xe6cb95,roof:0xb5a08f,door:0x91afa4,awning:0xb1cbbb},
] as const;
type P=[number,number,number];
const cream=0xfff0d5, trim=0xf7e5cd;

export function addMalibuFlankHomes(earth:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number){
  function path(pts:ReadonlyArray<readonly [number,number]>,width:number){
    const point=(i:number,s:number):P=>{
      const [x,z]=pts[i]!,[a,b]=pts[Math.max(0,i-1)]!,[c,d]=pts[Math.min(pts.length-1,i+1)]!;
      const l=Math.hypot(c-a,d-b),w=width*s/l;
      const u=x+(d-b)*w,v=z-(c-a)*w;
      return [u,ground(u,v)+.018,v];
    };
    for(let i=0;i<pts.length-1;i++)earth.quad(point(i,1),point(i,-1),point(i+1,-1),point(i+1,1),
      [0xe8d4ae,0xe9d6b2,0xe7d1ac][i%3]!);
  }
  // West footpath stays beyond the original fence; the east cottage is a
  // small side branch of the existing pool/rear-cottage route.
  path([[-9.54,3.39],[-9.30,4.38],[-8.72,5.51],[-8.36,6.67],[-8.08,7.60],[-7.37,8.66],[-6.38,9.76],[-5.57,10.26],[-4.88,10.61]],.20);
  path([[12.58,-3.29],[12.22,-2.96],[11.74,-2.53],[11.17,-2.41]],.21);

  for(const c of MALIBU_FLANK_HOMES){
    const co=Math.cos(c.angle),sn=Math.sin(c.angle),l=-c.w/2,r=c.w/2,n=-c.d/2,f=c.d/2;
    const base=Math.max(ground(c.x,c.z),ground(c.x+l,c.z+n),ground(c.x+r,c.z+f));
    const p=(u:number,v:number,w:number):P=>[c.x+u*co+w*sn,base+v,c.z-u*sn+w*co];
    const bk=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>
      earth.box(...p(x,y,z),w,h,d,color,c.angle);
    const q=(a:P,b:P,d:P,e:P,paint:number)=>earth.quad(p(...a),p(...b),p(...d),p(...e),paint);
    const tr=(a:P,b:P,d:P,paint:number)=>earth.tri(p(...a),p(...b),p(...d),paint);
    const e=1.32,H=c.hip?1.70:1.77,F=f+.36;
    // Solid footings meet the level sand/grass rather than hovering above terrain.
    bk(0,-.018,0,c.w+.024,.146,c.d+.015,0xdcc7a3);
    bk(0,e*.50,0,c.w,e,c.d,c.wall);
    q([l-.004,.057,n],[l-.004,.057,f],[l-.004,e,f],[l-.004,e,n],c.side);
    q([r+.004,.057,f],[r+.004,.057,n],[r+.004,e,n],[r+.004,e,f],c.side);
    bk(0,.068,f+.169,c.w-.19,.135,.394,0xe1c3a1);
    bk(-.025,.032,F+.072,.43,.066,.196,0xe8ceb0);
    for(const z of [f+.104,f+.240,f+.315])
      q([l+.13,.137,z],[l+.13,.137,z+.033],[r-.13,.137,z+.033],[r-.13,.137,z],0xe9cfaf);
    const L=l-.132,R=r+.132,Z=f+.126,N=n-.124,and=e+.015;
    if(c.hip){
      const peak=.53;
      q([L,and,Z],[R,and,Z],[peak,H,0],[-peak,H,0],c.roof);
      q([R,and,N],[L,and,N],[-peak,H,0],[peak,H,0],0xcab29d);
      tr([R,and,Z],[R,and,N],[peak,H,0],0xbba894);
      tr([L,and,N],[L,and,Z],[-peak,H,0],0xbba894);
      q([L,and-.037,Z+.002],[R,and-.037,Z+.002],[R,and,Z+.002],[L,and,Z+.002],trim);
    }else{
      tr([l,e,f+.003],[r,e,f+.003],[0,H-.032,f+.003],c.side);
      tr([r,e,n-.003],[l,e,n-.003],[0,H-.032,n-.003],c.side);
      q([L,and,Z],[0,H,Z],[0,H,N],[L,and,N],c.roof);
      q([0,H,Z],[R,and,Z],[R,and,N],[0,H,N],0xaabcb3);
      q([L,and-.040,Z+.002],[0,H-.04,Z+.002],[0,H,Z+.002],[L,and,Z+.002],cream);
      q([0,H-.04,Z+.002],[R,and-.04,Z+.002],[R,and,Z+.002],[0,H,Z+.002],cream);
      bk(0,e+.140,f+.015,.180,.113,.033,cream);
      bk(0,e+.140,f+.035,.113,.068,.011,0x96b8ae);
    }
    for(const x of [l+.18,r-.18])bk(x,.623,F-.026,.051,.980,.052,cream);
    const width=c.w-.14;
    // Soft striped porch awning, never tall enough to hide the main roof.
    for(let i=0;i<7;i++){
      const x=-width/2+i*width/7,X=x+width/7,k=i%2?cream:c.awning;
      q([x,1.249,f-.025],[x,1.118,F+.022],[X,1.118,F+.022],[X,1.249,f-.025],k);
      q([x,1.071,F+.023],[X,1.071,F+.023],[X,1.118,F+.023],[x,1.118,F+.023],k);
    }
    bk(-.025,.565,f+.016,.349,.859,.035,trim);
    bk(-.025,.560,f+.039,.273,.799,.021,c.door);
    bk(-.025,.800,f+.054,.151,.173,.014,0x9fb9b2);
    bk(.060,.553,f+.057,.021,.026,.019,0xb99a65);

    for(const side of [-1,1]){
      const x=side*c.w*.288,y=.785,w=.354,h=.394;
      bk(x,y,f+.013,w+.052,h+.049,.033,cream);
      bk(x,y,f+.034,w,h,.014,0x9db7ad);
      bk(x,y,f+.052,.017,h,.013,cream);
      // Two shallow painted shutters and a thin projecting sill.
      bk(x+side*.226,y,f+.023,.065,h+.030,.024,c.door);
      bk(x,y-h/2-.028,f+.042,w+.082,.043,.10,trim);
      const a=x-w/2+.005,b=x+w/2-.005,z=f+.0426,y0=y-h/2+.004,y1=y+h/2-.004;
      night.quad(p(a,y0,z),p(b,y0,z),p(b,y1,z),p(a,y1,z),0xe5ad70,0xebb982,0xf6ce93,0xebbc83);
    }
    const s=c.hip?1:-1, xx=s*(c.w/2+.012);
    const sideGlass=(batch:PaintBatch,x:number,y0:number,y1:number,z0:number,z1:number,k:number)=>{
      const a=p(x,y0,z0),b=p(x,y1,z0),d=p(x,y1,z1),e=p(x,y0,z1);
      if(s>0)batch.quad(a,b,d,e,k);else batch.quad(b,a,e,d,k);
    };
    sideGlass(earth,xx,.605,1.006,-.211,.228,cream);
    sideGlass(earth,xx+s*.010,.635,.977,-.174,.191,0x9db6ab);
    sideGlass(night,xx+s*.016,.645,.965,-.165,.181,0xeab87c);
    sideGlass(earth,xx+s*.022,.635,.977,-.004,.019,cream);

    // Tiny contrasting flower tub next to each porch, outside the step axis.
    const j=c.hip?-.70:.67;
    bk(j,.188,f+.243,.212,.103,.135,c.hip?0xdbb39a:0xcfa8a3);
    for(const [i,dx,dz] of [[0,-.061,.014],[1,.019,-.039],[2,.055,.040]] as const){
      earth.geo(new T.OctahedronGeometry(1).scale(.048,.033,.042)
        .translate(...p(j+dx,.264+(i%2)*.016,f+.243+dz)),i%2?0x9eb17e:0xe7b0ba);
    }
  }
}
