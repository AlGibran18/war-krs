// What the scripts of both pages use. DATA comes from build.mjs.
const $ = (selector, parent = document) => parent.querySelector(selector);
const T = DATA.text;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const format = (value, digits = 0) =>
  value.toLocaleString(DATA.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The colors of style.css, so that the pictures and the page always use the same ones. */
const COLORS = Object.fromEntries([
  'paper', 'surface', 'rule', 'ink', 'soft', 'primary', 'safe', 'naive', 'free', 'quiet', 'hot',
  'wall', 'floor', 'tier-a', 'tier-b', 'tier-c', 'tier-d', 'chair', 'rail', 'lamp', 'away', 'night', 'beam', 'beam-end',
]
  .map((name) => [name, getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()]));
