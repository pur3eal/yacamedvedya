// Процедурные текстуры: рисуем на canvas, никаких внешних картинок.
(function () {
  'use strict';
  const G = (window.G = window.G || {});

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  G.rng = rng;

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return [c, c.getContext('2d')];
  }

  function toTex(c, repeat) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat, repeat);
    t.anisotropy = 4;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // Пятнистый шум: много полупрозрачных кругов разных оттенков
  function blotches(ctx, size, r, colors, count, rmin, rmax, alpha) {
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = alpha * (0.4 + r() * 0.6);
      ctx.fillStyle = colors[(r() * colors.length) | 0];
      const x = r() * size, y = r() * size, rad = rmin + r() * (rmax - rmin);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        ctx.beginPath();
        ctx.arc(x + dx * size, y + dy * size, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  G.makeTextures = function () {
    const T = {};

    // трава
    {
      const [c, x] = canvas(512); const r = rng(11);
      x.fillStyle = '#56653f'; x.fillRect(0, 0, 512, 512);
      blotches(x, 512, r, ['#4a5a35', '#66733f', '#5d6b3a', '#6f6a3e', '#3f4f30'], 260, 10, 60, 0.35);
      for (let i = 0; i < 9000; i++) {
        x.strokeStyle = ['#7c8a4e', '#43532e', '#8b8650', '#566a3a', '#9a8e5a'][(r() * 5) | 0];
        x.globalAlpha = 0.5 + r() * 0.5;
        const px = r() * 512, py = r() * 512, l = 2 + r() * 5, a = -Math.PI / 2 + (r() - 0.5) * 1.2;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
      // опавшие листья
      for (let i = 0; i < 260; i++) {
        x.globalAlpha = 0.8; x.fillStyle = ['#b5612a', '#c98a2e', '#8e3b1e', '#d9a441'][(r() * 4) | 0];
        x.beginPath(); x.ellipse(r() * 512, r() * 512, 2 + r() * 2, 1 + r(), r() * 3, 0, 7); x.fill();
      }
      x.globalAlpha = 1;
      T.grass = toTex(c, 60);
    }

    // мех медведя
    {
      const [c, x] = canvas(256); const r = rng(5);
      x.fillStyle = '#5a3b26'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 7000; i++) {
        x.strokeStyle = ['#3d2617', '#6e4a2f', '#7c5636', '#2e1c10', '#8a623e'][(r() * 5) | 0];
        x.globalAlpha = 0.6; x.lineWidth = 1 + r();
        const px = r() * 256, py = r() * 256, l = 3 + r() * 7, a = Math.PI / 2 + (r() - 0.5) * 0.9;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
      x.globalAlpha = 1;
      T.fur = toTex(c, 2);
    }

    // бетон
    {
      const [c, x] = canvas(256); const r = rng(7);
      x.fillStyle = '#8d9092'; x.fillRect(0, 0, 256, 256);
      blotches(x, 256, r, ['#7b7f81', '#9a9d9e', '#6d7072', '#a3a5a4', '#76786f'], 200, 4, 30, 0.25);
      for (let i = 0; i < 3000; i++) { x.fillStyle = r() < 0.5 ? '#5f6264' : '#b1b3b3'; x.globalAlpha = 0.5; x.fillRect(r() * 256, r() * 256, 1, 1); }
      x.globalAlpha = 0.45; x.strokeStyle = '#55585a';
      for (let i = 0; i < 6; i++) { x.beginPath(); let px = r() * 256, py = r() * 256; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 30; py += (r() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); }
      // потёки
      for (let i = 0; i < 25; i++) { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(60,55,45,.35)'); g.addColorStop(1, 'rgba(60,55,45,0)'); x.fillStyle = g; x.globalAlpha = 0.5; x.fillRect(r() * 256, 0, 2 + r() * 5, 60 + r() * 190); }
      x.globalAlpha = 1;
      T.concrete = toTex(c, 1);
    }

    // асфальт / мокрая плитка
    {
      const [c, x] = canvas(256); const r = rng(9);
      x.fillStyle = '#4a4e50'; x.fillRect(0, 0, 256, 256);
      blotches(x, 256, r, ['#3b3f41', '#575b5c', '#2f3335', '#4f5a4a'], 160, 6, 40, 0.35);
      for (let i = 0; i < 5000; i++) { x.fillStyle = r() < 0.5 ? '#2a2d2f' : '#6a6e70'; x.globalAlpha = 0.6; x.fillRect(r() * 256, r() * 256, 1.5, 1.5); }
      x.globalAlpha = 1;
      T.asphalt = toTex(c, 1);
    }

    // ржавчина / облезлая краска
    function rust(base, seed) {
      const [c, x] = canvas(256); const r = rng(seed);
      x.fillStyle = base; x.fillRect(0, 0, 256, 256);
      blotches(x, 256, r, ['#6b2c17', '#8a4a22', '#4a1f12', '#a0612d', '#3a2a22'], 140, 4, 26, 0.55);
      for (let i = 0; i < 2500; i++) { x.fillStyle = r() < 0.5 ? '#2a1a12' : '#b37a45'; x.globalAlpha = 0.5; x.fillRect(r() * 256, r() * 256, 1.5, 1.5); }
      x.globalAlpha = 1;
      return toTex(c, 1);
    }
    T.rustRed = rust('#7a2e22', 3);
    T.rustOrange = rust('#b0582a', 4);
    T.rustGreen = rust('#4d5a3c', 8);
    T.rustYellow = rust('#c9a22a', 12);

    // кора
    {
      const [c, x] = canvas(128); const r = rng(21);
      x.fillStyle = '#4a3324'; x.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 400; i++) { x.strokeStyle = r() < 0.5 ? '#2c1d13' : '#6a4a33'; x.globalAlpha = 0.7; x.lineWidth = 1 + r() * 2; const px = r() * 128; x.beginPath(); x.moveTo(px, r() * 128); x.lineTo(px + (r() - 0.5) * 4, r() * 128); x.stroke(); }
      x.globalAlpha = 1;
      T.bark = toTex(c, 1);
    }

    // доски
    {
      const [c, x] = canvas(128); const r = rng(31);
      for (let i = 0; i < 8; i++) { x.fillStyle = ['#6b4a2e', '#7a5836', '#5c3f27'][i % 3]; x.fillRect(0, i * 16, 128, 15); x.fillStyle = '#2b1d12'; x.fillRect(0, i * 16 + 15, 128, 1); }
      for (let i = 0; i < 300; i++) { x.fillStyle = 'rgba(30,20,10,.4)'; x.fillRect(r() * 128, r() * 128, 6 + r() * 14, 1); }
      T.planks = toTex(c, 1);
    }

    // свечение (спрайт)
    {
      const [c, x] = canvas(128);
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,250,200,1)');
      g.addColorStop(0.2, 'rgba(255,215,60,.85)');
      g.addColorStop(0.5, 'rgba(255,170,20,.25)');
      g.addColorStop(1, 'rgba(255,150,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      T.glow = new THREE.CanvasTexture(c);
    }
    // дымка/частица
    {
      const [c, x] = canvas(64);
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      T.soft = new THREE.CanvasTexture(c);
    }
    // листва (альфа-карта для лиственных крон)
    {
      const [c, x] = canvas(128); const r = rng(41);
      x.fillStyle = '#fff';
      for (let i = 0; i < 140; i++) { x.beginPath(); x.ellipse(r() * 128, r() * 128, 3 + r() * 6, 2 + r() * 3, r() * 3, 0, 7); x.fill(); }
      T.leaves = toTex(c, 1);
    }
    return T;
  };
})();
