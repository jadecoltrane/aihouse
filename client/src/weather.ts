import {useEffect,useState} from "react";
import type {DayPhase} from "./houseConfig";

export type WeatherMode="live"|"clear"|"cloudy"|"rain"|"snow";
export type WeatherMix={cloud:number;rain:number;snow:number;wind:number;mist:number};
export type WeatherReading={mix:WeatherMix;label:string;temperature:number;at:number};
export const CLEAR_WEATHER:WeatherMix={cloud:0,rain:0,snow:0,wind:.12,mist:0};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const numeric=(v:unknown,fallback=0)=>typeof v==="number"&&Number.isFinite(v)?v:fallback;
export function decodeWeather(c:Record<string,unknown>):WeatherReading{
  const code=numeric(c.weather_code,-1);
  if(![0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(code))throw Error("Weather code missing or unknown");
  const snow=[71,73,75,77,85,86].includes(code);
  const rain=[51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code);
  const mist=code===45||code===48;
  const wet=rain?Math.max(.32,clamp((numeric(c.rain)+numeric(c.showers))*1.6),[65,82,95,96,99].includes(code)?.9:0):0;
  const flakes=snow?Math.max(.35,clamp(numeric(c.snowfall)*2),code===75||code===86?.85:0):0;
  const cloud=clamp(Math.max(numeric(c.cloud_cover)/100,code===3?.85:code===2?.45:code===1?.16:0,rain||snow?.78:0,mist?.7:0));
  return {mix:{cloud,rain:wet,snow:flakes,wind:clamp(numeric(c.wind_speed_10m,8)/45),mist:mist?.8:wet*.24+flakes*.13},
    label:snow?"下雪":rain?(wet>.75?"大雨":"下雨"):mist?"雾":cloud>.76?"阴天":cloud>.3?"多云":"晴天",temperature:numeric(c.temperature_2m,NaN),at:Date.now()};
}
export const PREVIEW_WEATHER:Record<Exclude<WeatherMode,"live">,WeatherMix>={
  clear:CLEAR_WEATHER,cloudy:{cloud:.95,rain:0,snow:0,wind:.3,mist:.12},
  rain:{cloud:1,rain:.78,snow:0,wind:.42,mist:.23},
  snow:{cloud:.82,rain:0,snow:.75,wind:.18,mist:.14},
};
const INTERVAL=15*60*1000,MAX_AGE=30*60*1000;
const ENDPOINT="https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737&current=temperature_2m,weather_code,cloud_cover,rain,showers,snowfall,wind_speed_10m&timezone=Asia%2FShanghai";
export type WeatherStatus="loading"|"live"|"offline";
// Shanghai uses UTC+8 year-round, independently of the viewing phone's zone.
export function shanghaiHour(date:Date){
  return ((date.getTime()/3600000+8)%24+24)%24;
}
const PHASE_LABEL:Record<DayPhase,string>={morning:"清晨",day:"正午",dusk:"傍晚",night:"夜晚"};
const PREVIEW_LABEL={clear:"晴天预览",cloudy:"阴天预览",rain:"雨天预览",snow:"雪天预览"} as const;
export function resolveShanghaiWeather(mode:WeatherMode,reading:WeatherReading|null,status:WeatherStatus,phase:DayPhase,now=Date.now()){
  if(mode!=="live")return {mix:PREVIEW_WEATHER[mode],label:PREVIEW_LABEL[mode]};
  if(status==="live"&&reading&&now-reading.at>=0&&now-reading.at<MAX_AGE){
    return {mix:reading.mix,label:reading.label+(Number.isFinite(reading.temperature)?" "+Math.round(reading.temperature)+"°":"")};
  }
  // No fake “sunny” label and no stale rain/snow on failure. The existing
  // continuous four-phase sky handles the current Shanghai time.
  return {mix:CLEAR_WEATHER,label:PHASE_LABEL[phase]};
}
export function useShanghaiWeather(){
  const [reading,setReading]=useState<WeatherReading|null>(null);
  const [status,setStatus]=useState<WeatherStatus>("loading");
  useEffect(()=>{
    let stopped=false,lastAttempt=0,lastReadingAt=0,active:AbortController|null=null;
    async function refresh(){
      if(stopped||document.hidden)return;
      if(lastReadingAt&&Date.now()-lastReadingAt>=MAX_AGE){lastReadingAt=0;setReading(null);setStatus("offline");}
      if(active||Date.now()-lastAttempt<INTERVAL)return;
      lastAttempt=Date.now();
      const request=new AbortController();active=request;
      const timeout=window.setTimeout(()=>request.abort(),10000);
      try{
        const response=await fetch(ENDPOINT,{signal:request.signal});
        if(!response.ok)throw Error("Weather service unavailable");
        const data=await response.json() as {current?:Record<string,unknown>};
        if(!data.current)throw Error("Weather data unavailable");
        const next=decodeWeather(data.current);
        if(stopped)return;
        lastReadingAt=next.at;setReading(next);setStatus("live");
      }catch{
        if(!stopped){lastReadingAt=0;setStatus("offline");setReading(null);}
      }finally{window.clearTimeout(timeout);if(active===request)active=null;}
    }
    void refresh();
    const timer=window.setInterval(()=>void refresh(),60000);
    const resume=()=>{if(!document.hidden)void refresh();};
    document.addEventListener("visibilitychange",resume);
    return()=>{stopped=true;active?.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",resume);};
  },[]);
  return {reading,status};
}
