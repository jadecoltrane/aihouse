import type { PaintBatch } from "./malibu";
type P=[number,number,number];

// Broken clusters of low harbour inns. Eaves step along the real slopes;
// only a few rooms facing the water are occupied at night.
export function addBayHamlets(land:PaintBatch,night:PaintBatch,height:(x:number,z:number)=>number){
  const buildings=[
    [-40.4,-16.4,2.14,.83],[-41.8,-14.54,1.66,1.35],[-42.5,-12.92,1.12,.91],
    [-38.1,-28.5,2.22,.86],[-40.7,-29.42,1.2,1.27],
    [53.08,3,2.38,1.47],[53.76,5.65,1.74,.82],[53.8,7.32,1.14,1.12],
    [45.77,47.1,1.67,.83],[43.41,48.14,2.23,1.31],
  ] as const;
  for(const [i,[x,z,w,h]] of buildings.entries()){
    const y=height(x,z),a=Math.atan2(-x,-z),c=Math.cos(a),s=Math.sin(a);
    if(!Number.isFinite(y)||y<.08)continue;
    const p=(u:number,l:number,v:number):P=>[x+c*u+s*v,y+l,z-s*u+c*v];
    const roof=[0xdd9f98,0x95adc2,0xe2ada2][i%3]!;
    land.box(...p(0,(h-.53)/2,0),w,h+.53,.89,i%2?0xffefdf:0xffedea,a);
    const e=w/2+.09,top=h+.27+.1*(i%3);
    for(const side of [-1,1]){
      land.quad(p(-e*side,h,.53*side),p(e*side,h,.53*side),p(e*side,top,0),p(-e*side,top,0),roof);
      land.tri(p(e*side,h,.53*side),p(e*side,h,-.53*side),p(e*side,top,0),roof);
    }
    const ivory=0xffefd8;
    // Projecting cornice and occasional ridge stack break up the skyline.
    land.box(...p(0,h-.024,.455),w+.18,.055,.144,ivory,a);
    if(i%3!==2){
      land.box(...p(-w*.28,top-.064,0),.146,.493,.156,ivory,a);
      land.box(...p(-w*.28,top+.17,0),.19,.075,.204,roof,a);
    }
    const n=w>2?4:3;
    for(let j=0;j<n;j++)for(let k=0;k<(h>1.2?2:1);k++){
      const u=w*((j+.5)/n-.5),v=h-.39-k*.51;
      const entry=j===Math.floor(n/2)&&k===(h>1.2?1:0);
      if(entry){
        land.quad(p(u-.125,-.29,.452),p(u+.125,-.29,.452),p(u+.125,v+.17,.452),p(u-.125,v+.17,.452),0xac7f75);
        land.box(...p(u,v+.275,.546),.373,.059,.24,i%2?0xe8a178:0x7bb6b1,a);
      }else{
        land.box(...p(u,v-.014,.467),.26,.04,.075,ivory,a);
      }
      land.quad(p(u-.106,v,.45),p(u+.106,v,.45),p(u+.106,v+.246,.45),p(u-.106,v+.246,.45),0x708a95);
      land.quad(p(u-.015,v,.474),p(u+.015,v,.474),p(u+.015,v+.246,.474),p(u-.015,v+.246,.474),ivory);
      if((j+2*k+i)%3!==1)night.quad(p(u-.10,v,.459),p(u+.10,v,.459),p(u+.10,v+.246,.459),p(u-.10,v+.246,.459),j%2?0xffd787:0xffbc8b);
    }
  }
}
