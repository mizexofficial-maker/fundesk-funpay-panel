'use strict';
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ===== 1. Ambient Falling Snow (Flowline-inspired, Halo emerald tint) =====
  const canvas = document.getElementById('snowCanvas');
  if (canvas && !reduce) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const flakes = [];
    const COUNT = 85;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function spawn(randomY = false) {
      return {
        x: Math.random() * (W || 1280),
        y: randomY ? Math.random() * (H || 800) : -10 - Math.random() * 60,
        r: 1.0 + Math.random() * 2.8,
        vy: 0.45 + Math.random() * 1.15,
        vx: -0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        freq: 0.008 + Math.random() * 0.018,
        alpha: 0.25 + Math.random() * 0.58,
        mint: Math.random() < 0.22,
      };
    }
    resize();
    for (let i = 0; i < COUNT; i++) flakes.push(spawn(true));
    window.addEventListener('resize', resize, { passive: true });
    let tick = 0;
    function drawSnow() {
      tick++;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(tick * f.freq + f.phase) * 0.35;
        if (f.y > H + 12) flakes[i] = spawn(false);
        if (f.x < -12) f.x = W + 10;
        if (f.x > W + 12) f.x = -10;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.mint
          ? `rgba(184, 255, 227, ${f.alpha})`
          : `rgba(242, 248, 246, ${f.alpha})`;
        ctx.fill();
      }
      requestAnimationFrame(drawSnow);
    }
    requestAnimationFrame(drawSnow);
  }

  // ===== 2. Intro Splash + F -> Full Logo Morph + Underwater Audio (0–15s) =====
  const splash = document.getElementById('fdSplash');
  if (!splash) return;
  const bar = document.getElementById('fdSplashBar');
  const statusEl = document.getElementById('fdSplashStatus');

  let audioCtx = null;
  let audioEl = null;
  let gainNode = null;
  let filterNode = null;
  let closed = false;
  let audioStarted = false;

  function setupUnderwaterAudio() {
    if (audioEl) return;
    audioEl = new Audio('/intro.mp3');
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    const src = audioCtx.createMediaElementSource(audioEl);
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 380; // muffled underwater start
    filterNode.Q.value = 2.4;
    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0.001;
    src.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
  }

  function startAudioEnvelope() {
    if (!audioCtx || !gainNode || !filterNode) return;
    const t = audioCtx.currentTime;
    gainNode.gain.cancelScheduledValues(t);
    gainNode.gain.setValueAtTime(0.001, t);
    gainNode.gain.exponentialRampToValueAtTime(0.55, t + 2.8);
    gainNode.gain.setValueAtTime(0.55, t + 10.5);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + 14.9);

    filterNode.frequency.cancelScheduledValues(t);
    filterNode.frequency.setValueAtTime(380, t);
    filterNode.frequency.exponentialRampToValueAtTime(1150, t + 1.4);
    filterNode.frequency.exponentialRampToValueAtTime(13500, t + 3.6);
    filterNode.frequency.exponentialRampToValueAtTime(6800, t + 6.5);
    filterNode.frequency.exponentialRampToValueAtTime(12500, t + 9.5);
    filterNode.frequency.exponentialRampToValueAtTime(420, t + 14.9);
  }

  async function tryPlayAudio() {
    if (audioStarted) return true;
    try {
      setupUnderwaterAudio();
      if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
      await audioEl.play();
      audioStarted = true;
      startAudioEnvelope();
      removeUnlockListeners();
      return true;
    } catch {
      return false;
    }
  }

  const unlockHandler = () => { tryPlayAudio(); };
  function removeUnlockListeners() {
    document.removeEventListener('pointerdown', unlockHandler);
    document.removeEventListener('keydown', unlockHandler);
  }
  document.addEventListener('pointerdown', unlockHandler, { passive: true });
  document.addEventListener('keydown', unlockHandler, { passive: true });

  function closeSplash() {
    if (closed) return;
    closed = true;
    removeUnlockListeners();
    splash.classList.add('is-leaving');
    // Fade music smoothly out & back underwater exactly as loading finishes
    if (audioCtx && gainNode && filterNode && audioStarted) {
      const t = audioCtx.currentTime;
      try {
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(Math.max(0.001, gainNode.gain.value), t);
        gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        filterNode.frequency.cancelScheduledValues(t);
        filterNode.frequency.setValueAtTime(Math.max(320, filterNode.frequency.value), t);
        filterNode.frequency.exponentialRampToValueAtTime(320, t + 0.9);
      } catch {}
      setTimeout(() => { try { audioEl?.pause(); } catch {} }, 1000);
    } else {
      try { audioEl?.pause(); } catch {}
    }
    setTimeout(() => splash.remove(), 700);
  }

  function runTimeline() {
    const start = performance.now();
    const morphAt = 1650;
    const totalMs = 3650;
    let morphed = false;
    function step(now) {
      if (closed) return;
      const el = now - start;
      const pct = Math.min(100, (el / totalMs) * 100);
      if (bar) bar.style.width = pct + '%';
      if (el >= morphAt && !morphed) {
        morphed = true;
        splash.classList.add('is-morphed');
        if (statusEl) statusEl.textContent = 'Добро пожаловать в FunDesk';
      }
      if (el >= totalMs) {
        closeSplash();
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  tryPlayAudio();
  runTimeline();
})();
