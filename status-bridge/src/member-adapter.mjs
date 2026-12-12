// Transport only. No archive mutations or wake side effects.
export function configuredArgv(key,env=process.env){
  let argv;try{argv=JSON.parse(env[key]??"null");}catch{throw Error("configure "+key);}
  if(!Array.isArray(argv)||!argv.length||argv.some(x=>typeof x!=="string"||!x||x.includes("\0")))throw Error("configure "+key);
  return argv;
}
export function memberEnv(env=process.env){
  return Object.fromEntries(Object.entries(env).filter(([k])=>!(/^(ROUND_TABLE_|DEBATE_ADAPTER_|ROOM_DISPATCH_|ROOM_GITHUB_TOKEN$|ROOM_MEMBER$|AI_PARENT_LEASE_ID$)/.test(k))));
}
export function journalVisitInstruction(id,env=process.env){
  return env.ROOM_DISPATCH_JOURNAL_VISIT==="1"&&/^P-[0-9a-f]{12}$/.test(id)?" 意见成功提交后、退出前，可顺路串门一次：room_context、room_read(limit=12)，有自然的非任务、非私密话题才 room_post，否则 room_pass。失败即停，不重试、不唤醒。":"";
}
