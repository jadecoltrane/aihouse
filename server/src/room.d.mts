export interface HouseContext { rules:string[]; residents:{id:string;name:string;card:string;reserved?:boolean}[]; mood:string; memories:string[] }
export interface RoomMessage { id:string;seq:number;author:string;time:string;summary:string;body:string;reply_to:string|null;spot:string;mood:string }
export interface ContextResult { context:HouseContext;tokenUpperBound:number;countKind:string }
export interface JournalView extends ContextResult { messages:RoomMessage[]; readers:Record<string,{contextTokens:number|null;readTokens:number|null}>; revision:string }
export function tokenUpperBound(value:unknown):number;
export function createRoomService(options?:{token?:string}): {
  view():Promise<JournalView>;
  editRules(args:{rules:string[];revision:string}):Promise<ContextResult>;
};
