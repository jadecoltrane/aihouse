import * as THREE from "three";

/**
 * 一楼穿衣镜真反射（Jade 2026-12-21）：平面反射，照出人和房间。
 * 只这一面镜子。手机性能克制三件套：
 * - 反射贴图低分辨率（手机 192×512 / 桌面 320×640），镜面小、软一点无妨；
 * - 限帧更新（手机 ≥80ms / 桌面 ≥40ms 一次），不跟主渲染同频；
 * - 只在调用方判定 active（中/近景）且镜面朝向镜头时才渲染，
 *   远景、背对镜头、被楼层隐藏时一帧都不花，镜面留上次画面或浅蓝底色。
 * 虚拟相机远裁剪 25m，反射里只装房子与近处庭院，海景不进反射。
 */
export function createMirrorReflection(glass: THREE.Mesh, mobile: boolean) {
  const target = new THREE.WebGLRenderTarget(mobile ? 192 : 320, mobile ? 512 : 640, {
    depthBuffer: true,
  });
  const uniforms = {
    tReflect: { value: target.texture },
    textureMatrix: { value: new THREE.Matrix4() },
    // 还没渲染过反射时（远景第一眼）的浅蓝底色，与旧镜面同色。
    tint: { value: new THREE.Color(0xc2e3f1) },
    mixReflect: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUv4;
      void main() {
        vUv4 = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tReflect;
      uniform vec3 tint;
      uniform float mixReflect;
      varying vec4 vUv4;
      void main() {
        vec3 refl = texture2DProj(tReflect, vUv4).rgb;
        // 镜面略压暗、偏一点冷蓝，和真镜子一样不抢房间本身。
        refl *= vec3(0.90, 0.96, 1.0);
        gl_FragColor = vec4(mix(tint, refl, mixReflect), 1.0);
      }`,
  });
  const previous = glass.material;
  glass.material = material;
  glass.castShadow = false;
  glass.receiveShadow = false;

  const virtualCamera = new THREE.PerspectiveCamera();
  const mirrorPlane = new THREE.Plane();
  const normal = new THREE.Vector3();
  const mirrorWorldPos = new THREE.Vector3();
  const cameraWorldPos = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPos = new THREE.Vector3();
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const q = new THREE.Vector4();
  const textureMatrix = uniforms.textureMatrix.value;
  const minInterval = mobile ? 80 : 40;
  let lastUpdate = -Infinity;

  /** 在主渲染前调用；active=false（远景等）直接跳过。 */
  function update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    now: number,
    active: boolean,
  ) {
    if (!active || now - lastUpdate < minInterval) return;
    // 镜面所在楼层被隐藏（单看二/三楼等）时不渲染。
    for (let o: THREE.Object3D | null = glass; o; o = o.parent) {
      if (!o.visible) return;
    }
    glass.updateWorldMatrix(true, false);
    mirrorWorldPos.setFromMatrixPosition(glass.matrixWorld);
    cameraWorldPos.setFromMatrixPosition(camera.matrixWorld);
    rotationMatrix.extractRotation(glass.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rotationMatrix).normalize();
    view.subVectors(mirrorWorldPos, cameraWorldPos);
    // 镜面背对镜头（或几乎侧对）时反射看不见，不花这一帧。
    if (view.dot(normal) > -0.02 * view.length()) return;

    // 虚拟相机：真实相机关于镜面平面的镜像（标准平面反射）。
    mirrorPlane.setFromNormalAndCoplanarPoint(normal, mirrorWorldPos);
    const reflectPoint = (p: THREE.Vector3) =>
      p.addScaledVector(normal, -2 * mirrorPlane.distanceToPoint(p));
    virtualCamera.position.copy(cameraWorldPos);
    reflectPoint(virtualCamera.position);
    // lookAt 方向同样镜像：先算真实视线落点再反射。
    camera.getWorldDirection(view);
    lookAtPos.copy(cameraWorldPos).add(view);
    reflectPoint(lookAtPos);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix);
    virtualCamera.up.reflect(normal);
    virtualCamera.lookAt(lookAtPos);
    virtualCamera.far = 25;
    virtualCamera.near = camera.near;
    virtualCamera.fov = camera.fov;
    virtualCamera.aspect = camera.aspect;
    virtualCamera.updateProjectionMatrix();
    virtualCamera.updateMatrixWorld();

    textureMatrix.set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1,
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);
    textureMatrix.multiply(glass.matrixWorld);

    // 斜近裁剪面贴住镜面，镜子背后的东西不漏进反射。
    mirrorPlane.normal.copy(normal);
    mirrorPlane.constant = -mirrorWorldPos.dot(normal);
    clipPlane.set(
      mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z,
      mirrorPlane.constant,
    );
    clipPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    const projection = virtualCamera.projectionMatrix;
    q.x = (Math.sign(clipPlane.x) + projection.elements[8]!) / projection.elements[0]!;
    q.y = (Math.sign(clipPlane.y) + projection.elements[9]!) / projection.elements[5]!;
    q.z = -1;
    q.w = (1 + projection.elements[10]!) / projection.elements[14]!;
    clipPlane.multiplyScalar(2 / clipPlane.dot(q));
    projection.elements[2] = clipPlane.x;
    projection.elements[6] = clipPlane.y;
    projection.elements[10] = clipPlane.z + 1;
    projection.elements[14] = clipPlane.w;

    lastUpdate = now;
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    glass.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    glass.visible = true;
    uniforms.mixReflect.value = 1;
  }

  function dispose() {
    glass.material = previous;
    material.dispose();
    target.dispose();
  }
  return { update, dispose };
}
