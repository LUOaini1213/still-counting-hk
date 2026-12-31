// Drawings of this site: the line of the last 28 days, the painted cross, the green floor. The paint comes from the Singapore version.
// Every drawing takes plain values and gives SVG text, so it can be tested in Node. Only wearPaint() touches the page.
import { DAY } from './time.js';

/** Make text safe inside HTML and SVG. */
export const escapeText = (text) => String(text ?? '').replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** A small random number maker with a fixed start, so that the same bay always gets the same paint. */
function dice(seed) {
  let state = 0;
  for (const letter of String(seed)) state = (Math.imul(state, 31) + letter.codePointAt(0)) | 0;
  return function roll() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const short = (number) => String(Math.round(number * 10) / 10);

/** The readings of the last 28 days: lowest, highest, how many, and whether they were all equal. */
export function lineFacts(line, now) {
  const known = line.filter(({ at, value }) => value !== null && now - at <= 28 * DAY);
  const values = known.map(({ value }) => value);
  const [low, high] = values.length ? [Math.min(...values), Math.max(...values)] : [null, null];
  return { count: values.length, low, high, flat: values.length > 1 && low === high };
}

/**
 * The line of 28 days as the `d` of a path. The places on it follow the time, so days without a reading are a gap.
 *
 * The scale runs from the lowest to the highest number, because the question is only "does it move". The text beside the line
 * gives both. A small change must not look like a mountain, so the scale never covers less than a few spaces.
 *
 * @param {{at: number, value: number|null}[]} line
 * @param {number} now the right end of the line
 */
export function linePath(line, now, { width = 280, height = 60 } = {}) {
  const { count, low, high } = lineFacts(line, now);
  if (!count) return '';
  const range = Math.max(high - low, 6);
  const middle = (high + low) / 2;
  const x = (at) => width - ((now - at) / (28 * DAY)) * width;
  const y = (value) => height / 2 - ((value - middle) / range) * (height - 10);
  let path = '';
  let last = null;
  for (const { at, value } of line) {
    if (value === null || now - at > 28 * DAY) continue;
    // More than two and a half days without a reading: lift the pen.
    path += `${last !== null && at - last <= 2.5 * DAY ? 'L' : 'M'}${short(x(at))} ${short(y(value))}`;
    last = at;
  }
  return path;
}

export function lineSvg(line, now, label) {
  const [width, height] = [280, 60];
  const weeks = [0.25, 0.5, 0.75].map((share) => `<path class="week" d="M${width * share} ${height - 7}V${height}"/>`).join('');
  return `<svg class="line" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escapeText(label)}">`
    + `<path class="week" d="M0 ${height - 0.5}H${width}"/>${weeks}<path class="pulse" d="${linePath(line, now, { width, height })}"/></svg>`;
}

/** One stripe as a paint roller leaves it: straight edges with a little shake, torn ends and a few dry streaks. */
export function stripePath(length, thickness, seed) {
  const roll = dice(seed);
  const shake = (size) => (roll() - 0.5) * 2 * size;
  const half = thickness / 2;
  const top = [];
  const bottom = [];
  for (let x = 0; x <= length; x += 9) {
    top.push(`${short(x)} ${short(-half + shake(0.7))}`);
    bottom.unshift(`${short(x)} ${short(half + shake(0.7))}`);
  }
  const torn = (x, from, to) => {
    const points = [];
    for (let i = 0; i <= 7; i += 1) {
      const y = from + ((to - from) * i) / 7;
      const reach = x + shake(thickness * 0.2);
      points.push(`${short(reach)} ${short(y - (to - from) * 0.04)}`, `${short(reach)} ${short(y + (to - from) * 0.04)}`);
    }
    return points;
  };
  let path = `M${top.join('L')}L${torn(length, -half, half).join('L')}L${bottom.join('L')}L${torn(0, half, -half).join('L')}Z`;
  for (let i = 0; i < 5; i += 1) {
    const x = length * (0.45 + roll() * 0.42);
    const y = -half + thickness * (0.14 + (0.72 * (i + roll() * 0.6)) / 5);
    const long = length * (0.08 + roll() * 0.16);
    const thin = 0.5 + roll() * 0.9;
    path += `M${short(x)} ${short(y)}l${short(long / 2)} ${short(-thin)}l${short(long / 2)} ${short(thin)}l${short(-long / 2)} ${short(thin)}Z`;
  }
  return path;
}

/** The painted cross over a bay that does not pass: two stripes from corner to corner. */
export function crossSvg(seed, { width = 300, height = 230, thickness = 20 } = {}) {
  const inset = 15;
  const length = Math.hypot(width - inset * 2, height - inset * 2);
  const angle = (Math.atan2(height - inset * 2, width - inset * 2) * 180) / Math.PI;
  const stripe = (x, y, turn, name, key) => `<g transform="translate(${short(x)} ${short(y)}) rotate(${short(turn)})">`
    + `<path class="stripe ${name}" fill-rule="evenodd" d="${stripePath(length, thickness, `${seed}${key}`)}"/></g>`;
  return `<svg class="cross" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${stripe(inset, inset, angle, 'first', 'a')}${stripe(width - inset, inset, 180 - angle, 'second', 'b')}</svg>`;
}

/** The green floor of the bay to go to: one coat of paint whose front edge is a little torn. */
export function floorSvg(seed) {
  const roll = dice(seed);
  let edge = '';
  for (let x = 300; x >= 0; x -= 10) edge += `L${x} ${short(397 - roll() * 6)}`;
  return `<svg class="floor" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M0 0H300V394${edge}Z"/></svg>`;
}

/** Give the paint its worn look: a mask, see --wear in styles.css. Until its picture is here the paint is clean. */
export function wearPaint() {
  const picture = new Image();
  picture.onload = () => document.documentElement.classList.add('worn');
  picture.src = new URL('../img/wear.webp', import.meta.url).href;
}
