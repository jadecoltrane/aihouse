import type { Actor,createProjectService } from "./projects.mjs";
export function authenticateProjectActor(actor:string,token:string):Actor;
export function projectAgentCall(service:ReturnType<typeof createProjectService>,actor:Actor,args:{operation:string;id?:string;payload?:Record<string,unknown>}):Promise<unknown>;
