#!/usr/bin/env bun
import {spawnSync} from "node:child_process";
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {parseArgs} from "node:util";

const {values:{output,angle,zone,phase}}=parseArgs({options:{
  output:{type:"string"}, angle:{type:"string"}, zone:{type:"string",default:""}, phase:{type:"string",default:"day"},
}});
if (!output || !["overhead","eyeLevel"].includes(angle) || !/^[a-z0-9_]*$/.test(zone)
  || !["day","night"].includes(phase)) throw Error("Usage: bun scripts/render-spatial-review.mjs --output FILE --angle overhead|eyeLevel [--zone id] [--phase day|night]");
const dir=mkdtempSync(join(tmpdir(),"aihouse-review-"));
try {
  const entry=fileURLToPath(new URL("./scene-review/preview.ts",import.meta.url));
  const out=join(dir,"preview.js");
  const bundle=spawnSync(process.execPath,["build",entry,"--target=browser","--outfile",out],{stdio:"inherit",timeout:60_000});
  if (bundle.status!==0) throw Error("Could not assemble review renderer");
  const html=join(dir,"preview.html");
  writeFileSync(html,"<!doctype html><meta charset=utf-8><body><script src=preview.js></script>");
  const url=pathToFileURL(html);url.hash=new URLSearchParams({angle,zone,phase}).toString();
  // Use Chromium's private debugging pipe, not an exposed port.
  const resolveRenderer=createRequire(new URL("../status-bridge/package.json",import.meta.url));
  const modulePath=process.env.AIHOUSE_PUPPETEER_MODULE??resolveRenderer.resolve("puppeteer-core");
  const {default:puppeteer}=await import(pathToFileURL(modulePath).href);
  const args=["--in-process-gpu","--use-gl=angle","--use-angle=swiftshader",
    "--enable-unsafe-swiftshader","--disable-dev-shm-usage","--disable-background-networking"];
  if(process.env.AIHOUSE_CHROMIUM_NO_SANDBOX==="1")args.push("--no-sandbox","--no-zygote");
  const chrome=process.env.AIHOUSE_CHROMIUM??(process.platform==="darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/chromium");
  const browser=await puppeteer.launch({executablePath:chrome,
    headless:"shell",pipe:true,args,timeout:20_000,userDataDir:join(dir,"profile")});
  let png;
  try{
    const page=(await browser.pages())[0]??await browser.newPage();
    // All review assets are bundled locally. No network content.
    await page.setRequestInterception(true);
    page.on("request",req=>void (/^(?:file:|data:)/.test(req.url())?req.continue():req.abort()).catch(()=>{}));
    await page.goto(url.href,{waitUntil:"load",timeout:35_000});
    await page.waitForFunction(()=>/^AIHOUSE_(?:PNG|ERROR):/.test(document.body.textContent??""),{timeout:35_000});
    const output=await page.evaluate(()=>document.body.textContent??"");
    if(!output.startsWith("AIHOUSE_PNG:"))throw Error(output.replace(/^AIHOUSE_ERROR:/,"").slice(0,400));
    png=output.slice("AIHOUSE_PNG:".length);
  }finally{
    await browser.close();
  }
  const bytes=Buffer.from(png,"base64");
  if(bytes.length<5000||bytes.readUInt32BE(16)!==1024||bytes.readUInt32BE(20)!==768)throw Error("Invalid evidence image");
  writeFileSync(output,bytes,{mode:0o600});
} finally {rmSync(dir,{recursive:true,force:true});}
