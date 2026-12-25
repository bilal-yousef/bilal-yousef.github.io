import { reconstruction } from './reconstruction.js';
import { focusLoops } from './focus-loops.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero = document.querySelector('.hero');
const canvas = hero.querySelector('canvas');
const button = hero.querySelector('.pause');
const text = hero.querySelector('.intro');
const role = hero.querySelector('.role [aria-hidden]');

const opening = reconstruction({ hero, canvas, text, role, roles: JSON.parse(role.dataset.roles) }, still);
const loops = focusLoops([...document.querySelectorAll('[data-loop]')]);

let playing = !still;
let seen = true;
let time = 0;
let last = 0;
let frame = 0;

const tick = (now) => {
  const dt = Math.min(50, now - last);
  last = now;
  time += dt;
  if (seen) {
    opening.step(dt);
    opening.draw();
    if (canvas.dataset.phase !== opening.phase) canvas.dataset.phase = opening.phase;
  }
  loops.draw(time);
  frame = requestAnimationFrame(tick);
};
const run = () => {
  cancelAnimationFrame(frame);
  if (playing)
    frame = requestAnimationFrame((now) => {
      last = now;
      tick(now);
    });
};
const label = () => {
  button.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
  document.documentElement.classList.toggle('paused', !playing);
};

button.hidden = false;
button.addEventListener('click', () => {
  playing = !playing;
  label();
  run();
});
label();
loops.draw(still ? 4600 : 0, true);
canvas.dataset.phase = opening.phase;
run();

new IntersectionObserver(([entry]) => (seen = entry.isIntersecting)).observe(hero);

let width = hero.clientWidth;
let height = hero.clientHeight;
new ResizeObserver(() => {
  if (hero.clientWidth === width && hero.clientHeight === height) return;
  width = hero.clientWidth;
  height = hero.clientHeight;
  opening.resize();
  loops.resize();
  loops.draw(playing ? time : 4600, true);
}).observe(hero);

// Canvas text needs the web font before a still frame is final, and text size sets the layout.
document.fonts.load('600 17px Archivo').then(() => opening.resize());
