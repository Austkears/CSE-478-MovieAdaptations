const screen      = document.getElementById('screen');
const scenes      = [...document.querySelectorAll('.scene')];
const dotsWrap    = document.getElementById('dots');
const enterPrompt = document.getElementById('enterPrompt');
const prevBtn     = document.getElementById('prevBtn');
const nextBtn     = document.getElementById('nextBtn');

let current = 0;
let opened  = false;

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

function goTo(index) {
  if (index === current) return;
  scenes[current].classList.remove('active');
  dots[current].classList.remove('on');

  current = (index + scenes.length) % scenes.length;

  scenes[current].classList.add('active');
  dots[current].classList.add('on');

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