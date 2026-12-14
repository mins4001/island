/* world.js — 섬(지형·바다·나무·바위), 지은 조각, 카툰 바깥 윤곽선.
   좌표: 섬 가운데가 원점, y 위. 1m 격자(칸 가운데 = 정수 + 0.5). 집 짓는 들판(r < FLAT)은 높이 0 으로 평평하다. */
import * as THREE from 'three';
import { ramp } from './hero.js?v=b2';

export const ISLAND_R = 21, FLAT = 13.5, WATER_Y = -0.42, WALK_R = 19.2;
const INK = '#15141c';

/* 씨앗 난수 — 나무·바위 자리가 매번 같게 */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const n2 = (x, z) => Math.sin(x * 0.37 + 1.3) * Math.cos(z * 0.29 - 0.7) + 0.5 * Math.sin(x * 0.11 - z * 0.17 + 2.1);

/* 땅 높이: 들판 0 → 둘레 언덕 살짝 → 모래 비탈 → 물속 */
export function heightAt(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  const edge = ISLAND_R + Math.sin(a * 3 + 0.4) * 1.1 + Math.sin(a * 7 - 1) * 0.45;   /* 섬 둘레를 울퉁불퉁하게 */
  const k = (r - FLAT) / (edge - FLAT);
  if (k <= 0) return 0;
  const hill = Math.max(0, n2(x, z)) * 0.35 * Math.sin(Math.min(1, k * 1.6) * Math.PI);
  return hill - Math.pow(Math.max(0, k - 0.35) / 0.65, 1.6) * 1.6;
}
export const edgeR = a => ISLAND_R + Math.sin(a * 3 + 0.4) * 1.1 + Math.sin(a * 7 - 1) * 0.45;

const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });

/* 지형: 원판 격자에 높이를 올리고, 높이·거리로 풀/모래/젖은 모래 색을 칠함(정점 색, 면마다 끊기게 flat) */
function makeGround() {
  const N = 96, S = 50, geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = new THREE.Color('#8edb62'), grass2 = new THREE.Color('#7fd058'), sand = new THREE.Color('#f6dc95'), wet = new THREE.Color('#d9b974');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z); p.setY(i, Math.max(y, -2.2));
    const r = Math.hypot(x, z), e = edgeR(Math.atan2(z, x));
    if (y < WATER_Y + 0.12) c.copy(wet); else if (r > e - 3.1) c.copy(sand); else c.copy(((Math.floor(x) + Math.floor(z)) & 1) ? grass : grass2).lerp(grass, 0.6);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo.toNonIndexed(), toon('#ffffff', { vertexColors: true }));
  m.geometry.computeVertexNormals();
  return m;
}

/* 바다: 단색 + 하얀 물결 선(움직이는 줄무늬) + 섬 둘레 거품 띠 */
function makeWater() {
  const U = { t: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float t; varying vec2 vP;
float edgeR(float a){ return ${ISLAND_R.toFixed(1)} + sin(a*3.+.4)*1.1 + sin(a*7.-1.)*.45; }
void main(){
  float r = length(vP), a = atan(vP.y, vP.x), d = r - edgeR(a) + 1.6;           /* d: 물가에서 바다 쪽 거리 */
  vec3 deep = vec3(.16,.58,.86), shal = vec3(.36,.84,.93);
  vec3 c = mix(shal, deep, smoothstep(.5, 7., d));
  /* 물가 거품: 밀려왔다 빠지는 흰 띠 두 줄 */
  float f1 = .55 + .35 * sin(t*1.3), f2 = 1.6 + .4 * sin(t*1.3 - 1.2);
  float foam = step(abs(d - f1), .16) + step(abs(d - f2), .07) * .85;
  /* 먼바다 물결 선: 짧은 흰 대시가 천천히 흐름 */
  vec2 q = vP * vec2(.22, .9) + vec2(t*.15, 0.);
  float wl = step(.94, sin(q.x*3.1 + sin(q.y*1.7)*1.4)) * step(.6, sin(q.y*2.3 + t*.4)) * smoothstep(2., 5., d);
  c = mix(c, vec3(1.), clamp(foam + wl*.8, 0., 1.));
  if (d < 0.) c = mix(c, vec3(.55,.9,.95), .35);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat); m.rotation.x = -Math.PI / 2; m.position.y = WATER_Y;
  m.userData.U = U; return m;
}

/* 나무: 줄기 + 둥근 잎 덩이 2개(낮은 다각형). 같은 모양을 한 번에 그림(InstancedMesh). 벤 나무는 그루터기만 */
const TREE_HP = 3;
function makeTrees(spots) {
  const n = spots.length;
  const trunkG = new THREE.CylinderGeometry(0.15, 0.22, 1.3, 7); trunkG.translate(0, 0.65, 0);
  const leafG = new THREE.IcosahedronGeometry(0.78, 1); leafG.scale(1, 1.12, 1); /* 둥글둥글한 잎 */
  const stumpG = new THREE.CylinderGeometry(0.2, 0.25, 0.32, 7); stumpG.translate(0, 0.16, 0);
  const fruitG = new THREE.IcosahedronGeometry(0.11, 0);
  const trunk = new THREE.InstancedMesh(trunkG, toon('#a8703f'), n), leafA = new THREE.InstancedMesh(leafG, toon('#239a4a', { flatShading: true }), n), leafB = new THREE.InstancedMesh(leafG, toon('#35b552', { flatShading: true }), n);
  const stump = new THREE.InstancedMesh(stumpG, toon('#a8703f'), n), fruit = new THREE.InstancedMesh(fruitG, toon('#ff5a4a', { flatShading: true }), n * 3);
  const g = new THREE.Group(); g.add(trunk, leafA, leafB, stump, fruit);
  const trees = spots.map((s, i) => ({ i, x: s.x, z: s.z, y: heightAt(s.x, s.z), s: 0.85 + rnd() * 0.4, rot: rnd() * 6.28, hp: TREE_HP, down: 0, grow: 1, shake: 0, fall: 0 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(), V = new THREE.Vector3();
  function upd(tr) {
    const s = tr.s * (tr.down ? 0 : 0.25 + 0.75 * tr.grow), sh = tr.shake > 0 ? Math.sin(tr.shake * 40) * tr.shake * 0.25 : 0;
    /* 쓰러지는 중이면 줄기째 기울어 사라짐 */
    const fall = tr.fall > 0 ? (1 - tr.fall) : 0, fs = tr.fall > 0 ? tr.s * (tr.fall < 0.25 ? tr.fall / 0.25 : 1) : s;
    E.set(sh * 0.4 + fall * 1.4, tr.rot, sh); Q.setFromEuler(E);
    const sc = tr.fall > 0 ? fs : s;
    M.compose(P.set(tr.x, tr.y, tr.z), Q, Sc.setScalar(sc)); trunk.setMatrixAt(tr.i, M);
    const top = V.set(0, 1.6, 0).applyQuaternion(Q).multiplyScalar(sc);
    M.compose(P.set(tr.x + top.x, tr.y + top.y, tr.z + top.z), Q, Sc.setScalar(sc * 1.0)); leafA.setMatrixAt(tr.i, M);
    const t2 = V.set(0.18, 2.22, 0.08).applyQuaternion(Q).multiplyScalar(sc);
    M.compose(P.set(tr.x + t2.x, tr.y + t2.y, tr.z + t2.z), Q, Sc.setScalar(sc * 0.72)); leafB.setMatrixAt(tr.i, M);
    M.compose(P.set(tr.x, tr.y, tr.z), Q, Sc.setScalar(tr.down || tr.grow < 1 || tr.fall > 0 ? tr.s : 0)); stump.setMatrixAt(tr.i, M);
    for (let k = 0; k < 3; k++) {
      const fa = tr.rot + k * 2.1, fp = V.set(Math.cos(fa) * 0.7, 1.45 + (k % 2) * 0.3, Math.sin(fa) * 0.7).applyQuaternion(Q).multiplyScalar(sc);
      M.compose(P.set(tr.x + fp.x, tr.y + fp.y, tr.z + fp.z), Q, Sc.setScalar(tr.fruit > k && !tr.down && tr.fall <= 0 ? sc : 0)); fruit.setMatrixAt(tr.i * 3 + k, M);
    }
    for (const m of [trunk, leafA, leafB, stump, fruit]) m.instanceMatrix.needsUpdate = true;
  }
  trees.forEach(tr => { tr.fruit = rnd() < 0.5 ? 1 + Math.floor(rnd() * 3) : 0; upd(tr); });
  for (const m of [trunk, leafA, leafB, stump, fruit]) m.computeBoundingSphere(), m.frustumCulled = false;
  return { group: g, trees, upd };
}

/* 바위: 낮은 다각형 덩이. 곡괭이로 3번 → 돌 */
function makeRocks(spots) {
  const g = new THREE.Group(), mat = toon('#a9adb8', { flatShading: true }), mat2 = toon('#8f94a2', { flatShading: true });
  const rocks = spots.map((s, i) => {
    const geo = new THREE.DodecahedronGeometry(0.55, 0), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), f = 1 + 0.22 * Math.sin(x * 7.1 + y * 3.3 + z * 5.7 + i * 1.9); /* 같은 꼭짓점은 같은 값(면이 안 벌어짐) */
      p.setXYZ(k, x * f * 1.15, Math.max(-0.2, y) * 0.75 * f, z * f); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, i % 2 ? mat : mat2); const y = heightAt(s.x, s.z);
    m.position.set(s.x, y + 0.12, s.z); m.rotation.y = rnd() * 6; m.scale.setScalar(0.9 + rnd() * 0.5);
    g.add(m);
    return { i, x: s.x, z: s.z, mesh: m, hp: 3, down: 0, grow: 1, shake: 0, base: m.scale.x };
  });
  return { group: g, rocks };
}

/* 짓는 조각 모양 — 칸(cx, cz) 가운데 기준. 벽은 칸 사이 선 위(가로 h / 세로 v) */
export const PIECES = {
  floor: { name: '나무 바닥', icon: '🟫' },
  stone: { name: '돌 바닥', icon: '⬜' },
  wall: { name: '나무 벽', icon: '🧱' },
  door: { name: '문', icon: '🚪' },
  bench: { name: '작업대', icon: '🛠️' },
};
const pieceMats = {
  floor: toon('#d39a5c'), floor2: toon('#c4884b'), stone: toon('#cfd3dc', { flatShading: true }),
  wall: toon('#e8b678'), wallTrim: toon('#b47a43'), door: toon('#a8693a'), knob: toon('#ffd23f'),
  bench: toon('#c98d52'), benchTop: toon('#e5b073'), metal: toon('#c9ced8'),
};
export function makePiece(kind, ghost) {
  const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  if (kind === 'floor') {
    for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.235, 0.1, 0.98), k % 2 ? pieceMats.floor : pieceMats.floor2, -0.375 + k * 0.25, 0.05, 0);
  } else if (kind === 'stone') {
    for (let k = 0; k < 4; k++) { const m = add(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 6), pieceMats.stone, (k % 2 ? 0.24 : -0.24), 0.04, (k < 2 ? 0.24 : -0.24)); m.rotation.y = k; }
  } else if (kind === 'wall' || kind === 'door') {
    /* 기본은 가로(x 방향) 벽, 두께 0.14 · 높이 2.2 */
    if (kind === 'wall') { add(new THREE.BoxGeometry(1, 2.2, 0.14), pieceMats.wall, 0, 1.1, 0); add(new THREE.BoxGeometry(1.02, 0.12, 0.18), pieceMats.wallTrim, 0, 2.2, 0); add(new THREE.BoxGeometry(1.02, 0.12, 0.18), pieceMats.wallTrim, 0, 0.06, 0); }
    else { add(new THREE.BoxGeometry(0.14, 2.2, 0.16), pieceMats.wallTrim, -0.43, 1.1, 0); add(new THREE.BoxGeometry(0.14, 2.2, 0.16), pieceMats.wallTrim, 0.43, 1.1, 0); add(new THREE.BoxGeometry(1.02, 0.3, 0.16), pieceMats.wall, 0, 2.05, 0);
      const d = add(new THREE.BoxGeometry(0.72, 1.86, 0.06), pieceMats.door, 0, 0.94, 0.0); add(new THREE.SphereGeometry(0.045, 8, 6), pieceMats.knob, 0.26, 0.95, 0.06); d.name = 'leaf'; }
  } else if (kind === 'bench') {
    add(new THREE.BoxGeometry(0.95, 0.1, 0.62), pieceMats.benchTop, 0, 0.82, 0);
    for (const [x, z] of [[-0.4, -0.24], [0.4, -0.24], [-0.4, 0.24], [0.4, 0.24]]) add(new THREE.BoxGeometry(0.09, 0.8, 0.09), pieceMats.bench, x, 0.4, z);
    add(new THREE.BoxGeometry(0.8, 0.06, 0.5), pieceMats.bench, 0, 0.3, 0);
    const saw = add(new THREE.BoxGeometry(0.34, 0.02, 0.1), pieceMats.metal, -0.15, 0.88, 0.05); saw.rotation.y = 0.4;
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), pieceMats.floor2, 0.25, 0.92, -0.05).rotation.z = Math.PI / 2;
  }
  if (ghost) g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.material.depthWrite = false; o.userData.ghost = 1; } });
  return g;
}

/* 카툰 바깥 윤곽선: 장면을 한 번 그린 뒤 깊이 그림에서 「둘레 칸 중 확 가까운 칸이 있으면」 먹색 → 가까운 물체의 바깥에만 선이 생긴다.
   얼굴·눈·입처럼 깊이 차이가 작은 안쪽엔 선이 없다(인게임 11-27 「바깥 윤곽선만」과 같은 결과). 물체 수와 상관없이 전체 화면 한 번 */
export function createOutline(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) });
  rt.depthTexture.type = THREE.UnsignedIntType;
  const U = { tC: { value: rt.texture }, tD: { value: rt.depthTexture }, px: { value: new THREE.Vector2() }, ow: { value: 2 }, nr: { value: 0.5 }, fr: { value: 200 }, ink: { value: new THREE.Color(INK) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tC, tD; uniform vec2 px; uniform float ow, nr, fr; uniform vec3 ink; varying vec2 vU;
float lin(vec2 u){ float z = texture2D(tD, u).x * 2. - 1.; return 2. * nr * fr / (fr + nr - z * (fr - nr)); }
void main(){
  vec4 c = texture2D(tC, vU); float d = lin(vU), m = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .785398; vec2 o = vec2(cos(a), sin(a)) * ow * px;
    float dn = lin(vU + o); m = max(m, smoothstep(.025, .045, (d - dn) / dn)); }
  gl_FragColor = vec4(mix(c.rgb, ink, m), 1.);
  #include <colorspace_fragment>
}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(), cam = new THREE.Camera(); q.frustumCulled = false; sc.add(q);
  const sz = new THREE.Vector2();
  return {
    resize() { renderer.getDrawingBufferSize(sz); rt.setSize(sz.x, sz.y); U.px.value.set(1 / sz.x, 1 / sz.y); U.ow.value = Math.max(1.5, Math.min(4, sz.y / 380)); },
    render(scene, camera) {
      U.nr.value = camera.near; U.fr.value = camera.far;
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(sc, cam);
    },
  };
}

/* 섬 만들기: 나무·바위 자리는 들판 가운데(집터)를 비우고 흩뿌림 */
export function createWorld(scene) {
  const ground = makeGround(), water = makeWater();
  scene.add(ground, water);
  const tSpots = [], rSpots = [], ok = (x, z, arr, d) => arr.every(p => Math.hypot(p.x - x, p.z - z) > d);
  let guard = 0;
  while (tSpots.length < 30 && guard++ < 3000) {
    const a = rnd() * 6.283, r = 5.5 + rnd() * (edgeR(a) - 9), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z - 0) < 6 || heightAt(x, z) < WATER_Y + 0.25) continue;
    if (ok(x, z, tSpots, 2.6)) tSpots.push({ x, z });
  }
  /* 시작 자리 가까이에 나무 셋(바로 해 볼 수 있게) */
  tSpots.push({ x: -3.2, z: 4.4 }, { x: 3.6, z: 5.2 }, { x: 0.4, z: 7.1 });
  guard = 0;
  while (rSpots.length < 10 && guard++ < 3000) {
    const a = rnd() * 6.283, r = 7 + rnd() * (edgeR(a) - 9.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (heightAt(x, z) < WATER_Y + 0.3) continue;
    if (ok(x, z, tSpots, 1.8) && ok(x, z, rSpots, 3)) rSpots.push({ x, z });
  }
  const T = makeTrees(tSpots), R = makeRocks(rSpots);
  scene.add(T.group, R.group);
  return { ground, water, trees: T.trees, updTree: T.upd, rocks: R.rocks };
}
