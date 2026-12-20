import assert from "node:assert/strict";
import { Scene } from "three";
import { attachVillaResidents } from "../client/src/villaResidents.ts";

// Run standalone. Hold one response across frames, then simulate a missing asset.
globalThis.location = new URL("https://villa.test/");
const requests = [];
globalThis.fetch = (url, { signal }) => new Promise(resolve => {
  requests.push({ path: url.pathname, signal, resolve });
});
const scene = new Scene();
const residents = attachVillaResidents(scene, {
  chii: "/chii", gemini: "/gemini", gpt: "/gpt", grok: "/grok",
});
residents.update("daily");
residents.update("daily", true);
residents.update("coast");
// 远景层（show/coast，方案 A）不加载任何住户模型，
// 点房子进中景（f2/daily）才开始逐个加载。
residents.update("show");
residents.update("show");
assert.equal(requests.length, 0);
residents.update("f2");
residents.update("daily");
assert.deepEqual(requests.map(r => r.path), ["/gpt"]);
requests[0].resolve(new Response(null, { status: 404 }));
await new Promise(resolve => setTimeout(resolve, 0));
residents.update("focus", false, "gemini");
residents.update("focus", false, "gemini");
assert.deepEqual(requests.map(r => r.path), ["/gpt", "/gemini"]);
residents.dispose();
assert(requests[1].signal.aborted);
requests[1].resolve(new Response(null, { status: 499 }));
residents.update("daily");
assert.equal(requests.length, 2);
assert.equal(scene.children.length, 0);
console.log("Resident loading: first paint, camera, floors, concurrency, failure and cancellation OK.");
