/* One clock for every animation, and one switch that stops them all. */
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const store = (box) => ({
  get: (key) => {
    try {
      return box().getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      box().setItem(key, value);
    } catch {
      /* private window */
    }
  },
});
export const visit = store(() => sessionStorage),
  always = store(() => localStorage);
export const motion = { paused: always.get('paused') === '1', fresh: true, onpause: [] };
export const running = () => !still && !motion.paused;
const tasks = [];
export const each = (task) => tasks.push(task);
export const refresh = () => {
  motion.fresh = true;
};
export function pause(on) {
  motion.paused = on;
  always.set('paused', on ? '1' : '0');
  for (const tell of motion.onpause) tell(on);
  refresh();
}
let last = performance.now();
const loop = (now) => {
  const dt = Math.min(0.05, (now - last) / 1000),
    fresh = motion.fresh;
  last = now;
  motion.fresh = false;
  requestAnimationFrame(loop);
  for (const task of tasks) task(dt, running(), fresh);
};
requestAnimationFrame(loop);
