export interface HouseContext { rules:string[]; residents:{id:string;name:string;card:string;reserved?:boolean}[]; mood:string; memories:string[] }
export interface RoomMessage { id:string;seq:number;author:string;time:string;summary:string;body:string;reply_to:string|null;spot:string;mood:string }
export interface ContextResult { context:HouseContext;tokenUpperBound:number;countKind:string }
export interface JournalView extends ContextResult { messages:RoomMessage[]; readers:Record<string,{contextTokens:number|null;readTokens:number|null}>; revision:string }
export const HOUSE_DAILY_LIMIT: number;
export const RESIDENT_COOLDOWN_MS: number;
export function tokenUpperBound(value:unknown):number;
export function createRoomService(options?:{token?:string;fetcher?:typeof fetch;now?:()=>number}): {
  view():Promise<JournalView>;
  editRules(args:{rules:string[];revision:string}):Promise<ContextResult>;
  room_context(args?:{author?:string}):Promise<ContextResult>;
  room_read(args:{author:string;limit?:number}):Promise<unknown>;
  room_post(args:{author:string;summary?:string;body:string;spot?:string;mood?:string;reply_to?:string|null;channel?:string}):Promise<unknown>;
  room_pass(args:{author:string}):Promise<{passed:boolean}>;
};
