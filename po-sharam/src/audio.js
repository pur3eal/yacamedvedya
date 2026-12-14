// Синтезированные звуки через Web Audio — без звуковых файлов.
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const A = (G.audio = { ctx: null, master: null, volume: 0.7, noiseBuf: null });

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { A.ctx = new AC(); } catch (e) { return; }
    A.master = A.ctx.createGain();
    A.master.gain.value = A.volume;
    A.master.connect(A.ctx.destination);
    const len = A.ctx.sampleRate * 2;
    A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
    const d = A.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.startWind();
  };

  A.setVolume = function (v) { A.volume = v; if (A.master) A.master.gain.value = v; };

  function noise(dur) {
    const s = A.ctx.createBufferSource();
    s.buffer = A.noiseBuf;
    s.loop = dur > 2;
    s.start(A.ctx.currentTime, Math.random() * 1.5);
    return s;
  }
  // gain с огибающей; pan от -1 до 1, dist ослабляет
  function out(vol, pan) {
    const g = A.ctx.createGain(); g.gain.value = vol;
    if (pan !== undefined && A.ctx.createStereoPanner) {
      const p = A.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); p.connect(A.master);
    } else g.connect(A.master);
    return g;
  }

  A.startWind = function () {
    const n = noise(10);
    const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    const g = A.ctx.createGain(); g.gain.value = 0.06;
    const lfo = A.ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lg = A.ctx.createGain(); lg.gain.value = 220;
    lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    n.connect(f); f.connect(g); g.connect(A.master);
  };

  A.shot = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const n = noise(1);
    const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const g = out(0); g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    n.connect(f); f.connect(g); n.stop(t + 1);
    const o = A.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g2 = out(0); g2.gain.setValueAtTime(0.9, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g2); o.start(t); o.stop(t + 0.4);
    // эхо по лесу
    const n2 = noise(1);
    const f2 = A.ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 500;
    const g3 = out(0); g3.gain.setValueAtTime(0.0001, t); g3.gain.linearRampToValueAtTime(0.18, t + 0.3); g3.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    n2.connect(f2); f2.connect(g3); n2.stop(t + 2);
  };

  A.click = function (pitch) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator(); o.type = 'square'; o.frequency.value = pitch || 900;
    const g = out(0); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); o.start(t); o.stop(t + 0.06);
  };

  A.bolt = function () {
    if (!A.ctx) return;
    A.click(700);
    setTimeout(() => A.click(1100), 160);
    setTimeout(() => A.click(500), 340);
  };

  A.empty = function () { A.click(2200); };

  // «Бдыщ» по шару: смешной пружинящий звук
  A.boing = function (pan) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.45);
    const lfo = A.ctx.createOscillator(); lfo.frequency.value = 22;
    const lg = A.ctx.createGain(); lg.gain.value = 70; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.6);
    const g = out(0, pan); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g); o.start(t); o.stop(t + 0.6);
    // стеклянный «дзынь»
    const o2 = A.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 2400;
    const g2 = out(0, pan); g2.gain.setValueAtTime(0.25, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o2.connect(g2); o2.start(t); o2.stop(t + 0.3);
  };

  A.thud = function (pan, vol) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const n = noise(1); const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = out(0, pan); g.gain.setValueAtTime(vol || 0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f); f.connect(g); n.stop(t + 0.2);
  };

  // рёв медведя: пила с вибрато через фильтр; vol зависит от расстояния
  A.roar = function (pan, vol, pitch) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime, d = 1.1;
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    const base = (pitch || 1) * 85;
    o.frequency.setValueAtTime(base * 1.3, t); o.frequency.linearRampToValueAtTime(base * 1.6, t + 0.3); o.frequency.exponentialRampToValueAtTime(base * 0.8, t + d);
    const lfo = A.ctx.createOscillator(); lfo.frequency.value = 13;
    const lg = A.ctx.createGain(); lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + d);
    const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.2;
    const g = out(0, pan); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime((vol || 0.5), t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + d);
    const n = noise(1); const f2 = A.ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 900;
    const g2 = out(0, pan); g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime((vol || 0.5) * 0.5, t + 0.1); g2.gain.exponentialRampToValueAtTime(0.001, t + d);
    n.connect(f2); f2.connect(g2); n.stop(t + d);
  };

  // жалобный визг медведя, когда попали по шару
  A.yelp = function (pan, vol) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(950, t + 0.15); o.frequency.exponentialRampToValueAtTime(380, t + 0.7);
    const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    const g = out(0, pan); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.4, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.8);
  };

  // ваш крик, когда попали по вашим шарам
  A.ouch = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t); o.frequency.linearRampToValueAtTime(620, t + 0.2); o.frequency.linearRampToValueAtTime(520, t + 0.7);
    const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2;
    const g = out(0); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.9);
  };

  A.whoosh = function (pan) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const n = noise(1); const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2000, t + 0.3);
    const g = out(0, pan); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    n.connect(f); f.connect(g); n.stop(t + 0.5);
  };

  // залп шарами: лазерный «пиу»
  A.zap = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(1600, t); o.frequency.exponentialRampToValueAtTime(200, t + 0.35);
    const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3000;
    const g = out(0); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.4);
  };

  A.fanfare = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    [523, 659, 784, 1047].forEach((fr, i) => {
      const o = A.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
      const g = out(0); g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.linearRampToValueAtTime(0.25, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.5);
      o.connect(g); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.55);
    });
  };

  // «Медвежья речь»: рычащие слоги в ритме фразы (звучит всегда, даже без синтеза речи)
  A.growlTalk = function (text, pan, vol, pitch, tail, beat) {
    if (!A.ctx) return;
    const syl = Math.max(2, Math.min(9, (text.match(/[аеёиоуыэюяАЕЁИОУЫЭЮЯ]/g) || []).length));
    let t = A.ctx.currentTime + 0.02;
    const base = 70 * (pitch || 1);
    for (let i = 0; i < syl; i++) {
      const last = i === syl - 1;
      const d = last && tail ? tail : 0.11 + Math.random() * 0.08;
      const o = A.ctx.createOscillator(); o.type = 'sawtooth';
      const f0 = base * (0.9 + Math.random() * 0.5) * (i === syl - 1 ? 1.25 : 1);
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.8 + Math.random() * 0.4), t + d);
      const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
      const v1 = 300 + Math.random() * 500;
      f.frequency.setValueAtTime(v1, t); f.frequency.linearRampToValueAtTime(v1 * (0.6 + Math.random()), t + d);
      const g = out(0, pan); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(f); f.connect(g); o.start(t); o.stop(t + d + 0.02);
      t += beat ? beat * (i === 1 ? 0.5 : 1) : d + 0.03;
    }
  };

  // Озвучка фраз синтезатором речи браузера (низким голосом), если он есть
  A.tts = true;
  let ruVoice = null, speakingUntil = 0;
  function pickVoice() {
    if (!window.speechSynthesis) return;
    const vs = speechSynthesis.getVoices();
    ruVoice = vs.find((v) => /ru/i.test(v.lang) && /male|муж|yuri|pavel|dmitr|maxim/i.test(v.name)) || vs.find((v) => /ru/i.test(v.lang)) || null;
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  A.unlockSpeech = function () {
    if (!window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
  };
  A.speak = function (text, vol, pitch, force, rate) {
    if (!A.tts || !window.speechSynthesis || !ruVoice) return false;
    const now = performance.now();
    // не перебиваем: фраза встаёт в очередь, если там не больше одной
    if (!force && now < speakingUntil && speechSynthesis.pending) return false;
    try {
      if (force) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = ruVoice; u.lang = ruVoice.lang;
      u.pitch = pitch; u.rate = rate || 0.95; u.volume = Math.max(0.05, Math.min(1, vol)) * A.volume;
      speechSynthesis.speak(u);
      speakingUntil = Math.max(speakingUntil, now) + 600 + text.length * 70 / (rate || 1);
      return true;
    } catch (e) { return false; }
  };
  A.hasVoice = function () { return !!ruVoice; };

  A.grunt = function (pan, vol, pitch) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime, d = 0.35;
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    const b = 60 * (pitch || 1);
    o.frequency.setValueAtTime(b * 1.2, t); o.frequency.exponentialRampToValueAtTime(b * 0.7, t + d);
    const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = out(0, pan); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + d);
  };

  A.step = function () {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const n = noise(1); const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 400;
    const g = out(0); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    n.connect(f); f.connect(g); n.stop(t + 0.12);
  };
})();
