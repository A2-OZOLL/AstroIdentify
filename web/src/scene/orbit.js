/** Orbit controls and the transition between two objects. Time is in seconds. */
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (t) => t * t * (3 - 2 * t);

export function createOrbit(config) {
  let time = 0;
  let spin = 0;
  let tilt = 0;
  let index = 0;
  let destination = 0;
  let progress = 1;
  let dragging = false;
  let grid = 0;

  function arrive() {
    if (index === destination) return;
    index = destination;
    spin = tilt = 0;
  }

  function settle() {
    arrive();
    progress = 1;
    grid = 0;
    time = Math.max(time, config.arrivalSeconds);
  }

  function select(next, instant) {
    destination = next;
    if (instant) return settle();
    // Keep the current zoom and reverse the move if a second click changes course.
    const distance = Math.min(progress, 1 - progress);
    progress = index === next ? 1 - distance : distance;
  }

  function drag(dx, dy) {
    spin += dx * 4;
    tilt = clamp(tilt + dy * 2, -.62, .26);
  }

  function step(dt) {
    time += dt;
    progress = Math.min(1, progress + dt / config.transitionSeconds);
    if (progress >= .5) arrive();
    if (!dragging) {
      spin += config.spinPerSecond * dt;
      tilt *= Math.exp(-dt * 2.2);
    }
    grid += ((dragging ? .36 : 0) - grid) * (1 - Math.exp(-dt * 6));
  }

  function frame(still, flight) {
    const entry = still ? 0 : 1 - ease(Math.min(1, time / config.arrivalSeconds));
    const transition = still ? 0 : ease(1 - Math.abs(progress * 2 - 1));
    return {
      index, time, transition, flight,
      spin: spin - entry * .33 + transition * .32,
      tilt: tilt + (still ? 0 : .043 * Math.sin(time * .18)) - .2 * entry,
      roll: -.14 * entry - .22 * transition,
      wire: Math.max(grid, transition, entry * .34, flight),
      zoom: (1 - .17 * entry) * (1 - .08 * transition),
    };
  }

  return {
    select, drag, step, frame, settle,
    setDragging(value) { dragging = value; },
    get index() { return index; },
    get moving() { return progress < 1; },
  };
}
