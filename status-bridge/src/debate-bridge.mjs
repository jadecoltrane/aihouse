import {createDebateService} from "../../server/src/debates.mjs";
import {createPublicDebateStore} from "../../server/src/debate-git.mjs";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
import {privateRoute,relayPrivate} from "./private-relay.mjs";
const service=createDebateService(createPublicDebateStore());
export async function debateBridgeCall(operation,args,token){
  authenticateProjectActor("chii",token);
  if(args.author!=="chii")throw Object.assign(Error("host only"),{status:403});
  if(privateRoute("debate",operation,args))return relayPrivate("debate",operation,args,token);
  return operation==="list"?service.list():operation==="read"?service.read(args.id):service.change(args.id,"chii",args.payload??{});
}
