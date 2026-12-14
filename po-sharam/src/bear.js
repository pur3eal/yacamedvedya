// Медведь: модель из примитивов, анимации, ИИ, светящиеся шары, которые стреляют.
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const V3 = THREE.Vector3;
  const tmp = new V3(), tmp2 = new V3();

  let MAT = null;
  function mats(T) {
    if (MAT) return MAT;
    MAT = {
      fur: new THREE.MeshLambertMaterial({ map: T.fur }),
      furDark: new THREE.MeshLambertMaterial({ map: T.fur, color: 0x8a7a70 }),
      belly: new THREE.MeshLambertMaterial({ map: T.fur, color: 0xd8b48a }),
      snout: new THREE.MeshLambertMaterial({ color: 0x6e4f36 }),
      nose: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }),
      eye: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1, metalness: 0.3, emissive: 0x220000 }),
      claw: new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }),
      ball: new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xffb000, emissiveIntensity: 1.3, roughness: 0.4 }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
      glow: new THREE.SpriteMaterial({ map: T.glow, color: 0xffcc33, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    };
    return MAT;
  }

  function mesh(geo, mat, part, bear) {
    const m = new THREE.Mesh(geo, mat);
    m.userData.bear = bear; m.userData.part = part;
    m.castShadow = G.quality === 'high';
    return m;
  }

  const GEO = {};
  function geos() {
    if (GEO.sphere) return GEO;
    GEO.sphere = new THREE.SphereGeometry(1, 16, 12);
    GEO.sphereLo = new THREE.SphereGeometry(1, 10, 8);
    GEO.capsule = new THREE.CylinderGeometry(1, 0.8, 1, 10); GEO.capsule.translate(0, -0.5, 0);
    GEO.claw = new THREE.ConeGeometry(0.025, 0.12, 5); GEO.claw.rotateX(Math.PI / 2);
    GEO.ball = new THREE.SphereGeometry(0.115, 16, 12);
    GEO.ballHit = new THREE.SphereGeometry(0.17, 8, 6);
    return GEO;
  }

  class Bear {
    constructor(scene, T, pos, opts) {
      const M = mats(T), Gm = geos();
      this.scene = scene;
      this.opts = opts;
      this.scale = opts.scale || 1;
      this.speed = opts.speed || 3;
      this.dodgeChance = opts.dodge || 0.2;
      this.fireInterval = opts.fireInterval || 4;
      this.balls = [true, true];
      this.state = 'wander';
      this.stateT = 0;
      this.alert = !!opts.alert;
      this.sayCd = 2 + Math.random() * 5;
      this.stepT = 0;
      this.climbSaid = false;
      this.yaw = Math.random() * Math.PI * 2;
      this.vel = new V3();
      this.pos = pos.clone();
      this.target = new V3();
      this.phase = Math.random() * 10;
      this.fireCd = 2 + Math.random() * this.fireInterval;
      this.coverCd = 6 + Math.random() * 8;
      this.charge = 0;
      this.enraged = 0;
      this.dead = false;
      this.remove = false;
      this.stuckT = 0;
      this.detour = 0;
      this.lastPos = pos.clone();
      this.dodgeVel = new V3();
      this.id = Bear.nextId++;

      const root = (this.root = new THREE.Group());
      root.position.copy(pos);
      root.scale.setScalar(this.scale);
      scene.add(root);

      // таз
      const hips = (this.hips = new THREE.Group()); hips.position.y = 1.0; root.add(hips);
      const pelvis = mesh(Gm.sphere, M.fur, 'body', this); pelvis.scale.set(0.42, 0.32, 0.36); pelvis.position.y = 0.05; hips.add(pelvis);

      // ноги
      this.legs = [];
      for (const s of [-1, 1]) {
        const thigh = new THREE.Group(); thigh.position.set(0.24 * s, 0, 0); hips.add(thigh);
        const tm = mesh(Gm.capsule, M.fur, 'limb', this); tm.scale.set(0.17, 0.52, 0.19); thigh.add(tm);
        const knee = new THREE.Group(); knee.position.y = -0.5; thigh.add(knee);
        const sm = mesh(Gm.capsule, M.fur, 'limb', this); sm.scale.set(0.13, 0.42, 0.14); knee.add(sm);
        const foot = mesh(Gm.sphereLo, M.furDark, 'limb', this); foot.scale.set(0.14, 0.07, 0.24); foot.position.set(0, -0.44, 0.08); knee.add(foot);
        this.legs.push({ thigh, knee });
      }

      // шары (главная цель)
      const ballGrp = (this.ballGrp = new THREE.Group()); ballGrp.position.set(0, -0.2, 0.22); hips.add(ballGrp);
      this.ballMeshes = [];
      this.ballGlows = [];
      for (let i = 0; i < 2; i++) {
        const b = mesh(Gm.ball, M.ball.clone(), 'ball' + i, this);
        b.position.set(i ? 0.075 : -0.075, -0.02 * i, 0);
        b.castShadow = false;
        ballGrp.add(b);
        const h = mesh(Gm.ballHit, M.hit, 'ball' + i, this); h.position.copy(b.position); ballGrp.add(h);
        const g = new THREE.Sprite(M.glow.clone()); g.scale.setScalar(0.9); g.position.copy(b.position); ballGrp.add(g);
        this.ballMeshes.push({ vis: b, hit: h });
        this.ballGlows.push(g);
      }

      // торс
      const torso = (this.torso = new THREE.Group()); torso.position.y = 0.15; hips.add(torso);
      const body = mesh(Gm.sphere, M.fur, 'body', this); body.scale.set(0.5, 0.68, 0.44); body.position.y = 0.55; torso.add(body);
      const belly = mesh(Gm.sphere, M.belly, 'body', this); belly.scale.set(0.36, 0.5, 0.3); belly.position.set(0, 0.42, 0.2); torso.add(belly);
      const chest = mesh(Gm.sphere, M.fur, 'body', this); chest.scale.set(0.55, 0.4, 0.42); chest.position.set(0, 0.95, 0.02); torso.add(chest);
      const hump = mesh(Gm.sphereLo, M.fur, 'body', this); hump.scale.set(0.38, 0.28, 0.3); hump.position.set(0, 1.15, -0.15); torso.add(hump);

      // голова
      const head = (this.head = new THREE.Group()); head.position.set(0, 1.3, 0.1); torso.add(head);
      const skull = mesh(Gm.sphere, M.fur, 'head', this); skull.scale.set(0.27, 0.25, 0.27); head.add(skull);
      const snout = mesh(Gm.sphere, M.snout, 'head', this); snout.scale.set(0.13, 0.11, 0.17); snout.position.set(0, -0.06, 0.25); head.add(snout);
      const nose = mesh(Gm.sphereLo, M.nose, 'head', this); nose.scale.set(0.06, 0.045, 0.045); nose.position.set(0, -0.02, 0.41); head.add(nose);
      for (const s of [-1, 1]) {
        const ear = mesh(Gm.sphereLo, M.fur, 'head', this); ear.scale.set(0.08, 0.08, 0.05); ear.position.set(0.18 * s, 0.2, -0.02); head.add(ear);
        const eye = mesh(Gm.sphereLo, M.eye, 'head', this); eye.scale.setScalar(0.035); eye.position.set(0.1 * s, 0.05, 0.22); head.add(eye);
      }
      const jaw = (this.jaw = mesh(Gm.sphereLo, M.snout, 'head', this)); jaw.scale.set(0.1, 0.05, 0.13); jaw.position.set(0, -0.15, 0.2); head.add(jaw);

      // руки
      this.arms = [];
      for (const s of [-1, 1]) {
        const sh = new THREE.Group(); sh.position.set(0.48 * s, 0.97, 0.05); torso.add(sh);
        const um = mesh(Gm.capsule, M.fur, 'limb', this); um.scale.set(0.15, 0.6, 0.16); sh.add(um);
        const el = new THREE.Group(); el.position.y = -0.58; sh.add(el);
        const fm = mesh(Gm.capsule, M.fur, 'limb', this); fm.scale.set(0.12, 0.52, 0.13); el.add(fm);
        const paw = mesh(Gm.sphereLo, M.furDark, 'paw', this); paw.scale.set(0.14, 0.09, 0.16); paw.position.set(0, -0.56, 0.04); el.add(paw);
        for (let c = -1; c <= 1; c++) { const cl = mesh(Gm.claw, M.claw, 'paw', this); cl.position.set(c * 0.05, -0.6, 0.17); el.add(cl); }
        this.arms.push({ sh, el, s });
      }

      this.hitMeshes = [];
      root.traverse((o) => { if (o.isMesh) this.hitMeshes.push(o); });
    }

    // мировая позиция шаров (центр)
    ballWorld(out) {
      return this.ballGrp.getWorldPosition(out);
    }
    get alive() { return !this.dead; }
    get ballCount() { return (this.balls[0] ? 1 : 0) + (this.balls[1] ? 1 : 0); }

    // Реакция на выстрел игрока: может отпрыгнуть
    onShot(origin, dir) {
      if (this.dead || this.state === 'hurt') return;
      this.alert = true;
      const bp = this.ballWorld(tmp);
      const toB = tmp2.copy(bp).sub(origin);
      const along = toB.dot(dir);
      if (along < 0) return;
      const closest = toB.addScaledVector(dir, -along).length();
      if (closest < 1.4 && Math.random() < this.dodgeChance) {
        const side = new V3(-dir.z, 0, dir.x).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1);
        this.dodgeVel.copy(side).multiplyScalar(11 + Math.random() * 3);
        this.setState('dodge');
      } else if (Math.random() < 0.35 && this.state !== 'charge') {
        this.coverCd = 0; // захочет прикрыться
      }
    }

    // Попадание по шару
    hitBall(i, game) {
      if (!this.balls[i] || this.dead) return false;
      this.balls[i] = false;
      this.ballMeshes[i].vis.visible = false;
      this.ballMeshes[i].hit.visible = false;
      this.ballMeshes[i].hit.userData.part = 'gone';
      this.ballMeshes[i].vis.userData.part = 'gone';
      this.ballGlows[i].visible = false;
      this.alert = true;
      if (this.ballCount === 0) { this.die(); return true; }
      this.setState('hurt');
      this.enraged = 1;
      game.bearSay(this, 'hurt', true);
      return true;
    }

    die() {
      this.dead = true;
      G.game.bearSay(this, 'dead', true);
      this.setState('dead');
    }

    setState(s) { this.state = s; this.stateT = 0; }

    // Куда идти: если игрок на крепости — обходим стены к лестнице и лезем вверх
    navGoal(pp) {
      const F = G.world.fort, p = this.pos;
      if (!F || pp.y < 4 || p.y > pp.y - 1.5) return { x: pp.x, z: pp.z, direct: true };
      const sx = p.x >= F.x ? 1 : -1;
      const onStairs = p.x > F.stairX0 - 0.4 && p.x < F.stairX1 + 0.4 && p.z > F.stairZTop - 1 && p.z < F.stairZBottom + 4;
      if (onStairs) return { x: F.x, z: F.z, climb: true };
      if (p.z < F.z - 7.5 && Math.abs(p.x - F.x) < 9) return { x: F.x + sx * 10, z: F.z - 9 };
      if (Math.abs(p.x - F.x) >= 7.5 && p.z < F.stairZTop + 4) return { x: F.x + sx * 9, z: F.stairZTop + 7 };
      return { x: F.x, z: F.stairZBottom + 3 };
    }

    update(dt, game) {
      const p = game.player;
      this.stateT += dt;
      this.phase += dt;
      const pp = p.pos;
      const dx = pp.x - this.pos.x, dz = pp.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      this.distToPlayer = dist;
      const toYaw = Math.atan2(dx, dz);
      let move = 0, wantYaw = this.yaw, cover = 0, charge = 0, swipe = 0, hurt = 0, dance = 0;
      const spd = this.speed * (1 + this.enraged * 0.35);

      if (!this.dead) {
        this.fireCd -= dt; this.coverCd -= dt;
        // заметил игрока?
        if (!this.alert && game.provoked && dist < 90) {
          const eye = tmp.set(this.pos.x, this.pos.y + 2, this.pos.z);
          if (dist < 25 || G.world.lineClear(eye, tmp2.set(pp.x, pp.y + 1.5, pp.z))) { this.alert = true; game.onBearNotice(this); }
        }
      }

      switch (this.state) {
        case 'wander': {
          if (this.stateT === dt || this.pos.distanceTo(this.target) < 2 || this.stateT > 12) {
            const a = Math.random() * 6.28, r = 8 + Math.random() * 15;
            this.target.set(this.pos.x + Math.cos(a) * r, 0, this.pos.z + Math.sin(a) * r);
            this.stateT = dt * 2;
          }
          wantYaw = Math.atan2(this.target.x - this.pos.x, this.target.z - this.pos.z);
          move = spd * 0.35;
          if (!game.provoked) {
            // спокойный медведь: бродит по двору, бормочет себе под нос
            if (Math.hypot(this.target.x - G.world.fort.x, this.target.z - G.world.fort.z) < 14) this.target.x += 20;
            this.sayCd -= dt;
            if (this.sayCd <= 0) { this.sayCd = 8 + Math.random() * 10; game.bearSay(this, 'calm'); }
          }
          if (this.alert && game.provoked) this.setState('stalk');
          break;
        }
        case 'stalk': {
          // идём на игрока (или к лестнице крепости), с зигзагом на открытой местности
          const goal = this.navGoal(pp);
          const gYaw = Math.atan2(goal.x - this.pos.x, goal.z - this.pos.z);
          const zig = goal.direct && dist > 12 ? Math.sin(this.phase * 0.9 + this.id) * 0.5 : 0;
          wantYaw = gYaw + zig + this.detour;
          move = spd;
          if (goal.climb && !this.climbSaid) { this.climbSaid = true; game.bearSay(this, 'climb'); }
          const up = pp.y - this.pos.y > 4;
          const see = up || G.world.lineClear(tmp.set(this.pos.x, this.pos.y + 1, this.pos.z), tmp2.set(pp.x, pp.y + 1, pp.z));
          this.sayCd -= dt;
          if (this.sayCd <= 0) { this.sayCd = 6 + Math.random() * 8; game.bearSay(this, 'taunt'); }
          if (this.fireCd <= 0 && dist < 60 && dist > 4 && see && !goal.climb) { this.setState('charge'); if (Math.random() < 0.7) game.bearSay(this, 'fire'); }
          else if (this.coverCd <= 0 && dist > 12) this.setState('cover');
          else if (dist < 2.6 + this.scale * 0.4 && Math.abs(pp.y - this.pos.y) < 1.5) this.setState('swipe');
          break;
        }
        case 'cover': {
          // прикрывает шары лапами, медленно идёт боком
          cover = Math.min(1, this.stateT * 5);
          wantYaw = toYaw;
          move = spd * 0.2;
          const dur = 1.6 + this.opts.coverTime;
          if (this.stateT > dur) { cover = 0; this.coverCd = 4 + Math.random() * 6; this.setState('stalk'); }
          if (dist < 3) this.setState('swipe');
          break;
        }
        case 'charge': {
          // заряжает шары и стреляет ими в ваши шары
          wantYaw = toYaw; charge = Math.min(1, this.stateT / 0.8);
          if (this.stateT > 0.85) {
            game.bearFire(this);
            this.fireCd = this.fireInterval * (0.7 + Math.random() * 0.6) / (1 + this.enraged * 0.4);
            this.setState('recoil');
          }
          break;
        }
        case 'recoil': {
          wantYaw = toYaw; charge = Math.max(0, 1 - this.stateT * 3);
          if (this.stateT > 0.4) this.setState('stalk');
          break;
        }
        case 'swipe': {
          wantYaw = toYaw;
          swipe = Math.sin(Math.min(1, this.stateT / 0.55) * Math.PI);
          if (this.stateT > 0.3 && !this.swiped) {
            this.swiped = true;
            if (Math.random() < 0.5) game.bearSay(this, 'swipe');
            if (dist < 3.2 + this.scale * 0.4 && Math.abs(pp.y - this.pos.y) < 1.6) game.playerHit('Медведь дал лапой по шарам!', this);
            else G.audio.whoosh();
          }
          if (this.stateT > 0.8) { this.swiped = false; this.fireCd = Math.max(this.fireCd, 1); this.setState('stalk'); }
          break;
        }
        case 'dodge': {
          const k = Math.max(0, 1 - this.stateT / 0.4);
          this.pos.addScaledVector(this.dodgeVel, dt * k * 1.6);
          wantYaw = toYaw;
          if (this.stateT > 0.45) { this.setState('dance'); game.bearSay(this, 'mogu', true); }
          break;
        }
        case 'dance': {
          // «Я тебя могну»: руки перед грудью качаются из стороны в сторону в такт (бит 0,35 с)
          wantYaw = toYaw;
          dance = Math.min(1, this.stateT * 8) * Math.min(1, (1.45 - this.stateT) * 8);
          if (this.stateT > 1.45) this.setState(this.alert ? 'stalk' : 'wander');
          break;
        }
        case 'hurt': {
          hurt = Math.sin(Math.min(1, this.stateT / 1.3) * Math.PI);
          if (this.stateT > 1.4) { this.coverCd = 0.5; this.setState('stalk'); }
          break;
        }
        case 'dead': {
          const k = Math.min(1, this.stateT / 0.9);
          this.root.rotation.x = -k * k * Math.PI / 2;
          this.root.position.y = this.pos.y + Math.sin(k * Math.PI) * 0.2;
          if (this.stateT > 4) this.root.position.y = this.pos.y - (this.stateT - 4) * 0.6;
          if (this.stateT > 6.5) this.remove = true;
          this.animate(dt, 0, 0, 0, 0, 1);
          return;
        }
      }

      // поворот
      let dy = wantYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.yaw += dy * Math.min(1, dt * 5);

      // движение
      if (move > 0) {
        this.pos.x += Math.sin(this.yaw) * move * dt;
        this.pos.z += Math.cos(this.yaw) * move * dt;
      }
      // расталкиваем друг друга
      for (const o of game.bears) {
        if (o === this || o.dead) continue;
        const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z, d = Math.hypot(ox, oz), m = 1.2 * (this.scale + o.scale) / 2;
        if (d < m && d > 0.01) { this.pos.x += (ox / d) * (m - d) * 0.5; this.pos.z += (oz / d) * (m - d) * 0.5; }
      }
      // не залезать в игрока
      { const ox = this.pos.x - pp.x, oz = this.pos.z - pp.z, d = Math.hypot(ox, oz), m = 0.9 + 0.5 * this.scale;
        if (d < m && Math.abs(pp.y - this.pos.y) < 1.5) { if (d < 0.01) { this.pos.x += m; } else { this.pos.x = pp.x + (ox / d) * m; this.pos.z = pp.z + (oz / d) * m; } } }
      const feet = this.pos.y;
      G.world.collide(this.pos, 0.55 * this.scale, feet, 0.5);
      const gy = G.world.groundAt(this.pos.x, this.pos.z, feet + 0.1, 0.5);
      this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 10);

      // застрял — обходим
      this.stuckT += dt;
      if (this.stuckT > 1) {
        const moved = this.pos.distanceTo(this.lastPos);
        if (move > 0.5 && moved < 0.5) this.detour = (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.6);
        else this.detour *= 0.4;
        this.lastPos.copy(this.pos); this.stuckT = 0;
      }

      if (move > 0.5) { this.stepT -= dt * move; if (this.stepT <= 0) { this.stepT = 1.6 * this.scale; game.bearStep(this); } }
      this.root.position.copy(this.pos);
      this.root.rotation.y = this.yaw;
      this.animate(dt, move / Math.max(1, this.speed), cover, charge, swipe, 0, hurt, dance);

      // свечение шаров пульсирует, ярче при зарядке
      const pulse = 0.9 + Math.sin(this.phase * 6) * 0.08 + charge * 0.9;
      for (let i = 0; i < 2; i++) {
        if (!this.balls[i]) continue;
        this.ballGlows[i].scale.setScalar(pulse * (1 + charge * 0.8));
        this.ballMeshes[i].vis.material.emissiveIntensity = 1.2 + charge * 2;
      }
    }

    animate(dt, walk, cover, charge, swipe, dead, hurt, dance) {
      hurt = hurt || 0; dance = dance || 0;
      const BEAT = 0.35, sw = Math.sin(this.stateT * Math.PI / BEAT) * dance, bounce = Math.abs(Math.sin(this.stateT * Math.PI / BEAT)) * dance;
      const t = this.phase * (4 + walk * 5);
      const amp = Math.min(1, walk) * 0.55;
      const bob = Math.abs(Math.sin(t)) * 0.06 * Math.min(1, walk);
      this.hips.position.y = 1.0 + bob - hurt * 0.25 - bounce * 0.09;
      this.hips.rotation.y = -sw * 0.12;
      // ноги
      this.legs[0].thigh.rotation.x = Math.sin(t) * amp - hurt * 0.6;
      this.legs[1].thigh.rotation.x = -Math.sin(t) * amp - hurt * 0.6;
      this.legs[0].knee.rotation.x = Math.max(0, -Math.sin(t)) * amp * 1.2 + hurt * 0.9 + bounce * 0.35;
      this.legs[1].knee.rotation.x = Math.max(0, Math.sin(t)) * amp * 1.2 + hurt * 0.9 + bounce * 0.35;
      if (dance) { this.legs[0].thigh.rotation.x -= bounce * 0.2; this.legs[1].thigh.rotation.x -= bounce * 0.2; }
      this.legs[0].thigh.rotation.z = hurt * 0.15; this.legs[1].thigh.rotation.z = -hurt * 0.15;
      // торс: наклон вперёд при ходьбе, назад при зарядке (таз вперёд)
      this.torso.rotation.x = walk * 0.15 - charge * 0.35 + hurt * 0.7 + swipe * 0.35 + cover * 0.6;
      this.hips.rotation.x = -charge * 0.2;
      this.hips.position.z = charge * 0.1;
      this.torso.rotation.z = Math.sin(this.phase * 1.3) * 0.03 + sw * 0.08;
      this.torso.rotation.y = sw * 0.3;
      this.head.rotation.x = -charge * 0.3 - hurt * 0.4;
      this.jaw.position.y = -0.15 - (charge + swipe + hurt) * 0.05;
      // руки
      for (const a of this.arms) {
        const swing = Math.sin(t + (a.s > 0 ? 0 : Math.PI)) * amp * 0.7;
        // прикрытие: лапы вниз и к центру, перед шарами
        let rx = swing * (1 - cover), rz = a.s * 0.15, ex = -0.4;
        rx += cover * -0.3; rz += cover * -a.s * 0.58; ex += cover * 0.32;
        // зарядка: руки в стороны
        rz += charge * a.s * 0.9; rx += charge * -0.3;
        // удар лапой
        if (a.s > 0) { rx += swipe * -2.1; ex += swipe * 0.9; }
        // боль: хватается за пах
        rx += hurt * -0.4; rz += hurt * -a.s * 0.55; ex += hurt * -1.0;
        // танец: предплечья горизонтально перед грудью, обе руки качаются в одну сторону
        let ry = 0;
        if (dance) {
          rx = rx * (1 - dance) + dance * -0.55;
          rz = rz * (1 - dance) + dance * (a.s * 0.25 + sw * 0.18);
          ex = ex * (1 - dance) + dance * -1.05;
          ry = dance * (-a.s * 0.75 + sw * 0.7);
        }
        a.sh.rotation.set(rx, ry, rz);
        a.el.rotation.x = ex;
      }
    }

    dispose() {
      this.scene.remove(this.root);
    }
  }
  Bear.nextId = 1;
  G.Bear = Bear;
})();
