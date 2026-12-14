/* game.js — 맞드라이브 아일랜드 0단계 시제품: 걷기 → 나무 베기(통나무) → 작업대 → 바닥·벽·문 만들기 → 격자에 짓기.
   시험용 주소 옵션: ?dbg (fps·좌표) · ?zoom (가까운 카메라, 동작 점검용) · ?shot=1 (캡처용: 저장 안 읽음, 시작 화면 바로 닫음) · ?demo=house (집 한 채 지어 둔 상태로 시작) */
import * as THREE from 'three';
import { createHero } from './hero.js?v=b2';
import { createWorld, createOutline, heightAt, edgeR, makePiece, PIECES, FLAT, WALK_R } from './world.js?v=b2';

const Q = new URLSearchParams(location.search), DBG = Q.has('dbg'), SHOT = Q.has('shot'), ZOOM = Q.has('zoom');
const SAVE_KEY = 'mdisland.v1';
const $ = id => document.getElementById(id);

/* ---------- 그리기 준비 ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#36c2e8');
const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(-6, 12, 7); scene.add(sun);
scene.add(new THREE.HemisphereLight('#dff6ff', '#9bd47a', 1.25));
const outline = createOutline(renderer);

const world = createWorld(scene);
const hero = createHero(scene);

/* ---------- 상태 ---------- */
const ITEMS = {
  log: { name: '통나무', icon: '🪵' }, branch: { name: '나뭇가지', icon: '🥢' }, stone: { name: '돌', icon: '🪨' }, fruit: { name: '열매', icon: '🍎' },
  floor: { name: '나무 바닥', icon: '🟫' }, stoneF: { name: '돌 바닥', icon: '⬜' }, wall: { name: '나무 벽', icon: '🧱' }, door: { name: '문', icon: '🚪' }, pick: { name: '곡괭이', icon: '⛏️' },
};
const S = { inv: {}, placed: [], x: 0, z: 1.5, h: 0, quest: 0, tick: 0 };
let started = false;
/* 작업대에서 만드는 것: 재료 → 결과 */
const RECIPES = [
  { out: 'floor', n: 2, cost: { log: 1 } },
  { out: 'wall', n: 1, cost: { log: 2 } },
  { out: 'door', n: 1, cost: { log: 2, branch: 1 } },
  { out: 'stoneF', n: 2, cost: { stone: 1 } },
  { out: 'pick', n: 1, cost: { log: 1, branch: 2 }, once: 1 },
];
/* 짓기 막대: 놓는 것 → 쓰는 가방 칸(작업대는 통나무 5개를 바로 씀) */
const BUILD = [
  { kind: 'bench', use: { log: 5 } }, { kind: 'floor', use: { floor: 1 } }, { kind: 'stone', use: { stoneF: 1 } }, { kind: 'wall', use: { wall: 1 } }, { kind: 'door', use: { door: 1 } },
];
/* 할 일 안내(0단계 한 바퀴) */
const QUESTS = [
  { t: '나무를 베어 통나무 5개 모으기', p: () => Math.min(1, (S.inv.log || 0) / 5), done: () => (S.inv.log || 0) >= 5 || S.placed.some(p => p.kind === 'bench') },
  { t: '🔨 짓기에서 작업대 놓기', p: () => 0, done: () => S.placed.some(p => p.kind === 'bench') },
  { t: '작업대에서 나무 바닥 만들기', p: () => 0, done: () => (S.inv.floor || 0) > 0 || S.placed.some(p => p.kind === 'floor') },
  { t: '나무 바닥 4칸 깔기', p: () => Math.min(1, S.placed.filter(p => p.kind === 'floor').length / 4), done: () => S.placed.filter(p => p.kind === 'floor').length >= 4 },
  { t: '벽이나 문 3개 세우기', p: () => Math.min(1, S.placed.filter(p => p.kind === 'wall' || p.kind === 'door').length / 3), done: () => S.placed.filter(p => p.kind === 'wall' || p.kind === 'door').length >= 3 },
  { t: '🎉 한 바퀴 완료! 마음껏 지어 보세요', p: () => 1, done: () => false },
];

/* ---------- 저장 ---------- */
let dirty = false, saveFail = false;
function save() {
  if (SHOT) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, inv: S.inv, placed: S.placed.map(p => ({ kind: p.kind, x: p.x, z: p.z, r: p.r })), x: S.x, z: S.z, h: S.h, quest: S.quest,
      trees: world.trees.map(t => [t.down ? 1 : 0, t.hp, Math.max(0, Math.round(t.regrow || 0))]), rocks: world.rocks.map(r => [r.down ? 1 : 0, r.hp, Math.max(0, Math.round(r.regrow || 0))]) }));
    dirty = false; if (saveFail) { saveFail = false; toast('💾 다시 저장했어요'); }
  } catch (e) {
    /* 저장 공간 부족 등: dirty 를 남겨 3초마다 다시 시도하고, 처음 실패할 때 한 번 알림 */
    if (!saveFail) { saveFail = true; toast('⚠️ 저장하지 못했어요 · 다시 시도 중'); }
  }
}
function load() {
  if (SHOT) return null;
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return d && d.v === 1 ? d : null; } catch (e) { return null; }
}

/* ---------- 지은 조각 ---------- */
const placedGroup = new THREE.Group(); scene.add(placedGroup);
/* 자리 열쇠: 바닥 f:칸 · 작업대 o:칸 · 벽/문 w:선(두 배 좌표) */
const keyOf = (kind, x, z) => kind === 'floor' || kind === 'stone' ? `f:${x}:${z}` : kind === 'bench' ? `o:${x}:${z}` : `w:${Math.round(x * 2)}:${Math.round(z * 2)}`;
function placeAdd(kind, x, z, r) {
  const g = makePiece(kind); g.position.set(x, 0, z); g.rotation.y = r * Math.PI / 2; placedGroup.add(g);
  const p = { kind, x, z, r, key: keyOf(kind, x, z), g, door: 0 }; S.placed.push(p); return p;
}
function placeRemove(p) {
  placedGroup.remove(p.g); p.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  S.placed.splice(S.placed.indexOf(p), 1);
}

/* ---------- 가방 화면 ---------- */
const bagEl = $('bag');
function drawBag(pop) {
  const order = ['log', 'branch', 'stone', 'fruit', 'floor', 'stoneF', 'wall', 'door', 'pick'];
  bagEl.innerHTML = order.filter(k => (S.inv[k] || 0) > 0 || k === 'log').map(k => `<div class="chip${k === pop ? ' pop' : ''}" data-k="${k}"><i>${ITEMS[k].icon}</i>${k === 'pick' ? '' : S.inv[k] || 0}</div>`).join('');
  if (pop) setTimeout(() => { const c = bagEl.querySelector(`[data-k="${pop}"]`); if (c) c.classList.remove('pop'); }, 160);
}
function give(k, n) { S.inv[k] = (S.inv[k] || 0) + n; toast(`${ITEMS[k].icon} ${ITEMS[k].name} +${n}`); drawBag(k); dirty = true; sfx('get'); }
const has = cost => Object.entries(cost).every(([k, n]) => (S.inv[k] || 0) >= n);
const pay = cost => { for (const [k, n] of Object.entries(cost)) S.inv[k] -= n; drawBag(); dirty = true; };
const costTxt = cost => Object.entries(cost).map(([k, n]) => `${ITEMS[k].icon}${ITEMS[k].name} ${S.inv[k] || 0}/${n}`).join(' · ');

const toastEl = $('toast');
function toast(t) { const d = document.createElement('div'); d.className = 'ol'; d.textContent = t; toastEl.appendChild(d); setTimeout(() => d.remove(), 1300); while (toastEl.children.length > 3) toastEl.firstChild.remove(); }

const qEl = $('quest');
function drawQuest() {
  while (S.quest < QUESTS.length - 1 && QUESTS[S.quest].done()) { S.quest++; if (started) { sfx('quest'); qEl.classList.add('done'); setTimeout(() => qEl.classList.remove('done'), 400); } dirty = true; }
  const q = QUESTS[S.quest];
  qEl.innerHTML = `<b>할 일 ${Math.min(S.quest + 1, QUESTS.length - 1)}/${QUESTS.length - 1}</b>${q.t}<div class="bar"><div style="width:${Math.round(q.p() * 100)}%"></div></div>`;
}

/* ---------- 소리(Web Audio 합성, 첫 터치에 켬) ---------- */
let AC = null, sndOn = true;
try { sndOn = localStorage.getItem('mdisland.snd') !== '0'; } catch (e) { }
function sfx(k) {
  if (!sndOn) return;
  try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.connect(g); g.connect(AC.destination);
  if (k === 'chop' || k === 'rock') {
    o.type = 'triangle'; o.frequency.setValueAtTime(k === 'chop' ? 210 : 420, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.start(t); o.stop(t + 0.17);
    const n = AC.createBufferSource(), b = AC.createBuffer(1, 2200, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = k === 'chop' ? 900 : 2600; const g2 = AC.createGain(); g2.gain.value = 0.3;
    n.buffer = b; n.connect(f); f.connect(g2); g2.connect(AC.destination); n.start(t);
  } else if (k === 'get') {
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + 0.06);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.start(t); o.stop(t + 0.23);
  } else if (k === 'place') {
    o.type = 'square'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.start(t); o.stop(t + 0.13);
  } else if (k === 'quest') {
    o.type = 'triangle'; [660, 880, 1175].forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.09));
    g.gain.setValueAtTime(0.14, t); g.gain.setValueAtTime(0.14, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.start(t); o.stop(t + 0.5);
  } else if (k === 'fall') {
    o.type = 'sawtooth'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); o.start(t); o.stop(t + 0.46);
  }
}

/* ---------- 나뭇조각 튀기기(입자) ---------- */
const chipG = new THREE.BoxGeometry(0.09, 0.09, 0.09), chips = [];
const chipMats = { wood: new THREE.MeshBasicMaterial({ color: '#d9a066' }), leaf: new THREE.MeshBasicMaterial({ color: '#4cc455' }), stone: new THREE.MeshBasicMaterial({ color: '#c3c7d0' }), dust: new THREE.MeshBasicMaterial({ color: '#f3e7c8' }) };
function burst(p, kind, n) {
  for (let i = 0; i < n; i++) {
    let c = chips.find(c => c.life <= 0);
    if (!c) { if (chips.length > 60) break; c = { m: new THREE.Mesh(chipG, chipMats.wood), v: new THREE.Vector3(), life: 0 }; scene.add(c.m); chips.push(c); }
    c.m.material = chipMats[kind]; c.m.visible = true; c.m.position.copy(p);
    c.v.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4); c.life = 0.6 + Math.random() * 0.4; c.m.scale.setScalar(0.6 + Math.random() * 0.8);
  }
}
function updChips(dt) {
  for (const c of chips) { if (c.life <= 0) continue; c.life -= dt; c.v.y -= 12 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 8; c.m.rotation.z += dt * 6;
    const gy = heightAt(c.m.position.x, c.m.position.z); if (c.m.position.y < gy + 0.04) { c.m.position.y = gy + 0.04; c.v.multiplyScalar(0.4); c.v.y = Math.abs(c.v.y) * 0.3; }
    if (c.life <= 0) c.m.visible = false; }
}

/* ---------- 입력: 조이스틱(왼쪽 아무 데나 끌기) + 키보드 ---------- */
const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, joyEl = $('joy'), knob = joyEl.firstElementChild, keys = {};
const uiHit = e => e.target.closest && e.target.closest('button,.bit,.card');
stage.addEventListener('pointerdown', e => {
  if (joy.id !== null || uiHit(e)) return;
  joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
  joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px'; joyEl.style.display = 'block'; knob.style.transform = '';
  $('hint').style.display = 'none';
});
addEventListener('pointermove', e => {
  if (e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy), R = 46;
  if (l > R) { dx *= R / l; dy *= R / l; }
  joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
});
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; joyEl.style.display = 'none'; };
addEventListener('pointerup', joyEnd); addEventListener('pointercancel', joyEnd);
addEventListener('keydown', e => {
  keys[e.code] = 1;
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') { actDown = true; doAction(); }
  if (e.code === 'KeyB') toggleBuild(); if (e.code === 'KeyR' && building) rotate(); if (e.code === 'Escape') closeAll();
});
addEventListener('keyup', e => { keys[e.code] = 0; if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') actDown = false; });

/* ---------- 행동: 가까운 나무·바위·작업대 ---------- */
let target = null, act = null, actDown = false;
const actB = $('actB');
actB.addEventListener('pointerdown', e => { e.preventDefault(); actDown = true; actB.classList.add('down'); doAction(); });
const actUp = () => { actDown = false; actB.classList.remove('down'); };
actB.addEventListener('pointerup', actUp); actB.addEventListener('pointerleave', actUp); actB.addEventListener('pointercancel', actUp);

function findTarget() {
  const fx = Math.sin(S.h), fz = Math.cos(S.h); let best = null, bs = 1e9;
  const consider = (o, kind, rad) => {
    const dx = o.x - S.x, dz = o.z - S.z, d = Math.hypot(dx, dz) - rad; if (d > 1.15) return;
    const front = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1); if (front < 0.2 && d > 0.35) return;
    const sc = d - front * 0.6; if (sc < bs) { bs = sc; best = { kind, o }; }
  };
  for (const t of world.trees) if (!t.down && t.grow >= 1 && t.fall <= 0) consider(t, 'tree', 0.3 * t.s);
  for (const r of world.rocks) if (!r.down && r.grow >= 1) consider(r, 'rock', 0.55 * r.base);
  for (const p of S.placed) if (p.kind === 'bench') consider(p, 'bench', 0.45);
  return best;
}
function actLabel() {
  if (building) { const g = ghostState(); return g.remove ? ['🗑️', '치우기', false] : ['✅', '놓기', !g.ok]; }
  if (!target) return ['✋', '—', true];
  if (target.kind === 'tree') return ['🪓', '베기', false];
  if (target.kind === 'rock') return (S.inv.pick ? ['⛏️', '캐기', false] : ['⛏️', '곡괭이 필요', true]);
  return ['🛠️', '만들기', false];
}
function doAction() {
  if (!started) return;
  if (building) { placeGhost(); return; }
  if (act || !target) return;
  if (target.kind === 'bench') { openCraft(); actDown = false; return; }
  if (target.kind === 'rock' && !S.inv.pick) { toast('작업대에서 ⛏️ 곡괭이를 만들어요'); actDown = false; return; }
  /* 대상 쪽으로 돌아서서 휘두름 */
  S.h = Math.atan2(target.o.x - S.x, target.o.z - S.z);
  act = { kind: target.kind === 'tree' ? 'axe' : 'pick', t: 0, dur: 0.72, hit: false, tg: target };
}
function hitTarget(tg) {
  const o = tg.o, p = new THREE.Vector3(o.x, (o.y || 0) + 0.9, o.z);
  if (tg.kind === 'tree') {
    o.hp--; o.shake = 1; burst(p, 'wood', 7); burst(p.clone().setY(p.y + 1.2), 'leaf', 4); sfx('chop');
    if (o.hp <= 0) {
      /* 마지막 타격 = 그 자리에서 쓰러짐·보상 확정 후 바로 저장(새로고침해도 다시 베이거나 보상을 잃지 않음). 쓰러지는 모습은 fall 연출만 */
      o.fall = 1; o.down = 1; o.regrow = 90; sfx('fall');
      give('log', o.s > 1.05 ? 3 : 2); if (o.fruit) give('fruit', o.fruit); if (Math.random() < 0.7) give('branch', 1); o.fruit = 0;
      dirty = true; save(); drawQuest(); return;
    } else if (Math.random() < 0.35) give('branch', 1);
  } else {
    o.hp--; o.shake = 1; burst(p.setY(p.y - 0.5), 'stone', 8); sfx('rock'); give('stone', 1);
    if (o.hp <= 0) { o.down = 1; o.regrow = 120; o.mesh.visible = false; burst(p, 'dust', 10); dirty = true; save(); return; }
  }
  dirty = true;
}

/* ---------- 만들기 판 ---------- */
const craftEl = $('craft');
function openCraft() { drawCraft(); craftEl.classList.add('on'); }
function drawCraft() {
  $('rcs').innerHTML = RECIPES.map((r, i) => {
    const owned = r.once && S.inv[r.out], ok = has(r.cost) && !owned;
    return `<div class="rc"><i>${ITEMS[r.out].icon}</i><div class="nm">${ITEMS[r.out].name}${r.n > 1 ? ' ×' + r.n : ''}<small class="${ok ? 'ok' : ''}">${owned ? '가지고 있어요' : costTxt(r.cost)}</small></div><button class="btn" data-i="${i}" ${ok ? '' : 'disabled'}>만들기</button></div>`;
  }).join('');
}
$('rcs').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b) return; const r = RECIPES[+b.dataset.i];
  if (!has(r.cost) || (r.once && S.inv[r.out])) return;
  pay(r.cost); give(r.out, r.n); drawCraft(); drawQuest();
});
$('craftX').onclick = () => craftEl.classList.remove('on');
craftEl.addEventListener('pointerdown', e => { if (e.target === craftEl) craftEl.classList.remove('on'); });

/* ---------- 짓기 ---------- */
let building = false, bSel = 0, bRot = 0, ghost = null, ghostKind = null;
const bbar = $('bbar'), bitems = $('bitems');
function drawBuildBar() {
  bitems.innerHTML = BUILD.map((b, i) => {
    const [k, n] = Object.entries(b.use)[0], cnt = b.kind === 'bench' ? `🪵${S.inv.log || 0}/5` : `${S.inv[k] || 0}개`;
    return `<div class="bit${i === bSel ? ' on' : ''}${has(b.use) ? '' : ' no'}" data-i="${i}"><i>${PIECES[b.kind].icon}</i>${PIECES[b.kind].name}<br>${cnt}</div>`;
  }).join('');
}
bitems.addEventListener('click', e => { const b = e.target.closest('.bit'); if (!b) return; bSel = +b.dataset.i; bRot = 0; drawBuildBar(); });
function toggleBuild() {
  building = !building; bbar.classList.toggle('on', building); $('buildB').style.visibility = building ? 'hidden' : '';
  if (building) { craftEl.classList.remove('on'); if (!has(BUILD[bSel].use)) { const i = BUILD.findIndex(b => has(b.use)); if (i >= 0) bSel = i; } drawBuildBar(); }
  else dropGhost();
}
/* 미리보기 지우기: 미리보기는 도형·복제 재질을 따로 가지므로 함께 해제(실제 조각의 공유 재질은 건드리지 않음) */
function dropGhost() { if (!ghost) return; scene.remove(ghost); ghost.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.ghost) o.material.dispose(); } }); ghost = null; ghostKind = null; }
function rotate() { bRot = (bRot + 1) % 4; sfx('place'); }
$('buildB').onclick = toggleBuild; $('bxB').onclick = toggleBuild; $('rotB').onclick = rotate;
function closeAll() { craftEl.classList.remove('on'); $('menu').classList.remove('on'); if (building) toggleBuild(); }

/* 놓을 자리: 바닥·작업대 = 앞 1.3m 칸, 벽·문 = 앞 1m 의 칸 사이 선(바라보는 쪽과 직각, 돌리기로 바꿈) */
function ghostSpot() {
  const b = BUILD[bSel], fx = Math.sin(S.h), fz = Math.cos(S.h);
  if (b.kind === 'wall' || b.kind === 'door') {
    const px = S.x + fx * 1.0, pz = S.z + fz * 1.0;
    let o = Math.abs(fz) >= Math.abs(fx) ? 0 : 1; if (bRot % 2) o = 1 - o;
    return o === 0 ? { x: Math.floor(px) + 0.5, z: Math.round(pz), r: 0 } : { x: Math.round(px), z: Math.floor(pz) + 0.5, r: 1 };
  }
  const px = S.x + fx * 1.3, pz = S.z + fz * 1.3;
  return { x: Math.floor(px) + 0.5, z: Math.floor(pz) + 0.5, r: b.kind === 'bench' ? (Math.round(-S.h / (Math.PI / 2)) + 2 + bRot) & 3 : 0 };
}
function ghostState() {
  const b = BUILD[bSel], sp = ghostSpot(), key = keyOf(b.kind, sp.x, sp.z), ex = S.placed.find(p => p.key === key);
  if (ex) return { ...sp, remove: ex, ok: true };
  let ok = Math.hypot(sp.x, sp.z) < FLAT - 0.6 && has(b.use);
  for (const t of world.trees) if (!t.down && Math.hypot(t.x - sp.x, t.z - sp.z) < 0.85) ok = false;
  for (const r of world.rocks) if (!r.down && Math.hypot(r.x - sp.x, r.z - sp.z) < 1.0) ok = false;
  if (b.kind !== 'floor' && b.kind !== 'stone' && pieceD({ kind: b.kind, x: sp.x, z: sp.z, r: sp.r }, S.x, S.z) < PR + 0.1) ok = false;   /* 선수와 겹치면 못 놓음 */
  return { ...sp, ok, why: !has(b.use) ? 'need' : '' };
}
const okMat = new THREE.MeshBasicMaterial({ color: '#7cff8a', transparent: true, opacity: 0.35, depthWrite: false }), noMat = new THREE.MeshBasicMaterial({ color: '#ff5a5a', transparent: true, opacity: 0.35, depthWrite: false });
const cellMark = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2), okMat); cellMark.visible = false; scene.add(cellMark);
function updGhost() {
  if (!building) { cellMark.visible = false; return; }
  const b = BUILD[bSel], g = ghostState();
  if (ghostKind !== b.kind) { dropGhost(); ghost = makePiece(b.kind, true); ghostKind = b.kind; scene.add(ghost); }
  ghost.position.set(g.x, 0.01, g.z); ghost.rotation.y = g.r * Math.PI / 2; ghost.visible = !g.remove;
  const wallish = b.kind === 'wall' || b.kind === 'door';
  cellMark.visible = true; cellMark.material = g.ok ? (g.remove ? noMat : okMat) : noMat;
  cellMark.position.set(g.x, 0.03, g.z); cellMark.rotation.y = g.r * Math.PI / 2; cellMark.scale.set(1, 1, wallish ? 0.22 : 1);
}
function placeGhost() {
  const b = BUILD[bSel], g = ghostState();
  if (g.remove) {
    const p = g.remove; placeRemove(p);
    const back = p.kind === 'bench' ? ['log', 5] : p.kind === 'stone' ? ['stoneF', 1] : [p.kind, 1];
    give(back[0], back[1]); burst(new THREE.Vector3(p.x, 0.5, p.z), 'dust', 8); drawBuildBar(); drawQuest(); return;
  }
  if (!g.ok) { toast(g.why === 'need' ? (b.kind === 'bench' ? '통나무 5개가 필요해요' : '작업대에서 먼저 만들어요') : '여기엔 놓을 수 없어요'); return; }
  pay(b.use); placeAdd(b.kind, g.x, g.z, g.r); sfx('place'); burst(new THREE.Vector3(g.x, 0.15, g.z), 'dust', 6); dirty = true;
  drawBuildBar(); drawQuest();
}

/* ---------- 메뉴 ---------- */
$('menuB').onclick = () => { $('sndB').textContent = sndOn ? '켬' : '끔'; $('menu').classList.add('on'); };
$('menuX').onclick = () => $('menu').classList.remove('on');
$('sndB').onclick = () => { sndOn = !sndOn; try { localStorage.setItem('mdisland.snd', sndOn ? '1' : '0'); } catch (e) { } $('sndB').textContent = sndOn ? '켬' : '끔'; };
$('resetB').onclick = () => { if (!confirm('섬을 처음 상태로 되돌릴까요?')) return; try { localStorage.removeItem(SAVE_KEY); } catch (e) { } location.reload(); };

/* ---------- 충돌: 선수 = 반지름 0.3 원 ---------- */
const PR = 0.3;
const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, k = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - ax - vx * k, pz - az - vz * k); };
/* 조각 p 가 점(px,pz) 에서 얼마나 떨어졌나: 벽·문 = 선분, 나머지 = 칸 가운데 */
const pieceD = (p, px, pz) => p.kind === 'wall' || p.kind === 'door' ? (p.r % 2 === 0 ? segD(px, pz, p.x - 0.5, p.z, p.x + 0.5, p.z) : segD(px, pz, p.x, p.z - 0.5, p.x, p.z + 0.5)) : Math.hypot(px - p.x, pz - p.z) - 0.45;
/* 나무·바위가 다시 자랄 자리를 선수나 지은 조각(바닥 제외)이 막고 있나 → 막히면 다시 자람을 미룸(갇힘 방지) */
function blocked(x, z, rad) {
  if (Math.hypot(S.x - x, S.z - z) < rad + PR + 0.15) return true;
  return S.placed.some(p => p.kind !== 'floor' && p.kind !== 'stone' && pieceD(p, x, z) < rad + 0.1);
}
function pushCircle(cx, cz, r) { const dx = S.x - cx, dz = S.z - cz, d = Math.hypot(dx, dz), m = r + PR; if (d < m && d > 1e-5) { S.x = cx + dx / d * m; S.z = cz + dz / d * m; } }
function pushSeg(ax, az, bx, bz, th) {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, k = Math.max(0, Math.min(1, ((S.x - ax) * vx + (S.z - az) * vz) / l2));
  pushCircle(ax + vx * k, az + vz * k, th);
}
function collide() {
  for (let it = 0; it < 3; it++) {
    for (const t of world.trees) if (!t.down || true) { if (t.fall > 0 && t.fall < 0.5) continue; pushCircle(t.x, t.z, (t.down || t.grow < 1 ? 0.22 : 0.3) * t.s); }
    for (const r of world.rocks) if (!r.down) pushCircle(r.x, r.z, 0.5 * r.base);
    for (const p of S.placed) {
      if (p.kind === 'bench') pushCircle(p.x, p.z, 0.42);
      else if (p.kind === 'wall') { if (p.r % 2 === 0) pushSeg(p.x - 0.5, p.z, p.x + 0.5, p.z, 0.08); else pushSeg(p.x, p.z - 0.5, p.x, p.z + 0.5, 0.08); }
      else if (p.kind === 'door') { /* 문틀 기둥만 막힘, 가운데는 지나감(문이 열림) */
        for (const s of [-0.43, 0.43]) p.r % 2 === 0 ? pushCircle(p.x + s, p.z, 0.08) : pushCircle(p.x, p.z + s, 0.08); }
    }
    /* 섬 밖(깊은 물)으로 못 나감 */
    const a = Math.atan2(S.z, S.x), rm = Math.min(WALK_R + 1.5, edgeR(a) - 1.3), r = Math.hypot(S.x, S.z);
    if (r > rm) { S.x *= rm / r; S.z *= rm / r; }
  }
}

/* ---------- 카메라: 위 뒤쪽 고정 각도(동물의 숲처럼), 부드럽게 따라감 ---------- */
const camT = new THREE.Vector3(), camL = new THREE.Vector3(), camW = new THREE.Vector3(), _v = new THREE.Vector3();
let camInit = false;
function placeCamera(dt) {
  /* 선수 자리에서 화면 가로로 약 11m, 세로로 약 13m 는 보이게 화각을 정함(세로 화면은 화각이 넓어짐) */
  const D = ZOOM ? 9 : 24, asp = innerWidth / innerHeight, vf = Math.max(2 * Math.atan(5.6 / 24), 2 * Math.atan(4.6 / 24 / asp));
  camera.fov = Math.min(56, vf * 180 / Math.PI);
  const y = heightAt(S.x, S.z);
  camT.set(S.x, y + D * 0.8, S.z + D * 0.6);
  const k = camInit ? 1 - Math.exp(-dt * 5) : 1; camInit = true;
  camera.position.lerp(camT, k);
  camL.lerp(camW.set(S.x, y + 0.7, S.z), k);
  camera.lookAt(camL); camera.updateProjectionMatrix();
}

/* ---------- 집 한 채(시험용 ?demo=house) ---------- */
function demoHouse() {
  S.inv = { log: 6, branch: 3, floor: 2, wall: 2, stone: 2 };
  placeAdd('bench', 3.5, -1.5, 2);
  for (let x = -2; x < 1; x++) for (let z = -4; z < -1; z++) placeAdd('floor', x + 0.5, z + 0.5, 0);
  for (let x = -2; x < 1; x++) placeAdd('wall', x + 0.5, -4, 0);
  placeAdd('wall', -1.5, -1, 0); placeAdd('door', -0.5, -1, 0); placeAdd('wall', 0.5, -1, 0);
  for (let z = -4; z < -1; z++) { placeAdd('wall', -2, z + 0.5, 1); placeAdd('wall', 1, z + 0.5, 1); }
  for (let x = 2; x < 5; x++) placeAdd('stone', x + 0.5, 0.5, 0);
  S.x = -0.4; S.z = 1.2; S.h = Math.PI; S.quest = 5;
}

/* ---------- 시작 ---------- */
const saved = load();
if (Q.get('demo') === 'house') demoHouse();
else if (saved) {
  Object.assign(S.inv, saved.inv || {}); S.x = saved.x || 0; S.z = saved.z ?? 1.5; S.h = saved.h || 0; S.quest = saved.quest || 0;
  for (const p of saved.placed || []) placeAdd(p.kind, p.x, p.z, p.r || 0);
  (saved.trees || []).forEach((d, i) => { const t = world.trees[i]; if (!t) return; t.down = d[0]; t.hp = d[1]; t.regrow = d[2]; if (t.down) world.updTree(t); });
  (saved.rocks || []).forEach((d, i) => { const r = world.rocks[i]; if (!r) return; r.down = d[0]; r.hp = d[1]; r.regrow = d[2]; r.mesh.visible = !r.down; });
}
drawBag(); drawQuest();
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  outline.resize();
}
addEventListener('resize', resize); resize();

let last = performance.now(), fpsN = 0, fpsT = 0, fps = 0, saveT = 0;
const dbg = $('dbg');
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (!started && hero.ready) { started = true; $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 520); }

  /* 이동: 조이스틱 = 화면 방향(카메라가 늘 북쪽을 보므로 위 = -z) */
  let ix = joy.x, iz = joy.y;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1; if (keys.KeyW || keys.ArrowUp) iz -= 1; if (keys.KeyS || keys.ArrowDown) iz += 1;
  let il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; il = 1; }
  const overlay = craftEl.classList.contains('on') || $('menu').classList.contains('on');
  let speed = 0;
  if (started && !overlay && !act && il > 0.12) {
    speed = il < 0.75 ? 1.7 * il / 0.75 : 1.7 + (il - 0.75) / 0.25 * 2.2;   /* 살짝 = 걷기, 끝까지 = 뛰기 */
    const want = Math.atan2(ix, iz); let d = want - S.h; d = Math.atan2(Math.sin(d), Math.cos(d)); S.h += d * Math.min(1, dt * 14);
    const ox = S.x, oz = S.z; S.x += Math.sin(want) * speed * dt; S.z += Math.cos(want) * speed * dt; collide();
    speed = Math.hypot(S.x - ox, S.z - oz) / dt;   /* 막히면 걸음도 느려짐 */
    dirty = true;
  }
  /* 도구질 */
  if (act) {
    act.t += dt / act.dur;
    if (!act.hit && act.t >= 0.52) { act.hit = true; hitTarget(act.tg); }
    if (act.t >= 1) { act = null; drawQuest(); }
  }
  if (!act && actDown && !building) { target = findTarget(); if (target && target.kind !== 'bench' && (target.kind === 'tree' || S.inv.pick)) doAction(); }
  if (!act) target = findTarget();

  /* 나무·바위: 흔들림, 쓰러짐, 다시 자람 */
  for (const tr of world.trees) {
    let ch = false;
    if (tr.shake > 0) { tr.shake = Math.max(0, tr.shake - dt * 2.5); ch = true; }
    if (tr.fall > 0) { tr.fall = Math.max(0, tr.fall - dt * 1.4); ch = true; if (tr.fall === 0) burst(_v.set(tr.x, tr.y + 0.4, tr.z), 'leaf', 8); }
    if (tr.down && tr.fall <= 0 && (tr.regrow -= dt) <= 0) { if (blocked(tr.x, tr.z, 0.3 * tr.s)) tr.regrow = 5; else { tr.down = 0; tr.grow = 0; tr.hp = 3; ch = true; } }
    if (!tr.down && tr.grow < 1) { tr.grow = Math.min(1, tr.grow + dt / 4); ch = true; }
    if (ch) world.updTree(tr);
  }
  for (const r of world.rocks) {
    if (r.shake > 0) { r.shake = Math.max(0, r.shake - dt * 3); r.mesh.position.x = r.x + Math.sin(r.shake * 50) * r.shake * 0.05; }
    if (r.down && (r.regrow -= dt) <= 0) { if (blocked(r.x, r.z, 0.5 * r.base)) r.regrow = 5; else { r.down = 0; r.hp = 3; r.grow = 0; r.mesh.visible = true; } }
    if (!r.down && r.grow < 1) { r.grow = Math.min(1, r.grow + dt / 2); r.mesh.scale.setScalar(r.base * r.grow); }
  }
  /* 문: 가까이 가면 열림 */
  for (const p of S.placed) if (p.kind === 'door') {
    const near = Math.hypot(S.x - p.x, S.z - p.z) < 1.1 ? 1 : 0; p.door += (near - p.door) * Math.min(1, dt * 8);
    const leaf = p.g.getObjectByName('leaf'); if (leaf) { leaf.rotation.y = p.door * 1.5; leaf.position.x = -0.36 + Math.cos(p.door * 1.5) * 0.36; leaf.position.z = Math.sin(p.door * 1.5) * 0.36; }
  }

  /* 선수 */
  const gy = heightAt(S.x, S.z);
  hero.root.position.set(S.x, gy, S.z); hero.root.rotation.y = S.h;
  hero.pose({ speed, act: act ? { kind: act.kind, t: act.t } : null }, t, dt);
  hero.tick(now);
  updChips(dt); updGhost();
  world.water.userData.U.t.value = t;

  /* 행동 단추 글자 */
  const [ic, lb, dim] = actLabel(); actB.firstElementChild.textContent = ic; actB.lastElementChild.textContent = lb; actB.classList.toggle('dim', dim);

  placeCamera(dt);
  outline.render(scene, camera);

  if ((saveT += dt) > 3) { saveT = 0; if (dirty) save(); if (started) drawQuest(); }
  if (DBG) { fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; } dbg.textContent = `${fps}fps · ${S.x.toFixed(1)},${S.z.toFixed(1)} · draw ${renderer.info.render.calls}`; }
}
requestAnimationFrame(frame);
if (SHOT) window.__S = S;
/* 캡처·점검용 손잡이 */
window.__isl = { S, hero, world, renderer, blocked: (x, z, r) => blocked(x, z, r), doAction: () => doAction(), toggleBuild: () => toggleBuild(), set bSel(v) { bSel = v; drawBuildBar(); }, get target() { return target; }, get act() { return act; } };
