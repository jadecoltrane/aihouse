import { createProjectService } from "../../server/src/projects.mjs";
import { createPublicProjectStore } from "../../server/src/project-git.mjs";
import { authenticateProjectActor,projectAgentCall } from "../../server/src/project-auth.mjs";
import { privateRoute,relayPrivate } from "./private-relay.mjs";
const publicStore=createPublicProjectStore();
const service=createProjectService(publicStore);
export const drainWebProjectRequests=()=>publicStore.drainWebChat();
export async function projectBridgeCall(operation,args,token){
  const actor=authenticateProjectActor(args.author,token);
  if(privateRoute("project",operation,args))return relayPrivate("project",operation,args,token);
  return projectAgentCall(service,actor,{...args,operation});
}
