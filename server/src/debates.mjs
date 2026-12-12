// Free debate: host-side entry. The portable state machine lives in
// debates-core.mjs; this module only re-exports it so the local bridge and
// tests keep importing debates.mjs unchanged. The space's action code uses
// debates-core.mjs directly and reaches the public Git archive through
// privileged.ts (debate-git.mjs), never through here.
export * from "./debates-core.mjs";
