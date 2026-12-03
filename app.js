// 一葉(ICHIYO) — 画面の動き(操作パネル・3Dプレビュー・書き出し)
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const Core = window.FrameCore;

  // 材料色: 店で手に入る、ふつうのマットPLAの色(メタリック系は粉入りPLAの控えめな光)
  const FINISHES = [
    { key: 'white', name: 'ホワイト', hex: '#F1EFEA' },
    { key: 'ivory', name: 'アイボリー', hex: '#E6DCC4' },
    { key: 'lightgray', name: 'ライトグレー', hex: '#B4B6B5' },
    { key: 'gray', name: 'グレー', hex: '#77797B' },
    { key: 'black', name: 'ブラック', hex: '#202021' },
    { key: 'wood', name: 'ウッド', hex: '#A8784C' },
    { key: 'brown', name: 'ブラウン', hex: '#6A4530' },
    { key: 'terracotta', name: 'テラコッタ', hex: '#B05A3F' },
    { key: 'red', name: 'レッド', hex: '#B3262C' },
    { key: 'orange', name: 'オレンジ', hex: '#DD6A22' },
    { key: 'yellow', name: 'イエロー', hex: '#E2B42A' },
    { key: 'green', name: 'グリーン', hex: '#3D7448' },
    { key: 'navy', name: 'ネイビー', hex: '#26365A' },
    { key: 'pink', name: 'ピンク', hex: '#D4668A' },
    { key: 'purple', name: 'パープル', hex: '#5D3F78' },
    { key: 'gold', name: 'ゴールド', hex: '#B8913F', metal: 0.45, rough: 0.48 },
    { key: 'bronze', name: 'ブロンズ', hex: '#8C6B3C', metal: 0.45, rough: 0.5 },
    { key: 'silver', name: 'シルバー', hex: '#A8ACB0', metal: 0.45, rough: 0.46 },
  ];
  for (const f of FINISHES) { f.metal = f.metal || 0; f.rough = f.rough || 0.78; }
  const LEGACY_FINISH = { antique: 'bronze', walnut: 'brown', sakura: 'pink', sora: 'navy', mint: 'green' };
  // オリジナル: 自分で選んだ色(最近の6色をこのブラウザに覚えておく)
  const RECENT_KEY = 'inframe-colors';
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((c) => /^[0-9a-f]{6}$/i.test(c)).slice(0, 6); } catch (e) { recent = []; }
  function currentFinish() {
    if (state.finish === 'custom' && /^[0-9a-f]{6}$/i.test(state.color || '')) return { key: 'custom', name: 'オリジナル #' + state.color.toUpperCase(), hex: '#' + state.color, metal: 0, rough: 0.78 };
    return FINISHES.find((x) => x.key === (LEGACY_FINISH[state.finish] || state.finish)) || FINISHES[0];
  }
  const BAND_JA = { beadReel: '玉', pearls: '真珠', leafTongue: '葉', eggDart: '卵と矢', rope: 'なわ目', flutes: '溝', seigaiha: '波', rinceau: '唐草', popCharms: 'ハートと花', acanthusBand: 'アカンサス', baroqueLeafRun: '流れるアカンサス', eggDartBaroque: '卵と矢', baroqueGadroon: 'ねじり縁', chevron: '山形', popField: 'ハートと花', rocoUnit: '渦と小花', rocoLeafEdge: '葉の縁', decoFlutes: '縦溝', decoChevron: '山形' };
  const STYLE_DEFAULTS = {
    classic: { frameW: 26, relief: 11, finish: 'gold' },
    baroque: { frameW: 32, relief: 13, finish: 'bronze' },
    deco: { frameW: 24, relief: 10, finish: 'black' },
    wa: { frameW: 24, relief: 8, finish: 'wood' },
    gallery: { frameW: 18, relief: 9, finish: 'white' },
    karakusa: { frameW: 30, relief: 10, finish: 'gold' },
    polaroid: { frameW: 12, relief: 10, finish: 'white', overlap: 2 },
    rococo: { frameW: 30, relief: 12, finish: 'ivory' },
    pop: { frameW: 24, relief: 10, finish: 'pink' },
  };

  const state = Object.assign({}, Core.DEFAULTS, { sizeKey: 'L', finish: 'gold', view: 'wall', paperUnit: 'mm', paperKind: 'plain' });
  // 紙の厚みの単位。state.paper はいつも mm で持ち、入力欄だけを選んだ単位で見せる
  // 重さの単位(坪量・連量)は、紙の種類ごとの密度で厚みに直す(目安)
  const PAPER_DENSITY = { plain: 0.8, coated: 1.05 };   // g/cm³
  const PAPER_UNITS = {
    mm: { label: 'mm', step: 0.01, digits: 2, per: 1 },
    um: { label: 'μm', step: 5, digits: 0, per: 0.001 },
    mil: { label: 'mil・pt(1/1000 インチ)', step: 0.5, digits: 1, per: 0.0254 },
    gsm: { label: 'g/m²(坪量)', step: 5, digits: 0, gsm: 1 },
    kg46: { label: 'kg(四六判の連量)', step: 5, digits: 0, gsm: 1 / (0.788 * 1.091) },   // 788×1091 mm を 1000 枚
    kgKiku: { label: 'kg(菊判の連量)', step: 5, digits: 0, gsm: 1 / (0.636 * 0.939) },   // 636×939 mm を 1000 枚
  };
  function paperToMm(v, unit) {
    const u = PAPER_UNITS[unit] || PAPER_UNITS.mm;
    return u.gsm ? v * u.gsm / PAPER_DENSITY[state.paperKind] / 1000 : v * u.per;
  }
  function paperFromMm(mm, unit) {
    const u = PAPER_UNITS[unit] || PAPER_UNITS.mm;
    return u.gsm ? mm * 1000 * PAPER_DENSITY[state.paperKind] / u.gsm : mm / u.per;
  }
  const SLIDERS = {
    frameW: (v) => `${v} mm`, relief: (v) => `${(+v).toFixed(1)} mm`, overlap: (v) => `${(+v).toFixed(1)} mm`,
    clearance: (v) => `${(+v).toFixed(2)} mm`, paper: (v) => `${(+v).toFixed(2)} mm`, cover: (v) => `${(+v).toFixed(1)} mm`, fit: (v) => `${(+v).toFixed(2)} mm`,
  };

  // ---- URL に設定を残す(共有用) ----
  const HASH_KEYS = ['photoW', 'photoH', 'style', 'frameW', 'relief', 'overlap', 'clearance', 'paper', 'paperUnit', 'paperKind', 'cover', 'fit', 'stand', 'hanger', 'finish', 'color', 'bedW', 'bedH'];
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    for (const k of HASH_KEYS) {
      if (!h.has(k)) continue;
      const v = h.get(k);
      if (k === 'style' || k === 'finish' || k === 'color') state[k] = v;
      else if (k === 'paperUnit') { if (PAPER_UNITS[v]) state[k] = v; }
      else if (k === 'paperKind') { if (PAPER_DENSITY[v]) state[k] = v; }
      else if (k === 'stand' || k === 'hanger') state[k] = v === '1';
      else if (!isNaN(+v)) state[k] = +v;
    }
    if (h.has('bed') && !h.has('bedW')) state.bedW = state.bedH = +h.get('bed');
    state.sizeKey = matchSize();
    // 紙の厚みが無い URL は、サイズの目安を入れる。古い「皿の深さ(stack)」はカバーの厚みに直す
    const size = Core.SIZES.find((s) => s.key === state.sizeKey);
    if (!h.has('paper') && size) state.paper = size.paper;
    if (h.has('stack') && !h.has('cover')) state.cover = Math.max(0, Math.round((+h.get('stack') - state.paper) * 10) / 10);
  }
  function writeHash() {
    const h = new URLSearchParams();
    for (const k of HASH_KEYS) if (state[k] !== undefined && !(k === 'color' && state.finish !== 'custom')) h.set(k, typeof state[k] === 'boolean' ? (state[k] ? '1' : '0') : state[k]);
    history.replaceState(null, '', '#' + h.toString());
  }
  function matchSize() {
    for (const s of Core.SIZES) {
      if ((s.w === state.photoW && s.h === state.photoH) || (s.h === state.photoW && s.w === state.photoH)) return s.key;
    }
    return null;
  }

  // ---- パネル ----
  function renderSizes() {
    const box = $('sizeChips');
    box.innerHTML = '';
    for (const s of Core.SIZES) {
      const b = document.createElement('button');
      b.dataset.v = s.key;
      b.innerHTML = `${s.name}<small>${s.land ? `${s.h}×${s.w}` : `${s.w}×${s.h}`}</small>`;
      b.addEventListener('click', () => {
        // ふだんは今の向きを保つ。横で使うのがふつうのサイズ(land)は、ほかのサイズから選んだときだけ横にする
        const landscape = s.land && state.sizeKey !== s.key ? true : state.photoW > state.photoH;
        state.photoW = landscape ? s.h : s.w; state.photoH = landscape ? s.w : s.h;
        if (s.w === s.h) { state.photoW = s.w; state.photoH = s.h; }
        if (state.sizeKey !== s.key) state.paper = s.paper;     // 別のサイズにしたときだけ、厚みの目安を入れ直す
        state.sizeKey = s.key; sync(); rebuild(true);
      });
      box.appendChild(b);
    }
  }
  function renderStyles() {
    const box = $('styleCards');
    box.innerHTML = '';
    for (const [key, st] of Object.entries(Core.STYLES)) {
      const b = document.createElement('button');
      b.dataset.v = key;
      b.innerHTML = `<img src="../thumbs/${key}.png" alt="" loading="lazy"><span>${st.name}</span><small>${st.en}</small>`;
      b.addEventListener('click', () => {
        state.style = key;
        Object.assign(state, STYLE_DEFAULTS[key]);
        sync(); applyFinish(); writeHash(); rebuild(true);
      });
      box.appendChild(b);
    }
  }
  function swatch(f) {
    const b = document.createElement('button');
    b.dataset.v = f.key; b.title = f.name; b.setAttribute('aria-label', f.name);
    b.style.background = f.metal > 0
      ? `linear-gradient(135deg, rgba(255,255,255,.38), rgba(255,255,255,0) 45%, rgba(0,0,0,.22)), ${f.hex}`
      : `linear-gradient(160deg, rgba(255,255,255,.10), rgba(0,0,0,.10)), ${f.hex}`;
    return b;
  }
  function pickCustom(hex) {
    state.finish = 'custom'; state.color = hex.replace('#', '').toLowerCase();
    recent = [state.color].concat(recent.filter((c) => c !== state.color)).slice(0, 6);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (e) { /* 覚えられなくても動く */ }
  }
  function renderSwatches() {
    const box = $('swatches');
    box.innerHTML = '';
    for (const f of FINISHES) {
      const b = swatch(f);
      b.addEventListener('click', () => { state.finish = f.key; sync(); applyFinish(); writeHash(); });
      box.appendChild(b);
    }
    const own = $('ownColors');
    own.innerHTML = '';
    for (const c of recent) {
      const b = swatch({ key: 'c' + c, name: '#' + c.toUpperCase(), hex: '#' + c, metal: 0 });
      b.addEventListener('click', () => { pickCustom(c); renderSwatches(); sync(); applyFinish(); writeHash(); });
      own.appendChild(b);
    }
    const add = document.createElement('label');
    add.className = 'add'; add.title = '色を選ぶ';
    add.innerHTML = '<input type="color" aria-label="オリジナルの色を選ぶ"><span>+</span>';
    const inp = add.querySelector('input');
    inp.value = '#' + (state.color || 'b08d57');
    inp.addEventListener('input', () => { state.finish = 'custom'; state.color = inp.value.slice(1); applyFinish(); syncFinishName(); });
    inp.addEventListener('change', () => { pickCustom(inp.value); renderSwatches(); sync(); applyFinish(); writeHash(); });
    own.appendChild(add);
  }
  function syncFinishName() { $('finishName').textContent = currentFinish().name; }
  const press = (box, v) => { for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
  function fill(el) { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); }
  function sync() {
    for (const k of Object.keys(SLIDERS)) { $(k).value = state[k]; $(k + '_o').textContent = SLIDERS[k](state[k]); fill($(k)); }
    $('photoW').value = state.photoW; $('photoH').value = state.photoH;
    syncPaper();
    press($('sizeChips'), state.sizeKey || '');
    press($('styleCards'), state.style);
    press($('swatches'), LEGACY_FINISH[state.finish] || state.finish);
    press($('ownColors'), state.finish === 'custom' ? 'c' + state.color : '');
    syncFinishName();
    $('styleDesc').textContent = Core.STYLES[state.style].desc;
    $('stand').checked = state.stand; $('hanger').checked = state.hanger;
    const key = `${state.bedW}x${state.bedH}`;
    const known = Array.from($('bed').options).some((o) => o.value === key);
    $('bed').value = known && !state.bedCustom ? key : 'custom';
    $('bedCustom').hidden = $('bed').value !== 'custom';
    $('bedW').value = state.bedW; $('bedH').value = state.bedH;
  }
  function syncPaper() {
    const u = PAPER_UNITS[state.paperUnit];
    $('paperUnit').value = state.paperUnit; $('paperKind').value = state.paperKind;
    $('paperVal').step = u.step;
    $('paperVal').value = +paperFromMm(state.paper, state.paperUnit).toFixed(u.digits);
    $('paperKind').hidden = $('paperNote').hidden = !u.gsm;
  }
  for (const [k, u] of Object.entries(PAPER_UNITS)) $('paperUnit').add(new Option(u.label, k));
  $('paperVal').addEventListener('change', () => {
    const v = +$('paperVal').value;
    if (v > 0) state.paper = Math.round(Math.max(0.05, Math.min(3, paperToMm(v, state.paperUnit))) * 1000) / 1000;
    sync(); rebuild();
  });
  $('paperUnit').addEventListener('change', () => { state.paperUnit = $('paperUnit').value; syncPaper(); writeHash(); });
  // 紙の種類を変えたら、入れた重さはそのままにして厚みを計算し直す
  $('paperKind').addEventListener('change', () => {
    const v = +$('paperVal').value;
    state.paperKind = $('paperKind').value;
    if (v > 0) state.paper = Math.round(Math.max(0.05, Math.min(3, paperToMm(v, state.paperUnit))) * 1000) / 1000;
    sync(); rebuild();
  });
  $('paper').addEventListener('input', () => { state.paper = +$('paper').value; syncPaper(); });
  for (const k of Object.keys(SLIDERS)) {
    $(k).addEventListener('input', () => { state[k] = +$(k).value; $(k + '_o').textContent = SLIDERS[k](state[k]); fill($(k)); rebuild(); });
  }
  for (const k of ['photoW', 'photoH']) {
    $(k).addEventListener('change', () => { state[k] = Math.max(30, Math.min(420, +$(k).value || 100)); state.sizeKey = matchSize(); sync(); rebuild(true); });
  }
  $('rotate').addEventListener('click', () => { [state.photoW, state.photoH] = [state.photoH, state.photoW]; sync(); rebuild(true); });
  $('stand').addEventListener('change', () => { state.stand = $('stand').checked; rebuild(); });
  $('hanger').addEventListener('change', () => { state.hanger = $('hanger').checked; rebuild(); });
  $('bed').addEventListener('change', () => {
    const v = $('bed').value;
    state.bedCustom = v === 'custom';
    if (!state.bedCustom) { const [w, h] = v.split('x').map(Number); state.bedW = w; state.bedH = h; }
    sync(); rebuild();
  });
  for (const k of ['bedW', 'bedH']) $(k).addEventListener('change', () => { state[k] = Math.max(100, Math.min(600, +$(k).value || 256)); rebuild(); });

  // ---- 3D ----
  const stage = $('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xfff4e0, 1.1);
  key.position.set(-0.5, 1, 1.4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.15));
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 10000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.addEventListener('change', () => { needsRender = true; });

  const frameMat = new THREE.MeshStandardMaterial({ color: '#C9A24B', metalness: 0.85, roughness: 0.32 });
  const trayMat = new THREE.MeshStandardMaterial({ color: '#8C8174', metalness: 0, roughness: 0.8 });
  const photoMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 });
  // 壁に落ちるやわらかい影(四角をぼかした絵)
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.filter = 'blur(18px)';
    g.fillStyle = 'rgba(60,35,20,0.9)';
    g.fillRect(44, 44, 168, 168);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.32, depthWrite: false });
  let root = new THREE.Group();
  let floatBody = null, floatShadow = null;
  scene.add(root);
  let last = null;
  let needsRender = true;

  function applyFinish() {
    const f = currentFinish();
    frameMat.color.set(f.hex).convertSRGBToLinear(); frameMat.metalness = f.metal; frameMat.roughness = f.rough; frameMat.envMapIntensity = f.metal > 0 ? 1 : 0.55;
    trayMat.color.set(f.hex).offsetHSL(0, 0, -0.06).convertSRGBToLinear(); trayMat.roughness = 0.8;
    needsRender = true;
  }

  // 写真の見本(画像が無いときの絵): 夕方の海
  function sampleTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 300);
    sky.addColorStop(0, '#2F4C6E'); sky.addColorStop(0.6, '#D98F5C'); sky.addColorStop(1, '#F2C27D');
    g.fillStyle = sky; g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#F7DDA0'; g.beginPath(); g.arc(300, 270, 36, 0, Math.PI * 2); g.fill();
    const sea = g.createLinearGradient(0, 300, 0, 512);
    sea.addColorStop(0, '#3E5B73'); sea.addColorStop(1, '#1D2C3B');
    g.fillStyle = sea; g.fillRect(0, 300, 512, 212);
    g.globalAlpha = 0.5; g.fillStyle = '#F2C27D';
    for (let i = 0; i < 26; i++) g.fillRect(300 - 50 + Math.sin(i * 1.7) * 30, 306 + i * 7, 100 - i * 2.5, 2);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  let photoTex = sampleTexture();
  let photoAspect = 1;
  photoMat.map = photoTex;

  function geom(mesh, sharp) {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    if (sharp) g = g.toNonIndexed(); // 平らな板は角を立てて見せる
    g.computeVertexNormals();
    return g;
  }
  function fitPhotoUV(geo, w, h) {
    // 画像を写真の枠いっぱいに(はみ出す分は切る)
    const uv = geo.attributes.uv;
    const ra = w / h;
    let su = 1, sv = 1;
    if (photoAspect > ra) su = ra / photoAspect; else sv = photoAspect / ra;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * su, 0.5 + (uv.getY(i) - 0.5) * sv);
    uv.needsUpdate = true;
  }

  function show(result, reframe) {
    const old = root;
    root = new THREE.Group();
    floatBody = null; floatShadow = null;
    const { p, L } = result;
    const ofKind = (k) => result.parts.filter((x) => x.kind === k);
    if (state.view === 'parts') {
      // 刷る向きで並べる
      const arr = Core.arrange(result);
      const inner = new THREE.Group();
      for (const it of arr) {
        const m = new THREE.Mesh(geom(it.mesh, !it.name.startsWith('front') || Core.STYLES[state.style].flat), it.name.startsWith('front') ? frameMat : trayMat);
        m.position.set(it.place[0], it.place[1], it.place[2]);
        inner.add(m);
      }
      const c = new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3());
      inner.position.set(-c.x, -c.y, 0);
      root.add(inner);
      root.rotation.x = -Math.PI / 2;
    } else {
      // 額そのもの(影は壁に残して、額だけ宙に浮かせる)
      const body = new THREE.Group();
      body.userData.float = Math.max(L.outerW, L.outerH);
      for (const part of ofKind('front')) body.add(new THREE.Mesh(geom(part.mesh, Core.STYLES[state.style].flat), frameMat));
      for (const part of ofKind('back')) {
        const back = new THREE.Mesh(geom(part.mesh, true), trayMat);
        back.position.z = -L.trayT - 0.01;
        body.add(back);
      }
      root.add(body);
      floatBody = body;
      const pg = new THREE.PlaneGeometry(p.photoW, p.photoH);
      fitPhotoUV(pg, p.photoW, p.photoH);
      const photo = new THREE.Mesh(pg, photoMat);
      photo.position.z = -0.35;
      body.add(photo);
      // 壁に落ちる影
      const sh = new THREE.Mesh(new THREE.PlaneGeometry((L.outerW + 30) * 1.5, (L.outerH + 30) * 1.5), shadowMat);
      sh.position.set(6, -12, -L.trayT - 2);
      sh.userData.base = sh.position.clone();
      root.add(sh);
      floatShadow = sh;
    }
    scene.remove(old);
    old.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    scene.add(root);
    if (reframe) frameCamera(result);
    needsRender = true;
  }

  function frameCamera(result) {
    const { L } = result;
    const r = Math.max(L.outerW, L.outerH);
    if (state.view === 'wall') {
      const t = Math.tan(camera.fov * Math.PI / 360);
      const d = Math.max(L.outerH, L.outerW / camera.aspect) / (2 * t) * 1.75;
      // 狭い画面では、下の札にかからないよう少し上に
      const lift = camera.aspect < 0.8 ? -L.outerH * 0.12 : 0;
      camera.position.set(-d * 0.15, -d * 0.1 + lift, d);
      controls.target.set(0, lift - L.E / 2, 0);
      camera.position.y -= L.E / 2;
    } else if (state.view === 'corner') {
      camera.position.set(L.outerW / 2 - L.W * 0.2 - 40, -L.outerH / 2 - 60, 120);
      controls.target.set(L.outerW / 2 - L.W * 0.9, -L.outerH / 2 + L.W * 0.9, 0);
    } else {
      const bb = new THREE.Box3().setFromObject(root);
      const sz = bb.getSize(new THREE.Vector3());
      const d = Math.max(sz.x / camera.aspect, sz.z) * 1.9;
      camera.position.set(0, d * 0.95, d * 0.75);
      controls.target.set(0, 0, 0);
    }
    camera.near = 1; camera.far = r * 40;
    camera.updateProjectionMatrix();
    controls.update();
  }

  function resize() {
    const cv = renderer.domElement;
    const w = cv.clientWidth || stage.clientWidth, h = cv.clientHeight || stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needsRender = true;
  }
  window.addEventListener('resize', resize);
  // 浮遊: 飾る画面だけ、ゆっくり(7〜13秒周期)ほんの少し漂わせる。
  // 触っている間と、動きを減らす設定の人には止める。
  let holding = false, floatAmt = 0;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  controls.addEventListener('start', () => { holding = true; });
  controls.addEventListener('end', () => { holding = false; });
  function drift(now) {
    if (!floatBody) return;
    const want = state.view === 'wall' && !holding && !(reduceMotion && reduceMotion.matches) ? 1 : 0;
    floatAmt += (want - floatAmt) * 0.03; // 止めるときも、すっと収まる
    if (floatAmt < 0.001 && want === 0) { if (floatBody.position.y !== 0) { floatBody.position.set(0, 0, 0); floatBody.rotation.set(0, 0, 0); needsRender = true; } return; }
    const t = now / 1000, k = floatAmt, A = floatBody.userData.float * 0.012;
    const w = (sec) => Math.PI * 2 / sec;
    floatBody.position.set(A * 0.25 * Math.sin(w(13) * t + 1.3) * k, A * Math.sin(w(7) * t) * k, A * 0.6 * (1 + Math.sin(w(9.5) * t + 0.8)) * k);
    floatBody.rotation.set(0.010 * Math.sin(w(9) * t + 0.6) * k, 0.016 * Math.sin(w(11) * t) * k, 0.004 * Math.sin(w(13) * t + 2) * k);
    if (floatShadow) {
      // 浮くほど影は少し広く、淡く
      const lift = floatBody.position.z / (A * 1.2 || 1);
      floatShadow.scale.setScalar(1 + 0.03 * lift);
      floatShadow.position.y = floatShadow.userData.base.y - 2 * lift;
      shadowMat.opacity = 0.32 - 0.06 * lift;
    }
    needsRender = true;
  }
  function loop(now) {
    controls.update();
    drift(now || 0);
    if (needsRender) { renderer.render(scene, camera); needsRender = false; }
    requestAnimationFrame(loop);
  }

  // ---- 組み立て ----
  let timer = 0;
  function rebuild(reframe) {
    clearTimeout(timer);
    $('busy').classList.add('on');
    timer = setTimeout(() => {
      const t0 = performance.now();
      try {
        last = Core.build(state);
      } catch (e) {
        console.error(e);
        $('busy').textContent = 'error';
        return;
      }
      show(last, reframe);
      report(last, performance.now() - t0);
      writeHash();
      $('busy').classList.remove('on');
    }, 60);
  }

  function report(r) {
    const { p, L } = r;
    const st = Core.STYLES[p.style];
    const size = Core.SIZES.find((s) => s.key === state.sizeKey);
    $('capTitle').textContent = `${st.name}　${st.en}`;
    $('capMeta').textContent = `${size ? size.name + ' ' : ''}${p.photoW} × ${p.photoH} mm ／ 外寸 ${L.outerW.toFixed(0)} × ${L.outerH.toFixed(0)} mm` + (r.split.front > 1 ? ` ／ 前枠${r.split.front}分割` : '');
    $('capFit').textContent = r.fits.length
      ? r.fits.map((f) => `${BAND_JA[f.name] || f.name} 横${f.h.n}・縦${f.v.n}`).join('　')
      : '飾りなし';
    let vol = 0;
    for (const part of r.parts) vol += Core.checkManifold(part.mesh).volume;
    const grams = vol / 1000 * 1.24 * 0.42;
    const bb = (m) => { const b = Core.bbox(m); return `${(b.hi[0] - b.lo[0]).toFixed(0)}×${(b.hi[1] - b.lo[1]).toFixed(0)}×${(b.hi[2] - b.lo[2]).toFixed(1)}`; };
    const front = r.parts.filter((x) => x.kind === 'front'), back = r.parts.filter((x) => x.kind === 'back');
    const many = (arr) => (arr.length > 1 ? `${arr.length}つに分けて刷る(いちばん大きい部品 ${bb(arr.slice().sort((x, y) => { const s = (m) => { const b = Core.bbox(m); return Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]); }; return s(y.mesh) - s(x.mesh); })[0].mesh)} mm)` : `${bb(arr[0].mesh)} mm`);
    $('stats').innerHTML = `<span>窓</span><b>${L.sw.toFixed(1)} × ${L.sh.toFixed(1)} mm</b>`
      + `<span>皿の深さ</span><b>${p.stack.toFixed(2)} mm(紙 ${p.paper.toFixed(2)} + カバー ${p.cover.toFixed(1)})</b>`
      + `<span>前枠</span><b>${many(front)}</b>`
      + `<span>裏ぶた</span><b>${many(back)}</b>`
      + `<span>重さ</span><b>約 ${Math.round(grams)} g(PLA・インフィル15%の目安)</b>`;
    $('warns').innerHTML = r.warnings.map((w) => `<p class="warn">${w}</p>`).join('');
  }

  // ---- 見え方 ----
  for (const b of document.querySelectorAll('.views button')) {
    b.addEventListener('click', () => {
      state.view = b.dataset.v;
      press(document.querySelector('.views'), state.view);
      if (last) show(last, true);
    });
  }

  // ---- 写真を入れる ----
  function loadImage(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    new THREE.TextureLoader().load(url, (tex) => {
      tex.encoding = THREE.sRGBEncoding;
      photoAspect = tex.image.width / tex.image.height;
      photoMat.map = tex; photoMat.needsUpdate = true;
      // 写真の向きに合わせて縦横を入れ替える
      if ((photoAspect > 1) !== (state.photoW > state.photoH) && state.photoW !== state.photoH) {
        [state.photoW, state.photoH] = [state.photoH, state.photoW];
        sync();
      }
      rebuild(true);
    });
  }
  const drop = $('drop');
  $('file').addEventListener('change', (e) => loadImage(e.target.files[0]));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); loadImage(e.dataTransfer.files[0]); });

  // ---- 書き出し ----
  function fileBase(p) {
    const size = Core.SIZES.find((s) => s.key === state.sizeKey);
    return `frame-${p.style}-${size ? size.key : p.photoW + 'x' + p.photoH}`;
  }
  function download(data, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('dl3mf').addEventListener('click', async () => {
    if (!last) return;
    const btn = $('dl3mf'); btn.disabled = true;
    try { download(await Core.export3MF(last), fileBase(last.p) + '.3mf', 'model/3mf'); } finally { btn.disabled = false; }
  });
  for (const b of document.querySelectorAll('[data-stl]')) {
    b.addEventListener('click', () => {
      if (!last) return;
      const parts = last.parts.filter((x) => x.kind === b.dataset.stl);
      if (!parts.length) return;
      download(Core.stl(Core.merge(parts.map((x) => x.mesh)), b.dataset.stl), `${fileBase(last.p)}-${b.dataset.stl}.stl`, 'model/stl');
    });
  }
  $('mini').addEventListener('click', async () => {
    // 窓 24 mm の小さな額。同じ断面・溝・舌で、はめあいと彫りの出方を確かめる
    const p = Object.assign({}, state, { photoW: 24 + 2 * state.overlap, photoH: 24 + 2 * state.overlap, stand: false, hanger: false });
    const r = Core.build(p);
    download(await Core.export3MF(r), `frame-${state.style}-mini-test.3mf`, 'model/3mf');
  });

  // ---- 明るさ(夜の展示室 / 昼のギャラリー) ----
  function setTheme(t) {
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem('inframe-theme', t); } catch (e) { /* 保存できなくても動く */ }
    needsRender = true;
  }
  try { if (localStorage.getItem('inframe-theme') === 'light') setTheme('light'); } catch (e) { /* なし */ }
  $('theme').addEventListener('click', () => setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light'));

  // ---- はじめ ----
  readHash();
  renderSizes(); renderStyles(); renderSwatches();
  sync(); applyFinish(); resize();
  rebuild(true);
  loop();
  window.__frameApp = { state, rebuild, get last() { return last; } };
})();
