/* hero.js — 섬 주인공 = 맞드라이브 인게임 기본 선수(stick.glb + 3D 머리·표정·헤어 + 몸 색 바꾸기) + 생활 동작(서기·걷기·뛰기·도끼질·곡괭이질).
   조립(prepBody·innerShade·몸 색·구운 유니폼)은 서핑 프로젝트 rider.js(맞드라이브 p3d-stick.js 에서 옮긴 것)를 그대로 가져왔다.
   모델은 자동 리깅이라 뼈 로컬 축이 제각각 → 각도 대신 「이 뼈가 월드에서 저 방향을 향하게」 겨누기(aim) + 다리 2관절 IK.
   몸 좌표: +z 앞(얼굴), +y 위, +x 선수의 왼쪽. root 는 땅 위 발 자리, root.rotation.y 가 바라보는 방향. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mkParts, mkRecolor, texStats, headFit, hemSplit, shoeLine } from './p3d-parts.js?v=1';

const MODEL_URL = './assets/p3d/stick.glb?v=1';
const HEIGHT = 1.5;        /* 발~머리 가운데 높이 m (원래 머리는 숨기고 구형 머리를 얹으므로 키는 약 1.7) */
const ANKLE = 0.08;        /* 처음 바닥 맞춤용 발목 뼈 높이 어림 — 실제 발 맞춤은 불러온 뒤 신발 정점으로 잰다 */

/* 3단 툰 명암 — 출처: 맞드라이브 p3d-stick.js ramp (서핑과 같은 172·218) */
export const ramp = (() => { const d = new Uint8Array([172, 172, 172, 255, 218, 218, 218, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

/* 옷 명암 — 출처: 맞드라이브 p3d-stick.js clothShade */
function clothShade(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
  { vec3 c3 = diffuseColor.rgb; float mx = max(c3.r, max(c3.g, c3.b)), mn = min(c3.r, min(c3.g, c3.b));
    float ck = mix(.6, 1., smoothstep(.3, .5, mx > .02 ? (mx - mn) / mx : 0.)), nl = dot(normalize(normal), directionalLights[0].direction);
    outgoingLight *= mix(1., nl < -.05 ? .68 : (nl < .35 ? .85 : 1.), ck); }
  #endif
  #include <opaque_fragment>`);
}
const { RU, recolor } = mkRecolor(THREE);

/* 반바지 가랑이 안쪽 먹색 — 출처: 맞드라이브 p3d-stick.js innerShade·inShade */
function innerShade(o, hem) {
  const sk = o.skeleton, ga = o.geometry.attributes, pur = o.geometry.userData.pur, ys = ga.aY && ga.aY.array; if (!pur || !ys || !ga.normal) return;
  const pi = sk.bones.findIndex(b => b.name === 'Pelvis'); if (pi < 0) return;
  let bot = Infinity; for (let i = 0; i < ys.length; i++) if (pur[i] && ys[i] <= hem && ga.aPart.getX(i) === 3) bot = Math.min(bot, ys[i]); if (!isFinite(bot) || bot >= hem) return;
  const lo = bot - .1 * (hem - bot), px = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[pi].clone().invert()).x, p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.bindMatrix);
  let W = 0; for (let i = 0; i < ys.length; i++) if (ys[i] <= hem && ys[i] >= lo && ga.aPart.getX(i) === 3) W = Math.max(W, Math.abs(p.fromBufferAttribute(ga.position, i).applyMatrix4(o.bindMatrix).x - px)); if (W < 1e-6) return;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, inn = new Float32Array(ys.length);
  for (let i = 0; i < ys.length; i++) { if (ys[i] > hem || ys[i] < lo || ga.aPart.getX(i) !== 3) continue;
    p.fromBufferAttribute(ga.position, i).applyMatrix4(o.bindMatrix); n.fromBufferAttribute(ga.normal, i).applyMatrix3(nm).normalize();
    const dx = p.x - px, zone = ss(.55, .2, Math.abs(dx) / W) * ss(.15, .6, (hem - ys[i]) / (hem - bot)), face = Math.max(-Math.sign(dx) * n.x, -n.y);
    inn[i] = Math.min(1, Math.max(0, face * 1.6)) * zone; }
  o.geometry.setAttribute('aIn', new THREE.BufferAttribute(inn, 1)); o.material.side = THREE.DoubleSide;
}
const inShade = sh => {
  sh.vertexShader = 'attribute float aIn;\nvarying float vIn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = aIn;');
  sh.fragmentShader = 'varying float vIn;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(.007, .006, .011), gl_FrontFacing ? smoothstep(.45, .55, vIn) : 1.);\n#include <opaque_fragment>');
};
const bodyShade = sh => { clothShade(sh); recolor(sh); inShade(sh); };
const pmat = (col, o = {}) => { const m = new THREE.MeshToonMaterial({ color: col, gradientMap: ramp, map: o.map || null, side: THREE.DoubleSide }); m.onBeforeCompile = clothShade; return m; };

/* 정점 부위 표시 + 셔츠 밑단·신발 선 + 모델 머리 숨기기 — 출처: 맞드라이브 p3d-stick.js prepBody (rider.js 와 같음) */
function prepBody(o) {
  const sk = o.skeleton, ga = o.geometry.attributes, n = ga.position.count, nm = sk.bones.map(b => b.name);
  const cls = nm.map(s => /Head/.test(s) ? 5 : /(Foot|Toe)/.test(s) ? 4 : /(Pelvis|Thigh|Calf)/.test(s) ? 3 : /Upperarm/.test(s) ? 2 : /(Waist|Spine|Clavicle)/.test(s) ? 1 : 0);
  const part = new Float32Array(n), hi = nm.indexOf('Head'), hv = [];
  for (let i = 0; i < n; i++) { let bw = -1, bb = 0, hw = 0; for (let c = 0; c < 4; c++) { const w = ga.skinWeight.getComponent(i, c), j = ga.skinIndex.getComponent(i, c); if (w > bw) { bw = w; bb = j; } if (j === hi) hw += w; } part[i] = cls[bb] || 0; if (hw > .5) hv.push(i); }
  o.geometry.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  try { const im = o.material.map && o.material.map.image; if (im) { const h = hemSplit(THREE, o.geometry, o.bindMatrix, im); if (h != null) { RU.uHem.value = h; innerShade(o, h); } } } catch (e) { }
  try { const sl = shoeLine(THREE, o.geometry, o.bindMatrix); RU.uShoeY.value = sl == null ? -1e9 : sl; RU.uShoeB.value = shoeLine.f0 || 0; } catch (e) { RU.uShoeY.value = -1e9; }
  if (hi < 0 || hv.length < 20) return null;
  const HS_ = headFit(THREE, hv.map(i => new THREE.Vector3().fromBufferAttribute(ga.position, i).applyMatrix4(o.bindMatrix))); if (!HS_) return null;
  const { c, r } = HS_, ci = c.clone().applyMatrix4(o.bindMatrixInverse), p = new THREE.Vector3();
  for (const i of hv) if (p.fromBufferAttribute(ga.position, i).applyMatrix4(o.bindMatrix).distanceTo(c) < r * 1.6) ga.position.setXYZ(i, ci.x, ci.y, ci.z);
  ga.position.needsUpdate = true; o.geometry.boundingBox = null; o.geometry.boundingSphere = null;
  const ib = sk.boneInverses[hi], bi = n => sk.bones.findIndex(b => b.name === n), bp = n => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[bi(n)].clone().invert());
  const rq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(ib)), fw = bi('L_ToeBase') >= 0 && bi('L_Foot') >= 0 ? bp('L_ToeBase').sub(bp('L_Foot')) : new THREE.Vector3(0, 0, 1); fw.y = 0; fw.normalize();
  const Y = new THREE.Vector3(0, 1, 0).applyQuaternion(rq).normalize(), Z = fw.applyQuaternion(rq); Z.addScaledVector(Y, -Z.dot(Y)).normalize();
  return { lc: c.clone().applyMatrix4(ib), rl: r * new THREE.Vector3().setFromMatrixScale(ib).x, Y, Z, X: new THREE.Vector3().crossVectors(Y, Z) };
}

/* 기본 얼굴 — 출처: 맞드라이브 index.html drawFace 기본 갈래. blink 0~1 이면 눈을 가늘게 */
let BLINK = 0;
function drawFace(g, x, y, hr) {
  const lw = hr / 3, ey = y - hr * .05, ery = hr * .15 * (1 - BLINK * .85);
  g.save(); g.lineCap = 'round'; g.strokeStyle = '#111'; g.fillStyle = '#111';
  [-1, 1].forEach(sd => { g.beginPath(); g.ellipse(x + sd * hr * .36, ey, hr * .11, Math.max(hr * .025, ery), 0, 0, 7); g.fill(); });
  const my = y + hr * .42, mw = hr * .26, curve = hr * .2;
  g.lineWidth = Math.max(1.5, lw * .6);
  g.beginPath(); g.moveTo(x - mw, my - curve * .3); g.quadraticCurveTo(x, my + curve, x + mw, my - curve * .3); g.stroke();
  g.restore();
}

/* 기본 장착 = 인게임 DEF_EQ: 헤어 std · 흑갈색 · 유니폼 t8(검정) · 흰 신발 */
const LOOK = { hairId: 'hair:std', hairCol: '#2a211e', skin: '#fffaf2', shoe: '#f2f2f4',
  uni: { url: './assets/p3d/uni-stick/t8.png?v=1127s', shirt: '#0d0d0f', sleeve: '#141416', trim: '#f2f2f2', shorts: '#3a3f52' } };

/* 손에 드는 도구: 손잡이(+y) 끝에 도끼날·곡괭이 머리. 손 자리에 놓고 아래팔 방향으로 세운다 */
function makeTool(kind) {
  const g = new THREE.Group(), wood = new THREE.MeshToonMaterial({ color: '#b07a45', gradientMap: ramp }), iron = new THREE.MeshToonMaterial({ color: '#c9ced8', gradientMap: ramp });
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 6), wood); h.position.y = 0.2; g.add(h);
  if (kind === 'axe') {
    const s = new THREE.Shape(); s.moveTo(0, 0.06); s.lineTo(0.16, 0.11); s.quadraticCurveTo(0.2, 0, 0.16, -0.11); s.lineTo(0, -0.05); s.lineTo(0, 0.06);
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), iron); b.position.set(0.02, 0.44, -0.015); g.add(b);
  } else {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.46, 5), iron); b.rotation.z = Math.PI / 2; b.position.set(0, 0.5, 0); g.add(b);
  }
  g.visible = false; return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion();
/* bone→child 방향이 월드 dir 을 향하도록 bone 을 돌린다 */
function aim(bone, child, dir) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _c.subVectors(_b, _a).normalize();
  _q.setFromUnitVectors(_c, _d.copy(dir).normalize());
  bone.getWorldQuaternion(_qw); _qw.premultiply(_q);
  bone.parent.getWorldQuaternion(_qp);
  bone.quaternion.copy(_qp.invert().multiply(_qw));
  bone.updateMatrixWorld(true);
}
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;

export function createHero(scene) {
  const disposables = [];
  const root = new THREE.Group();          /* 땅 위 발 자리 · 방향 */
  const body = new THREE.Group(); root.add(body);
  scene.add(root);
  const tools = { axe: makeTool('axe'), pick: makeTool('pick') };
  scene.add(tools.axe, tools.pick);

  let ready = false, B = {}, REST = {}, model = null, bodyMesh = null, HM = null, BASEC = null, parts = null, HGr = null;
  let crouch0 = 0, MX0 = 0, MZ0 = 0, LT = 0, LC = 0, HIPW = 0.1, calibN = 0;
  const FT = { L_: { sole: ANKLE, down: 0 }, R_: { sole: ANKLE, down: 0 } };

  new GLTFLoader().load(MODEL_URL, gl => {
    model = gl.scene;
    model.traverse(o => {
      if (o.isBone) B[o.name] = o;
      if (o.isSkinnedMesh) {
        const map = o.material.map; if (map) map.colorSpace = THREE.SRGBColorSpace;
        o.material.dispose();
        o.material = new THREE.MeshToonMaterial({ map, gradientMap: ramp });
        o.material.onBeforeCompile = bodyShade;
        try { HM = prepBody(o); if (map && map.image) BASEC = texStats(map.image); } catch (e) { HM = null; console.warn('prepBody', e); }
        o.frustumCulled = false; bodyMesh = o;
        disposables.push(o.material, o.geometry); if (map) disposables.push(map);
      }
    });
    body.add(model);
    const rp0 = root.position.clone(), ry0 = root.rotation.y;
    root.position.set(0, 0, 0); root.rotation.y = 0; root.updateMatrixWorld(true);
    model.updateMatrixWorld(true);
    /* 모델 방향 재기 → (왼쪽, 위, 앞) 을 몸 좌표 (+x, +y, +z) 로 */
    const P = n => B[n].getWorldPosition(new THREE.Vector3());
    const up = P('NeckTwist01').sub(P('Pelvis')).normalize();
    const left = P('L_Upperarm').sub(P('R_Upperarm')); left.addScaledVector(up, -left.dot(up)).normalize();
    const fwd = new THREE.Vector3().crossVectors(left, up);
    if (fwd.dot(P('L_ToeBase').sub(P('L_Foot'))) < 0) { fwd.negate(); left.negate(); }
    model.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, fwd)).invert();
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    model.scale.setScalar(HEIGHT / (box.max.y - box.min.y));
    model.updateMatrixWorld(true);
    model.position.y -= P('L_Foot').y - ANKLE;
    model.position.x -= P('Pelvis').x;
    model.position.z -= P('Pelvis').z;
    model.updateMatrixWorld(true);

    if (HM && B.Head) {
      const HG = new THREE.Group();
      HG.position.copy(HM.lc); HG.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(HM.X, HM.Y, HM.Z)); HG.scale.setScalar(HM.rl);
      B.Head.add(HG); HGr = HG;
      parts = mkParts(THREE, pmat, { load: u => new GLTFLoader().loadAsync(u), clone: o => SkeletonUtils.clone(o) });
      HG.add(parts.root);
      parts.set(PSET);
    }
    if (BASEC) {
      const B0 = BASEC, lc = (u, a) => RU[u].value.setRGB(a[0], a[1], a[2]);
      lc('uShirt', B0.p.c); lc('uSleeve', B0.p.c); lc('uShorts', B0.p.c); lc('uTrim', B0.o.c);
      RU.uShoe.value.set(LOOK.shoe); RU.uShoeS.value.set('#d6d6dc'); RU.uShoeA.value.set('#000'); RU.uShoeX.value = 0; RU.uShoeG.value = 0;
      RU.uSkin.value.set(LOOK.skin);
      RU.uPurL.value = B0.p.l; RU.uOrgL.value = B0.o.l; RU.uWhtL.value = B0.w.l; RU.uRc.value = 1;
      RU.uShirt.value.set(LOOK.uni.shirt); RU.uSleeve.value.set(LOOK.uni.sleeve); RU.uTrim.value.set(LOOK.uni.trim); RU.uShorts.value.set(LOOK.uni.shorts);
      wearUni(bodyMesh, LOOK.uni.url);
    }
    for (const n in B) REST[n] = B[n].quaternion.clone();
    /* 발 맞춤(바인드 자세에서): 발목 뼈 → 신발 바닥 높이(sole), 발목→발끝이 바닥에서 아래로 기운 각(down), 발바닥 위쪽(up) — rider.js 와 같은 방법 */
    try {
      const LT0 = P('L_Calf').distanceTo(P('L_Thigh'));
      const sk = bodyMesh.skeleton, bi = n => sk.bones.findIndex(b => b.name === n), bm = n => sk.boneInverses[bi(n)].clone().invert();
      const bp = n => new THREE.Vector3().setFromMatrixPosition(bm(n)), br = n => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(bm(n)));
      const upB = bp('NeckTwist01').sub(bp('Pelvis')).normalize(), sc = LT0 / bp('L_Calf').distanceTo(bp('L_Thigh'));
      const fp = { L_: bp('L_Foot'), R_: bp('R_Foot') }, lo = { L_: 1e9, R_: 1e9 }, ga = bodyMesh.geometry.attributes, v = new THREE.Vector3();
      for (let i = 0; i < ga.position.count; i++) { if (ga.aPart.getX(i) !== 4) continue;
        v.fromBufferAttribute(ga.position, i).applyMatrix4(bodyMesh.bindMatrix);
        const sd = v.distanceToSquared(fp.L_) < v.distanceToSquared(fp.R_) ? 'L_' : 'R_'; lo[sd] = Math.min(lo[sd], v.dot(upB)); }
      for (const sd of ['L_', 'R_']) { const d = bp(sd + 'ToeBase').sub(fp[sd]), dy = d.dot(upB), dh = d.addScaledVector(upB, -dy).length();
        FT[sd] = { sole: lo[sd] < 1e8 ? (fp[sd].dot(upB) - lo[sd]) * sc : ANKLE, down: Math.atan2(-dy, dh), up: upB.clone().applyQuaternion(br(sd + 'Foot').invert()) }; }
    } catch (e) { console.warn('foot fit', e); }
    LT = P('L_Calf').distanceTo(P('L_Thigh'));
    LC = P('L_Foot').distanceTo(P('L_Calf'));
    HIPW = Math.abs(body.worldToLocal(P('L_Thigh')).x - body.worldToLocal(P('R_Thigh')).x) / 2;
    crouch0 = model.position.y; MX0 = model.position.x; MZ0 = model.position.z;
    root.position.copy(rp0); root.rotation.y = ry0; root.updateMatrixWorld(true);
    ready = true;
  }, undefined, e => console.warn('hero load', e));

  /* 구운 유니폼 입히기 — 출처: 맞드라이브 p3d-stick.js uniTex (rider.js wearUni) */
  function wearUni(o, url) {
    if (!o || !o.material.map || !o.material.map.image) return;
    const base = o.material.map, im = new Image();
    im.onload = () => {
      if (!o.material) return;
      const w = Math.min(2048, Math.max(base.image.width, im.width)), h = Math.min(2048, Math.max(base.image.height, im.height));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.drawImage(base.image, 0, 0, w, h); x.drawImage(im, 0, 0, w, h);
      const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.anisotropy = 4;
      const mt = new THREE.Texture(im); mt.flipY = false; mt.needsUpdate = true;
      o.material.map = t; RU.uUm.value = mt; RU.uUn.value = 1;
      disposables.push(t, mt);
    };
    im.onerror = () => console.warn('uni load', url);
    im.src = url;
  }

  /* 다리 2관절 IK: 엉덩이에서 발목 목표(몸 좌표)까지, 무릎은 pole 쪽으로 */
  const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _h = new THREE.Vector3(), _f = new THREE.Vector3(), _k = new THREE.Vector3(), _p = new THREE.Vector3(), _dir = new THREE.Vector3();
  function leg(side, footLocal, pole, toeDir) {
    const T = B[side + 'Thigh'], C = B[side + 'Calf'], F = B[side + 'Foot'];
    T.getWorldPosition(_h);
    _f.copy(footLocal); body.localToWorld(_f);
    _dir.subVectors(_f, _h); let d = _dir.length(); _dir.divideScalar(d);
    d = Math.min(d, (LT + LC) * 0.999);
    const cosA = Math.max(-1, Math.min(1, (LT * LT + d * d - LC * LC) / (2 * LT * d)));
    _p.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
    _k.copy(_h).addScaledVector(_dir, LT * cosA).addScaledVector(_p, LT * Math.sqrt(1 - cosA * cosA));
    aim(T, C, _t1.subVectors(_k, _h));
    C.getWorldPosition(_k);
    aim(C, F, _t2.subVectors(_f, _k));
    aim(F, B[side + 'ToeBase'], toeDir);
  }
  /* 몸 좌표 방향 → 월드. 매 프레임 20여 번 부르므로 미리 만든 벡터 64개를 돌려 씀(아이폰 메모리 회수 끊김 방지). 한 프레임 안에서만 쓰는 값 */
  const DV = Array.from({ length: 64 }, () => new THREE.Vector3()); let dvi = 0;
  const dir = (x, y, z) => DV[dvi = (dvi + 1) & 63].set(x, y, z).applyQuaternion(body.getWorldQuaternion(_qw)).normalize();
  /* 발 롤 맞춤: 발바닥 위쪽이 땅 위와 나란하게 (rider.js levelFoot) */
  const _fa = new THREE.Vector3(), _fu = new THREE.Vector3(), _fw = new THREE.Vector3();
  function levelFoot(sd) {
    const F = B[sd + 'Foot'], T = B[sd + 'ToeBase']; if (!F || !T || !FT[sd].up) return;
    F.getWorldPosition(_a); T.getWorldPosition(_b); _fa.subVectors(_b, _a).normalize();
    F.getWorldQuaternion(_qw); _fu.copy(FT[sd].up).applyQuaternion(_qw);
    _fw.set(0, 1, 0);
    _fu.addScaledVector(_fa, -_fu.dot(_fa)).normalize(); _fw.addScaledVector(_fa, -_fw.dot(_fa)).normalize();
    _q.setFromUnitVectors(_fu, _fw); _qw.premultiply(_q);
    F.parent.getWorldQuaternion(_qp); F.quaternion.copy(_qp.invert().multiply(_qw)); F.updateMatrixWorld(true);
  }
  /* 발끝: 몸 좌표 수평 방향(hx, hz) 에서 쉬는 자세 기울기(down) + 추가로 숙임(extra) */
  const toe = (sd, hx, hz, extra = 0) => { const n = Math.hypot(hx, hz), d = FT[sd].down + extra; return dir(hx / n * Math.cos(d), -Math.sin(d), hz / n * Math.cos(d)); };
  /* 신발 바닥 재기: 발 정점의 몸 좌표 높이 최솟값(발마다) */
  const _sv = new THREE.Vector3(), _si = new THREE.Matrix4();
  function soleMin() {
    if (!bodyMesh) return null;
    const ga = bodyMesh.geometry.attributes, lo = [1e9, 1e9];
    root.updateMatrixWorld(true); _si.copy(root.matrixWorld).invert();
    for (let i = 0; i < ga.position.count; i += 2) { if (ga.aPart.getX(i) !== 4) continue;
      bodyMesh.getVertexPosition(i, _sv); _sv.applyMatrix4(bodyMesh.matrixWorld).applyMatrix4(_si); const k = _sv.x > 0 ? 0 : 1; lo[k] = Math.min(lo[k], _sv.y); }
    return lo[0] < 1e8 && lo[1] < 1e8 ? lo : null;
  }

  const PSET = { hairId: LOOK.hairId, hairCol: LOOK.hairCol, skin: LOOK.skin, headSkin: LOOK.skin, faceKey: 'std', drawFace: drawFace };
  /* 스프링(임계 감쇠): [값, 속도, 빠르기] */
  const SP = { run: [0, 0, 8], mv: [0, 0, 9], act: [0, 0, 14] };
  const spring = (k, x, dt) => { const s = SP[k], w = s[2]; s[1] += (w * w * (x - s[0]) - 2 * w * s[1]) * dt; s[0] += s[1] * dt; return s[0]; };
  const UPPER = ['Spine01', 'Spine02', 'NeckTwist01', 'Head'], PREV = {};
  let phase = 0, blinkT = 2.5;
  const fL = new THREE.Vector3(), fR = new THREE.Vector3(), _hp = new THREE.Vector3(), _ep = new THREE.Vector3(), _ax = new THREE.Vector3(), _sd = new THREE.Vector3(), _tx = new THREE.Vector3(), _tz = new THREE.Vector3(), _tm = new THREE.Matrix4();

  /* 도구 놓기: 손 자리, 손잡이(+y)는 아래팔 방향, 날(+x)은 몸 앞쪽(휘두르는 쪽) */
  function holdTool(tool, show) {
    for (const k in tools) tools[k].visible = false;
    if (!show || !tools[tool] || !B.R_Hand) return;
    const T = tools[tool]; T.visible = true;
    B.R_Hand.getWorldPosition(_hp); B.R_Forearm.getWorldPosition(_ep);
    _ax.subVectors(_hp, _ep).normalize();
    _sd.set(1, 0, 0).applyQuaternion(root.quaternion);           /* 선수의 왼쪽 */
    const fx = _tx.crossVectors(_ax, _sd).normalize(); /* 날 방향 = 손잡이 × 왼쪽 → 휘두르는 쪽 */
    const zx = _tz.crossVectors(fx, _ax);
    T.quaternion.setFromRotationMatrix(_tm.makeBasis(fx, _ax, zx));
    T.position.copy(_hp).addScaledVector(_ax, -0.12);
    T.updateMatrixWorld(true);
  }

  /* g = { speed m/s, act: null | { kind:'axe'|'pick', t: 0~1 } } */
  function pose(g, t, dt) {
    if (!ready) return;
    dt = Math.min(dt || 1 / 60, 0.05);
    const sp = g.speed || 0, mv = Math.max(0, Math.min(1, spring('mv', sp > 0.05 ? 1 : 0, dt))), rn = Math.max(0, Math.min(1, spring('run', Math.max(0, Math.min(1, (sp - 1.8) / 1.6)), dt)));
    for (const n in REST) B[n].quaternion.copy(REST[n]);
    /* 걸음 주기: 걸음 0.95초 → 뛰기 0.5초(보폭이 너무 크면 런지처럼 보여 발을 빨리 놀림). 한 발이 땅을 미는 동안 몸이 나아간 거리와 발 뒤로 감 거리를 같게(S = v·T/4) → 발이 미끄러지지 않음 */
    const T = lerp(0.95, 0.5, rn), S = Math.min(0.46, Math.max(0.05, sp * T / 4));
    if (sp > 0.05) phase += dt * Math.PI * 2 / T;
    const foot = (p) => { p = ((p % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (p < Math.PI) return [S - 2 * S * p / Math.PI, 0, 0];                            /* 디딤: 앞 → 뒤로 고르게 */
      const s = (p - Math.PI) / Math.PI; return [-S * Math.cos(s * Math.PI), Math.sin(s * Math.PI) * lerp(0.1, 0.2, rn), s]; }; /* 듦: 뒤 → 앞, 위로 아치 */
    const a = foot(phase), b = foot(phase + Math.PI);
    const bob = mv * (lerp(0.025, 0.045, rn) * -Math.cos(phase * 2));
    const A = g.act, ak = A ? A.t : 0, isAct = !!A;
    const actW = Math.max(0, Math.min(1, spring('act', isAct ? 1 : 0, dt)));
    model.position.y = crouch0 - lerp(0.03, 0.09, rn) * mv - 0.06 * actW + bob;
    model.position.z = MZ0 + 0.04 * rn * mv;
    model.position.x = MX0;
    root.updateMatrixWorld(true);
    fL.set(HIPW * 0.95, FT.L_.sole, lerp(0.02, a[0], mv)); fL.y += a[1] * mv;
    fR.set(-HIPW * 0.95, FT.R_.sole, lerp(-0.02, b[0], mv)); fR.y += b[1] * mv;
    if (isAct) { fL.set(HIPW * 1.6, FT.L_.sole, 0.16); fR.set(-HIPW * 1.6, FT.R_.sole, -0.14); }
    /* 다리가 닿지 않을 만큼 엉덩이가 높으면 그만큼 낮춘다 */
    let over = 0;
    for (const [sd, f] of [['L_', fL], ['R_', fR]]) { B[sd + 'Thigh'].getWorldPosition(_h); _f.copy(f); body.localToWorld(_f); over = Math.max(over, _h.distanceTo(_f) - (LT + LC) * 0.985); }
    if (over > 0) { model.position.y -= over / model.parent.getWorldScale(_t1).y; root.updateMatrixWorld(true); }

    /* 상체: 걸을 땐 살짝, 뛸 땐 더 앞으로 숙이고 발걸음 따라 어깨가 반대로 비틀림 */
    const sw = Math.sin(phase) * mv;      /* +: 왼발이 앞 */
    const br = Math.sin(t * 2.1) * 0.015;
    let lean = 0.05 + 0.12 * mv + 0.18 * rn, side = 0;
    /* 도구질: 0~0.45 들어 올림(어깨 뒤로) · 0.45~0.58 내려침 · 0.58~0.8 멈춤 · 0.8~1 돌아옴 */
    const up = ease(ak / 0.45), dn = ease((ak - 0.45) / 0.13), back = ease((ak - 0.8) / 0.2);
    const raise = isAct ? up * (1 - dn) : 0, strike = isAct ? dn * (1 - back) : 0;
    if (isAct) { lean = lerp(lean, -0.12, raise) + 0.45 * strike; side = -0.1 * raise; }
    aim(B.Spine01, B.Spine02, dir(side, 1, lean + br));
    aim(B.Spine02, B.NeckTwist01, dir(side * 1.5, 1, lean * 0.8 + br));
    aim(B.NeckTwist01, B.Head, dir(0, 1, 0.08 - 0.25 * strike));
    /* 팔: 걸음과 반대로 흔듦(왼발 앞이면 오른팔 앞). 뛸 땐 팔꿈치를 굽혀 크게 */
    const amp = lerp(0.35, 0.8, rn) * mv;
    let la = dir(0.16, -1, -sw * amp * 0.7 + 0.02 + br), lf = dir(0.08, lerp(-1, -0.25, rn), 0.18 - sw * amp * 0.4 + lerp(0, 0.75, rn) * mv);
    let ra = dir(-0.16, -1, sw * amp * 0.7 + 0.02 + br), rf = dir(-0.08, lerp(-1, -0.25, rn), 0.18 + sw * amp * 0.4 + lerp(0, 0.75, rn) * mv);
    if (isAct) {
      /* 오른손에 도구: 들어 올릴 땐 머리 뒤 오른쪽 위, 내려칠 땐 앞 아래로. 왼손은 몸 앞에서 균형 */
      const R0 = dir(-0.35, -0.9, 0.35), R1 = dir(-0.3, 1, -0.25), R2 = dir(-0.12, -0.25, 1);
      const F0 = dir(-0.1, -0.4, 1), F1 = dir(-0.15, 0.4, -1), F2 = dir(-0.05, -0.55, 1);
      ra = R0.lerp(R1, raise).lerp(R2, strike).normalize();
      rf = F0.lerp(F1, raise).lerp(F2, strike).normalize();
      la = dir(0.35, -0.8, 0.45 + 0.3 * strike); lf = dir(0.1, -0.2, 1);
      la.lerp(dir(0.16, -1, 0.02), 1 - actW).normalize();
    }
    aim(B.L_Upperarm, B.L_Forearm, la); aim(B.L_Forearm, B.L_Hand, lf);
    aim(B.R_Upperarm, B.R_Forearm, ra); aim(B.R_Forearm, B.R_Hand, rf);
    const k = 1 - Math.exp(-dt * 18);
    for (const n of UPPER) { const bn = B[n]; if (!bn) continue; if (PREV[n]) bn.quaternion.slerpQuaternions(PREV[n], bn.quaternion, k); else PREV[n] = new THREE.Quaternion(); PREV[n].copy(bn.quaternion); }
    root.updateMatrixWorld(true);
    /* 다리: 무릎은 앞으로, 발끝은 앞쪽. 든 발은 발끝을 조금 내림 */
    const pole = dir(0, 0, 1);
    leg('L_', fL, pole, toe('L_', isAct ? 0.25 : 0.06, 1, a[1] > 0 ? 0.25 * mv : 0)); if (a[1] <= 0.002 || !mv) levelFoot('L_');
    leg('R_', fR, pole, toe('R_', isAct ? -0.15 : -0.06, 1, b[1] > 0 ? 0.25 * mv : 0)); if (b[1] <= 0.002 || !mv) levelFoot('R_');
    /* 처음 몇 번은 실제 신발 바닥을 재서 땅에 맞춘다(자동 리깅이라 발마다 발목~바닥이 다름) */
    if (calibN < 4 && !mv && !isAct) { calibN++; const s = soleMin(); if (s) { FT.L_.sole -= s[0] + 0.006; FT.R_.sole -= s[1] + 0.006; } }
    holdTool(A && A.kind, isAct && ak < 0.97);
    /* 눈 깜빡임 */
    blinkT -= dt; if (blinkT < 0) { BLINK = 1; if (blinkT < -0.12) { BLINK = 0; blinkT = 2 + Math.random() * 3; } }
  }

  return {
    root,
    get ready() { return ready; },
    pose,
    tick(now) { if (parts) try { parts.set(PSET); parts.tick(now); } catch (e) { } },
    /* 도구 날 끝 자리(맞는 순간 나뭇조각 튀길 자리) */
    toolTip(v) { const T = tools.axe.visible ? tools.axe : tools.pick; return v.set(0.1, 0.46, 0).applyMatrix4(T.matrixWorld); },
  };
}
