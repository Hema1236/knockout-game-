const state = {
  hits: 0,
  currentColor: '#E53935',
  audioCtx: null,
  lastHitTime: 0,
  combo: 0,
  particles: [],
  rafId: null,
};

const MILESTONES = [10, 25, 50, 100, 250, 500, 1000];
const COMBO_WINDOW = 1200;

const btn = document.getElementById('knockout-btn');
const countEl = document.getElementById('count');
const flashOverlay = document.getElementById('flash-overlay');
const canvas = document.getElementById('particle-canvas');
const ctx = canvas.getContext('2d');
const customColorInput = document.getElementById('custom-color');
const swatches = document.querySelectorAll('.swatch:not(.custom-swatch)');

// --- Audio ---

function initAudio() {
  if (state.audioCtx) return;
  state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playKnockoutSound() {
  const ac = state.audioCtx;
  if (ac.state === 'suspended') ac.resume();
  const now = ac.currentTime;

  const compressor = ac.createDynamicsCompressor();
  compressor.threshold.value = -6;
  compressor.knee.value = 3;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.001;
  compressor.release.value = 0.1;
  compressor.connect(ac.destination);

  // Layer 1: sub-bass thump
  const osc = ac.createOscillator();
  const oscGain = ac.createGain();
  const lowpass = ac.createBiquadFilter();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(80, now);
  osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);

  oscGain.gain.setValueAtTime(0.9, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

  lowpass.type = 'lowpass';
  lowpass.frequency.value = 200;
  lowpass.Q.value = 0.8;

  osc.connect(oscGain);
  oscGain.connect(lowpass);
  lowpass.connect(compressor);
  osc.start(now);
  osc.stop(now + 0.25);

  // Layer 2: attack crack (white noise)
  const bufferSize = ac.sampleRate * 0.05;
  const noiseBuffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const noise = ac.createBufferSource();
  const noiseGain = ac.createGain();
  const bandpass = ac.createBiquadFilter();

  noise.buffer = noiseBuffer;

  noiseGain.gain.setValueAtTime(1.0, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

  bandpass.type = 'bandpass';
  bandpass.frequency.value = 1200;
  bandpass.Q.value = 2.0;

  const noiseLevel = ac.createGain();
  noiseLevel.gain.value = 0.4;

  noise.connect(noiseGain);
  noiseGain.connect(bandpass);
  bandpass.connect(noiseLevel);
  noiseLevel.connect(compressor);
  noise.start(now);
}

// --- Particles ---

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function spawnParticles(x, y) {
  const [r, g, b] = hexToRgb(state.currentColor);
  const count = 16;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 200 + Math.random() * 220;
    const lighter = Math.random() > 0.5;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 1 / (0.4 + Math.random() * 0.3) / 60,
      radius: 3 + Math.random() * 4,
      r: lighter ? Math.min(255, r + 60) : r,
      g: lighter ? Math.min(255, g + 60) : g,
      b: lighter ? Math.min(255, b + 60) : b,
    });
  }
  if (!state.rafId) animateParticles();
}

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  state.particles = state.particles.filter(p => p.life > 0);

  for (const p of state.particles) {
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    p.vy += 8;
    p.life -= p.decay;

    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * p.life, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
    ctx.fill();
  }

  ctx.globalAlpha = 1;

  if (state.particles.length > 0) {
    state.rafId = requestAnimationFrame(animateParticles);
  } else {
    state.rafId = null;
  }
}

// --- Color ---

function darkenHex(hex) {
  const [r, g, b] = hexToRgb(hex);
  const ch = v => Math.floor(v * 0.6).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

function applyColor(hex) {
  state.currentColor = hex;
  btn.style.setProperty('--btn-color', hex);
  btn.style.setProperty('--btn-shadow', darkenHex(hex));
}

// --- Animations ---

function addPunchClass() {
  btn.classList.remove('punching');
  void btn.offsetHeight; // force reflow to restart animation
  btn.classList.add('punching');
  btn.addEventListener('animationend', () => btn.classList.remove('punching'), { once: true });
}

function addShakeClass() {
  document.body.classList.remove('shaking');
  void document.body.offsetHeight;
  document.body.classList.add('shaking');
  document.body.addEventListener('animationend', () => document.body.classList.remove('shaking'), { once: true });
}

function triggerFlash() {
  flashOverlay.style.opacity = '0.18';
  requestAnimationFrame(() => {
    requestAnimationFrame(() => { flashOverlay.style.opacity = '0'; });
  });
}

function updateCounter() {
  countEl.textContent = state.hits;
  countEl.classList.remove('popping', 'milestone');
  void countEl.offsetHeight;
  if (MILESTONES.includes(state.hits)) {
    countEl.classList.add('milestone');
    countEl.addEventListener('animationend', () => countEl.classList.remove('milestone'), { once: true });
  } else {
    countEl.classList.add('popping');
    countEl.addEventListener('animationend', () => countEl.classList.remove('popping'), { once: true });
  }
}

function showFloatingText(text, color) {
  const comboEl = document.getElementById('combo-display');
  const span = document.createElement('span');
  span.className = 'combo-text';
  span.textContent = text;
  span.style.color = color || '#fff';
  if (state.combo >= 10) span.style.fontSize = 'clamp(1.2rem, 4vw, 1.8rem)';
  comboEl.innerHTML = '';
  comboEl.appendChild(span);
  span.addEventListener('animationend', () => span.remove(), { once: true });
}

// --- Main click handler ---

function onButtonClick(e) {
  initAudio();

  const now = Date.now();
  const timeSinceLast = now - state.lastHitTime;

  if (timeSinceLast < COMBO_WINDOW) {
    state.combo++;
    if (state.combo >= 2) {
      const comboColor = state.combo >= 10 ? '#FFD700' : state.combo >= 5 ? '#FF9800' : '#ff4444';
      showFloatingText(`COMBO x${state.combo}!`, comboColor);
    }
  } else {
    state.combo = 1;
  }
  state.lastHitTime = now;

  state.hits++;
  updateCounter();

  playKnockoutSound();
  addPunchClass();
  addShakeClass();
  triggerFlash();

  const rect = btn.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  spawnParticles(cx, cy);

  if (MILESTONES.includes(state.hits)) {
    showFloatingText(`${state.hits} KOs!`, '#FFD700');
  }
}

// --- 3D press effect ---

btn.addEventListener('mousedown', () => btn.classList.add('pressed'));
btn.addEventListener('mouseup', () => btn.classList.remove('pressed'));
btn.addEventListener('mouseleave', () => btn.classList.remove('pressed'));
btn.addEventListener('touchstart', () => btn.classList.add('pressed'), { passive: true });
btn.addEventListener('touchend', () => btn.classList.remove('pressed'));

btn.addEventListener('click', onButtonClick);

// --- Swatch color pickers ---

swatches.forEach(swatch => {
  swatch.addEventListener('click', () => {
    swatches.forEach(s => s.classList.remove('selected'));
    document.querySelector('.custom-swatch').classList.remove('selected');
    swatch.classList.add('selected');
    applyColor(swatch.dataset.color);
    customColorInput.value = swatch.dataset.color;
  });
});

customColorInput.addEventListener('input', e => {
  swatches.forEach(s => s.classList.remove('selected'));
  document.querySelector('.custom-swatch').classList.add('selected');
  applyColor(e.target.value);
});

// --- Init ---

resizeCanvas();
window.addEventListener('resize', resizeCanvas);
applyColor(state.currentColor);
