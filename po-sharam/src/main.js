// Главный файл: игрок, оружие, пули, волны, интерфейс, управление.
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const V3 = THREE.Vector3;
  const $ = (id) => document.getElementById(id);
  const A = G.audio;

  // ---------- настройки ----------
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  G.quality = isTouch ? 'low' : 'high';
  const EYE = 1.65;
  const ZOOMS = [4, 8, 12];
  const MAG = 5;
  const BULLET_SPEED = 340;
  const BALL_SHOT_CD = 10;

  let sens = 1;
  try { sens = parseFloat(localStorage.getItem('pb_sens')) || 1; } catch (e) {}
  let best = 0;
  try { best = parseInt(localStorage.getItem('pb_best')) || 0; } catch (e) {}

  // ---------- рендер ----------
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = G.quality === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // отдельная сцена для оружия в руках (не проваливается в стены)
  const vmScene = new THREE.Scene();
  const vmCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
  vmScene.add(new THREE.HemisphereLight(0xdde6ea, 0x40453a, 1.0));
  const vmSun = new THREE.DirectionalLight(0xffffff, 0.6); vmSun.position.set(-1, 2, 1); vmScene.add(vmSun);

  const T = G.makeTextures();
  G.world.build(scene, T, G.quality);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = vmCam.aspect = w / h;
    camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- частицы ----------
  const particles = [];
  const partMats = {};
  function pmat(color, additive) {
    const k = color + (additive ? 'a' : 'n');
    if (!partMats[k]) partMats[k] = new THREE.SpriteMaterial({ map: additive ? T.glow : T.soft, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    return partMats[k];
  }
  function burst(pos, color, n, speed, size, life, additive, gravity) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(pmat(color, additive).clone());
      s.position.copy(pos);
      s.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      scene.add(s);
      const v = new V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random()));
      particles.push({ s, v, life: life * (0.6 + Math.random() * 0.6), max: life, g: gravity === undefined ? 6 : gravity, size: s.scale.x });
    }
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); continue; }
      p.v.y -= p.g * dt;
      p.v.multiplyScalar(1 - dt * 1.5);
      p.s.position.addScaledVector(p.v, dt);
      p.s.material.opacity = Math.min(1, p.life / p.max * 1.5);
    }
  }

  // ---------- оружие в руках ----------
  const vm = new THREE.Group();
  vmScene.add(vm);
  const VM = {
    wood: new THREE.MeshLambertMaterial({ color: 0x4a2f1c }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.45, metalness: 0.6 }),
    lens: new THREE.MeshBasicMaterial({ color: 0x3ff0e0 }),
    glove: new THREE.MeshLambertMaterial({ color: 0x1b1b1d }),
    sleeve: new THREE.MeshLambertMaterial({ color: 0xd2652e }),
  };
  function vbox(w, h, d, m, x, y, z, parent) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (parent || rifle).add(o); return o; }
  function vcyl(r1, r2, l, m, x, y, z, parent) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, l, 14), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); (parent || rifle).add(o); return o; }
  const rifle = new THREE.Group(); vm.add(rifle);
  vbox(0.055, 0.11, 0.34, VM.wood, 0, -0.035, 0.2);           // приклад
  vbox(0.05, 0.05, 0.36, VM.wood, 0, -0.02, -0.16);           // цевьё
  vbox(0.05, 0.06, 0.26, VM.metal, 0, 0.02, -0.02);           // ствольная коробка
  vbox(0.035, 0.07, 0.06, VM.metal, 0, -0.06, -0.04);         // магазин
  vcyl(0.011, 0.013, 0.62, VM.metal, 0, 0.025, -0.6);         // ствол
  vcyl(0.016, 0.016, 0.06, VM.metal, 0, 0.025, -0.92);        // дульный тормоз
  vcyl(0.019, 0.019, 0.26, VM.metal, 0, 0.09, -0.04);         // труба прицела
  vcyl(0.028, 0.02, 0.07, VM.metal, 0, 0.09, -0.2);           // объектив
  vcyl(0.024, 0.019, 0.05, VM.metal, 0, 0.09, 0.11);          // окуляр
  vbox(0.02, 0.03, 0.02, VM.metal, 0, 0.06, -0.08); vbox(0.02, 0.03, 0.02, VM.metal, 0, 0.06, 0.04);
  vbox(0.018, 0.02, 0.03, VM.metal, 0.025, 0.11, -0.04);       // барабанчик
  const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), VM.lens); lensF.position.set(0, 0.09, -0.236); lensF.rotation.y = Math.PI; rifle.add(lensF);
  const lensB = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), VM.lens); lensB.position.set(0, 0.09, 0.136); rifle.add(lensB);
  const lensGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x30fff0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
  lensGlow.scale.setScalar(0.09); lensGlow.position.set(0, 0.09, 0.14); rifle.add(lensGlow);
  const bolt = new THREE.Group(); bolt.position.set(0.03, 0.025, 0.06); rifle.add(bolt);
  vcyl(0.006, 0.006, 0.06, VM.metal, 0.03, 0, 0, bolt).rotation.set(0, 0, Math.PI / 2);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), VM.metal); knob.position.set(0.06, 0, 0); bolt.add(knob);
  // руки
  function arm(x, y, z, rx, ry, len) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), VM.glove); glove.scale.set(0.035, 0.03, 0.05); g.add(glove);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, len, 12), VM.sleeve); fore.rotation.x = Math.PI / 2; fore.position.z = len / 2 + 0.03; g.add(fore);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12), VM.glove); cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.04; g.add(cuff);
    rifle.add(g); return g;
  }
  arm(0.01, -0.06, 0.05, 0.35, -0.25, 0.4);
  const leftArm = arm(-0.01, -0.06, -0.24, 0.55, 0.45, 0.5);
  const vmBase = new V3(0.2, -0.2, -0.5);
  vm.scale.setScalar(isTouch ? 0.7 : 0.85);
  if (isTouch) vmBase.set(0.16, -0.19, -0.5);
  const vmAim = new V3(0, -0.08, -0.3);
  vm.position.copy(vmBase);
  vm.rotation.set(0, 0.04, 0);

  // ---------- шары игрока (видны, если посмотреть вниз) ----------
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xffb000, emissiveIntensity: 1.3, roughness: 0.4 });
  const myBalls = new THREE.Group(); scene.add(myBalls);
  const myBallMeshes = [];
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), ballMat.clone());
    m.position.set(i ? 0.05 : -0.05, -0.01 * i, 0);
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffcc33, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.scale.setScalar(0.5); g.position.copy(m.position);
    myBalls.add(m); myBalls.add(g);
    myBallMeshes.push({ m, g });
  }

  // ---------- состояние ----------
  const player = {
    pos: new V3(0, 8, 47), vel: new V3(), yaw: 0, pitch: -0.05, onGround: true,
    balls: [true, true], mag: MAG, reserve: 25,
    boltT: 0, reloadT: 0, scoped: false, scopeK: 0, zoomI: 1, ballShotCd: 0, invuln: 0, stepT: 0,
  };
  const game = {
    state: 'menu', wave: 0, score: 0, bears: [], bullets: [], orbs: [], myOrbs: [],
    waveBreak: 0, clearPending: 0, kills: 0, ballHits: 0, shots: 0, longest: 0, time: 0, combo: 0, comboT: 0, player,
  };
  G.game = game;
  game.player = player;

  // ---------- интерфейс ----------
  let hintTimer = 0, toastTimer = 0;
  function hint(text, dur) { $('hint').textContent = text; $('hint').classList.add('show'); hintTimer = dur || 3; }
  function toast(text, red) {
    const t = $('toast'); t.textContent = text; t.classList.toggle('red', !!red);
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); toastTimer = 1.4;
  }
  function hitmarker() { const h = $('hitmarker'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 60); }
  function updateHUD() {
    $('ammoMag').textContent = player.mag; $('ammoRes').textContent = player.reserve;
    $('scoreLabel').textContent = game.score;
    const alive = game.bears.filter((b) => !b.dead).length;
    const q = game.queue ? game.queue.length : 0;
    $('bearsLabel').textContent = 'Медведи: ' + alive + (q ? ' (+' + q + ' идут)' : '');
    $('waveLabel').textContent = 'Волна ' + game.wave;
    for (let i = 0; i < 2; i++) $('ballIco' + i).classList.toggle('lost', !player.balls[i]);
    $('ballShotFill').style.width = (100 * (1 - player.ballShotCd / BALL_SHOT_CD)) + '%';
    // цель: как в видео — «второй шар»
    let goal = 'Цель: светящиеся шары';
    const target = nearestBear();
    if (target && target.ballCount === 1) goal = 'Остался второй шар';
    if (game.waveBreak > 0) goal = 'Волна зачищена';
    $('goalLabel').textContent = goal;
  }
  function nearestBear() {
    let b = null, d = 1e9;
    for (const x of game.bears) if (!x.dead && x.distToPlayer < d) { d = x.distToPlayer; b = x; }
    return b;
  }

  // компас прицела
  (function buildCompass() {
    const names = { 0: 'С', 45: 'СВ', 90: 'В', 135: 'ЮВ', 180: 'Ю', 225: 'ЮЗ', 270: 'З', 315: 'СЗ' };
    let html = '';
    for (let d = -360; d <= 720; d += 15) {
      const n = ((d % 360) + 360) % 360, x = (d + 360) * 3;
      html += names[n] !== undefined ? '<span style="left:' + x + 'px">' + names[n] + '</span>' : '<i style="left:' + x + 'px"></i>';
    }
    $('compassStrip').innerHTML = html;
  })();

  // ---------- волны ----------
  function makeBearOpts(n, big) {
    return {
      alert: true,
      scale: big ? 1.7 : 1 + Math.random() * 0.3,
      speed: Math.min(6, (big ? 3 : 3.4) + n * 0.25),
      dodge: Math.min(0.45, (big ? 0.3 : 0.1) + n * 0.04),
      fireInterval: Math.max(1.8, 4.2 - n * 0.3),
      coverTime: Math.min(2, 0.5 + n * 0.15),
    };
  }
  function spawnBear(opts, pos) {
    if (!pos) {
      const pts = G.world.spawnPoints.filter((p) => p.distanceTo(player.pos) > 55);
      pos = pts[(Math.random() * pts.length) | 0].clone();
      pos.x += (Math.random() - 0.5) * 10; pos.z += (Math.random() - 0.5) * 10;
    }
    opts.alert = !!game.provoked;
    const b = new G.Bear(scene, T, pos, opts);
    b.big = opts.big;
    b.fireCd = 2 + Math.random() * 3;
    game.bears.push(b);
    if (game.provoked) { bearSay(b, 'notice'); A.roar(panOf(b.pos), volOf(b.pos, 0.5), b.big ? 0.7 : 1); }
    return b;
  }
  function startWave() {
    game.wave++;
    game.clearPending = 0;
    const n = game.wave;
    const count = Math.min(16, 3 + (n - 1) * 2);
    const boss = n % 5 === 0;
    game.queue = [];
    for (let i = 0; i < count; i++) { const o = makeBearOpts(n, boss && i === 0); o.big = boss && i === 0; game.queue.push(o); }
    game.spawnT = 0;
    if (n === 1) {
      // первые медведи уже во дворе перед крепостью — их сразу видно
      spawnBear(game.queue.shift(), new V3(-8, 0, 8));
      spawnBear(game.queue.shift(), new V3(10, 0, -4));
      game.spawnT = 6;
    }
    if (boss) toast('Волна ' + n + ': Батя-медведь!', true);
    else toast(n === 1 ? 'Волна 1' : 'Волна ' + n + ': медведи идут!');
    if (n === 1) {
      setTimeout(() => game.state === 'play' && hint('Уязвимы только светящиеся шары', 4), 600);
      setTimeout(() => game.state === 'play' && hint(isTouch ? 'Кнопка «Прицел» — снайперский прицел' : 'ПКМ — прицел, колесо — кратность', 4), 5200);
      setTimeout(() => game.state === 'play' && !game.provoked && hint('Медведи пока спокойны. Выстрелите — и начнётся штурм', 4), 9800);
    }
    if (n === 2) hint('Красный круг — туда летит шар медведя. Отойдите!', 4);
    updateHUD();
  }
  function provoke() {
    if (game.provoked) return;
    game.provoked = true;
    game.spawnT = Math.max(game.spawnT, 3);
    let first = null;
    for (const b of game.bears) if (!b.dead) { b.alert = true; b.fireCd = 1.5 + Math.random() * 2; if (!first || b.distToPlayer < first.distToPlayer) first = b; }
    if (first) { bearSay(first, 'angry', true); A.roar(panOf(first.pos), volOf(first.pos, 0.7), 1); }
    toast('Медведи в ярости!', true);
  }
  function updateSpawns(dt) {
    if (!game.queue || !game.queue.length || !game.provoked) return;
    game.spawnT -= dt;
    const alive = game.bears.filter((b) => !b.dead).length;
    const maxAlive = Math.min(8, 3 + Math.floor(game.wave / 2));
    if (game.spawnT <= 0 && alive < maxAlive) {
      spawnBear(game.queue.shift());
      game.spawnT = Math.max(1.5, 4 - game.wave * 0.25);
    }
  }

  // ---------- голоса медведей ----------
  // текст в облачке | текст для озвучки (знак \u0301 — ударение)
  const AIDA = 'Айдаааа!';
  const SPEAK = {
    'Айдаааа!': 'айда\u0301-а-а-а!',
    'Танцуй, пантера!': 'Танцу\u0301й, панте\u0301ра!',
    'Галда!': 'Галда\u0301!',
    'Коч, братан!': 'Коч, брата\u0301н!',
    'Я тебя могну!': 'Я тебя\u0301 могну\u0301!',
  };
  const PHRASES = {
    // «Айда» — протяжный крик с ударением на последнее «а», когда бегут на игрока
    angry: [AIDA], notice: [AIDA], taunt: [AIDA], climb: [AIDA],
    // предсмертный — очень-очень долгий
    dead: ['Коч, братаааааааааааааааааан...'],
    // звучат сами по себе: много «Танцуй, пантера» и «Галда», «Коч, братан» — редко
    random: ['Танцуй, пантера!', 'Танцуй, пантера!', 'Танцуй, пантера!', 'Танцуй, пантера!', 'Галда!', 'Галда!', 'Галда!', 'Галда!', 'Кабил Джон!', 'Кабил Джон!', 'Коч, братан!'],
    mogu: ['Я тебя могну!'],
    calm: [], fire: [], swipe: [], hurt: [], laugh: [],
  };
  let sayGlobal = 0;
  function bearSay(b, kind, force) {
    if (!b || game.state === 'menu') return;
    const now = performance.now();
    if (!force && now < sayGlobal) return;
    const list = PHRASES[kind]; if (!list || !list.length) return;
    const text = list[(Math.random() * list.length) | 0];
    const d = b.pos.distanceTo(player.pos);
    if (d > 110) return;
    sayGlobal = now + (kind === 'random' ? 700 : 1400 + Math.random() * 800);
    b.said = { text, until: now + 2600 };
    // кричат: громче обычного, предсмертный крик — протяжный
    const vol = Math.max(0.3, Math.min(1, 34 / (d + 6)));
    const pitch = b.big ? 0.55 : 0.85 + Math.random() * 0.3;
    const dying = kind === 'dead';
    const aida = text === AIDA;
    const shout = dying || aida;
    const ambient = kind === 'random';
    const mogu = kind === 'mogu';
    b.said.until = now + (dying ? 7000 : aida ? 3000 : 2600);
    if (dying) sayGlobal = now + 5000;
    if (mogu) b.said.until = now + 1500;
    A.growlTalk(text, panOf(b.pos), vol * (shout ? 0.75 : 0.45), pitch, dying ? 5 : aida ? 1.2 : 0, mogu ? 0.3 : 0);
    const sp = SPEAK[text] || text;
    // случайные фразы — громко и чётко, чтобы их было слышно издалека
    A.speak(sp, ambient || mogu ? 1 : Math.min(1, vol * 1.4), b.big ? 0.01 : 0.2 + Math.random() * 0.3, force, dying ? 0.4 : aida ? 0.8 : ambient ? 0.9 : 1.05);
  }
  game.bearSay = bearSay;
  // случайные фразы сами по себе, без повода
  let ambT = 4;
  function ambientTalk(dt) {
    ambT -= dt;
    if (ambT > 0) return;
    ambT = 1.5 + Math.random() * 2;
    const near = game.bears.filter((b) => !b.dead && b.pos.distanceTo(player.pos) < 90);
    if (near.length) bearSay(near[(Math.random() * near.length) | 0], 'random');
  }
  game.bearStep = function (b) {
    const d = b.pos.distanceTo(player.pos);
    if (d < 35) A.thud(panOf(b.pos), Math.min(0.35, 4 / (d + 4)) * (b.big ? 1.5 : 1));
    if (d < 45 && Math.random() < 0.12) A.grunt(panOf(b.pos), Math.min(0.4, 6 / (d + 6)), b.big ? 0.7 : 1);
  };

  function waveCleared() {
    game.waveBreak = 4;
    A.fanfare();
    toast('Волна ' + game.wave + ' зачищена!');
    const restored = !player.balls[0] || !player.balls[1];
    if (!player.balls[0]) player.balls[0] = true; else if (!player.balls[1]) player.balls[1] = true;
    player.reserve += 15;
    setTimeout(() => game.state === 'play' && hint(restored ? 'Шар восстановлен. +15 патронов' : '+15 патронов', 3), 900);
    refreshMyBalls();
  }

  // ---------- звук с направлением ----------
  function panOf(p) {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    return (dx * rx + dz * rz) / d;
  }
  function volOf(p, base) { return base * Math.max(0.08, Math.min(1, 18 / (p.distanceTo(player.pos) + 4))); }

  game.onBearNotice = function (b) {
    A.roar(panOf(b.pos), volOf(b.pos, 0.6), b.big ? 0.7 : 1);
  };

  // ---------- стрельба медведя ----------
  const orbGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const ringGeo = new THREE.RingGeometry(0.9, 1.25, 28); ringGeo.rotateX(-Math.PI / 2);
  game.bearFire = function (b) {
    const from = b.ballWorld(new V3());
    const crotch = new V3(player.pos.x, player.pos.y + 0.88, player.pos.z);
    const up = player.pos.y - b.pos.y > 3;
    const shots = b.ballCount;
    for (let i = 0; i < shots; i++) {
      let vel, g, ring = null;
      if (up) {
        // навесом, как миномёт: через стены крепости
        g = 9;
        const hd = Math.hypot(crotch.x - from.x, crotch.z - from.z);
        const flight = Math.min(3.4, 1.4 + hd / 25);
        const tgt = crotch.clone().addScaledVector(player.vel, flight * 0.5);
        tgt.x += (Math.random() - 0.5) * 3 + (i ? 1.5 : 0); tgt.z += (Math.random() - 0.5) * 3;
        tgt.y = player.pos.y + 0.3;
        vel = tgt.clone().sub(from).divideScalar(flight); vel.y += 0.5 * g * flight;
        ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
        ring.position.set(tgt.x, G.world.groundAt(tgt.x, tgt.z, tgt.y + 0.3) + 0.08, tgt.z);
        scene.add(ring);
      } else {
        g = 1.5;
        const speed = 24 + game.wave * 1.2;
        const t = from.distanceTo(crotch) / speed;
        const aim = crotch.clone().addScaledVector(player.vel, t * 0.6);
        aim.x += (Math.random() - 0.5) * 1.2; aim.z += (Math.random() - 0.5) * 1.2;
        aim.y += 0.5 * g * t * t;
        vel = aim.sub(from).normalize().multiplyScalar(speed * (1 - i * 0.08));
        if (i) { vel.x += (Math.random() - 0.5) * 1.5; vel.z += (Math.random() - 0.5) * 1.5; }
      }
      const m = new THREE.Mesh(orbGeo, orbMat); m.position.copy(from); m.userData.part = 'orb';
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff9922, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      gl.scale.setScalar(up ? 2 : 1.3); m.add(gl);
      scene.add(m);
      const orb = { m, vel, g, ring, life: 7, lob: up };
      m.userData.orb = orb;
      game.orbs.push(orb);
    }
    A.zap();
  };

  function orbBlocked(p) {
    if (p.y < 0.05) return true;
    for (const b of G.world.boxes) if (p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.top && p.y > b.y0) return !(b.hole && Math.hypot(p.y - 1.9, 0) < 0.6);
    for (const t of G.world.trees) { const dx = p.x - t.x, dz = p.z - t.z; if (dx * dx + dz * dz < t.r * t.r && p.y < (t.top || 99)) return true; }
    return false;
  }

  function updateOrbs(dt) {
    const crotch = new V3(player.pos.x, player.pos.y + 0.88, player.pos.z);
    for (let i = game.orbs.length - 1; i >= 0; i--) {
      const o = game.orbs[i];
      o.life -= dt;
      o.m.position.addScaledVector(o.vel, dt);
      o.vel.y -= o.g * dt;
      if (o.ring) o.ring.material.opacity = 0.5 + Math.sin(game.time * 14) * 0.35;
      let kill = o.life <= 0 || o.dead;
      if (!kill && o.m.position.distanceTo(crotch) < (o.lob ? 0.8 : 0.55)) {
        kill = true;
        game.playerHit('Медведь попал по вашим шарам!', o.from);
      } else if (!kill && orbBlocked(o.m.position)) {
        kill = true;
        burst(o.m.position, 0xff9922, o.lob ? 22 : 10, o.lob ? 6 : 4, 0.6, 0.6, true, 2);
        if (o.m.position.distanceTo(player.pos) < 30) A.thud(panOf(o.m.position), o.lob ? 0.5 : 0.2);
        if (o.lob && o.m.position.distanceTo(crotch) < 1.7) game.playerHit('Шар взорвался рядом с вашими шарами!');
      }
      if (kill) { scene.remove(o.m); if (o.ring) { scene.remove(o.ring); o.ring.material.dispose(); } game.orbs.splice(i, 1); }
    }
    // ваши шаровые снаряды
    for (let i = game.myOrbs.length - 1; i >= 0; i--) {
      const o = game.myOrbs[i];
      o.life -= dt;
      // мягкое самонаведение на ближайший шар медведя
      let tgt = null, best = 0.94;
      const dir = o.vel.clone().normalize();
      for (const b of game.bears) {
        if (b.dead) continue;
        const bp = b.ballWorld(new V3());
        const to = bp.sub(o.m.position); const d = to.length(); to.normalize();
        const dot = to.dot(dir);
        if (dot > best && d < 120) { best = dot; tgt = to; }
      }
      if (tgt) { const sp = o.vel.length(); o.vel.lerp(tgt.multiplyScalar(sp), Math.min(1, dt * 3)).setLength(sp); }
      const step = o.vel.length() * dt;
      const res = castBears(o.m.position, o.vel.clone().normalize(), step + 0.2);
      let kill = o.life <= 0;
      if (res) { kill = true; handleBearHit(res, o.m.position.distanceTo(player.pos), true); }
      o.m.position.addScaledVector(o.vel, dt);
      if (!kill && orbBlocked(o.m.position)) { kill = true; burst(o.m.position, 0xffd23f, 10, 4, 0.5, 0.5, true, 2); }
      if (kill) { scene.remove(o.m); game.myOrbs.splice(i, 1); }
    }
  }

  // ---------- попадание по игроку ----------
  game.playerHit = function (msg) {
    if (player.invuln > 0 || game.state !== 'play') return;
    const i = player.balls[1] ? 1 : 0;
    if (!player.balls[i]) return;
    player.balls[i] = false;
    player.invuln = 1.3;
    A.ouch();
    toast(msg, true);
    const d = $('damage'); d.classList.add('show'); setTimeout(() => d.classList.remove('show'), 80);
    shake = 0.5;
    refreshMyBalls();
    updateHUD();
    if (!player.balls[0] && !player.balls[1]) gameOver();
  };
  function refreshMyBalls() {
    for (let i = 0; i < 2; i++) { myBallMeshes[i].m.visible = myBallMeshes[i].g.visible = player.balls[i]; }
  }

  // ---------- пули ----------
  const ray = new THREE.Raycaster();
  const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5); tracerGeo.rotateX(Math.PI / 2); tracerGeo.translate(0, 0, -0.5);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });

  function bearMeshes() {
    const list = [];
    for (const b of game.bears) if (!b.dead) for (const m of b.hitMeshes) list.push(m);
    for (const o of game.orbs) list.push(o.m);
    return list;
  }
  function castBears(origin, dir, far) {
    ray.set(origin, dir); ray.far = far; ray.near = 0;
    const hits = ray.intersectObjects(bearMeshes(), false);
    for (const h of hits) if (h.object.userData.part !== 'gone') return h;
    return null;
  }
  function castWorld(origin, dir, far) {
    ray.set(origin, dir); ray.far = far; ray.near = 0;
    const hits = ray.intersectObjects(G.world.solids, false);
    return hits[0] || null;
  }

  function fire() {
    if (game.state !== 'play') return;
    if (player.reloadT > 0 || player.boltT > 0) return;
    if (player.mag <= 0) { A.empty(); if (player.reserve > 0) reload(); else hint('Нет патронов. Шары — ваше оружие (Q)', 2.5); return; }
    player.mag--; game.shots++;
    provoke();
    A.shot();
    const origin = camera.getWorldPosition(new V3());
    const dir = new V3(0, 0, -1).applyQuaternion(camera.quaternion);
    // разброс без прицела
    const spread = player.scopeK > 0.9 ? 0.0006 : 0.018 + (player.vel.length() > 1 ? 0.02 : 0);
    dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread; dir.normalize();
    const wh = castWorld(origin, dir, 500);
    const tr = new THREE.Mesh(tracerGeo, tracerMat.clone());
    tr.position.copy(origin).addScaledVector(dir, 1.2); tr.lookAt(tr.position.clone().add(dir));
    scene.add(tr);
    game.bullets.push({ pos: origin.clone(), dir, dist: 0, maxDist: wh ? wh.distance : 500, worldHit: wh, tr, origin: origin.clone(), nearMiss: null });
    for (const b of game.bears) b.onShot(origin, dir);
    // отдача
    player.pitch += player.scopeK > 0.5 ? 0.035 : 0.05;
    recoil = 1;
    player.boltT = 1.0;
    setTimeout(() => { if (game.state === 'play') { A.bolt(); boltAnim = 1; } }, 250);
    updateHUD();
  }

  function updateBullets(dt) {
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      const step = Math.min(BULLET_SPEED * dt, b.maxDist - b.dist);
      const hit = castBears(b.pos, b.dir, step);
      // запоминаем ближайший пролёт мимо шаров — для «Увернулся!»
      for (const bear of game.bears) {
        if (bear.dead) continue;
        const bp = bear.ballWorld(new V3()).sub(b.pos);
        const along = Math.max(0, Math.min(step, bp.dot(b.dir)));
        const miss = bp.addScaledVector(b.dir, -along).length();
        if (miss < 1.0 && (!b.nearMiss || miss < b.nearMiss.d)) b.nearMiss = { d: miss, bear };
      }
      let done = false;
      if (hit) {
        if (hit.object.userData.part === 'orb') {
          const o = hit.object.userData.orb; o.dead = true;
          burst(hit.point, 0xffcc33, 14, 6, 0.4, 0.6, true, 2);
          addScore(25, 'Сбил шар! +25');
          hitmarker();
        } else handleBearHit(hit, b.origin.distanceTo(hit.point), false);
        done = true;
      } else {
        b.pos.addScaledVector(b.dir, step);
        b.dist += step;
        if (b.dist >= b.maxDist - 0.01) {
          done = true;
          if (b.worldHit) {
            const p = b.worldHit.point;
            const surf = b.worldHit.object.material && b.worldHit.object.material.map === T.grass ? 0x6b6a4a : 0xa0a0a0;
            burst(p, surf, 8, 3, 0.35, 0.7, false, 4);
          }
          if (b.nearMiss) {
            const nb = b.nearMiss.bear;
            if (nb.state === 'dodge') { toast('Увернулся!'); hint('Медведь заметил выстрел и отпрыгнул', 2); }
            else if (b.nearMiss.d < 0.45) hint('Чуть-чуть мимо шаров', 1.5);
          }
        }
      }
      // трассер
      const len = Math.min(b.dist + 0.01, 14);
      b.tr.position.copy(b.pos);
      b.tr.scale.set(1, 1, Math.max(0.1, len));
      b.tr.material.opacity = 0.7 * Math.max(0, 1 - b.dist / 300);
      if (done) { scene.remove(b.tr); b.tr.material.dispose(); game.bullets.splice(i, 1); }
    }
  }

  function addScore(v, label) {
    game.score += v;
    if (label) toast(label);
    if (game.score > best) { best = game.score; try { localStorage.setItem('pb_best', best); } catch (e) {} }
    updateHUD();
  }

  function handleBearHit(hit, distance, fromBalls) {
    const bear = hit.object.userData.bear;
    const part = hit.object.userData.part;
    if (!bear) return;
    bear.alert = true;
    if (part === 'ball0' || part === 'ball1') {
      const idx = part === 'ball0' ? 0 : 1;
      const p = bear.ballWorld(new V3());
      const killed = bear.ballCount === 1;
      bear.hitBall(idx, game);
      game.ballHits++;
      game.longest = Math.max(game.longest, Math.round(distance));
      burst(p, 0xffd23f, 26, 7, 0.45, 0.9, true, 5);
      burst(p, 0xffffff, 6, 3, 0.9, 0.25, true, 0);
      A.boing(panOf(p));
      A.yelp(panOf(p), volOf(p, 0.8));
      hitmarker();
      game.combo = game.comboT > 0 ? game.combo + 1 : 1; game.comboT = 6;
      const distBonus = Math.max(0, Math.round((distance - 25) * 2));
      let pts = 100 * game.combo + distBonus + (fromBalls ? 50 : 0);
      if (killed) { pts += bear.big ? 600 : 250; game.kills++; }
      let label = killed ? (bear.big ? 'Батя повержен!' : 'Медведь без шаров!') : (bear.ballCount === 1 ? 'Первый шар!' : 'Попал по шару!');
      if (fromBalls) label = 'Шар в шар! ' + label;
      label += ' +' + pts;
      addScore(pts, label);
      if (distance > 40) hint('Дистанция ' + Math.round(distance) + ' м', 2);
    } else if (part === 'paw') {
      burst(hit.point, 0x6b4a2e, 8, 3, 0.3, 0.5, false, 5);
      A.thud(panOf(hit.point), 0.4);
      toast('Прикрылся лапой!');
      A.roar(panOf(bear.pos), volOf(bear.pos, 0.4), bear.big ? 0.7 : 1.15);
    } else {
      burst(hit.point, 0x5a3b26, 10, 3, 0.3, 0.6, false, 5);
      A.thud(panOf(hit.point), 0.5);
      hint(part === 'head' ? 'Голова бронированная. Только по шарам!' : 'Мех непробиваемый. Только по шарам!', 2);
      bear.coverCd = Math.min(bear.coverCd, 0.6);
      if (Math.random() < 0.5) A.roar(panOf(bear.pos), volOf(bear.pos, 0.45), bear.big ? 0.7 : 1.1);
    }
  }


  function reload() {
    if (player.reloadT > 0 || player.mag >= MAG || player.reserve <= 0) return;
    player.reloadT = 2.0;
    A.click(600);
    setTimeout(() => A.click(400), 600);
    setTimeout(() => A.click(800), 1400);
  }

  function ballShot() {
    if (game.state !== 'play' || player.ballShotCd > 0) return;
    const n = (player.balls[0] ? 1 : 0) + (player.balls[1] ? 1 : 0);
    if (!n) return;
    player.ballShotCd = BALL_SHOT_CD;
    A.zap();
    provoke();
    const from = myBalls.getWorldPosition(new V3());
    const dir = new V3(0, 0, -1).applyQuaternion(camera.quaternion);
    const aimHit = castWorld(camera.getWorldPosition(new V3()), dir, 200);
    const aimPt = aimHit ? aimHit.point : camera.getWorldPosition(new V3()).addScaledVector(dir, 200);
    for (let i = 0; i < n; i++) {
      const d = aimPt.clone().sub(from).normalize();
      d.x += (i - (n - 1) / 2) * 0.03;
      const m = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0xfff1a0 }));
      m.position.copy(from).addScaledVector(d, 0.6);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffd23f, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.scale.setScalar(1.4); m.add(g);
      scene.add(m);
      game.myOrbs.push({ m, vel: d.multiplyScalar(55), life: 4 });
    }
    hint('Залп шарами!', 1.2);
  }

  // ---------- управление ----------
  const keys = {};
  let mouseDown = false, recoil = 0, boltAnim = 0, shake = 0;
  const touchMove = { x: 0, y: 0 };

  document.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (game.state === 'play') {
      if (e.code === 'KeyR') reload();
      if (e.code === 'KeyQ') ballShot();
      if (e.code === 'Escape') pause();
    } else if (e.code === 'Escape' && game.state === 'pause') resume();
  });
  document.addEventListener('keyup', (e) => { keys[e.code] = false; });

  function lockPointer() {
    if (isTouch) return;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  canvas.addEventListener('mousedown', (e) => {
    if (game.state !== 'play') return;
    if (document.pointerLockElement !== canvas) { lockPointer(); return; }
    if (e.button === 0) { mouseDown = true; fire(); }
    if (e.button === 2) setScope(!player.scoped);
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (game.state !== 'play' || document.pointerLockElement !== canvas) return;
    look(e.movementX, e.movementY, 0.0022);
  });
  document.addEventListener('wheel', (e) => {
    if (game.state !== 'play' || !player.scoped) return;
    player.zoomI = Math.max(0, Math.min(ZOOMS.length - 1, player.zoomI + (e.deltaY < 0 ? 1 : -1)));
    A.click(1500);
  }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas && game.state === 'play' && !isTouch) pause();
  });

  function look(dx, dy, k) {
    const z = player.scopeK > 0.5 ? ZOOMS[player.zoomI] : 1;
    const s = k * sens / Math.pow(z, 0.85);
    player.yaw -= dx * s;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - dy * s));
  }
  function setScope(on) {
    if (on && (player.reloadT > 0)) return;
    player.scoped = on;
    $('btnScope').classList.toggle('on', on);
    A.click(on ? 1300 : 900);
  }

  // сенсорное управление
  if (isTouch) {
    document.body.classList.add('touch');
    const stick = $('stick'), knobEl = $('stickKnob');
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const R = 55;
    const onBtn = (el) => el.closest && el.closest('.tbtn');
    document.addEventListener('touchstart', (e) => {
      if (game.state !== 'play') return;
      for (const t of e.changedTouches) {
        if (onBtn(t.target)) continue;
        if (t.clientX < window.innerWidth * 0.4 && stickId === null) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          stick.style.left = (sx - 65) + 'px'; stick.style.top = (sy - 65) + 'px'; stick.style.bottom = 'auto';
        } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (game.state !== 'play') return;
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy; const d = Math.hypot(dx, dy);
          if (d > R) { dx *= R / d; dy *= R / d; }
          knobEl.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
          touchMove.x = dx / R; touchMove.y = dy / R;
        } else if (t.identifier === lookId) {
          look(t.clientX - lx, t.clientY - ly, 0.0055); lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          stickId = null; touchMove.x = touchMove.y = 0; knobEl.style.transform = '';
          stick.style.left = ''; stick.style.top = ''; stick.style.bottom = '';
        }
        if (t.identifier === lookId) lookId = null;
      }
    };
    document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
    const btn = (id, fn) => $(id).addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); A.init(); fn(); }, { passive: false });
    btn('btnFire', fire);
    btn('btnScope', () => setScope(!player.scoped));
    btn('btnReload', reload);
    btn('btnBalls', ballShot);
    btn('btnJump', () => { keys.Space = true; setTimeout(() => (keys.Space = false), 120); });
    btn('btnPause', pause);
    // кратность прицела: двойной тап по кнопке прицела
    let lastScopeTap = 0;
    $('btnScope').addEventListener('touchstart', () => {
      const now = performance.now();
      if (now - lastScopeTap < 300) { player.zoomI = (player.zoomI + 1) % ZOOMS.length; setScope(true); }
      lastScopeTap = now;
    });
  }

  // ---------- экраны ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function start() {
    A.init();
    A.unlockSpeech();
    // очистка
    for (const b of game.bears) b.dispose();
    for (const o of game.orbs) { scene.remove(o.m); if (o.ring) scene.remove(o.ring); }
    for (const o of game.myOrbs) scene.remove(o.m);
    for (const b of game.bullets) scene.remove(b.tr);
    Object.assign(game, { wave: 0, score: 0, bears: [], bullets: [], orbs: [], myOrbs: [], waveBreak: 0, clearPending: 0, queue: [], spawnT: 0, provoked: false, kills: 0, ballHits: 0, shots: 0, longest: 0, time: 0, combo: 0, comboT: 0 });
    for (const k in markerEls) { markerEls[k].remove(); delete markerEls[k]; }
    Object.assign(player, { yaw: 0, pitch: -0.18, balls: [true, true], mag: MAG, reserve: 25, boltT: 0, reloadT: 0, scoped: false, scopeK: 0, zoomI: 1, ballShotCd: 0, invuln: 0 });
    player.pos.set(0, 8, 47); player.vel.set(0, 0, 0);
    refreshMyBalls();
    show('menu', false); show('over', false); show('pause', false);
    show('hud', true); show('touch', isTouch);
    game.state = 'play';
    lockPointer();
    startWave();
  }
  function pause() {
    if (game.state !== 'play') return;
    game.state = 'pause';
    show('pause', true);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function resume() {
    show('pause', false);
    game.state = 'play';
    lastT = performance.now();
    lockPointer();
  }
  function gameOver() {
    game.state = 'dying';
    setTimeout(() => {
      game.state = 'over';
      if (document.pointerLockElement) document.exitPointerLock();
      const acc = game.shots ? Math.round(100 * game.ballHits / game.shots) : 0;
      $('overStats').innerHTML = 'Очки: <b>' + game.score + '</b> · рекорд ' + best + '<br>Волна ' + game.wave + ' · медведей без шаров: ' + game.kills +
        '<br>Попаданий по шарам: ' + game.ballHits + ' · точность ' + acc + '%' + (game.longest ? '<br>Самый дальний выстрел: ' + game.longest + ' м' : '');
      show('over', true); show('touch', false);
    }, 1600);
  }
  $('startBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', start);
  $('sens').value = sens;
  $('sens').addEventListener('input', (e) => { sens = parseFloat(e.target.value); try { localStorage.setItem('pb_sens', sens); } catch (er) {} });
  $('vol').addEventListener('input', (e) => A.setVolume(parseFloat(e.target.value)));
  $('tts').addEventListener('change', (e) => { A.tts = e.target.checked; if (!A.tts && window.speechSynthesis) speechSynthesis.cancel(); });
  if (best) $('best').textContent = 'Рекорд: ' + best;

  // ---------- игрок: движение ----------
  function updatePlayer(dt) {
    let fx = 0, fz = 0;
    if (keys.KeyW || keys.ArrowUp) fz -= 1;
    if (keys.KeyS || keys.ArrowDown) fz += 1;
    if (keys.KeyA || keys.ArrowLeft) fx -= 1;
    if (keys.KeyD || keys.ArrowRight) fx += 1;
    fx += touchMove.x; fz += touchMove.y;
    const len = Math.hypot(fx, fz); if (len > 1) { fx /= len; fz /= len; }
    const sprint = (keys.ShiftLeft || keys.ShiftRight || Math.hypot(touchMove.x, touchMove.y) > 0.95) && !player.scoped;
    const speed = player.scoped ? 1.8 : sprint ? 7 : 4.3;
    const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
    const wx = fx * c + fz * s, wz = -fx * s + fz * c;
    const accel = player.onGround ? 12 : 3;
    player.vel.x += (wx * speed - player.vel.x) * Math.min(1, accel * dt);
    player.vel.z += (wz * speed - player.vel.z) * Math.min(1, accel * dt);
    player.vel.y -= 20 * dt;
    if (keys.Space && player.onGround) { player.vel.y = 6.2; player.onGround = false; }
    player.pos.addScaledVector(player.vel, dt);
    G.world.collide(player.pos, 0.35, player.pos.y);
    const gy = G.world.groundAt(player.pos.x, player.pos.z, player.pos.y, 0.35);
    if (player.pos.y <= gy) { player.pos.y = gy; player.vel.y = 0; player.onGround = true; }
    else if (player.pos.y - gy < 0.5 && player.vel.y <= 0 && player.onGround) { player.pos.y = gy; player.vel.y = 0; }
    else player.onGround = false;
    // шаги
    const hv = Math.hypot(player.vel.x, player.vel.z);
    if (player.onGround && hv > 1) { player.stepT -= dt * hv; if (player.stepT <= 0) { player.stepT = 2.4; A.step(); } }
    return hv;
  }

  // ---------- метки медведей на экране ----------
  const markerEls = {};
  const mv = new V3();
  function updateMarkers() {
    const W = window.innerWidth, H = window.innerHeight, layer = $('markers');
    const seen = {};
    const scoped = player.scopeK > 0.85;
    for (const b of game.bears) {
      if (b.dead && !(b.said && b.said.until > performance.now())) continue;
      seen[b.id] = 1;
      let el = markerEls[b.id];
      if (!el) {
        el = document.createElement('div'); el.className = 'mk';
        el.innerHTML = '<div class="say"></div><div class="tri"></div><div class="dist"></div>';
        layer.appendChild(el); markerEls[b.id] = el;
      }
      mv.set(b.pos.x, b.pos.y + 2.9 * b.scale, b.pos.z).project(camera);
      const behind = mv.z > 1;
      let x = mv.x, y = mv.y;
      const on = !behind && Math.abs(x) < 0.95 && Math.abs(y) < 0.92;
      const d = Math.round(b.distToPlayer || 0);
      const sayEl = el.children[0], distEl = el.children[2];
      const said = b.said && b.said.until > performance.now() ? b.said.text : '';
      if (sayEl.textContent !== said) sayEl.textContent = said;
      sayEl.style.display = said ? '' : 'none';
      if (on) {
        el.classList.remove('edge');
        el.style.transform = 'translate(' + ((x + 1) / 2 * W) + 'px,' + ((1 - y) / 2 * H) + 'px)';
        el.children[1].style.transform = '';
        distEl.textContent = d > 18 && !scoped ? d + ' м' : '';
        el.style.opacity = scoped ? 0.55 : 1;
      } else {
        if (behind) { x = -x; y = -y; if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) y = -1; }
        const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
        x *= k; y *= k;
        el.classList.add('edge');
        el.style.transform = 'translate(' + ((x + 1) / 2 * W) + 'px,' + ((1 - y) / 2 * H) + 'px)';
        const ang = Math.atan2(-y, x) * 180 / Math.PI;
        el.children[1].style.transform = 'rotate(' + (ang - 90) + 'deg)';
        distEl.textContent = d + ' м';
        el.style.opacity = 1;
      }
      el.classList.toggle('near', d < 15);
      el.style.display = b.dead ? 'none' : '';
      if (b.dead && said) { el.style.display = ''; el.children[1].style.display = 'none'; }
    }
    for (const k in markerEls) if (!seen[k]) { markerEls[k].remove(); delete markerEls[k]; }
  }

  // ---------- главный цикл ----------
  let lastT = performance.now(), rangeT = 0, swayT = 0;
  const fwd = new V3();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (game.state === 'dying') dt *= 0.3;

    if (game.state === 'play' || game.state === 'dying') {
      game.time += dt;
      const hv = updatePlayer(dt);
      player.boltT = Math.max(0, player.boltT - dt);
      player.invuln = Math.max(0, player.invuln - dt);
      player.ballShotCd = Math.max(0, player.ballShotCd - dt);
      game.comboT = Math.max(0, game.comboT - dt);
      if (player.reloadT > 0) {
        player.reloadT -= dt;
        if (player.scoped) setScope(false);
        if (player.reloadT <= 0) { const n = Math.min(MAG - player.mag, player.reserve); player.mag += n; player.reserve -= n; updateHUD(); }
      }
      if (mouseDown && !isTouch && player.mag > 0 && false) fire();

      updateSpawns(dt);
      ambientTalk(dt);
      for (const b of game.bears) b.update(dt, game);
      for (let i = game.bears.length - 1; i >= 0; i--) if (game.bears[i].remove) { game.bears[i].dispose(); game.bears.splice(i, 1); }
      updateBullets(dt);
      updateOrbs(dt);
      if (game.state === 'play' && game.waveBreak <= 0 && !game.clearPending && (!game.queue || !game.queue.length) && game.bears.every((b) => b.dead)) {
        game.clearPending = 1.2;
      }
      if (game.clearPending) { game.clearPending -= dt; if (game.clearPending <= 0) { game.clearPending = 0; if (game.state === 'play') waveCleared(); } }
      if (game.waveBreak > 0) { game.waveBreak -= dt; if (game.waveBreak <= 0 && game.state === 'play') startWave(); }

      // прицел
      player.scopeK += ((player.scoped ? 1 : 0) - player.scopeK) * Math.min(1, dt * 12);
      const scopedFull = player.scopeK > 0.85;
      document.body.classList.toggle('scoped', scopedFull);
      $('scope').classList.toggle('hidden', !scopedFull);
      $('crosshair').classList.toggle('hidden', player.scopeK > 0.2);
      vm.visible = !scopedFull;
      const zoom = scopedFull ? ZOOMS[player.zoomI] : 1 + player.scopeK * 0.3;
      camera.fov = 70 / zoom; camera.updateProjectionMatrix();

      // покачивание прицела (дыхание); стоя на месте — меньше
      swayT += dt;
      const swayAmt = scopedFull ? (hv > 0.5 ? 0.004 : 0.0012) : 0;
      const sx = Math.sin(swayT * 0.9) * swayAmt + Math.sin(swayT * 2.3) * swayAmt * 0.4;
      const sy = Math.sin(swayT * 1.3) * swayAmt * 0.8;
      shake = Math.max(0, shake - dt * 1.5);
      const shx = (Math.random() - 0.5) * shake * 0.05, shy = (Math.random() - 0.5) * shake * 0.05;

      camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
      camera.rotation.set(player.pitch + sy + shy, player.yaw + sx + shx, 0);

      // шары игрока висят под камерой
      fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      myBalls.position.set(player.pos.x + fwd.x * 0.16, player.pos.y + 0.88, player.pos.z + fwd.z * 0.16);
      myBalls.rotation.y = player.yaw;
      const pulse = 0.5 + Math.sin(game.time * 5) * 0.05 + (player.ballShotCd <= 0 ? 0.1 : 0);
      for (const b of myBallMeshes) b.g.scale.setScalar(pulse);

      // анимация оружия
      recoil = Math.max(0, recoil - dt * 6);
      boltAnim = Math.max(0, boltAnim - dt * 2.5);
      const bob = player.onGround ? Math.sin(game.time * 9) * Math.min(1, hv / 5) : 0;
      const rl = player.reloadT > 0 ? Math.sin(Math.min(1, (2 - player.reloadT) / 2) * Math.PI) : 0;
      vm.position.lerpVectors(vmBase, vmAim, player.scopeK);
      vm.position.x += bob * 0.008; vm.position.y += Math.abs(bob) * 0.008 - rl * 0.12;
      vm.position.z += recoil * 0.07;
      vm.rotation.set(recoil * 0.12 + rl * 0.5, 0.04 * (1 - player.scopeK), -rl * 0.4);
      bolt.rotation.x = Math.sin(boltAnim * Math.PI) * -1.2;
      bolt.position.z = 0.06 + Math.sin(boltAnim * Math.PI) * 0.06;
      leftArm.position.y = -0.06 - rl * 0.05;

      // компас и дальномер
      if (scopedFull) {
        const head = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360;
        const cw = $('compass').clientWidth;
        $('compassStrip').style.transform = 'translateX(' + (cw / 2 - (head + 360) * 3) + 'px)';
        $('zoomLabel').textContent = ZOOMS[player.zoomI] + 'x';
        rangeT -= dt;
        if (rangeT <= 0) {
          rangeT = 0.12;
          const o = camera.getWorldPosition(new V3()), d = new V3(0, 0, -1).applyQuaternion(camera.quaternion);
          const bh = castBears(o, d, 400), wh = castWorld(o, d, 400);
          const r = bh ? bh.distance : wh ? wh.distance : null;
          $('rangeLabel').textContent = r ? Math.round(r) + ' м' : '— м';
        }
      }
      updateParticles(dt);
      updateMarkers();

      hintTimer -= dt; if (hintTimer <= 0) $('hint').classList.remove('show');
      toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show');
      if ((game.time * 4 | 0) !== ((game.time - dt) * 4 | 0)) updateHUD();
    } else if (game.state === 'menu') {
      // медленный облёт двора на фоне меню
      const t = now / 1000 * 0.05;
      camera.position.set(Math.sin(t) * 40, 16, 48 + Math.cos(t) * 40);
      camera.lookAt(0, 5, 40);
      camera.fov = 60; camera.updateProjectionMatrix();
      vm.visible = false;
    }

    renderer.clear();
    renderer.render(scene, camera);
    if (game.state !== 'menu' && vm.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  }

  // предпросмотр медведя в меню
  const menuBear = new G.Bear(scene, T, new V3(0, 0, 78), { scale: 1.3 });
  menuBear.yaw = 0; menuBear.root.rotation.y = 0;
  let menuBearT = 0;
  (function menuAnim() {
    if (game.state === 'menu') { menuBearT += 0.016; menuBear.phase = menuBearT; menuBear.animate(0.016, 0, (Math.sin(menuBearT) + 1) / 2, 0, 0, 0, 0); requestAnimationFrame(menuAnim); }
    else menuBear.dispose();
  })();

  G.debug = { fire, ballShot, reload, setScope, start, sim(sec) { const dt = 1 / 30; for (let t = 0; t < sec; t += dt) { game.time += dt; updateSpawns(dt); for (const b of game.bears) b.update(dt, game); updateOrbs(dt); } } };
  $('loading').remove();
  requestAnimationFrame(frame);
})();
