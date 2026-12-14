# 맞드라이브 아일랜드 — 0단계 시제품

카툰 3D 힐링 생존 게임. three.js 0.169 (CDN importmap) · 빌드 없음, 정적 파일 그대로 올리면 됨.

- `index.html` 화면(홈 화면 hm2on 틀: 3px 잉크 테두리 · 딱딱한 그림자 · Black Han Sans)
- `game.js` 진행: 이동·충돌·베기/캐기·작업대 만들기·격자 짓기·할 일 안내·저장(localStorage `mdisland.v1`)
- `world.js` 섬 지형·바다·나무(InstancedMesh)·바위·짓는 조각 모양·바깥 윤곽선(깊이 차이)
- `hero.js` 맞드라이브 기본 선수(stick.glb + 3D 머리·헤어 std·유니폼 t8) + 서기·걷기·뛰기·도끼질 자세(뼈 겨누기 + 다리 IK)
- `p3d-parts.js`, `assets/p3d/` 맞드라이브 사본(커밋 12cc1232) — 원본은 고치지 않음

조작: 왼쪽 끌기 = 걷기(끝까지 = 뛰기) · 큰 단추 = 베기/캐기/만들기 · 🔨 짓기. PC: WASD · Space/E · B 짓기 · R 돌리기.

시험 주소 옵션: `?dbg` fps · `?zoom` 가까운 카메라 · `?shot=1` 저장 안 씀 · `?demo=house` 집 한 채 지어 둔 상태
로컬 실행: 이 폴더에서 `python3 -m http.server` → http://localhost:8000/
