const screen      = document.getElementById('screen');
const scenes      = [...document.querySelectorAll('.scene')];
const dotsWrap    = document.getElementById('dots');
const enterPrompt = document.getElementById('enterPrompt');
const prevBtn     = document.getElementById('prevBtn');
const nextBtn     = document.getElementById('nextBtn');

let current = 0;
let opened  = false;

let _audioCtx;
function projectorClick() {
  try {
    _audioCtx = _audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = _audioCtx.currentTime;

    // mechanical clack: short filtered noise burst
    const noise = _audioCtx.createBuffer(1, _audioCtx.sampleRate * 0.03, _audioCtx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = _audioCtx.createBufferSource();
    src.buffer = noise;

    const hp = _audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;

    const gain = _audioCtx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    src.connect(hp).connect(gain).connect(_audioCtx.destination);
    src.start(t);
    src.stop(t + 0.05);
  } catch (_) { /* audio not available, ignore */ }
}

// Build dots
scenes.forEach((_, i) => {
  const dot = document.createElement('i');
  if (i === 0) dot.classList.add('on');
  dot.addEventListener('click', (e) => {
    e.stopPropagation();
    goTo(i);
  });
  dotsWrap.appendChild(dot);
});
const dots = [...dotsWrap.children];

// Scrolling multi-line text: fade the edge(s) that hide more text
const scrollTexts = [...document.querySelectorAll('.scroll-text')];
function updateScrollCue(el) {
  el.classList.toggle('more-above', el.scrollTop > 2);
  el.classList.toggle('more-below', el.scrollTop + el.clientHeight < el.scrollHeight - 2);
}
scrollTexts.forEach(el => el.addEventListener('scroll', () => updateScrollCue(el), { passive: true }));
window.addEventListener('resize', () => scrollTexts.forEach(updateScrollCue));

function goTo(index) {
  if (index === current) return;
  projectorClick();
  scenes[current].classList.remove('active');
  dots[current].classList.remove('on');

  current = (index + scenes.length) % scenes.length;

  scenes[current].classList.add('active');
  dots[current].classList.add('on');

  // start each scene's scrolling text from the top
  scenes[current].querySelectorAll('.scroll-text').forEach(el => {
    el.scrollTop = 0;
    updateScrollCue(el);
  });

  // subtle screen flash on transition
  screen.animate(
    [
      { boxShadow: '0 0 40px rgba(255,240,200,0.18), 0 0 120px rgba(255,230,180,0.10)' },
      { boxShadow: '0 0 80px rgba(255,240,200,0.45), 0 0 180px rgba(255,230,180,0.25)' },
      { boxShadow: '0 0 40px rgba(255,240,200,0.18), 0 0 120px rgba(255,230,180,0.10)' }
    ],
    { duration: 900, easing: 'ease-in-out' }
  );

  d3.selectAll(".tooltip").transition().duration(200).style("opacity", 0);
}

function next() { goTo(current + 1); }
function prev() { goTo(current - 1); }

// Open curtains on first click
function openTheater() {
  if (opened) return;
  opened = true;
  document.body.classList.add('opened');
  setTimeout(() => enterPrompt.remove(), 1100);
}

enterPrompt.addEventListener('click', openTheater);

// Clicking the screen advances
screen.addEventListener('click', () => {
  if (!opened) { openTheater(); return; }
  next();
});

// Controls
nextBtn.addEventListener('click', (e) => { e.stopPropagation(); next(); });
prevBtn.addEventListener('click', (e) => { e.stopPropagation(); prev(); });

// Keyboard navigation
document.addEventListener('keydown', (e) => {
  if (!opened) { openTheater(); return; }
  if (e.key === 'ArrowRight' || e.key === ' ') next();
  if (e.key === 'ArrowLeft') prev();
});