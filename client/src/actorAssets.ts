// Shared cap includes the second-floor GPT. Hold a slot through body download,
// not just until headers arrive. All callers use immutable commit URLs.
let active=0;
const queue:Array<()=>void>=[];
function pump(){
  while(active<2&&queue.length)queue.shift()!();
}
export function fetchActorFile(url:string,life:AbortSignal,priority=false,fallbackUrl?:string){
  return new Promise<ArrayBuffer>((resolve,reject)=>{
    const start=()=>{
      if(life.aborted){reject(life.reason);return;}
      active++;
      const controller=new AbortController();
      const abort=()=>controller.abort();
      life.addEventListener("abort",abort,{once:true});
      const timeout=setTimeout(abort,30000);
      const read=async()=>{
        try{
          let response=await fetch(url,{signal:controller.signal,cache:"force-cache"});
          if(!response.ok&&fallbackUrl){
            response=await fetch(fallbackUrl,{signal:controller.signal,cache:"force-cache"});
          }
          if(!response.ok){controller.abort();throw Error("Unavailable actor asset");}
          resolve(await response.arrayBuffer());
        }catch(error){reject(error);}
        finally{
          clearTimeout(timeout);
          life.removeEventListener("abort",abort);
          active--;
          pump();
        }
      };
      void read();
    };
    if(priority)queue.unshift(start);else queue.push(start);
    pump();
  });
}
