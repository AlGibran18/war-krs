// The replay stood on this page before it moved to the deep dive. Its links still open the same moment there.
const old = new URLSearchParams(location.search);
const kept = new URLSearchParams(['run', 'step', 'class'].filter((name) => old.has(name)).map((name) => [name, old.get(name)]));
if (kept.size || location.hash === '#replay') location.replace(`${DATA.deep}${kept.size ? `?${kept}` : ''}#replay`);
