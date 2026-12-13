import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { actorLight } from "./actorLight";
import { fetchActorFile } from "./actorAssets";
import { disposeModel } from "./sharedGptFigure";
import { OPENING_ACTOR_PLACEMENTS } from "./openingActorPlacement";
import type { DayPhase, FloorView } from "./houseConfig";
import { openingActorFallback, bindOpeningActorReveal } from "./openingActorFallback";
import { advanceActorReveal } from "./openingActorReadiness";
import { prepareResidentMotion } from "./residentWalk";
import { attachResidentExpression, type ResidentExpressionRig } from "./residentExpressions";
import { ResidentBubbleLayer } from "./residentBubbles";
import { ResidentLifeDirector, type ResidentFloor, type ResidentId } from "./residentLife";

const LOCAL_BASE = "/assets/models/";
const BASE = "https://raw.githubusercontent.com/jadecoltrane/aihouse/71ee1af5d7f37015b757e26a78bfa9afd20ac52a/assets/models/";
type Placement = { id: ResidentId; floor: ResidentFloor; x: number; y: number; z: number; yaw: number; clips: readonly string[]; seated?: boolean };
type Actor = {
  id: ResidentId;
  anchor: T.Group;
  proxy: T.Group;
  point: T.Sphere;
  reveal: { value: number };
  revealed: boolean;
  mixer?: T.AnimationMixer;
  model?: T.Group;
  expression?: ResidentExpressionRig;
};
type PhaseOptions = {
  reduced: boolean;
  moving: boolean;
  phase: DayPhase;
  view: FloorView;
  pure?: boolean;
  gptWorking?: boolean;
  working?: Partial<Record<ResidentId, boolean>>;
};

function mapMemberToResident(memberId: string): ResidentId | null {
  if (memberId === "chii" || memberId === "gemini" || memberId === "grok" || memberId === "gpt") {
    return memberId;
  }
  if (memberId === "gpt-chat" || memberId === "gpt-astra") return "gpt";
  return null;
}

export function mountOpeningCast(
  groups: Record<string, T.Group | undefined>,
  placements: readonly Placement[] = OPENING_ACTOR_PLACEMENTS,
  overlay?: HTMLElement | null,
) {
  const life = new AbortController(), actors: Actor[] = [], ids = new Set<ResidentId>();
  const light = actorLight();
  const loader = new GLTFLoader();
  const bubbles = new ResidentBubbleLayer(overlay);
  const director = new ResidentLifeDirector(groups, bubbles);
  const matrix = new T.Matrix4(), frustum = new T.Frustum();
  const bubbleAnchors = new Map<ResidentId, { anchor: T.Group; visible: boolean }>();
  let firstFramePending = true, disposed = false, serial = Promise.resolve();

  const onDispatch = (event: Event) => {
    const detail = (event as CustomEvent<{ memberId?: string }>).detail;
    const residentId = detail?.memberId ? mapMemberToResident(detail.memberId) : null;
    if (residentId) director.notifyDispatch(residentId);
  };
  const onNotice=(event:Event)=>{
    const d=(event as CustomEvent<{memberId:string;text:string;open:()=>void}>).detail;
    const id=d&&mapMemberToResident(d.memberId);if(id)bubbles.showNotice(id,d.text,d.open);
  };
  if (typeof window !== "undefined") {
    window.addEventListener("villa:dispatch", onDispatch);
    window.addEventListener("villa:task-notice",onNotice);
  }

  for (const p of placements) {
    const floor = groups[({ f1: "furn_1f", f2: "furn_2f", f3: "furn_3f" } as const)[p.floor]];
    if (!floor || ids.has(p.id)) continue;
    ids.add(p.id);
    const anchor = new T.Group();
    anchor.name = "resident_" + p.id;
    anchor.position.set(p.x, p.y - floor.position.y, p.z);
    anchor.rotation.y = p.yaw;
    const initialSeated = p.seated ?? p.clips.some((c) => /^(typing|sit|rest|eat)/i.test(c));
    const proxy = openingActorFallback(p.id, initialSeated);
    const reveal = { value: 0 };
    bindOpeningActorReveal(proxy, reveal, true);
    light.bind(proxy);
    anchor.add(proxy);
    floor.add(anchor);
    const actor: Actor = {
      id: p.id,
      anchor,
      proxy,
      point: new T.Sphere(new T.Vector3(p.x, p.y + 0.46, p.z), 0.72),
      reveal,
      revealed: false,
    };
    actors.push(actor);
    bubbleAnchors.set(p.id, { anchor, visible: false });

    async function decode(bytes: ArrayBuffer) {
      if (disposed) return;
      let model: T.Group | undefined;
      try {
        const gltf = await loader.parseAsync(bytes, BASE);
        model = gltf.scene;
        if (disposed) return;
        const clips = prepareResidentMotion(p.id, gltf.animations, model);
        const initialClip = p.clips.map((name) => clips.find((c) => c.name.toLowerCase() === name.toLowerCase())).find(Boolean);
        if (!initialClip) return; // unknown pose stays a safe grounded placeholder, not an unchecked pose.
        model.name = "opening_model_" + p.id;
        model.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });
        const mixer = new T.AnimationMixer(model);
        const clipMap = new Map<string, T.AnimationClip>();
        for (const c of clips) clipMap.set(c.name, c);
        const expression = attachResidentExpression(p.id, model);
        bindOpeningActorReveal(model, reveal);
        light.bind(model);
        actor.mixer = mixer;
        actor.model = model;
        actor.expression = expression;
        anchor.add(model);
        model = undefined;
        director.register(
          { id: p.id, anchor, point: actor.point, reveal, mixer, clips: clipMap, expression },
          p.floor,
          initialSeated,
          initialClip.name,
        );
        if (firstFramePending) finishReveal(actor);
        else actor.model.visible = false; // the visible paint owns the first transition frame
      } catch {
        // No asset is a prerequisite for showing the villa or the other residents.
      } finally {
        if (model) disposeModel(model);
      }
    }

    // Fetches use the global two-slot cap. Decode at most one actor at a time
    // and never wait for the camera to orbit into a particular room.
    queueMicrotask(() => {
      if (disposed) return;
      void fetchActorFile(LOCAL_BASE + p.id + ".glb", life.signal, false, BASE + p.id + ".glb")
        .then((bytes) => {
          if (disposed) return;
          serial = serial.then(() => decode(bytes)).catch(() => {});
        })
        .catch(() => {});
    });
  }

  function finishReveal(actor: Actor) {
    actor.reveal.value = 1;
    actor.revealed = true;
    actor.model!.visible = true;
    if (actor.proxy.parent) {
      actor.proxy.removeFromParent();
      disposeModel(actor.proxy);
    }
  }

  return {
    get readyCount() {
      return actors.filter((a) => a.model).length;
    },
    get total() {
      return actors.length;
    },
    releaseFirstFrame() {
      firstFramePending = false;
    },
    tick(camera: T.PerspectiveCamera, dt: number, { reduced, moving, phase, view, pure, gptWorking, working }: PhaseOptions) {
      light.set(phase);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      director.setCameraPosition(camera.position.x, camera.position.z);

      const canSimulate = !reduced && !moving && !firstFramePending;
      if (canSimulate) {
        director.tickShared(dt);
      }

      for (const a of actors) {
        const visible = view !== "coast" && a.anchor.parent?.visible !== false && frustum.intersectsSphere(a.point);
        a.anchor.visible = visible;
        const bEntry = bubbleAnchors.get(a.id);
        if (bEntry) bEntry.visible = visible && a.revealed;
        if (!a.model) continue;
        if (!a.revealed) {
          a.reveal.value = advanceActorReveal(a.reveal.value, dt, reduced, visible);
          if (a.reveal.value === 1) finishReveal(a);
          else a.model.visible = a.reveal.value > 0;
          continue;
        }
        if (reduced) {
          director.freezeSafe(a.id);
          continue;
        }
        if (canSimulate) {
          const isWorking = working ? working[a.id] : a.id === "gpt" ? gptWorking : undefined;
          director.tickResident(a.id, dt, visible, isWorking);
        }
      }

      bubbles.tick(dt, camera, bubbleAnchors, Boolean(pure || view === "coast" || firstFramePending));
    },
    dispose() {
      disposed = true;
      life.abort();
      if (typeof window !== "undefined") {
        window.removeEventListener("villa:dispatch", onDispatch);
        window.removeEventListener("villa:task-notice",onNotice);
      }
      bubbles.dispose();
      for (const a of actors) {
        director.unregister(a.id);
        a.expression?.dispose();
        a.mixer?.stopAllAction();
        if (a.model) {
          a.mixer?.uncacheRoot(a.model);
          disposeModel(a.model);
        }
        if (a.proxy.parent) disposeModel(a.proxy);
        a.anchor.removeFromParent();
      }
      actors.length = 0;
    },
  };
}
