// Fixed exemption, independent of local ignore-patterns.json.
const ROOM_NAMES = /^(?:mcp__room(?:-mcp|_mcp)?__)?room_(?:context|read|post|pass)$/;
export function isRoomTool(name) { return typeof name === "string" && ROOM_NAMES.test(name); }
export function isRoomCommand(command) {
  // Dedicated MCP entrypoint only; do not exempt arbitrary commands
  // containing room words in arguments or shell chains.
  return /^\s*(?:\S*\/)?node\s+[^\s;&|]*\/room-mcp\.mjs\s*$/.test(String(command)) ||
    /^\s*(?:\S*\/)?node\s+room-mcp\.mjs\s*$/.test(String(command)) ||
    /^\s*room_(?:context|read|post|pass)\s*$/.test(String(command));
}
