/* p3d-parts.js — 맞드라이브 site-test/p3d-parts.js 사본(커밋 12cc1232, 서핑 프로젝트 사본을 2026-12-14 복사). 바꾼 것: 자산 경로 /assets → ./assets 만. */
/* ===== 3D 「선수」 꾸미기 부품 (11-27 대표님 「전부 3D로 — 2D 머리 얹기는 3D가 아니다」 → 「A 진행」: 코드로 만드는 3D 부품) =====
   머리(얼굴)·헤어·모자·헤어밴드·안경을 three.js 도형으로 만들어요. p3d-stick.js 가 Head 뼈에 붙여요.
   좌표: 머리 가운데 = 원점, 머리 반지름 = 1, y = 위, z = 얼굴 앞, x = y × z (앞에서 볼 때 오른쪽)
   a = 앞(0)에서 오른쪽(+)으로 도는 각, t = 꼭대기(0)에서 내려오는 각 (π/2 = 눈 높이 둘레)
   새 헤어·모자 넣기: 아래 HAIR·HAT 표에 함수 하나 (cap·curtain·tail·ball 도우미로 조합) */
// 11-30 2차 블렌더 머리 모델: 모양마다 한 번만 받아 선수끼리 같이 써요 (WAIT = 받으면 다시 꾸밀 부품들)
const GLB = new Map(), WAIT = new Set();
// 12-01 대표님 「VS 화면 진입 전에 얼굴 로딩 다 되도록」: 선수 머리 모델 받기를 밖(p3d-stick P3D_PRO → index proPre)에서도 먼저 시작해 끝날 때까지 기다릴 수 있게 (e.p = 받기 약속)
export function proLoad(load, id) { const k = "#pro:" + id; let e = GLB.get(k); if (!e) { e = { g: null }; GLB.set(k, e);
    e.p = load("./assets/p3d/prohead/" + id + ".glb?v=" + (id === "mag" ? "1201m2" : "1201c")).then(g => { e.g = [g.scene]; for (const f of WAIT) f(); }, () => { e.bad = 1; }); }
  return e; }
const HGLB = new Set(['std', 'crop', 'gaon', 'part', 'regent', 'pompadour', 'thunder', 'twoblock', 'pony', 'lowpony', 'twin', 'twintail', 'bun', 'topknot', 'dumpling', 'spike', 'mohawk', 'afro', 'bowl', 'bob', 'long', 'straight', 'hime', 'wave', 'wolf', 'alch', 'braid', 'drill', 'pro', 'prohj', 'progaon', 'propart', 'propj', 'progm', 'proojs', 'proty', 'projds'])   // 12-01 pro* = 선수 챌린지 전용 머리(상점 판매 아님) · 2차: 선수 프로필 사진(assets/pro) 기준;
// 11-30 헤어 상점 3D 아이콘: 이 머리 모델을 받았는지 (블렌더 모델이 없는 모양은 바로 됨)
export const hairReady = id => { const nm = String(id || 'hair:std').slice(5); if (!HGLB.has(nm)) return true; const e = GLB.get(nm); return !!(e && (e.g || e.bad)); };
export function mkParts(THREE, MAT, opt = {}) {
  const PI = Math.PI, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const dir = (t, a, r = 1) => new THREE.Vector3(Math.sin(t) * Math.sin(a) * r, Math.cos(t) * r, Math.sin(t) * Math.cos(a) * r);
  // 앞·옆·뒤 가장자리 극각을 이어 주는 선 (f = 앞, s = 옆, b = 뒤)
  const line = (f, s, b, p = 1.4) => a => { const c = Math.cos(a); return c > 0 ? s + (f - s) * Math.pow(c, p) : s + (b - s) * Math.pow(-c, p); };
  const zig = (n, h, w = .35) => a => { const c = Math.cos(a); if (c < w) return 0; const u = (a * n / PI) % 1; return h * (1 - Math.abs((u < 0 ? u + 1 : u) * 2 - 1)) * sm(w, w + .25, c); };
  // 둥근 껍데기: 꼭대기(t0)에서 가장자리(t1)까지, 반지름 R(a, t)
  function cap(t1, R, t0 = null, nA = 72, nT = 22) {
    const pos = [], idx = [], uv = [];
    for (let i = 0; i <= nA; i++) { const a = -PI + i / nA * 2 * PI, e = t1(a), s = t0 ? t0(a) : 0;
      for (let j = 0; j <= nT; j++) { const t = s + (e - s) * j / nT; pos.push(...dir(t, a, R(a, t)).toArray()); uv.push(i / nA, t / PI); } }
    for (let i = 0; i < nA; i++) for (let j = 0; j < nT; j++) { const p = i * (nT + 1) + j, q = p + nT + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 늘어지는 머리: 각 a0~a1 둘레를 y0 에서 y1 까지 곧게 내려와요 (반지름 R, 아래로 갈수록 k 만큼 벌어짐)
  function curtain(a0, a1, y0, y1, R, k = 0, nA = 40, nY = 10, cut = null, rid = 0) {
    const pos = [], idx = [], uv = [];
    for (let i = 0; i <= nA; i++) { const a = a0 + (a1 - a0) * i / nA, yb = cut ? y1 + cut(a) : y1;
      for (let j = 0; j <= nY; j++) { const u = j / nY, y = y0 + (yb - y0) * u, r = R + k * u + rid * Math.pow(Math.abs(Math.sin(a * 9)), .6) * (.4 + u); pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push((a + PI) / (2 * PI), .5 + u * .5); } }
    for (let i = 0; i < nA; i++) for (let j = 0; j < nY; j++) { const p = i * (nY + 1) + j, q = p + nY + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 끝이 가늘어지는 다발 (포니테일·양갈래·땋은 머리)
  function tail(pts, r0, r1, seg = 24) {
    const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(cv, seg, 1, 12, false), P = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) { const u = i / seg, r = r0 + (r1 - r0) * Math.pow(u, .8); cv.getPointAt(u, c);
      for (let j = 0; j <= 12; j++) { const k = i * 13 + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
    g.computeVertexNormals(); return g;
  }
  const ball = (r, w = 20) => new THREE.SphereGeometry(r, w, Math.round(w * .7));
  const cone = (r, h) => new THREE.ConeGeometry(r, h, 14);
  // 챙: 각 a0~a1, 모자 가장자리(t, 반지름 R)에서 바깥으로 w(a) 만큼, 아래로 d(a) 만큼
  function brim(a0, a1, t, R, w, d, nA = 48) {
    const pos = [], idx = [];
    for (let i = 0; i <= nA; i++) { const a = a0 + (a1 - a0) * i / nA, p = dir(t(a), a, R), o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), q = p.clone().addScaledVector(o, w(a)); q.y -= d(a); pos.push(...p.toArray(), ...q.toArray()); }
    for (let i = 0; i < nA; i++) { const p = i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 고리(밴드·모자 띠): 머리를 t(a) 높이에서 반지름 R 로 두르는 굵기 th 의 띠
  const ring = (t, R, th) => cap(a => t(a) + th, () => R, a => t(a) - th, 72, 3);
  // 12-01 모자 몸통: (반지름, 높이) 단면을 세로축으로 돌려 만든 통 (벙거지·중절모·밀짚모자처럼 머리 위로 솟는 모자)
  const lathe = (pr, n = 56) => new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const M = (g, col, o) => { const m = new THREE.Mesh(g, MAT(col, o)); m.frustumCulled = false; return m; };
  const at = (m, p, s) => { m.position.copy(p); if (s) m.scale.set(...s); return m; };
  const dk = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

  // ---- 헤어 (색 c, 모자 쓰면 lim 으로 반지름 줄여 모자 속에) ----
  // 11-27 대표님 「헤어 질감·모양이 찰흙 덩어리」: 매끈한 껍데기 하나 → 만화 머리카락처럼
  //   ① 결 텍스처(HTX: 가닥 줄 + 정수리 둘레 끊긴 하이라이트 띠 · 다발용 HTX2는 길이 방향 줄) ② 껍데기에 가닥 홈(RID) ③ 가장자리에 끝이 뾰족한 다발(locks)
  //   텍스처가 색을 .72배로 곱해서 머리색은 1.39배로 올려 칠해요(hc) — 하이라이트 띠는 1.39배로 밝게 보여요
  const HTX = (() => { const cv = document.createElement('canvas'), W = 512, H = 256; cv.width = W; cv.height = H; const x = cv.getContext('2d'); let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#b8b8b8'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { const px = rn() * W, w = 1 + rn() * 2.5; x.strokeStyle = rn() < .7 ? '#8c8c8c' : '#a4a4a4'; x.lineWidth = w; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (rn() - .5) * 14, H * .35, px + (rn() - .5) * 14, H * .7, px + (rn() - .5) * 10, H); x.stroke(); }
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(0, H * .2);   // 하이라이트 띠: 극각 .2~.3π 둘레(정수리 아래 앞쪽 둥근 면), 가닥마다 끊긴 톱니
    for (let i = 0; i <= 48; i++) x.lineTo(i / 48 * W, H * (i % 2 ? .18 : .23)); for (let i = 48; i >= 0; i--) x.lineTo(i / 48 * W, H * (i % 2 ? .3 : .26)); x.closePath(); x.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
  const HTX2 = (() => { const t = HTX.clone(); t.repeat.set(1, 1); t.rotation = PI / 2; t.center.set(.5, .5); t.needsUpdate = true; return t; })();   // 다발(튜브 uv.x = 길이)은 줄이 길이 방향이 되게 돌려요
  const hc = c => '#' + new THREE.Color(c).multiplyScalar(1.39).getHexString();
  const HM = (g, c, tx) => M(g, hc(c), { map: tx || (g.type === 'TubeGeometry' ? HTX2 : HTX) });
  // 11-27 2차 대표님 「헤어 카드 · 본 기반 흔들림」 → 3차 「실제 머리카락 에셋 느낌이 안 남 · 나머지도 전부」: Blender 대신 코드로 만드는 헤어 카드
  //   ① 카드 그림(CTX): 가는 가닥 수십 개(뿌리 어둡게 → 끝 밝게 · 끝은 한 가닥씩 갈라짐)를 알파로 오림 · alphaTest .5 + alphaToCoverage(끝이 부드럽게, 앞뒤 뒤집힘 없음)
  //   ② 결 방향 윤기(hairShade): 가닥 방향(aTan)으로 빛을 계산하는 머리카락 하이라이트(Kajiya-Kay) 두 줄을 툰 띠로 끊어 칠함 — 머리 둘레에 링 모양 윤기
  //   ③ 카드는 세 겹(안쪽 · 가마에서 뻗는 겹 · 바깥 짧은 다발) · 안쪽 껍데기는 어둡게(틈 = 머리 속 그늘)
  //   ④ 늘어지는 머리는 흔들림 묶음(sway) — 매 프레임 관성 계산(tick)
  // 11-29 대표님 「렉 안 걸리게 단순화, 예쁘게」(참고 그림: 단색 덩어리 + 결 선 몇 개 + 2단 명암 + 먹선): 알파로 오린 가는 가닥 → 불투명 판 · 끝은 모양으로 뾰족하게(TAP)
  //   그림 = 단색 + 뿌리 쪽 살짝 그늘 + 가는 결 선 두 줄 + 판 양쪽 가장자리 먹선(판끼리 겹친 자리가 만화 머리 가닥 선으로 보여요) · 이방성 필터 없음
  const mkCTX = band => { const cv = document.createElement('canvas'), W = 128, H = 256; cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#8e8e8e'); gr.addColorStop(.18, '#b8b8b8'); gr.addColorStop(1, '#bdbdbd'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    if (band) { x.fillStyle = '#f2f2f2'; x.beginPath(); x.moveTo(0, H * .24); x.lineTo(W, H * .23); x.lineTo(W, H * .3); x.lineTo(W * .72, H * .36); x.lineTo(W * .55, H * .31); x.lineTo(W * .3, H * .38); x.lineTo(0, H * .31); x.closePath(); x.fill(); }   // 윤기 조각(머리 둘레에 이어져 천사 고리)
    x.strokeStyle = '#9a9a9a'; x.lineCap = 'round'; x.lineWidth = 3; x.beginPath(); x.moveTo(W * .55, H * .45); x.quadraticCurveTo(W * .6, H * .7, W * .52, H * .92); x.stroke();   // 결 선 한 줄
    x.fillStyle = '#a6a6a6'; x.fillRect(0, H * .5, 3, H * .5); x.fillRect(W - 3, H * .5, 3, H * .5);   // 끝쪽 가장자리만 살짝 어둡게(가닥 나뉨)
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; }, CTX = mkCTX(1), CTXN = mkCTX(0);   // CTXN: 늘어지는 머리(윤기 띠 없음)
  const TAP = v => 1 - .8 * Math.pow(v, 2.6);   // 판 폭: 뿌리 1 → 끝 거의 0 (뾰족한 끝)
  const CM = (g, c, hl = 1) => M(g, hc(c), { map: hl < 1 ? CTXN : CTX });   // 11-29: 불투명 단색 툰(알파 오림·A2C·결 윤기 계산 없음)
  const HD = (g, c) => M(g, dk(c, .55));   // 안쪽 껍데기·심 (그늘 색, 그림 없음)
  // 판 하나: P(u, v) = 위치 (u -1~1 폭 · v 0 뿌리~1 끝) · nf = 법선 · aTan = 가닥 방향(v 쪽 차분) · 앞면이 법선 쪽을 보게 감기를 맞춰요
  function strip(P, nf, nU = 2, nV = 8) {
    const pos = [], nrm = [], uv = [], tan = [], idx = [];
    for (let j = 0; j <= nV; j++) for (let i = 0; i <= nU; i++) { const u = i / nU, v = j / nV, uu = u * 2 - 1, p = P(uu, v); pos.push(p.x, p.y, p.z); const n = nf(p, v); nrm.push(n.x, n.y, n.z); uv.push(u, v);
      const q = v < 1 ? P(uu, Math.min(1, v + .02)).sub(p) : p.clone().sub(P(uu, v - .02)); q.normalize(); tan.push(q.x, q.y, q.z); }
    const pa = k => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]), e1 = pa(1).sub(pa(0)), e2 = pa(nU + 1).sub(pa(0)), fl = e1.cross(e2).dot(new THREE.Vector3(nrm[0], nrm[1], nrm[2])) < 0;
    for (let j = 0; j < nV; j++) for (let i = 0; i < nU; i++) { const p = j * (nU + 1) + i, q = p + nU + 1; if (fl) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3)); g.setIndex(idx); return g;
  }
  function mergeG(gs) { const A = { position: [], normal: [], uv: [], aTan: [] }, idx = []; let o = 0;
    for (const g of gs) { for (const k in A) A[k].push(...g.attributes[k].array); for (const k of g.index.array) idx.push(k + o); o += g.attributes.position.count; g.dispose(); }
    const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], k === 'uv' ? 2 : 3)); g.setIndex(idx); return g; }
  const RAD = p => p.clone().normalize();
  const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // 머리 면 카드: 시작 방향 S → 끝 방향 E (단위 벡터, 머리 면을 따라 큰 원으로) · 폭 hw · 반지름 R + 끝 들림 lift·v² + 가운데 부풂 bump·sin(πv) · 모자 쓰면 L 안으로
  const arcG = (S, E, hw, R, L, lift = .05, bump = 0) => { const ang = S.angleTo(E), ax = new THREE.Vector3().crossVectors(S, E).normalize(), q = new THREE.Quaternion();
    const N = v => S.clone().applyQuaternion(q.setFromAxisAngle(ax, ang * v));
    return strip((u, v) => { const n = N(v), t = N(Math.min(1, v + .01)).sub(N(Math.max(0, v - .01))).normalize(), w = new THREE.Vector3().crossVectors(n, t).normalize(); return n.multiplyScalar(Math.min(L - .004, R + lift * v * v + bump * Math.sin(PI * v))).addScaledVector(w, u * hw * TAP(v)); }, RAD); };
  // 머리 덮는 카드 세 겹: 가장자리 선 t1(a) 보다 ext 만큼 더 내려와요 · 가마 C(정수리 조금 뒤)에서 뻗어 나와요 · mess = 헝클어짐(끝 들림·방향 흔들림)
  //   from(a) 를 주면 시작점을 그 함수로 (가르마 등)
  const CROWN = () => dir(.38, PI);
  const cards = (c, L, t1, R = 1.075, o = {}) => { const ext = o.ext ?? .2, n = o.n ?? 20, a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, mess = o.mess || 0, geos = [], sp = (a1 - a0) / n, C = o.C || CROWN();
    for (let ly = 1; ly < 2; ly++) { const m = ly === 2 ? Math.round(n * .6) : n, sl = (a1 - a0) / m;
      for (let i = 0; i < m; i++) { const h = hash(i + ly * 50), a = a0 + (i + .5 + ly * .37) * sl + (h - .5) * sl * .3, e = t1(a) + ext * (ly === 2 ? .45 : 1) * (.75 + .45 * hash(i * 3 + ly)) - (ly === 0 ? .04 : 0);
        const E = dir(e, a + (hash(i * 5 + ly) - .5) * mess * .6), S = o.from ? o.from(a, ly) : ly === 0 ? dir(Math.max(.2, e * .3), a) : C.clone().lerp(E, ly === 2 ? .45 : .06).normalize();
        geos.push(arcG(S, E, sp * (ly === 2 ? .7 : 1.45), R + .012 + ly * .018 + (i % 3) * .003, L, .05 + mess * .25 * hash(i * 9 + ly), o.bump ? o.bump(a) : 0)); } }
    return CM(mergeG(geos), c); };
  // 늘어지는 카드(장발): a0~a1 둘레를 y0 에서 y1 까지 · 머리 곡면을 따라 내려오다 곧게 · k 퍼짐 · wv 물결 · fl 끝 뻗침(울프)
  const hang = (c, a0, a1, y0, y1, R, k, n = 14, wv = 0, fl = 0) => { const geos = [], sp = (a1 - a0) / n;
    for (let ly = 1; ly < 2; ly++) for (let i = 0; i < (ly === 2 ? Math.round(n * .6) : n); i++) { const sl = ly === 2 ? (a1 - a0) / Math.round(n * .6) : sp, a = a0 + (i + .5 + ly * .37) * sl, yb = (ly === 2 ? y0 + (y1 - y0) * .7 : y1) - .22 * hash(i * 7 + ly), hw = sl * (ly === 2 ? .8 : 1.3), r0 = R + .015 + ly * .02, ph = hash(i * 13 + ly) * 2;
      geos.push(strip((u, v) => { const b = a + u * hw * (1 - .8 * Math.pow(v, 2)) + wv * .25 * Math.sin(v * 9 + ph) * v, y = y0 + (yb - y0) * v, r = r0 * (y > 0 ? Math.sqrt(Math.max(0, 1 - y * y * .8)) : 1) + k * v + wv * .06 * Math.sin(v * 9 + ph) + fl * Math.pow(v, 4); return new THREE.Vector3(Math.sin(b) * r, y, Math.cos(b) * r); }, p => new THREE.Vector3(p.x, 0, p.z).normalize(), 2, 12)); }
    return CM(mergeG(geos), c, .35); };
  // 다발 카드: 곡선을 따라 엇갈린 판 nk 장 (+ core 면 가운데 어두운 심) · 포니테일·양갈래·스파이크·뭉치
  const tailC = (c, pts, r0, r1, seg = 16, core = true, nk = 3) => { const g = new THREE.Group(); g.add(CM(tailG(pts, r0, r1, seg, nk), c)); if (core) g.add(HD(tail(pts, r0 * .62, Math.max(.01, r1 * .5), seg), c)); return g; };
  function tailG(pts, r0, r1, seg = 16, nk = 3) { const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), F = cv.computeFrenetFrames(seg, false), geos = [];
    for (let k = 0; k < nk; k++) { const ph = k * PI / nk; geos.push(strip((u, v) => { const i = Math.round(v * seg), r = (r0 + (r1 - r0) * Math.pow(v, .8)) * 1.35; return cv.getPointAt(v).addScaledVector(F.normals[i], Math.cos(ph) * u * r).addScaledVector(F.binormals[i], Math.sin(ph) * u * r); },
      (p, v) => { const i = Math.round(v * seg); return F.normals[i].clone().multiplyScalar(-Math.sin(ph)).addScaledVector(F.binormals[i], Math.cos(ph)); }, 2, seg)); }
    return mergeG(geos); }
  // 뾰족한 뭉치(스파이크·모히칸·천둥 날개): 머리 면 p 에서 바깥 방향으로 길이 len, 끝을 조금 휘게(bend)
  const spikeP = (p, len, bend) => { const n = p.clone().normalize(), b = bend || new THREE.Vector3(); return [n.clone().multiplyScalar(.98), n.clone().multiplyScalar(1 + len * .45).addScaledVector(b, .3 * len), n.clone().multiplyScalar(1 + len).addScaledVector(b, len)].map(v => v.toArray()); };
  // 머리 뭉치 공(번·경단·상투·땋은 머리 마디): 어두운 공 + 아래에서 위로 소용돌이치며 감싸는 카드 (sw = 꼬임 방향)
  const hairBall = (c, ctr, rad, scl = [1, 1, 1], sw = 1, n = 12) => { const g = new THREE.Group(), geos = [];
    for (let i = 0; i < n; i++) { const p0 = i / n * 2 * PI;
      geos.push(strip((u, v) => { const th = PI * (.97 - .92 * v), ph = p0 + sw * 1.6 * v + u * (2 * PI / n) * .75 * Math.sin(th); return new THREE.Vector3(Math.sin(th) * Math.sin(ph) * scl[0], Math.cos(th) * scl[1], Math.sin(th) * Math.cos(ph) * scl[2]).multiplyScalar(rad * 1.05).add(ctr); },
        p => p.clone().sub(ctr).normalize(), 2, 8)); }
    g.add(CM(mergeG(geos), c)); g.add(at(HD(ball(rad * .98), c), ctr, scl)); return g; };
  // 흔들림 묶음: pv(붙은 곳)를 축으로, tip(붙은 곳에서 끝까지) 쪽이 머리 움직임에 늦게 따라와요 · max = 최대 기울기(라디안) · k 탄성 · d 감쇠
  const pk = (g, c, gs) => { if (gs.length) g.add(CM(mergeG(gs), c)); return g; };   // 11-28 대표님 「머리 때문에 느려짐」: 뾰족한 뭉치·곱슬 뭉치를 하나로 합쳐 한 번에 그려요 (아프로 140번 → 1번)
  const sway = (pv, tip, kids, max = .6, k = 55, d = 7) => { const g = new THREE.Group(), n = new THREE.Group(); g.position.copy(pv); n.position.copy(pv).negate(); for (const m of kids) n.add(m); g.add(n); g.userData.sw = { tip: new THREE.Vector3(...tip).sub(pv), max, k, d }; return g; };
  const SHORT = line(1.0, 1.72, 2.08);
  const shell = (c, L, t1, R) => HD(cap(a => t1(a) - .05, (a, t) => Math.min(L - .012, R + .02 * Math.sin(t * 2))), c);
  const base = (c, L, t1 = SHORT, R = 1.075, o) => { const g = new THREE.Group(); g.add(shell(c, L, t1, R)); g.add(cards(c, L, t1, R, o)); return g; };
  const LONG = (c, L, y1, k = .08, a = 1.05, wv = 0, fl = 0) => { const g = new THREE.Group(); g.add(base(c, L, line(1.0, 1.55, 1.75)));
    g.add(sway(new THREE.Vector3(0, .1, -.2), [0, y1, -1.1], [...(wv ? [] : [HD(curtain(a + .15, 2 * PI - a - .15, .08, Math.min(-.2, y1 + .45), 1.0, k * .35, 40, 10), c)]), hang(c, a - .12, 2 * PI - a + .12, .62, y1, 1.07, k, 14, wv, fl)], .28, 80, 10)); return g; };
  // 가르마: 오른쪽 위 가르마 선에서 양옆으로 갈라져 내려와요 (앞머리는 왼쪽으로 쓸림)
  const PART = .5, partFrom = (a, ly) => { const s = Math.sin(a - PART) >= 0 ? 1 : -1, tp = .25 + .55 * Math.max(0, Math.cos(a)); return dir(ly === 0 ? tp + .15 : tp, PART + s * .07); };
  // 넘긴 머리(리젠트·폼파두르): 앞 이마선에서 위로 솟았다 뒤로 넘어가요 · up = 앞쪽 솟음
  const BACKSWEEP = (c, L, up, R = 1.075) => { const g = new THREE.Group(), T = line(1.05, 1.65, 2.0); g.add(shell(c, L, T, R)); const geos = [];
    for (let ly = 0; ly < 2; ly++) for (let i = 0; i < 14; i++) { const a = (i + .5 + ly * .5) / 14 * 2.4 - 1.2, f = Math.cos(a);
      geos.push(arcG(dir(.95 + .1 * (1 - f), a), dir(1.0 + .25 * hash(i + ly), PI - a * .5), .2, R + .015 + ly * .02, L, 0, up * f * (1 - ly * .25))); }
    g.add(CM(mergeG(geos), c)); g.add(cards(c, L, T, R, { a0: 1.15, a1: 2 * PI - 1.15, n: 14, ext: .12 })); return g; };
  const HAIR = {
    'hair:std': (c, L) => base(c, L),
    'hair:gaon': (c, L) => base(c, L, line(.95, 1.7, 2.05), 1.075, { mess: 1, n: 22 }),   // 헝클어진 짧은 머리
    'hair:part': (c, L) => base(c, L, line(1.0, 1.7, 2.05), 1.075, { from: partFrom }),
    'hair:regent': (c, L) => { const g = BACKSWEEP(c, L, .22); if (L > 1.2) g.add(tailC(c, [[.25, .62, .86], [.32, .45, 1.02], [.22, .2, 1.07], [.3, .02, 1.02]], .1, .02, 10, false, 2)); return g; },   // 이마로 내려온 한 가닥
    'hair:pompadour': (c, L) => BACKSWEEP(c, L, L > 1.2 ? .48 : 0),
    'hair:thunder': (c, L) => { const g = new THREE.Group(), gs = [], T = line(1.45, 1.75, 2.05); g.add(HD(cap(a => T(a) - .05, () => Math.min(L - .012, 1.06), a => Math.cos(a) > .5 ? T(a) - .05 : 1.08), c)); g.add(cards(c, L, T, 1.07, { a0: .95, a1: 2 * PI - .95, n: 16, from: (a, ly) => dir(1.05 + ly * .05, a), ext: .14 }));
      if (L > 1.2) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) gs.push(tailG(spikeP(dir(1.2 + k * .14, s * (1.45 + k * .12)), 1.0 - k * .2, new THREE.Vector3(s * .2, .45, -.1 * k)), .3 - k * .04, .015, 10)); return pk(g, c, gs); },
    'hair:twoblock': (c, L) => { const g = new THREE.Group(), T = a => line(1.0, 1.18, 1.28)(a); g.add(shell(c, L, T, 1.12)); g.add(cards(c, L, T, 1.12, { ext: .16 })); g.add(HD(cap(line(1.05, 1.7, 2.0), () => Math.min(L, 1.035), line(.9, 1.0, 1.1)), c)); return g; },
    'hair:pony': (c, L) => { const g = new THREE.Group(), p = dir(.95, PI, 1.06), P = [[p.x, p.y, p.z], [0, p.y + .12, p.z - .38], [0, p.y - .25, p.z - .72], [0, -.5, -1.5], [0, -1.05, -1.32]]; g.add(base(c, L, line(.85, 1.55, 1.85), 1.065, { C: p.clone().normalize() }));
      g.add(sway(p, P[4], [hairBall(c, p, .15), tailC(c, P, .2, .05, 16, true, 4)])); return g; },
    'hair:lowpony': (c, L) => { const g = new THREE.Group(), p = dir(1.95, PI, 1.04), P = [[p.x, p.y, p.z], [0, p.y - .3, p.z - .22], [0, -1.05, -1.2], [0, -1.6, -1.1]]; g.add(base(c, L, line(.95, 1.6, 2.05), 1.07));
      g.add(sway(p, P[3], [hairBall(c, p, .13), tailC(c, P, .17, .05, 16, true, 4)], .5)); return g; },
    'hair:twin': (c, L) => { const g = new THREE.Group(); g.add(base(c, L, line(.95, 1.55, 1.9), 1.07));
      for (const s of [-1, 1]) { const p = dir(1.35, s * 1.85, 1.05), P = [[p.x, p.y, p.z], [p.x + s * .3, p.y - .2, p.z - .1], [p.x + s * .4, -.8, p.z - .15], [p.x + s * .3, -1.45, p.z - .1]]; g.add(sway(p, P[3], [hairBall(c, p, .13), tailC(c, P, .18, .05, 16, true, 4)])); } return g; },
    'hair:bun': (c, L) => { const g = new THREE.Group(), p = dir(.55, PI, 1.18); g.add(base(c, L, line(.9, 1.55, 1.9), 1.065, { C: p.clone().normalize() })); g.add(hairBall(c, p, .36)); return g; },
    'hair:topknot': (c, L) => { const g = new THREE.Group(), p = dir(.12, PI, 1.22); g.add(base(c, L, line(.85, 1.5, 1.85), 1.065, { C: dir(.1, PI) })); g.add(hairBall(c, p, .26, [1, 1.15, 1])); g.add(at(M(new THREE.CylinderGeometry(.13, .13, .12, 14), '#c23b3b'), dir(.1, PI, 1.06))); return g; },
    'hair:dumpling': (c, L) => { const g = new THREE.Group(); g.add(base(c, L, line(.95, 1.55, 1.9), 1.07)); for (const s of [-1, 1]) g.add(hairBall(c, dir(.62, s * 1.75, 1.12), .3, [1, 1, 1], s)); return g; },
    'hair:spike': (c, L) => { const g = new THREE.Group(), gs = []; g.add(base(c, L, SHORT, 1.075, { ext: .14 })); if (L > 1.2) for (let i = 0; i < 13; i++) { const t = .2 + (i % 3) * .32, a = PI * (i / 13 * 2 - 1) * .95, p = dir(t, a), b = dir(t + .5, a).sub(p).multiplyScalar(.35); gs.push(tailG(spikeP(p, .55 + .15 * hash(i), b), .2, .015, 10)); } return pk(g, c, gs); },
    'hair:mohawk': (c, L) => { const g = new THREE.Group(), gs = []; g.add(HD(cap(line(.95, 1.7, 2.05), () => 1.02), c)); g.add(cards(c, L, line(.95, 1.7, 2.05), 1.03, { ext: .06, n: 26 }));
      if (L > 1.2) for (let i = 0; i < 9; i++) { const t = -.95 + i * .29, p = dir(Math.abs(t), t < 0 ? 0 : PI); gs.push(tailG(spikeP(p, .6 - Math.abs(t) * .12, new THREE.Vector3(0, 0, -.25)), .17, .015, 10)); } return pk(g, c, gs); },
    'hair:afro': (c, L) => { const g = new THREE.Group(), gs = []; g.add(base(c, L, line(1.0, 1.6, 1.95))); if (L > 1.2) { const C0 = new THREE.Vector3(0, .45, -.32), S = [1.4, 1.25, 1.22];   /* 얼굴은 비우고 머리 위·뒤로 (11-27 검사: 예전 자리는 얼굴을 덮음) */ g.add(at(HD(ball(1, 28), c), C0, S.map(v => v * .97)));
      for (let i = 0; i < 170; i++) { const y = 1 - 2 * (i + .5) / 170, r = Math.sqrt(1 - y * y), ph = i * 2.39996, n = new THREE.Vector3(r * Math.sin(ph), y, r * Math.cos(ph)); if (n.z > .4 && n.y < .15) continue; const p = n.clone().multiply(new THREE.Vector3(...S)).add(C0), b = new THREE.Vector3(hash(i) - .5, hash(i + 9) - .5, hash(i + 17) - .5).multiplyScalar(.3);
        gs.push(tailG([p.clone().addScaledVector(n, -.1).toArray(), p.clone().addScaledVector(n, .02).addScaledVector(b, .4).toArray(), p.clone().addScaledVector(n, .07).toArray()], .15, .06, 4, 2)); } } return pk(g, c, gs); },
    'hair:bowl': (c, L) => { const g = new THREE.Group(), T = line(1.12, 1.6, 1.85, 3); g.add(shell(c, L, T, 1.09)); g.add(cards(c, L, T, 1.09, { ext: .12, n: 26, C: dir(.05, 0) })); return g; },
    'hair:bob': (c, L) => LONG(c, L, -.75, .1, .95),
    'hair:long': (c, L) => LONG(c, L, -1.9, .1),
    'hair:straight': (c, L) => LONG(c, L, -2.0, .04),
    'hair:hime': (c, L) => { const g = LONG(c, L, -2.0, .04); g.add(hang(c, .62, 1.05, .5, -.75, 1.07, 0, 3)); g.add(hang(c, -1.05, -.62, .5, -.75, 1.07, 0, 3)); return g; },
    'hair:wave': (c, L) => LONG(c, L, -1.8, .14, 1.05, 1),
    'hair:wolf': (c, L) => LONG(c, L, -1.1, .12, 1.05, 0, .3),
    'hair:alch': (c, L) => LONG(c, L, -1.8, .14, 1.05, .7),
    'hair:braid': (c, L) => { const g = new THREE.Group(); g.add(base(c, L, line(.9, 1.55, 1.9), 1.065)); const p = dir(1.9, PI, 1.03), bs = []; for (let i = 0; i < 6; i++) bs.push(hairBall(c, new THREE.Vector3(0, p.y - .05 - i * .27, p.z - .15 - i * .05), .17 - i * .015, [1, 1.25, 1], i % 2 ? 1 : -1, 8)); g.add(sway(p, [0, p.y - 1.4, p.z - .4], bs, .5)); return g; },
    'hair:drill': (c, L) => { const g = LONG(c, L, -.6, .05); for (const s of [-1, 1]) { const P = []; for (let k = 0; k <= 14; k++) { const u = k / 14, an = u * 5 * PI * s, rr = .17 - .07 * u; P.push([s * 1.0 + Math.sin(an) * rr, -.2 - 1.2 * u, -.1 + Math.cos(an) * rr]); }   // 세로 롤: 나선을 따라 감긴 다발
      g.add(sway(new THREE.Vector3(...P[0]), P[14], [tailC(c, P, .13, .07, 40, true, 3)], .45)); } return g; },
    'hair:bald': () => null,
  };

  // ---- 모자 (lim = 그 아래 머리 반지름 한계) ----
  // 12-01 대표님 「모자를 좀 더 예쁘게 — 모자 자체가 너무 낮아」: 몸통이 머리에 딱 붙은 수영모(정수리 위 0.16)였어요 → 야구모자·비니·벙거지·중절모·밀짚모자·베레모·헌팅캡·선장 모자 몸통을 머리 위로 0.3~0.5 솟게 (벙거지·중절모·밀짚은 lathe 통 · 야구모자 솔기·꼭지 단추 · 비니 방울 · 중절모 꼬집은 자국)
  // 11-30 대표님 「모자 착용 수정」: 챙이 눈(머리 가운데 높이 y≈0)을 덮던 것 → 모자 가장자리를 이마 위로 올리고 챙 끝이 y 0.35 이상에 오게 (벙거지 −0.05 → 0.39 등)
  // 11-30 대표님 「모든 모자 구현, 착용했을 때 더 자연스럽게 — 머리스타일에 따라 부자연스러운 모자가 많음」:
  //   예전엔 모자를 쓰면 귀 위 머리 전부를 반지름 lim 공 안으로 똑같이 눌러, 챙 아래로 나와야 할 머리까지 납작했고 왕관·토끼 귀·머리띠는 머리를 안 눌러 부피 큰 머리에 묻혔어요
  //   → fit = 모자가 실제로 덮는 범위: cov(가장자리 극각 t(a) 위는 r 안으로 · 가장자리 아래로 갈수록 원래 부피로) · top(정수리 t 안쪽만 · 왕관·안테나) · band(머리띠 둘레 띠만 눌림) · pl(머리 위를 넘는 머리띠 평면)
  const HAT = {
    'hat:cap': { lim: 1.08, fit: { cov: { t: line(1.1, 1.28, 1.45), r: 1.12 } }, f: () => { const g = new THREE.Group(), c = '#e3251f', T = line(1.1, 1.28, 1.45), CR = (a, t) => 1.12 + .04 * Math.cos(t) + .26 * Math.cos(t) ** 2 * (1 + .12 * Math.cos(a));
      g.add(M(cap(T, CR), c)); g.add(M(brim(-1.15, 1.15, T, 1.17, a => .78 * Math.pow(Math.cos(a), 1.6), a => .14 * Math.pow(Math.cos(a), 1.6)), dk(c, .85), { side: 2 }));
      for (let k = 0; k < 6; k++) { const a = -PI + k * PI / 3 + PI / 6, sp = []; for (let i = 0; i <= 12; i++) { const t = .06 + (T(a) - .1) * i / 12; sp.push(dir(t, a, CR(a, t) + .008).toArray()); } g.add(M(tail(sp, .018, .018, 12), dk(c, .72))); }
      g.add(at(M(ball(.1), dk(c, .8)), new THREE.Vector3(0, CR(0, 0) + .02, 0))); return g; } },
    'hat:beanie': { lim: 1.09, fit: { cov: { t: line(1.25, 1.42, 1.62), r: 1.13 } }, f: () => { const g = new THREE.Group(), c = '#26315f';
      const BR = (a, t) => 1.13 + .07 * Math.cos(t) + .3 * Math.max(0, Math.cos(t)) ** 3;
      g.add(M(cap(line(1.12, 1.3, 1.5), BR), c)); g.add(M(cap(line(1.25, 1.42, 1.62), (a, t) => 1.25 + .025 * Math.cos(a * 18) ** 2, line(.92, 1.05, 1.22), 144), dk(c, .85)));
      g.add(at(M(ball(.3, 18), '#efe9df'), new THREE.Vector3(0, BR(0, 0) + .2, 0))); return g; } },
    'hat:bucket': { lim: 1.08, fit: { cov: { t: () => 1.22, r: 1.1 } }, f: () => { const g = new THREE.Group(), c = '#e3d2a8', T = () => 1.0;
      g.add(M(lathe([[0, 1.47], [.35, 1.47], [.72, 1.43], [.9, 1.34], [.965, 1.16], [.985, .82], [.96, .58]]), c, { side: 2 }));
      g.add(M(lathe([[.992, .62], [.998, .8]]), dk(c, .7), { side: 2 })); g.add(M(brim(-PI, PI, T, 1.13, () => .5, () => .27, 72), dk(c, .92), { side: 2 })); return g; } },
    'hat:beret': { lim: 1.07, fit: { cov: { t: () => 1.1, r: 1.04 } }, f: () => { const g = new THREE.Group(), c = '#a31a45', m = M(ball(1, 28), c);
      m.position.set(.12, .74, -.05); m.scale.set(1.28, .52, 1.22); m.rotation.z = -.22; g.add(m); g.add(at(M(new THREE.CylinderGeometry(.04, .05, .2, 8), c), new THREE.Vector3(.04, 1.34, 0))); return g; } },
    'hat:fedora': { lim: 1.08, fit: { cov: { t: () => 1.22, r: 1.1 } }, f: () => { const g = new THREE.Group(), c = '#6b6b6e', T = () => 1.1;
      const cg = lathe([[0, 1.36], [.35, 1.42], [.62, 1.5], [.86, 1.42], [.97, 1.2], [1.0, .84], [1.03, .5]]), P = cg.attributes.position;   // 12-01 높은 몸통 · 가운데 움푹 · 앞쪽 양옆을 꼬집은 자국
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = Math.hypot(x, z) || 1; P.setX(i, x * (1 - .2 * Math.max(0, z / r) ** 2 * sm(.95, 1.4, y))); } cg.computeVertexNormals();
      g.add(M(cg, c, { side: 2 })); g.add(M(lathe([[1.012, .56], [1.008, .8]]), '#232326', { side: 2 }));
      g.add(M(brim(-PI, PI, T, 1.14, a => .42 + .1 * Math.cos(a), a => -.08 + .14 * Math.pow(Math.abs(Math.cos(a)), 3)), dk(c, .9), { side: 2 })); return g; } },
    'hat:straw': { lim: 1.08, fit: { cov: { t: () => 1.2, r: 1.1 } }, f: () => { const g = new THREE.Group(), c = '#e9cf86', T = () => 1.05;
      g.add(M(lathe([[0, 1.38], [.6, 1.37], [.94, 1.31], [1.0, 1.14], [1.0, .55]]), c, { side: 2 })); g.add(M(lathe([[1.012, .6], [1.012, .84]]), '#d8282c', { side: 2 })); g.add(M(brim(-PI, PI, T, 1.14, () => .8, () => .15, 72), dk(c, .95), { side: 2 })); return g; } },
    'hat:hunting': { lim: 1.07, fit: { cov: { t: () => 1.15, r: 1.08 } }, f: () => { const g = new THREE.Group(), c = '#8a6a4a', m = M(ball(1, 28), c);
      m.position.set(0, .5, -.06); m.scale.set(1.2, .8, 1.24); g.add(m); g.add(M(brim(-.9, .9, () => 1.15, 1.12, a => .38 * Math.cos(a), a => .1 * Math.cos(a)), dk(c, .85), { side: 2 })); return g; } },
    'hat:santa': { lim: 1.08, fit: { cov: { t: line(1.15, 1.25, 1.35), r: 1.1 } }, f: () => { const g = new THREE.Group(), T = line(1.15, 1.25, 1.35);
      g.add(M(tail([[0, .42, 0], [0, 1.2, -.2], [.2, 1.55, -.7], [.55, 1.05, -1.25]], 1.1, .08), '#e0262b')); g.add(M(ring(T, 1.22, .17), '#ffffff')); g.add(at(M(ball(.22), '#ffffff'), new THREE.Vector3(.6, .98, -1.32))); return g; } },
    // 12-02 대표님 「왕관이 머리를 누르지 말고 머리 위에 올라가게」: 정수리 머리를 반지름 1.035 안으로 누르던 것(fit top) 뺌 → 조립(set)에서 머리카락 윗면 높이(crownLift)만큼 왕관을 올려요
    'hat:crown': { lim: 9, lift: 1, f: () => { const g = new THREE.Group(), c = '#f2c230'; g.add(M(curtain(-PI, PI, .68, .98, .83, .05, 48, 2), c, { side: 2 }));
      for (let i = 0; i < 5; i++) { const a = -PI * .8 + i * PI * .4, p = new THREE.Vector3(Math.sin(a) * .87, 1.12, Math.cos(a) * .87); g.add(at(M(cone(.13, .32), c), p)); g.add(at(M(ball(.075), c), p.clone().setY(1.31))); }
      g.add(M(ring(() => .86, 1.075, .035), dk(c, .8))); g.add(at(M(ball(.09), '#d62a3a'), new THREE.Vector3(0, .83, .85))); return g; } },
    // 11-29 대표님 「로봇 모델링 — 지금은 그냥 사람 같음」: 연습 봇 헬멧(2D drawPbotHat 과 같은 구성) — 머리 위를 넘는 흰 머리띠 · 양옆 귀 장치(흰 원통 + 색 원판) · 회색 안테나 + 색 공 (색 = 난이도 색 st.rc) — 11-30 헤드폰(머리띠·귀 장치) 뺌
    'hat:pbot': { lim: 9, fit: { top: { t: .35, r: 1.0 } }, f: st => { const g = new THREE.Group(), c = st && st.rc || '#ff5c8a', w = '#f6f1f4';
      // 11-30 대표님 「봇 헤드폰 제거」: 머리띠·양옆 귀 장치 뺌 → 안테나만 머리 위에 바로
      g.add(at(M(new THREE.CylinderGeometry(.06, .08, .42, 10), '#8a8aa0'), new THREE.Vector3(0, 1.0, 0))); g.add(at(M(ball(.21, 18), c), new THREE.Vector3(0, 1.32, 0)));
      g.add(at(M(ball(.07, 10), '#ffffff'), new THREE.Vector3(-.08, 1.42, .1))); return g; } },
    // 11-30 대표님 「새 캐릭터 팝캣」: 고양이 귀 — 머리 위 양옆 큰 뾰족 귀(납작한 원뿔) · 안쪽 분홍 · 한쪽 귀는 황갈색 (2D pcatHead 와 같은 구성, 모자 칸 대신 팝캣 캐릭터일 때만)
    'hat:pcat': { lim: 9, fit: { top: { t: .35, r: 1.0 } }, f: () => { const g = new THREE.Group();   // 11-30 2차: 사진처럼 얼굴만큼 큰 귀 · 바깥으로 벌어짐 · 안쪽 분홍빛 회색
      for (const s of [-1, 1]) { const e = M(new THREE.ConeGeometry(.5, 1.3, 20), s < 0 ? '#cdbdb0' : '#ddd0c4'); e.position.set(s * .78, 1.12, -.08); e.scale.set(1, 1, .36); e.rotation.set(0, -s * .25, -s * .62); g.add(e);
        const n = M(new THREE.ConeGeometry(.34, .98, 18), '#e2c2bf'); n.position.set(s * .74, 1.06, .06); n.scale.set(1, 1, .16); n.rotation.set(0, -s * .25, -s * .62); g.add(n); } return g; } },
    'hat:bunny': { lim: 9, fit: { pl: { n: new THREE.Vector3(0, -.2, .98).normalize(), w: .07, r: 1.1 } }, f: () => { const g = new THREE.Group(); const b = M(new THREE.TorusGeometry(1.12, .06, 10, 48, PI * 1.04), '#f4f4f6'); b.rotation.set(.2, 0, -.02 * PI); g.add(b);   // 11-30 귀에서 귀로 머리 위를 넘는 머리띠 (예전 정수리 둘레 고리는 머리 꼭대기가 뾰족하게 솟았어요)
      for (const s of [-1, 1]) { const e = M(ball(1, 18), '#f7f7f9'); e.position.set(s * .42, 1.62, .2); e.scale.set(.22, .7, .1); e.rotation.z = -s * .2; g.add(e); const n = M(ball(1, 14), '#f3a5b5'); n.position.set(s * .42, 1.6, .3); n.scale.set(.12, .52, .06); n.rotation.z = -s * .2; g.add(n); } return g; } },
    // ---- 11-30 3D 로 새로 (2D drawSnowBow·drawCaptainHat·drawDogHood·drawAlchHat·drawEvGuardHat·drawEvHelmet·drawEvChefHat 과 같은 구성) ----
    // 백설공주 리본 머리띠: 귀에서 귀로 머리 위를 넘는 빨간 띠 + 정수리 큰 리본
    'hat:snowbow': { lim: 9, fit: { pl: { n: new THREE.Vector3(0, -.34, .94).normalize(), w: .07, r: 1.1 } }, f: () => { const g = new THREE.Group(), c = '#d7232b';
      const b = M(new THREE.TorusGeometry(1.12, .065, 10, 48, PI * 1.04), c); b.rotation.set(.35, 0, -.02 * PI); g.add(b);
      const ct = new THREE.Vector3(0, 1.08, .4);
      for (const s of [-1, 1]) { const l = M(ball(1, 20), c); l.position.copy(ct).add(new THREE.Vector3(s * .36, .08, -.02)); l.scale.set(.36, .26, .14); l.rotation.set(-.35, 0, s * .35); g.add(l); }
      const k = M(ball(1, 14), '#b5141c'); k.position.copy(ct); k.scale.set(.13, .15, .12); g.add(k); return g; } },
    // 선장 모자(삼각 모자): 붉은 몸통 · 위로 접힌 챙(앞과 뒤 양옆이 뾰족) · 금 테두리 · 앞 금장 배지 · 깃털 (흰 앞, 검정 뒤)
    'hat:captain': { lim: 1.12, fit: { cov: { t: line(1.12, 1.25, 1.35), r: 1.14 } }, f: () => { const g = new THREE.Group(), c = '#b8161e', T = line(1.12, 1.25, 1.35), W = a => .34 + .2 * Math.pow(.5 + .5 * Math.cos(3 * a), 4), D = a => -.5 - .16 * Math.pow(.5 + .5 * Math.cos(3 * a), 4);
      g.add(M(cap(T, (a, t) => 1.14 + .12 * Math.cos(t) + .22 * Math.cos(t) ** 2), c)); g.add(M(brim(-PI, PI, T, 1.2, W, D, 96), '#cf222b', { side: 2 }));
      const ed = []; for (let i = 0; i <= 96; i++) { const a = -PI + i / 96 * 2 * PI, p = dir(T(a), a, 1.2), o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); p.addScaledVector(o, W(a)); p.y -= D(a); ed.push(p.toArray()); }
      g.add(M(tail(ed, .045, .045, 96), '#e8b93a'));
      g.add(at(M(new THREE.CylinderGeometry(.14, .14, .05, 20), '#f2c94c'), dir(.95, 0, 1.2)).rotateX(.95));
      for (const [col, x, ln, rz] of [['#1c1c22', .55, 1.05, -.55], ['#f4f2ec', .42, 1.15, -.35]]) { const fe = M(ball(1, 16), col); fe.position.set(x, 1.6, -.35); fe.scale.set(.13, ln * .55, .05); fe.rotation.set(-.5, 0, rz); g.add(fe); }
      return g; } },
    // 강아지 귀 후드: 머리 전체를 덮는 갈색 후드 · 얼굴 둘레 크림색 테 · 양옆으로 늘어진 짙은 갈색 귀 · 이마 갈색 점
    'hat:dog': { lim: 1.12, fit: { cov: { t: line(1.22, 2.0, 2.35, 1.2), r: 1.15 } }, f: () => { const g = new THREE.Group(), T = line(1.22, 2.0, 2.35, 1.2);
      g.add(M(cap(T, (a, t) => 1.17 + .03 * Math.cos(t)), '#c88d55'));
      const ed = []; for (let i = 0; i <= 48; i++) { const a = -1.75 + i / 48 * 3.5; ed.push(dir(T(a), a, 1.19).toArray()); } g.add(M(tail(ed, .1, .1, 48), '#f3e3c6'));
      for (const s of [-1, 1]) { const e = M(ball(1, 18), '#6b3d1e'); e.position.set(s * 1.12, .28, -.1); e.scale.set(.15, .62, .36); e.rotation.set(0, 0, s * .22); g.add(e); }
      const sp = M(ball(1, 12), '#7a4824'); sp.position.copy(dir(.72, .38, 1.18)); sp.scale.set(.2, .14, .06); sp.lookAt(sp.position.clone().multiplyScalar(2)); g.add(sp); return g; } },
    // 연금술사 모자: 넓은 보라 챙(양끝 살짝 올라감) · 위로 좁아지다 옆으로 꺾인 몸통 · 금 띠
    'hat:alch': { lim: 1.1, fit: { cov: { t: () => 1.05, r: 1.1 } }, f: () => { const g = new THREE.Group(), c = '#6a3cc0';
      g.add(M(brim(-PI, PI, () => 1.05, 1.12, () => .85, a => .06 - .22 * Math.sin(a) ** 2, 72), '#5a2fa8', { side: 2 }));
      g.add(M(tail([[0, .5, 0], [0, 1.25, -.05], [.12, 1.85, -.18], [.55, 2.15, -.32], [.85, 2.05, -.4]], 1.02, .05, 32), c));
      g.add(M(ring(() => .98, 1.14, .12), '#f5c542')); g.add(at(M(ball(.07), '#f5c542'), new THREE.Vector3(.86, 2.03, -.4))); return g; } },
    // 경비 모자: 남색 넓은 윗판 · 검정 띠 · 앞 검정 챙 · 금 배지
    'hat:evguard': { lim: 1.06, fit: { cov: { t: () => .95, r: 1.04 } }, f: () => { const g = new THREE.Group(), c = '#26387a';
      g.add(at(M(new THREE.CylinderGeometry(1.22, 1.06, .42, 40), c), new THREE.Vector3(0, 1.0, -.04)));
      g.add(at(M(new THREE.CylinderGeometry(1.075, 1.075, .2, 40, 1, true), '#111522', { side: 2 }), new THREE.Vector3(0, .74, 0)));
      g.add(M(brim(-1.15, 1.15, () => .97, 1.08, a => .55 * Math.pow(Math.cos(a), 1.4), a => .16 * Math.pow(Math.cos(a), 1.4)), '#0e1226', { side: 2 }));
      g.add(at(M(new THREE.CylinderGeometry(.13, .13, .04, 6), '#e8c04a'), new THREE.Vector3(0, 1.02, 1.17)).rotateX(PI / 2)); return g; } },
    // 배달 헬멧: 빨간 둥근 헬멧 · 가운데 흰 줄 · 이마 위로 올린 어두운 바이저
    'hat:evhelmet': { lim: 1.15, fit: { cov: { t: line(1.3, 1.9, 2.1), r: 1.18 } }, f: () => { const g = new THREE.Group(), T = line(1.3, 1.9, 2.1);
      g.add(M(cap(T, () => 1.2), '#d8262e'));
      const st = []; for (let i = 0; i <= 24; i++) { const t = -1.25 + i / 24 * 3.2; st.push(dir(Math.abs(t), t < 0 ? 0 : PI, 1.215).toArray()); } g.add(M(tail(st, .09, .09, 24), '#ffffff'));
      g.add(M(curtain(-1.05, 1.05, .62, .3, 1.24, .02, 32, 2), '#2a3346', { side: 2 })); return g; } },
    // 셰프 모자: 흰 띠 · 위로 부푼 흰 몸통 · 불룩한 윗부분 세 덩이
    'hat:evchef': { lim: 1.06, fit: { cov: { t: () => .95, r: 1.05 } }, f: () => { const g = new THREE.Group(), w = '#ffffff';
      g.add(at(M(new THREE.CylinderGeometry(1.09, 1.07, .34, 40, 1, true), '#ececea', { side: 2 }), new THREE.Vector3(0, .78, 0)));
      g.add(at(M(new THREE.CylinderGeometry(1.18, 1.06, .7, 40), w), new THREE.Vector3(0, 1.28, 0)));
      for (const [x, y, z, r] of [[-.5, 1.72, 0, .62], [.5, 1.72, 0, .62], [0, 1.9, .05, .68], [0, 1.78, -.4, .55]]) g.add(at(M(ball(r, 20), w), new THREE.Vector3(x, y, z))); return g; } },
  };
  // 머리띠 아이템(st.band)도 띠 자리 머리만 눌러요
  const BANDF = { band: { t: line(1.08, 1.22, 1.4), w: .1, r: 1.13 } };
  // 모자가 덮는 범위대로 머리카락 정점 하나를 안으로 당겨요 (gr: 가장자리에서 벗어난 각만큼 원래 부피로 돌아가요)
  const gr = d => d <= 0 ? 0 : 2.2 * Math.pow(d, 1.5);
  const fitV = (F, v) => { const r = v.length(); if (r < 1e-4) return; const t = Math.acos(Math.max(-1, Math.min(1, v.y / r))), a = Math.atan2(v.x, v.z); let lim = 9;
    if (F.cov) lim = Math.min(lim, F.cov.r - .015 + gr(t - F.cov.t(a)));
    if (F.top) lim = Math.min(lim, F.top.r + gr(t - F.top.t));
    if (F.band) lim = Math.min(lim, F.band.r - .015 + gr(Math.abs(t - F.band.t(a)) - F.band.w));
    if (F.pl && v.y > -.3) lim = Math.min(lim, F.pl.r - .015 + gr(Math.asin(Math.min(1, Math.abs(v.dot(F.pl.n)) / r)) - F.pl.w));
    if (r > lim) v.multiplyScalar(lim / r); };

  // ---- 11-30 2차 대표님 「뾰족하게 말고 그냥 모델링 — 예쁘게, 움직임 필요한 스타일만 뼈대」: 블렌더로 만든 머리 모델 ----
  //   assets/p3d/hair/<모양>.glb (만드는 곳: outbox/hair3d/model/hair_build.py) · 넓고 끝이 둥글게 모이는 다발 + 속 껍데기 · 머리 공간 그대로(반지름 1)
  //   11-30 3차 「더 귀엽고 예쁘게」: 부피 큰 둥근 실루엣 · 안으로 말리는 통통한 앞머리 · 얼굴 옆 머리 · 바보털(std·gaon) · 통통한 포니테일·양갈래 + 머리 끈 (?v=1130c)
  //   정점 색 = 밝기(속 껍데기·안쪽 겹 어둡게) · 재질(GHS) = 몸과 같은 툰 + 빛 반대쪽 한 단 그늘 + 정수리 둘레 톱니 윤기 띠 · 먹선 = 부풀린 먹색 뒷면(HULLM)
  //   뼈대(장발 7종·포니테일·낮은 포니테일·양갈래·땋은 머리·드릴): root 고정 + 사슬 뼈마다 용수철 흔들림(tick) · 모델이 오기 전(처음 1~2초)엔 아래 HAIR 코드 머리
  //   모자 쓰면 귀 위쪽 정점을 모자 한계(L) 안으로 당겨요
  // 11-30 4차 머리끈: 정점 색 G=0 이면 머리색 대신 끈 색(tieC, 빨강·분홍 머리는 파랑) × 밝기 R
  const tieOf = c => { const k = new THREE.Color(c), h = {}; k.getHSL(h); return new THREE.Color((h.s > .4 && (h.h > .9 || h.h < .03)) ? '#4a6fe3' : '#e8455a'); };
  const GHS = (sh, tc) => { sh.uniforms.tieC = { value: tc }; sh.fragmentShader = 'uniform vec3 tieC;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )\n      if (vColor.g < .02 && vColor.r > .01) diffuseColor.rgb = tieC * vColor.r; else diffuseColor.rgb *= vColor.rgb;\n      #endif');
    sh.vertexShader = 'varying vec3 vHP; varying vec3 vHN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHP = position; vHN = normal;');
    sh.fragmentShader = 'varying vec3 vHP; varying vec3 vHN;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 hp = normalize(vHP); float pol = acos(clamp(hp.y, -1., 1.)), az = atan(hp.x, hp.z), zz = abs(fract(az * 3.8197) - .5) * .09;
      float band = smoothstep(0., .025, pol - (.55 + zz)) * smoothstep(0., .025, (.68 + zz * .6) - pol) * smoothstep(.4, .7, dot(normalize(vHN), hp));
      #if NUM_DIR_LIGHTS > 0
      outgoingLight *= dot(normalize(normal), directionalLights[0].direction) < .2 ? vec3(.8, .72, .74) : vec3(1.);
      #endif
      outgoingLight = mix(outgoingLight, outgoingLight * 1.18 + diffuseColor.rgb * .25 + .05, band * .85); }
    #include <opaque_fragment>`); };
  // 11-30 대표님 「헤어스타일도 무조건 옷보다 위」: 긴 머리가 코트 깃·망토·드레스에 묻혔어요 → 턱 아래로 내려온 머리(y < -.25)는 화면 자리 그대로 깊이만 카메라 쪽으로 당겨(머리 반지름 .3배) 옷 위에 그려요 · 정수리는 그대로(모자 뚫지 않게)
  const HBIAS = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { float hbW = smoothstep(-.25, -.6, position.y), hb = .3 * hbW * length((modelViewMatrix * vec4(1., 0., 0., 0.)).xyz);
      if (hb > 0.) { if (projectionMatrix[3][3] > .5) mvPosition.z += hb; else { float hl = length(mvPosition.xyz); mvPosition.xyz *= max(.05, (hl - hb) / max(hl, 1e-4)); } gl_Position = projectionMatrix * mvPosition; } }`); };
  const HULLM = () => { const m = new THREE.MeshBasicMaterial({ color: 0x241a20, side: THREE.BackSide }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += normalize(normal) * .028;'); HBIAS(sh); }; m.customProgramCacheKey = () => 'hairHull3'; return m; };
  const glbHair = (id, c, L, F) => { const nm = (id || 'hair:std').slice(5); if (!HGLB.has(nm) || !opt.load || !opt.clone) return null;
    let e = GLB.get(nm); if (!e) { e = { g: null }; GLB.set(nm, e); opt.load('./assets/p3d/hair/' + nm + '.glb?v=' + (nm.startsWith('pro') ? '1201q' : nm === 'drill' ? '1201d' : /^(crop|wolf|part)$/.test(nm) ? '1201k' : /^(bob|long|straight|hime|twintail)$/.test(nm) ? '1201h' : '1130f')).then(g => { e.g = g.scene; for (const f of WAIT) f(); }, () => { e.bad = 1; }); }
    if (!e.g) return null;
    const root = opt.clone(e.g), ms = []; root.traverse(o => { if (o.isMesh) ms.push(o); });
    for (const o of ms) { o.frustumCulled = false;
      if (F) { o.geometry = o.geometry.clone(); const P = o.geometry.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); fitV(F, v); P.setXYZ(i, v.x, v.y, v.z); } o.geometry.computeVertexNormals(); }
      const m = MAT(c); m.vertexColors = true; m.side = THREE.FrontSide; const tc = tieOf(c); m.onBeforeCompile = sh => { GHS(sh, tc); HBIAS(sh); }; m.customProgramCacheKey = () => 'hairGlb2'; o.material = m;
      const h = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, HULLM()) : new THREE.Mesh(o.geometry, HULLM()); if (o.isSkinnedMesh) h.bind(o.skeleton, o.bindMatrix);
      h.frustumCulled = false; h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); o.parent.add(h); }
    root.traverse(o => { if (!o.isBone || o.name === 'root' || /_end$/.test(o.name)) return; const ch = o.children.find(k => k.isBone); if (!ch) return; const deep = !/_0$/.test(o.name), lng = /^L/.test(o.name);
      o.userData.sw = { tip: ch.position.clone().applyQuaternion(o.quaternion), q0: o.quaternion.clone(), max: (lng ? .3 : .55) * (deep ? .7 : 1), k: lng ? 70 : 55, d: lng ? 9 : 7 }; });
    return root; };

  // ---- 조립 ----
  const root = new THREE.Group();
  // 11-29 렉: 1024×512 → 768×384(.75배, 그리는 좌표는 1024 기준 그대로)
  // 11-30 대표님 「스매시·서브·받을 때마다 렉 · 앞모습이 보이면 렉」: 힘(EF)이 바뀔 때마다(한 번 칠 때 8번쯤) 한 장을 다시 그려 GPU에 다시 올리던 것
  //   → 표정마다 그림을 따로 두고(FCM, 최근 8장) 갈아 끼우기만 해요 · 안 칠 때(faceWarm) 남은 표정을 한 장씩 미리 그리고 warm(R)이 미리 올려요
  const FCM = new Map();
  const faceGet = (k, draw, skin) => { let e = FCM.get(k); if (e) { FCM.delete(k); FCM.set(k, e); return e; }
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const x = c.getContext('2d'); x.setTransform(.75, 0, 0, .75, 0, 0); x.fillStyle = skin || '#fffaf2'; x.fillRect(0, 0, 1024, 512);
    try { draw && draw(x, 256, 256, 1024 / (2 * PI)); } catch (er) { }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e = { t, up: 0 }; FCM.set(k, e);
    if (FCM.size > 8) for (const [k0, e0] of FCM) { if (k0 === k || e0.t === head.material.map) continue; e0.t.dispose(); try { e0.t.image.width = e0.t.image.height = 0; } catch (er) { } FCM.delete(k0); break; }
    return e; };
  const fcv = document.createElement('canvas'); fcv.width = 4; fcv.height = 2;
  const ftx = new THREE.CanvasTexture(fcv); ftx.colorSpace = THREE.SRGBColorSpace;
  const head = M(new THREE.SphereGeometry(1, 48, 32), '#ffffff', { map: ftx }); root.add(head);
  // 11-29 로봇 머리: 같은 구(uv 그대로 → 얼굴 화면이 같은 자리)를 정육면체 쪽으로 반쯤 당긴 둥근 상자
  const HSG = head.geometry; let HRG = null;
  const robotHead = on => { if (on && !HRG) { HRG = HSG.clone(); const P = HRG.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) || 1; v.lerp(v.clone().divideScalar(m).multiplyScalar(.9), .6); P.setXYZ(i, v.x, v.y * .96, v.z); }
      HRG.computeVertexNormals(); }
    const g = on ? HRG : HSG; if (head.geometry !== g) head.geometry = g; };
  // 11-30 2차 대표님 「팝캣 — 레퍼런스 사진 그대로」: 같은 구(uv 그대로)를 위는 조금 납작·넓게, 아래(볼·턱)는 길게 늘여 목으로 이어지는 갸름한 고양이 머리로
  let HPG = null;
  const pcatHead = () => { if (!HPG) { HPG = HSG.clone(); const P = HPG.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y < 0) { const k = 1 + .1 * -v.y; v.x *= 1.06 * k; v.z *= .95; v.y *= 1.38; } else { v.x *= 1.08; v.z *= .95; v.y *= .9; } P.setXYZ(i, v.x, v.y, v.z); }
      HPG.computeVertexNormals(); }
    if (head.geometry !== HPG) head.geometry = HPG; };
  const slot = { hair: null, hat: null, band: null, acc: null };
  const key = {};
  WAIT.add(() => { key.hair = null; key.hat = null; });   // 머리·팝캣 모델이 오면 다음 set 때 다시 꾸며요
  // 12-02 왕관 올리기: 왕관 띠(반지름 .83, 아랫단 y .68) 둘레(가로 반지름 .74~.92)에 있는 머리카락 점들의 높이 → 위쪽 10% 높이(삐친 한 가닥에 뜨지 않게)에 띠 아랫단이 얹히게 · 최대 .7
  const crownLift = hair => { if (!hair) return 0; hair.updateMatrixWorld(true); const iv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), ys = [];
    hair.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; m.multiplyMatrices(iv, o.matrixWorld); const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); const h = Math.hypot(v.x, v.z); if (h > .74 && h < .92 && v.y > 0) ys.push(v.y); } });
    if (ys.length < 8) return 0; ys.sort((a, b) => a - b); return Math.max(0, Math.min(.7, ys[Math.floor(ys.length * .9)] - .66)); };
  const put = (k, v, mk) => { if (key[k] === v) return; key[k] = v; if (slot[k]) { root.remove(slot[k]); slot[k].traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } slot[k] = mk() || null; if (slot[k]) root.add(slot[k]); };
  // 11-30 3차 대표님 「코드로 그리지 말고 똑같은 에셋 → 트리포 모델링」: 다은 카툰 그림 2장 → 트라이포 머리 모델(assets/p3d/pcat/closed·open.glb, 만드는 곳 tmp/tripo/popcat.mjs → gt/pcat-slim.mjs)
  //   머리 공간 그대로(귀 끝 폭 2.9 · 얼굴 앞 +Z) · 구 머리·머리카락·밴드·안경은 숨기고 모델 머리만 · 칠 때(pcatOpen) 벌린 입 모델로 갈아 끼움 · 모델이 오기 전(처음 1~2초)엔 아래 코드 머리
  const pcatGlb = () => { if (!opt.load || !opt.clone) return null; let e = GLB.get('#pcat'); if (!e) { e = { g: null }; GLB.set('#pcat', e);
      Promise.all(['closed', 'open'].map(k => opt.load('./assets/p3d/pcat/' + k + '.glb?v=1130a'))).then(a => { e.g = a.map(x => x.scene); for (const f of WAIT) f(); }, () => { e.bad = 1; }); }
    return e.g; };
  // 12-01 대표님 「프로필 이미지랑 거의 동일하게, 팝캣 했던 것처럼」: 선수 챌린지 상대 머리 = 다은 선수 머리 그림 → 트라이포 모델(assets/p3d/prohead/<선수>.glb, 만드는 곳 tmp/tripo/prohead.mjs → gt/prohead-slim.mjs)
  //   팝캣과 같이 구 머리·머리카락·밴드·안경을 숨기고 모델 머리만 (표정은 모델 그림 그대로) · 1201b: 텍스처 피부를 선수 피부색(look.skin)으로 밝게 (gt/prohead-skin.mjs)
  const proGlb = id => !opt.load || !opt.clone ? null : proLoad(opt.load, id).g;
  const mkPcat = G => { const g = new THREE.Group(); G.forEach((s, i) => { const r = opt.clone(s); r.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material = MAT('#ffffff', { map: o.material.map }); } }); r.visible = !i; g.add(r); }); return g; };
  // 11-30 대표님 「헤어밴드가 머리를 누르지 않게 · 머리가 밴드 위로」 → 2차 「이마에서 더 뚜렷하게」: 머리카락은 조이지 않고(BANDF 끔)
  //   밴드 앞쪽(얼굴 쪽 ±70°)은 지금 머리카락 겉면 바로 위에 얹어 앞머리 위로 또렷하게 · 옆·뒤로 갈수록 두피 바로 위(1.035)로 내려가 머리카락 밑에 숨어요
  const bandG = tf => { const B = new Float32Array(25), v = new THREE.Vector3(), mi = new THREE.Matrix4(), mm = new THREE.Matrix4();
    if (slot.hair) { slot.hair.updateMatrixWorld(true); mi.copy(slot.hair.matrixWorld).invert();
      slot.hair.traverse(o => { if (!o.isMesh || !o.geometry || o.material && o.material.side === THREE.BackSide) return; const P = o.geometry.attributes.position; mm.multiplyMatrices(mi, o.matrixWorld);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mm); const r = v.length(); if (r < .5) continue; const a = Math.atan2(v.x, v.z); if (Math.abs(a) > 1.25 || Math.abs(Math.acos(v.y / r) - tf(a)) > .1) continue;
          const k = Math.round((a + 1.25) / 2.5 * 24); if (r > B[k]) B[k] = r; } }); }
    const R = a => { const k = Math.round((Math.max(-1.25, Math.min(1.25, a)) + 1.25) / 2.5 * 24), h = Math.max(B[k], B[Math.max(0, k - 1)], B[Math.min(24, k + 1)]);
      return 1.035 + sm(.3, .65, Math.cos(a)) * Math.max(0, h + .025 - 1.035); };
    return cap(a => tf(a) + .1, R, a => tf(a) - .1, 96, 3); };
  // 12-01 대표님 「헤어밴드 디자인이랑 텍스트까지」: st.bandTex = { k, c(2048×64 캔버스, index.html hbFlat) } 가 있으면 띠에 무늬·로고 그림을 감아요
  //   u = 둘레(가운데 = 이마 정면) · v = 띠 폭(위 → 아래) · 그림은 k 로 한 번만 텍스처로 만들어 같이 써요
  const BTX = new Map();
  const bandTx = bt => { let t = BTX.get(bt.k); if (!t) { t = new THREE.CanvasTexture(bt.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; BTX.set(bt.k, t); } return t; };
  const bandUV = (g, nA, nT) => { const U = g.attributes.uv; for (let i = 0; i <= nA; i++) for (let j = 0; j <= nT; j++) U.setXY(i * (nT + 1) + j, i / nA, 1 - j / nT); U.needsUpdate = true; return g; };
  // st: { hairId, hairCol, hatId, band(색|null), bandTex({k,c}|null), acc, skin, faceKey, drawFace(ctx, cx, cy, hr) }
  function set(st) {
    const H = HAT[st.hatId], L = H ? H.lim : 9, PC = st.pcat ? pcatGlb() : st.proHead ? proGlb(st.proHead) : null;
    // 12-01 대표님 「이전 얼굴 잠깐씩 아예 안 보이게」: 선수 머리 모델을 받는 동안(PW)엔 예전 구 머리·머리카락·밴드·안경을 그리지 않아요 (받기 실패면 예전 머리)
    const PW = !PC && !st.pcat && !!st.proHead && !(GLB.get("#pro:" + st.proHead) || {}).bad;
    if (st.pcat) pcatHead(); else robotHead(!!st.robot);
    head.visible = !PC && !PW;
    put('hat', PW ? '#prow' : PC ? (st.pcat ? '#pcat' : '#pro:' + st.proHead) : (st.hatId || '') + '|' + (st.rc || ''), () => PW ? null : PC ? mkPcat(PC) : H ? H.f(st) : null);
    if (PC && st.pcat && slot.hat) { const op = !!st.pcatOpen; slot.hat.children[0].visible = !op; slot.hat.children[1].visible = op; }
    const F = H ? H.fit || null : null;   // 11-30 대표님 「헤어밴드가 머리를 누르지 않게 · 머리가 밴드 위로」: 밴드 둘레로 머리카락을 조이던 것(BANDF) 끔
    put('hair', PC || PW ? '#pcat' : (st.hairId || 'hair:std') + '|' + st.hairCol + '|' + L + '|' + (st.hatId || '') + '|' + (H ? '' : st.band ? 1 : 0), () => { if (PC || PW) return null; const f = HAIR[st.hairId] || HAIR['hair:std'], hc = st.hairCol || '#2a211e'; return (st.hairId !== 'hair:bald' && glbHair(st.hairId, hc, L, F)) || f(hc, L); });
    if (slot.hat && H && H.lift && !PC && !PW) { const k = (slot.hair ? slot.hair.uuid : '') + slot.hat.uuid; if (key.crY !== k) { key.crY = k; slot.hat.position.y = crownLift(slot.hair); } }
    put('band', H || PC || PW ? '' : (st.band || '') + (st.band && st.bandTex ? '|' + st.bandTex.k : '') + (st.band && slot.hair ? '|' + slot.hair.uuid : ''), () => !H && !PC && st.band ? (st.bandTex ? M(bandUV(bandG(line(1.08, 1.22, 1.4)), 96, 3), '#ffffff', { map: bandTx(st.bandTex) }) : M(bandG(line(1.08, 1.22, 1.4)), st.band)) : null);
    put('acc', PC || PW ? '' : st.acc || '', () => { if (PC || PW || st.acc !== 'acc:tyspecs') return null; const g = new THREE.Group(), c = '#7f8a9c';
      for (const s of [-1, 1]) { const p = dir(1.58, s * .4, 1.04), r = M(new THREE.TorusGeometry(.2, .035, 8, 28), c); r.position.copy(p); r.lookAt(p.clone().multiplyScalar(2)); g.add(r);
        const l = new THREE.Mesh(new THREE.CircleGeometry(.19, 24), new THREE.MeshBasicMaterial({ color: 0xebf5ff, transparent: true, opacity: .28 })); l.position.copy(p); l.lookAt(p.clone().multiplyScalar(2)); g.add(l); }
      const b = M(new THREE.CylinderGeometry(.025, .025, .22, 6), c); b.position.copy(dir(1.55, 0, 1.1)); b.rotation.z = PI / 2; g.add(b); return g; });
    if (key.face !== st.faceKey) { key.face = st.faceKey; const e = faceGet(st.faceKey, st.drawFace, st.headSkin || st.skin); e.up = 1; head.material.map = e.t; }
    if (st.faceWarm) for (const [k, f] of st.faceWarm()) if (!FCM.has(k)) { faceGet(k, f, st.headSkin || st.skin); break; }   // 안 칠 때 남은 표정 한 장씩
  }
  // 흔들림 계산(본 기반 물리 대신 관성 수식): 묶음 끝(tip)을 용수철로 원래 자리에 끌어당기고(k) 감쇠(d) → 머리가 움직이면 끝이 늦게 따라와 찰랑여요
  //   길이는 그대로 · 원래 방향에서 max 까지만 기울어요 · 프레임 간격이 .25초를 넘거나 한 번에 멀리 옮겨지면(장면 전환) 처음부터
  let last = 0; const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion();
  function tick(now) {
    const dt0 = last ? (now - last) / 1000 : 0; if (last && Math.abs(dt0) < .001) return; last = now; const rs = !(dt0 > 0 && dt0 < .25), dt = Math.min(dt0, 1 / 30);
    if (!slot.hair) return; root.updateMatrixWorld(true);
    slot.hair.traverse(g => { const u = g.userData.sw; if (!u) return; const pm = g.parent.matrixWorld;
      _p.copy(g.position).applyMatrix4(pm); _t.copy(g.position).add(u.tip).applyMatrix4(pm); const Lw = _t.distanceTo(_p); if (Lw < 1e-6) return;
      if (rs || !u.X || u.X.distanceTo(_t) > Lw * 3) { u.X = _t.clone(); u.V = new THREE.Vector3(); }
      else for (let s = 0; s < 2; s++) { const h = dt / 2; _a.copy(_t).sub(u.X).multiplyScalar(u.k).addScaledVector(u.V, -u.d); u.V.addScaledVector(_a, h); u.X.addScaledVector(u.V, h); u.X.sub(_p).setLength(Lw).add(_p); }
      _a.copy(u.X).applyMatrix4(_m.copy(pm).invert()).sub(g.position).normalize(); _q.setFromUnitVectors(_t.copy(u.tip).normalize(), _a);
      const an = 2 * Math.acos(Math.min(1, Math.abs(_q.w))); if (an > u.max) _q.slerp(_q0.identity(), 1 - u.max / an); g.quaternion.copy(_q); if (u.q0) { g.quaternion.multiply(u.q0); g.updateMatrixWorld(true); } });   // 11-30 모델 뼈: 쉬는 자세(q0) 위에 흔들림
  }
  const warm = R => { for (const e of FCM.values()) if (e.up !== (R.__gid || 1)) { e.up = R.__gid || 1; try { R.initTexture(e.t); } catch (er) { } return; } };   // 미리 그린 표정 한 장만 GPU에 올려요
  // 12-02 대표님 「아이폰에서 수시로 로고 화면」: 선수 한 명 몫의 부품을 버릴 때 이 부품만 쓰는 텍스처(얼굴·머리결)를 GPU 에서 내려요 — 안 하면 화면에서 빠져도 메모리에 남아요
  const free = () => { try { for (const e of FCM.values()) { e.t.dispose(); e.t.image.width = e.t.image.height = 0; } FCM.clear(); for (const t of [HTX, HTX2, CTX, CTXN, ftx]) t.dispose(); for (const t of [HTX, CTX, CTXN, ftx]) { t.image.width = t.image.height = 0; } } catch (e) { } };   // 12-02 3차: 캔버스 크기 0 (아이폰 캔버스 메모리)
  return { root, set, head, HAIR, HAT, tick, warm, free };
}

// ===== 몸 색 바꾸기 · 텍스처 색 재기 · 머리 구 맞추기 (p3d-stick.js 와 검사 페이지가 같이 써요) =====
export function mkRecolor(THREE) {
const RU = { uRc: { value: 0 }, uShirt: { value: new THREE.Color() }, uSleeve: { value: new THREE.Color() }, uShorts: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() },
  uShoe: { value: new THREE.Color() }, uSkin: { value: new THREE.Color() }, uHem: { value: -1e9 }, uUn: { value: 0 }, uShoeY: { value: -1e9 } /* 신발 윗선 높이(shoeLine) */, uShoeB: { value: 0 } /* 신발 바닥 높이 */, uShoeA: { value: new THREE.Color() }, uShoeS: { value: new THREE.Color() }, uShoeX: { value: 0 } /* 1 포인트 띠 있음 */, uShoeG: { value: 0 } /* 광택 */, uUm: { value: null } /* 구운 유니폼이 덮은 칸(uUm 겹 그림 알파)은 색 바꾸기 끔, 11-27 */, uPurL: { value: .05 }, uOrgL: { value: .2 }, uWhtL: { value: .8 }, uLegT: { value: -1e9 }, uLegB: { value: -1e9 } /* 11-30 짧은 치마: 이 높이 사이 다리(부위 3)는 맨살 (p3d-stick.js skirtSet) */ };
const HSV_GLSL = `float hue3(vec3 c, out float s) { float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn; s = mx > 1e-3 ? d / mx : 0.; if (d < 1e-4) return 0.;
  float h = mx == c.r ? mod((c.g - c.b) / d, 6.) : (mx == c.g ? (c.b - c.r) / d + 2. : (c.r - c.g) / d + 4.); return h / 6.; }\n`;
function recolor(sh) {
  Object.assign(sh.uniforms, RU);
  sh.vertexShader = 'attribute float aPart, aY;\nattribute vec2 aSh;\nvarying float vPart, vY;\nvarying vec2 vSh;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vY = aY; vSh = aSh;');   // aSh = 신발 안 위치(뒤꿈치 0 → 발끝 1, 옆 -1 ~ 1) · 없는 모델은 0
  sh.fragmentShader = 'varying float vPart, vY;\nvarying vec2 vSh;\nuniform float uRc, uHem, uShoeY, uPurL, uOrgL, uWhtL, uUn, uShoeB, uShoeX, uShoeG, uLegT, uLegB;\nuniform sampler2D uUm;\nuniform vec3 uShirt, uSleeve, uShorts, uTrim, uShoe, uSkin, uShoeA, uShoeS;\n' + HSV_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (uRc > .5 && !(uUn > .5 && texture2D(uUm, vMapUv).a > .5)) { vec3 c = diffuseColor.rgb; float s; float h = hue3(c, s), lum = dot(c, vec3(.2126, .7152, .0722));
    if (s > .3 && h > .62 && h < .92) diffuseColor.rgb = (vY <= uHem ? uShorts : (vPart > 1.5 && vPart < 2.5 ? uSleeve : (vPart < 3.5 ? uShirt : uShorts))) * clamp(mix(1., lum / uPurL, .3), .84, 1.12);
    else if (s > .4 && (h < .14 || h > .96)) diffuseColor.rgb = uTrim * clamp(mix(1., lum / uOrgL, .3), .84, 1.12);
    else if (s < .25 && lum > .3) { bool shoe = uShoeY > -1e8 ? vY < uShoeY : vPart > 3.5 && vPart < 4.5; float sh = clamp(mix(1., lum / uWhtL, .4), .82, 1.1);   /* 11-30 대표님 「옷 텍스쳐 깔끔하게」: 텍스처 결(트라이포 주름·얼룩)을 .55~1.5배 그대로 곱해 짙은 반바지가 금속처럼 번들거렸어요 → 결은 3~4할만 */
      if (!shoe) diffuseColor.rgb = uSkin * sh;
      else if (uShoeY > -1e8) {   // 11-30 대표님 「캐릭터 신발 디테일 살려줘」: 밑창(+먹선) · 포인트 띠 · 발목 테두리 · 광택
        float t = clamp((vY - uShoeB) / max(1e-4, uShoeY - uShoeB), 0., 1.); vec3 c3 = uShoe;
        float fw = vSh.x; vec3 dt = uShoeX > .5 ? uShoeA : uShoe * .5;   // 12-01 대표님 「실제 캐릭터 신발 디테일」: 앞코 · 신발끈 · 옆 곡선 띠 · 뒤꿈치 탭 (aSh 가 있는 모델만)
        if (t < .22) c3 = uShoeS; else if (t < .27) c3 = vec3(.16, .14, .18);
        else if (fw > .01 && fw > .86 && fw < .89 && t < .42) c3 = uShoe * .45;   // 앞코 경계선
        else if (fw > .01 && fw > .89 && t < .42) c3 = mix(uShoe, uShoeS, .85) * .92;   // 앞코
        // 12-01 대표님 「신발이 뭉개짐」: 신발끈 줄무늬(fract)·옆 곡선 띠는 작은 신발 면 위에서 부채꼴로 번져 뺌 — 큰 덩어리(앞코·뒤꿈치 탭)만
        else if (fw > .01 && fw < .12 && t > .45) c3 = dt;
        else if (fw <= .01 && uShoeX > .5 && t > .45 && t < .62) c3 = uShoeA;
        else if (t > .86) c3 = uShoe * .72;
        diffuseColor.rgb = c3 * sh + uShoeG * smoothstep(.62, .8, t) * smoothstep(.86, .8, t) * .35;
      } else diffuseColor.rgb = uShoe * sh; } }
  if (uRc > .5 && vPart > 2.5 && vPart < 3.5 && vY < uLegT && vY > uLegB) diffuseColor.rgb = uSkin * .97;   // 11-30 짧은 치마(여자 교복): 치마 아래 ~ 무릎은 맨살, 무릎 아래는 옷 그림(반스타킹) 그대로`);
}
return { RU, recolor };
}

export function texStats(img) {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.drawImage(img, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data;
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, A = { p: [0, 0, 0, 0, 0], o: [0, 0, 0, 0, 0], w: [0, 0, 0, 0, 0] };
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const r = lin(d[i]), gg = lin(d[i + 1]), b = lin(d[i + 2]), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dd = mx - mn, s = mx > 1e-3 ? dd / mx : 0, l = .2126 * r + .7152 * gg + .0722 * b;
    let h = 0; if (dd > 1e-4) { h = mx === r ? (((gg - b) / dd) % 6 + 6) % 6 : mx === gg ? (b - r) / dd + 2 : (r - gg) / dd + 4; h /= 6; }
    const k = s > .3 && h > .62 && h < .92 ? 'p' : s > .4 && (h < .14 || h > .96) ? 'o' : s < .25 && l > .3 ? 'w' : null; if (!k) continue; const a = A[k]; a[0] += r; a[1] += gg; a[2] += b; a[3] += l; a[4]++; }
  const avg = (a, df) => a[4] ? { c: [a[0] / a[4], a[1] / a[4], a[2] / a[4]], l: a[3] / a[4] } : df;
  return { p: avg(A.p, { c: [.12, .05, .4], l: .07 }), o: avg(A.o, { c: [.9, .3, .05], l: .4 }), w: avg(A.w, { c: [.9, .9, .9], l: .9 }) };
}

// 머리 구 맞추기: 머리 정점 중 꼭대기 쪽(위 25%)만으로 구를 맞춰요 — 머리 뼈에 붙은 정점엔 목·어깨 둘레가 섞여 상자로 재면 머리가 2배로 커져요(11-27 검사)
//   꼭대기에서 h 만큼 내려온 곳의 축 거리 d → 반지름 = (d² + h²) / 2h 의 가운데값
export function headFit(THREE, ps) {
  let top = -1e9, bot = 1e9; for (const q of ps) { top = Math.max(top, q.y); bot = Math.min(bot, q.y); } const band = (top - bot) * .25, up = ps.filter(q => q.y > top - band); if (up.length < 10) return null;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of up) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rs = [];
  for (const q of up) { const h = top - q.y, d2 = (q.x - cx) ** 2 + (q.z - cz) ** 2; if (h > band * .3) rs.push((d2 + h * h) / (2 * h)); }
  if (rs.length < 5) return null; rs.sort((a, b) => a - b); const r = rs[rs.length >> 1];
  return { c: new THREE.Vector3(cx, top - r, cz), r };
}

// 11-28 대표님 「신발 깔끔하게」: 신발 윗부분(발목 둘레·뒤꿈치)이 종아리 뼈에 붙어 있어 뼈로 나누면 신발 색과 다리 색이 들쭉날쭉 섞였어요 → 높이 한 줄로 나눠요
//   발 뼈 정점(aPart 4)으로 발 높이를 잡고, 그 위 다리의 가운데·굵기(rL)를 잰 뒤, 다리보다 1.3배 넘게 굵은 가장 높은 칸의 윗변 = 신발 윗선 (양발 중 낮은 쪽) · 못 재면 null(예전처럼 뼈로)
//   뼈 좌표는 정점(바인드) 좌표와 배율이 달라 쓰지 않아요
export function shoeLine(THREE, geo, bindMatrix) {
  const ys = geo.attributes.aY, P = geo.attributes.position, Pt = geo.attributes.aPart; if (!ys || !Pt) return null;
  const q = new THREE.Vector3(), V = []; let f0 = 1e9, f1 = -1e9;
  for (let i = 0; i < P.count; i++) { const k = Pt.getX(i); if (k !== 3 && k !== 4) continue; const y = ys.getX(i); if (k === 4) { f0 = Math.min(f0, y); f1 = Math.max(f1, y); } V.push(i); }
  const hF = f1 - f0; if (!(hF > 0)) return null; const md = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const A = []; for (const i of V) { const y = ys.getX(i); if (y > f1 + 2 * hF) continue; q.fromBufferAttribute(P, i).applyMatrix4(bindMatrix); A.push([q.x, y, q.z, i]); } if (A.length < 20) return null;
  // 양발이 벌어진 방향(x 또는 z — 이 모델은 바인드 좌표에서 z 로 벌어져 있어요)을 골라 왼발·오른발로 나눠요
  const mx = md(A.map(p => p[0])), mz = md(A.map(p => p[2])), sx = A.reduce((t, p) => t + Math.abs(p[0] - mx), 0), sz = A.reduce((t, p) => t + Math.abs(p[2] - mz), 0), ax = sx >= sz ? 0 : 2, m0 = ax ? mz : mx;
  const S = { L: [], R: [] }; for (const p of A) S[p[ax] < m0 ? 'L' : 'R'].push(p);
  let best = null;
  for (const k of ['L', 'R']) { const leg = S[k].filter(p => p[1] > f1 + hF && p[1] < f1 + 2 * hF); if (leg.length < 10) return null;
    const cx = md(leg.map(p => p[0])), cz = md(leg.map(p => p[2])), rd = p => Math.hypot(p[0] - cx, p[2] - cz), rs = leg.map(rd); const rL = md(rs.slice()) * .5 + rs.sort((x, y) => x - y)[Math.floor(rs.length * .9)] * .5;
    const N = 16, dy = (f1 + hF - f0) / N, Bk = Array.from({ length: N }, () => []); for (const p of S[k]) { const j = Math.floor((p[1] - f0) / dy); if (j >= 0 && j < N) Bk[j].push(rd(p)); }
    let top = -1e9; for (let j = 0; j < N; j++) { const r = Bk[j]; if (r.length < 6) continue; r.sort((x, y) => x - y); if (r[Math.floor(r.length * .75)] > rL * 1.3) top = f0 + (j + 2) * dy; }   // 신발 입구 테두리까지 한 칸 더 · 높이를 얇게 나눠 칸마다 굵기(75%)로 — 튀는 점 하나에 끌려가지 않게
    if (top < -1e8) return null; best = best == null ? top : Math.min(best, top); S[k].leg = [cx, cz]; }
  // 12-01 대표님 「실제 캐릭터 신발 디테일」: 발마다 뒤꿈치 → 발끝(0 → 1)과 옆(-1 ~ 1)을 정점에 적어 둬요(aSh) — 발끝 = 종아리 가운데에서 먼 쪽
  try { const fa = ax ? 0 : 2, SH = new Float32Array(P.count * 2);
    for (const k of ['L', 'R']) { const ft = S[k].filter(p => p[1] < best), lc = S[k].leg[fa ? 1 : 0]; if (ft.length < 10) continue;
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of ft) { a0 = Math.min(a0, p[fa]); a1 = Math.max(a1, p[fa]); b0 = Math.min(b0, p[ax]); b1 = Math.max(b1, p[ax]); }
      const toe = Math.abs(a1 - lc) > Math.abs(a0 - lc) ? a1 : a0, heel = toe === a1 ? a0 : a1, bc = (b0 + b1) / 2, bw = Math.max(1e-4, (b1 - b0) / 2);
      // 12-01 대표님 「신발이 뭉개짐」: 신발 점에만 값을 적으면 경계를 걸친 면에서 값이 0으로 번져 끈 줄무늬가 부채꼴로 퍼졌음 → 이 발 쪽 다리·신발 점 모두에 같은 식(위치에 대해 직선)으로 적어 면 안에서 그대로 이어지게
      for (const i of V) { q.fromBufferAttribute(P, i).applyMatrix4(bindMatrix); const p = [q.x, ys.getX(i), q.z]; if ((p[ax] < m0 ? 'L' : 'R') !== k) continue; SH[i * 2] = Math.max(.02, Math.min(1, (p[fa] - heel) / (toe - heel || 1e-4))); SH[i * 2 + 1] = (p[ax] - bc) / bw; } }
    geo.setAttribute('aSh', new THREE.BufferAttribute(SH, 2)); } catch (e) { }
  shoeLine.f0 = f0;   // 11-30 신발 바닥 높이(밑창·띠 위치 계산용, RU.uShoeB)
  return best;
}

// 셔츠 아랫단 높이: 보라(옷) 텍스처 칸 정점 중 몸통 뼈 쪽 아래 5% 와 골반·다리 뼈 쪽 가운데값의 중간 (바인드 좌표 y)
// 뼈 가중치로만 나누면 아랫단이 들쭉날쭉해서(11-27 검사) 이 높이 한 줄로 셔츠·반바지를 나눠요 (RU.uHem)
export function hemSplit(THREE, geo, bindMatrix, img) {
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, img.width, img.height).data;
  const ga = geo.attributes, P = ga.aPart, q = new THREE.Vector3(), up = [], lo = [], ys = new Float32Array(ga.position.count), pur = new Uint8Array(ga.position.count);
  for (let i = 0; i < ga.position.count; i++) { q.fromBufferAttribute(ga.position, i).applyMatrix4(bindMatrix); ys[i] = q.y;
    const px = Math.min(img.width - 1, Math.max(0, Math.floor(ga.uv.getX(i) * img.width))), py = Math.min(img.height - 1, Math.max(0, Math.floor(ga.uv.getY(i) * img.height))), k = (py * img.width + px) * 4, r = D[k], g = D[k + 1], b = D[k + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 20 || (mx - mn) / mx < .3 || !(b > r && b > g)) continue; pur[i] = 1; const c = P.getX(i); if (c === 1) up.push(q.y); else if (c === 3) lo.push(q.y); }
  if (up.length < 20 || lo.length < 20) return null; up.sort((a, b) => a - b); lo.sort((a, b) => a - b);
  const hem = (up[Math.floor(up.length * .05)] + lo[lo.length >> 1]) / 2;
  geo.setAttribute('aY', new THREE.BufferAttribute(ys, 1)); geo.userData.pur = pur; return hem;  // 셔츠·반바지는 픽셀마다 이 높이(aY)로 나눠요 — 정점으로 나누면 삼각형 안에서 경계가 들쭉날쭉해요
}
