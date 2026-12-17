import {useEffect,useState} from "react";

export type WeatherMode="live"|"clear"|"cloudy"|"rain"|"snow";
export type WeatherMix={cloud:number;rain:number;snow:number;wind:number;mist:number};
export type WeatherReading={mix:WeatherMix;label:string;temperature:number;at:number};
export const CLEAR_WEATHER:WeatherMix={cloud:0,rain:0,snow:0,wind:.12,mist:0};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const numeric=(v:unknown,fallback=0)=>typeof v==="number"&&Number.isFinite(v)?v:fallback;
export function decodeWeather(c:Record<string,unknown>):WeatherReading{
  const code=numeric(c.weather_code,-1);
  if(code<0)throw Error("Weather code missing");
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
const KEY="aihouse-shanghai-weather-v1",INTERVAL=15*60*1000,MAX_AGE=2*60*60*1000;
const ENDPOINT="https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737&current=temperature_2m,weather_code,cloud_cover,rain,showers,snowfall,wind_speed_10m&timezone=Asia%2FShanghai";
/**
 * 默认使用上海实时天气；接口失败时只沿用两小时内的有效缓存。
 * 实况和缓存都不可用时，天气效果保持中性，场景昼夜继续由
 * houseConfig.dayPhaseFor 按清晨、正午、傍晚、夜晚切换；不伪造实况天气。
 */
function cached():WeatherReading|null{
  try{
    const v=JSON.parse(localStorage.getItem(KEY)??"null") as WeatherReading|null;
    if(v&&Number.isFinite(v.at)&&Date.now()-v.at<MAX_AGE&&typeof v.label==="string"&&v.mix&&
      Object.keys(CLEAR_WEATHER).every(k=>Number.isFinite(v.mix[k as keyof WeatherMix])))return v;
  }catch{/* restricted storage */}
  return null;
}
export function useShanghaiWeather(){
  const [reading,setReading]=useState<WeatherReading|null>(cached);
  const [status,setStatus]=useState<"loading"|"live"|"offline">("loading");
  useEffect(()=>{
    let stopped=false,lastAttempt=0,active:AbortController|null=null;
    async function refresh(){
      if(stopped||document.hidden||active||Date.now()-lastAttempt<INTERVAL)return;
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
        setReading(next);setStatus("live");
        try{localStorage.setItem(KEY,JSON.stringify(next));}catch{/* optional cache */}
      }catch{
        if(!stopped){setStatus("offline");setReading(old=>old&&Date.now()-old.at<MAX_AGE?old:null);}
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
