// Мир: туманный лес, заброшенный двор под эстакадой, укрытия, коллизии.
(function () {
  'use strict';
  const G = (window.G = window.G || {});

  const W = (G.world = {
    size: 150,            // половина размера карты
    boxes: [],            // AABB-коллайдеры {x0,x1,z0,z1,top}
    trees: [],            // круглые коллайдеры {x,z,r}
    solids: [],           // меши для попаданий пуль
    spawnPoints: [],
  });

  W.build = function (scene, T, quality) {
    const R = G.rng(1234);
    const hi = quality === 'high';

    scene.background = new THREE.Color(0x7f8b91);
    scene.fog = new THREE.FogExp2(0x7f8b91, 0.011);

    const hemi = new THREE.HemisphereLight(0xb4c0c6, 0x3b4430, 0.75);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xdfe6ea, 0.55);
    sun.position.set(-40, 80, 30);
    if (hi) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      const s = sun.shadow.camera; s.left = -70; s.right = 70; s.top = 70; s.bottom = -70; s.far = 200;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);
    W.sun = sun;

    const M = {
      grass: new THREE.MeshLambertMaterial({ map: T.grass }),
      concrete: new THREE.MeshLambertMaterial({ map: T.concrete }),
      asphalt: new THREE.MeshStandardMaterial({ map: T.asphalt, roughness: 0.55, metalness: 0.1 }),
      rustRed: new THREE.MeshLambertMaterial({ map: T.rustRed }),
      rustOrange: new THREE.MeshLambertMaterial({ map: T.rustOrange }),
      rustGreen: new THREE.MeshLambertMaterial({ map: T.rustGreen }),
      yellow: new THREE.MeshLambertMaterial({ map: T.rustYellow }),
      planks: new THREE.MeshLambertMaterial({ map: T.planks }),
      dark: new THREE.MeshLambertMaterial({ color: 0x1c2022 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x223035, roughness: 0.15, metalness: 0.7 }),
      tire: new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
      puddle: new THREE.MeshStandardMaterial({ color: 0x5d6a70, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.85 }),
      metal: new THREE.MeshLambertMaterial({ color: 0x5b6266 }),
    };
    W.M = M;

    // ---------- земля ----------
    const groundGeo = new THREE.PlaneGeometry(W.size * 2 + 200, W.size * 2 + 200, 1, 1);
    const ground = new THREE.Mesh(groundGeo, M.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.surface = 'ground';
    scene.add(ground);
    W.solids.push(ground);

    // асфальт двора
    const yard = { x0: -42, x1: 42, z0: -48, z1: 22 };
    const asphaltTex = T.asphalt.clone(); asphaltTex.needsUpdate = true; asphaltTex.repeat.set(14, 12);
    const yardMesh = new THREE.Mesh(new THREE.PlaneGeometry(yard.x1 - yard.x0, yard.z1 - yard.z0), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.5, metalness: 0.15 }));
    yardMesh.rotation.x = -Math.PI / 2;
    yardMesh.position.set((yard.x0 + yard.x1) / 2, 0.02, (yard.z0 + yard.z1) / 2);
    yardMesh.receiveShadow = true;
    scene.add(yardMesh);
    W.solids.push(yardMesh);

    // лужи
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1 + R() * 3, 20), M.puddle);
      p.rotation.x = -Math.PI / 2;
      p.scale.set(1, 0.4 + R() * 0.6, 1);
      p.position.set(yard.x0 + 4 + R() * (yard.x1 - yard.x0 - 8), 0.04, yard.z0 + 4 + R() * (yard.z1 - yard.z0 - 8));
      scene.add(p);
    }

    // ---------- помощник: коробка ----------
    function box(w, h, d, mat, x, y, z, opt) {
      opt = opt || {};
      const g = new THREE.BoxGeometry(w, h, d);
      if (opt.uv) { // растянуть текстуру по размеру
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * opt.uv, uv.getY(i) * opt.uv);
      }
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      if (opt.ry) m.rotation.y = opt.ry;
      m.castShadow = hi; m.receiveShadow = hi;
      scene.add(m);
      if (opt.collide !== false) {
        W.solids.push(m);
        if (!opt.ry || Math.abs(Math.sin(opt.ry * 2)) < 0.01) {
          const swap = opt.ry && Math.abs(Math.sin(opt.ry)) > 0.5;
          const hw = (swap ? d : w) / 2, hd = (swap ? w : d) / 2;
          W.boxes.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, y0: y - h / 2, top: y + h / 2 });
        } else {
          // повернутые предметы — грубый круглый коллайдер
          W.trees.push({ x, z, r: Math.max(w, d) * 0.45, top: y + h / 2 });
        }
      }
      return m;
    }
    W.box = box;

    // ---------- крепость игрока: компактная башня, видно всё вокруг ----------
    const F = (W.fort = { x: 0, z: 48, half: 6, top: 8, stairX0: -1.2, stairX1: 1.2, stairZTop: 54, stairZBottom: 72 });
    const stone = new THREE.MeshLambertMaterial({ map: T.concrete, color: 0xb9b2a6 });
    M.stone = stone;
    box(12, 8, 12, stone, F.x, 4, F.z, { uv: 3 });
    box(11.4, 0.06, 11.4, M.planks, F.x, 8.03, F.z, { uv: 4, collide: false });
    // парапет: низкая стенка (ниже пояса) + зубцы; в проёмах пах открыт, за зубцом — укрытие
    const ph = 0.45, mh = 1.05;
    for (const e of [{ ax: 'x', f: F.z - 5.75 }, { ax: 'x', f: F.z + 5.75 }, { ax: 'z', f: F.x - 5.75 }, { ax: 'z', f: F.x + 5.75 }]) {
      for (let t = -6; t < 5.9; t += 2.4) {
        const c = t + 1.2;
        if (e.ax === 'x' && e.f > F.z && Math.abs(c) < 0.5) continue; // проход к лестнице
        const along = e.ax === 'x';
        const px = along ? F.x + c : e.f, pz = along ? e.f : F.z + c;
        box(along ? 2.4 : 0.5, ph, along ? 0.5 : 2.4, stone, px, 8 + ph / 2, pz, { uv: 1 });
        box(along ? 1.2 : 0.5, mh - ph, along ? 0.5 : 1.2, stone, px - (along ? 0.6 : 0), 8 + ph + (mh - ph) / 2, pz - (along ? 0 : 0.6), { uv: 1 });
      }
    }
    // угловые башенки
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(2.2, 10, 2.2, stone, F.x + sx * 6.6, 5, F.z + sz * 6.6, { uv: 3 });
      for (const k of [-1, 1]) box(0.6, 0.6, 0.6, stone, F.x + sx * 6.6 + k * 0.8, 10.3, F.z + sz * 6.6 + k * 0.8, { collide: false });
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 8), M.metal); pole.position.set(F.x - 6.6, 12.5, F.z - 6.6); scene.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshLambertMaterial({ color: 0xffc21f, side: THREE.DoubleSide, emissive: 0x332200 }));
    flag.position.set(F.x - 5.6, 14.3, F.z - 6.6); scene.add(flag); W.flag = flag;
    // лестница — единственный путь наверх, 20 ступеней на юг
    for (let i = 0; i < 20; i++) {
      const top = 0.4 * (i + 1), z1 = F.stairZBottom - 0.9 * i;
      box(F.stairX1 - F.stairX0, top, z1 - F.stairZTop, stone, F.x, top / 2, (z1 + F.stairZTop) / 2, { uv: 1 });
    }
    W.torches = [];
    for (const sx of [-1, 1]) {
      const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff8a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      t.scale.setScalar(1.5); t.position.set(F.x + sx * 1.8, 9.9, F.z + 5.75); scene.add(t); W.torches.push(t);
    }

    // ---------- эстакада ----------
    const deckZ = -18, deckY = 7.5;
    box(170, 1.2, 11, M.concrete, 0, deckY, deckZ, { uv: 8 });
    box(170, 1.1, 0.4, M.concrete, 0, deckY + 1.1, deckZ - 5.3, { uv: 8 });
    box(170, 1.1, 0.4, M.concrete, 0, deckY + 1.1, deckZ + 5.3, { uv: 8 });
    for (let x = -80; x <= 80; x += 16) {
      box(1.4, deckY - 0.6, 1.4, M.concrete, x, (deckY - 0.6) / 2, deckZ - 3.5, { uv: 2 });
      box(1.4, deckY - 0.6, 1.4, M.concrete, x, (deckY - 0.6) / 2, deckZ + 3.5, { uv: 2 });
      box(1.8, 0.9, 9, M.concrete, x, deckY - 1, deckZ, { uv: 2, collide: false });
    }

    // ---------- остановка с круглой дырой ----------
    function busStop(x, z, ry) {
      const grp = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(-2.2, 0); shape.lineTo(2.2, 0); shape.lineTo(2.2, 3.4); shape.lineTo(-2.2, 3.4); shape.lineTo(-2.2, 0);
      const hole = new THREE.Path(); hole.absarc(0.6, 1.9, 0.7, 0, Math.PI * 2, true); shape.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
      const wall = new THREE.Mesh(g, M.concrete); wall.castShadow = hi; wall.receiveShadow = hi;
      grp.add(wall);
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 2.4), M.concrete); side.position.set(-2.05, 1.7, 1.2); grp.add(side);
      const side2 = side.clone(); side2.position.x = 2.05; grp.add(side2);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.3, 2.8), M.concrete); roof.position.set(0, 3.5, 1.2); grp.add(roof);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.5), M.planks); bench.position.set(0, 0.5, 0.6); grp.add(bench);
      grp.position.set(x, 0, z); grp.rotation.y = ry || 0;
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = hi; o.receiveShadow = hi; W.solids.push(o); } });
      scene.add(grp);
      // коллайдеры стен (только для ry = 0 или PI)
      const s = Math.cos(ry || 0) > 0 ? 1 : -1;
      W.boxes.push({ x0: x - 2.2, x1: x + 2.2, z0: z + (s > 0 ? 0 : -0.3), z1: z + (s > 0 ? 0.3 : 0), y0: 0, top: 3.4, hole: true });
      W.boxes.push({ x0: x - 2.2, x1: x - 1.9, z0: z + (s > 0 ? 0 : -2.4), z1: z + (s > 0 ? 2.4 : 0), y0: 0, top: 3.4 });
      W.boxes.push({ x0: x + 1.9, x1: x + 2.2, z0: z + (s > 0 ? 0 : -2.4), z1: z + (s > 0 ? 2.4 : 0), y0: 0, top: 3.4 });
    }
    busStop(9, -6, Math.PI);
    busStop(-28, -36, 0);

    // ---------- киоски / контейнеры ----------
    function kiosk(x, z, ry, mat) {
      const w = 3.2, h = 2.8, d = 2.4;
      box(w, h, d, mat, x, h / 2, z, { ry, uv: 1 });
      box(w + 0.4, 0.2, d + 0.6, M.dark, x, h + 0.1, z, { ry, collide: false });
      // окошко
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), M.glass);
      win.position.set(x + Math.sin(ry) * (d / 2 + 0.01), 1.7, z + Math.cos(ry) * (d / 2 + 0.01)); win.rotation.y = ry; scene.add(win);
    }
    kiosk(2, -9, 0, M.rustRed);
    kiosk(-6, -4, 0, M.rustRed);
    kiosk(-20, 6, Math.PI, M.rustGreen);
    kiosk(22, -30, 0, M.rustRed);
    kiosk(30, 10, Math.PI / 2, M.rustGreen);
    // контейнеры
    box(6, 2.6, 2.5, M.rustOrange, 26, 1.3, -6, { uv: 2 });
    box(6, 2.6, 2.5, M.rustGreen, -34, 1.3, -12, { uv: 2 });
    box(2.5, 2.6, 6, M.rustRed, -14, 1.3, -30, { uv: 2 });

    // ---------- поддоны, скамейки, бочки ----------
    for (let i = 0; i < 10; i++) {
      const x = yard.x0 + 6 + R() * (yard.x1 - yard.x0 - 12), z = yard.z0 + 6 + R() * (yard.z1 - yard.z0 - 12);
      if (Math.abs(z - deckZ) < 7 && false) continue;
      const stack = 1 + ((R() * 3) | 0);
      for (let k = 0; k < stack; k++) box(1.2, 0.15, 1, M.planks, x, 0.08 + k * 0.17, z, { collide: k === stack - 1 });
    }
    // длинные столы/лавки (как в видео — красные доски)
    box(4, 0.15, 1.2, M.rustRed, -3, 0.8, 3, {});
    box(0.15, 0.8, 1, M.dark, -4.8, 0.4, 3, { collide: false });
    box(0.15, 0.8, 1, M.dark, -1.2, 0.4, 3, { collide: false });
    box(4, 0.15, 1.2, M.rustRed, 14, 0.8, -2, {});
    box(0.15, 0.8, 1, M.dark, 12.2, 0.4, -2, { collide: false });
    box(0.15, 0.8, 1, M.dark, 15.8, 0.4, -2, { collide: false });
    // бочки
    const barrelGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.1, 14);
    for (let i = 0; i < 12; i++) {
      const x = yard.x0 + 3 + R() * (yard.x1 - yard.x0 - 6), z = yard.z0 + 3 + R() * (yard.z1 - yard.z0 - 6);
      const b = new THREE.Mesh(barrelGeo, [M.rustOrange, M.rustRed, M.rustGreen][i % 3]);
      b.position.set(x, 0.55, z); b.castShadow = hi; scene.add(b); W.solids.push(b);
      W.trees.push({ x, z, r: 0.45, top: 1.1 });
    }

    // ---------- ржавые машины ----------
    function car(x, z, ry, mat) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, 1.8), mat); body.position.y = 0.75; grp.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 1.6), mat); cab.position.set(-0.2, 1.5, 0); grp.add(cab);
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.5, 1.5), M.glass); win.position.set(-0.2, 1.52, 0); grp.add(win);
      const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12);
      [[1.3, 0.9], [1.3, -0.9], [-1.3, 0.9], [-1.3, -0.9]].forEach(([a, b], i) => {
        if (i === 3 && R() < 0.5) return; // одного колеса нет
        const w = new THREE.Mesh(wg, M.tire); w.rotation.x = Math.PI / 2; w.position.set(a, 0.36, b); grp.add(w);
      });
      grp.position.set(x, 0, z); grp.rotation.y = ry; grp.rotation.z = (R() - 0.5) * 0.06;
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = hi; o.receiveShadow = hi; W.solids.push(o); } });
      scene.add(grp);
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hw = 2.1 * c + 0.9 * s, hd = 2.1 * s + 0.9 * c;
      W.boxes.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, y0: 0, top: 1.85 });
    }
    car(-14, 12, 0.1, M.rustOrange);
    car(18, 16, Math.PI / 2, M.rustRed);
    car(-36, -26, 0, M.rustGreen);
    car(34, -42, 0.05, M.rustOrange);
    car(6, -40, Math.PI / 2, M.rustRed);

    // ---------- жёлтая конструкция (как стрела крана) ----------
    function yellowFrame(x, z, ry) {
      const grp = new THREE.Group();
      const mk = (w, h, d, px, py, pz, rz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.yellow); m.position.set(px, py, pz); if (rz) m.rotation.z = rz; grp.add(m); };
      mk(0.35, 4.5, 0.35, 0, 2.25, 0);
      mk(6, 0.35, 0.35, 2.6, 4.4, 0, -0.18);
      mk(0.35, 2.2, 0.35, 5.6, 2.6, 0);
      mk(0.35, 4.5, 0.35, 0, 2.25, 3);
      mk(6, 0.35, 0.35, 2.6, 4.4, 3, -0.18);
      mk(0.25, 0.25, 3, 0, 4.5, 1.5);
      grp.position.set(x, 0, z); grp.rotation.y = ry;
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = hi; W.solids.push(o); } });
      scene.add(grp);
      W.trees.push({ x, z, r: 0.3, top: 4.5 });
    }
    yellowFrame(-10, 30, 0.4);
    yellowFrame(20, 26, -0.3);

    // ---------- фонари ----------
    for (let i = 0; i < 6; i++) {
      const x = -36 + i * 14.5, z = 18;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6, 8), M.metal);
      pole.position.set(x, 3, z); scene.add(pole); W.solids.push(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.15, 0.3), M.dark); head.position.set(x + 0.3, 6, z); scene.add(head);
      W.trees.push({ x, z, r: 0.15, top: 6 });
    }

    // ---------- бетонные блоки-укрытия в лесу ----------
    for (let i = 0; i < 18; i++) {
      const a = R() * Math.PI * 2, d = 50 + R() * 80;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (x > yard.x0 - 4 && x < yard.x1 + 4 && z > yard.z0 - 4 && z < yard.z1 + 4) continue;
      if (x > -16 && x < 16 && z > 30 && z < 84) continue;
      box(2 + R() * 2, 1 + R() * 0.8, 1, M.concrete, x, 0.6, z, { uv: 1 });
    }

    // ---------- деревья (инстансы) ----------
    const inYard = (x, z, m) => x > yard.x0 - m && x < yard.x1 + m && z > yard.z0 - m && z < yard.z1 + m;
    const nearBox = (x, z) => W.boxes.some((b) => x > b.x0 - 1.5 && x < b.x1 + 1.5 && z > b.z0 - 1.5 && z < b.z1 + 1.5);
    const pines = [], leafy = [];
    const N = hi ? 520 : 360;
    for (let i = 0; i < N * 3 && pines.length + leafy.length < N; i++) {
      const x = (R() * 2 - 1) * W.size, z = (R() * 2 - 1) * W.size;
      if (inYard(x, z, 2) && R() < 0.85) continue;
      if (x > -30 && x < 30 && z > 26 && z < 92) continue; // поляна вокруг крепости
      if (x > -50 && x < 50 && z > 20 && z < 100 && R() < 0.6) continue;
      if (nearBox(x, z)) continue;
      const s = 0.7 + R() * 0.8;
      (R() < 0.55 ? pines : leafy).push({ x, z, s, ry: R() * 6.28, c: R() });
    }
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    // ели
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const barkMat = new THREE.MeshLambertMaterial({ map: T.bark });
    const coneGeo = new THREE.ConeGeometry(1, 1, 8); coneGeo.translate(0, 0.5, 0);
    const pineMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const pineTrunks = new THREE.InstancedMesh(trunkGeo, barkMat, pines.length);
    const pineCones = new THREE.InstancedMesh(coneGeo, pineMat, pines.length * 4);
    pines.forEach((t, i) => {
      const H = 9 * t.s;
      dummy.position.set(t.x, 0, t.z); dummy.rotation.set(0, t.ry, 0); dummy.scale.set(t.s, H, t.s); dummy.updateMatrix();
      pineTrunks.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 4; k++) {
        const r = (2.4 - k * 0.5) * t.s, y = H * 0.18 + k * H * 0.19;
        dummy.position.set(t.x, y, t.z); dummy.scale.set(r, H * 0.36, r); dummy.updateMatrix();
        pineCones.setMatrixAt(i * 4 + k, dummy.matrix);
        col.setHSL(0.3 + t.c * 0.06, 0.25 + t.c * 0.12, 0.11 + k * 0.015 + t.c * 0.04);
        pineCones.setColorAt(i * 4 + k, col);
      }
      W.trees.push({ x: t.x, z: t.z, r: 0.35 * t.s + 0.1, top: H });
    });
    // лиственные (осенние)
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    const pos = blobGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const k = 0.85 + G.rng(i * 7 + 1)() * 0.3; pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); }
    blobGeo.computeVertexNormals();
    const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const leafyTrunks = new THREE.InstancedMesh(trunkGeo, barkMat, leafy.length);
    const blobs = new THREE.InstancedMesh(blobGeo, leafMat, leafy.length * 4);
    const autumn = [[0.27, 0.32, 0.2], [0.22, 0.35, 0.22], [0.08, 0.55, 0.3], [0.05, 0.5, 0.26], [0.12, 0.6, 0.32], [0.3, 0.25, 0.17]];
    leafy.forEach((t, i) => {
      const H = 6 * t.s;
      dummy.position.set(t.x, 0, t.z); dummy.rotation.set(0, t.ry, 0); dummy.scale.set(t.s * 0.8, H, t.s * 0.8); dummy.updateMatrix();
      leafyTrunks.setMatrixAt(i, dummy.matrix);
      const pal = autumn[(t.c * autumn.length) | 0];
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + t.ry, rr = k === 0 ? 0 : 1.2 * t.s;
        const r = (1.6 + (k === 0 ? 0.6 : 0)) * t.s;
        dummy.position.set(t.x + Math.cos(a) * rr, H + (k === 0 ? 0.6 : -0.3) * t.s, t.z + Math.sin(a) * rr);
        dummy.rotation.set(k, a, 0);
        dummy.scale.set(r, r * 0.85, r); dummy.updateMatrix();
        blobs.setMatrixAt(i * 4 + k, dummy.matrix);
        col.setHSL(pal[0] + (k * 0.013), pal[1], pal[2] + k * 0.02); blobs.setColorAt(i * 4 + k, col);
      }
      W.trees.push({ x: t.x, z: t.z, r: 0.28 * t.s + 0.1, top: H });
    });
    [pineTrunks, pineCones, leafyTrunks, blobs].forEach((m) => {
      m.castShadow = hi; m.receiveShadow = false;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      scene.add(m); W.solids.push(m);
    });

    // кусты
    const bushes = new THREE.InstancedMesh(blobGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), hi ? 500 : 300);
    for (let i = 0; i < bushes.count; i++) {
      let x, z; do { x = (R() * 2 - 1) * W.size; z = (R() * 2 - 1) * W.size; } while (inYard(x, z, -2) && R() < 0.7);
      const s = 0.4 + R() * 0.8;
      dummy.position.set(x, s * 0.4, z); dummy.rotation.set(0, R() * 6, 0); dummy.scale.set(s, s * 0.8, s); dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.22 + R() * 0.1, 0.35, 0.2 + R() * 0.1); bushes.setColorAt(i, col);
    }
    bushes.instanceColor.needsUpdate = true;
    scene.add(bushes);
    W.solids.push(bushes);

    // точки появления медведей — по краям в тумане
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const d = 75 + (i % 3) * 12;
      const p = new THREE.Vector3(Math.cos(a) * d, 0, 48 + Math.sin(a) * d);
      p.x = Math.max(-140, Math.min(140, p.x)); p.z = Math.max(-140, Math.min(140, p.z));
      W.spawnPoints.push(p);
    }
    W.yard = yard;
  };

  // ---------- коллизии ----------
  // Вытолкнуть круг (x,z,r) из препятствий. feetY — уровень ног; на то, что ниже ступеньки, можно залезть.
  W.collide = function (p, r, feetY, step) {
    step = step === undefined ? 0.45 : step;
    for (let k = 0; k < 2; k++) {
      for (const b of W.boxes) {
        if (b.top <= feetY + step || b.y0 > feetY + 1.6) continue;
        const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
          else { // центр внутри коробки
            const ex = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...ex);
            if (m === ex[0]) p.x = b.x0 - r; else if (m === ex[1]) p.x = b.x1 + r; else if (m === ex[2]) p.z = b.z0 - r; else p.z = b.z1 + r;
          }
        }
      }
      for (const t of W.trees) {
        if (t.top !== undefined && t.top <= feetY + step) continue;
        const dx = p.x - t.x, dz = p.z - t.z, rr = r + t.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2); p.x = t.x + (dx / d) * rr; p.z = t.z + (dz / d) * rr; }
      }
    }
    const L = W.size - 2;
    p.x = Math.max(-L, Math.min(L, p.x)); p.z = Math.max(-L, Math.min(L, p.z));
  };

  // высота опоры под точкой
  W.groundAt = function (x, z, feetY, r) {
    let h = 0; r = r || 0.3;
    for (const b of W.boxes) {
      if (x > b.x0 - r * 0.5 && x < b.x1 + r * 0.5 && z > b.z0 - r * 0.5 && z < b.z1 + r * 0.5 && b.top <= feetY + 0.5 && b.top > h) h = b.top;
    }
    return h;
  };

  // прямая видимость между двумя точками (для ИИ) — проверяем коробки на уровне глаз
  W.lineClear = function (a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 1.5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = a.x + dx * t, z = a.z + dz * t, y = a.y + (b.y - a.y) * t;
      for (const bx of W.boxes) if (x > bx.x0 && x < bx.x1 && z > bx.z0 && z < bx.z1 && y < bx.top && y > bx.y0) return false;
    }
    return true;
  };
})();
