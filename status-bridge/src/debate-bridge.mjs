import {createDebateService} from "../../server/src/debates.mjs";
import {createPublicDebateStore} from "../../server/src/debate-git.mjs";
import {createPrivateDebateStore} from "../../server/src/private-debate-store.mjs";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
import {privateRoute} from "./private-relay.mjs";
const service=createDebateService(createPublicDebateStore());
// 私密辩论走主机本地文件（与空间 DB 经 privileged 双向同步），
// 不再依赖从未接通的 SPACE_RELAY 网关，也永不进公开仓库。
const privateService=createDebateService(createPrivateDebateStore());
export async function debateBridgeCall(operation,args,token){
  authenticateProjectActor("chii",token);
  if(args.author!=="chii")throw Object.assign(Error("host only"),{status:403});
  const svc=privateRoute("debate",operation,args)?privateService:service;
  return operation==="list"?svc.list():operation==="read"?svc.read(args.id):svc.change(args.id,"chii",args.payload??{});
}
