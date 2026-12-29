// The HTML of the page. It is complete without JavaScript, except for the recording and the charts.
export const address = 'https://algibran18.github.io/war-krs/';
const results = 'https://github.com/AlGibran18/war-krs/blob/main/docs/results/';

const each = (items, html) => items.map(html).join('');
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

const code = (engine) => `<pre tabindex="0"><code>${engine.code}</code></pre><p class="cap">${engine.note}</p>`;

const race = (t, data, format) => `
<section class="band" id="sebab"><div class="in"><h2>${t.title}</h2><p class="lead">${t.lead}</p>
<div class="gap"><label for="gap">${t.gap}</label><span>${t.together}</span><input id="gap" type="range" min="0" max="52" value="10"><span>${t.later}</span></div>
<div class="act"><button class="btn main" id="race" type="button">${t.start}</button><p>${t.illustration}</p></div>
<div class="why">${each(['naive', 'safe'], (engine) => `
<article id="race-${engine}"><header><h3>${t[engine].name}</h3><div><b></b><small>${t.of} ${format(data.capacity)}</small></div></header>
<div class="lane"><span>Ani</span><div class="track"></div></div><div class="lane"><span>Budi</span><div class="track"></div></div>
<p class="result" aria-live="polite"></p>${code(t[engine])}</article>`)}
</div></div></section>`;

const twice = (t) => `
<section class="band next"><div class="in"><h2>${t.title}</h2><p class="lead">${t.lead}</p>
<div class="why">${each([t.naive, t.safe], (engine) => `
<article><header><h3>${engine.name}</h3><span>${engine.how}</span></header>
<ol class="seq">${each(engine.steps, ([left, count, right], i) => {
    const person = (who) => (who ? `<b>${who[0]}</b>${who[1]}` : '');
    const broken = engine === t.naive && i === engine.steps.length - 1;
    return `<li><div class="a">${person(left)}</div><div class="n${broken ? ' over' : ''}">${count}<small>${t.unit}</small></div><div class="b">${person(right)}</div></li>`;
  })}</ol>${code(engine)}</article>`)}
</div></div></section>`;

const way = (t, steps) => `
<section class="band"><div class="in"><h2>${t.title}</h2><p class="lead">${t.lead}</p>
<svg id="map" role="img" aria-label="${t.alt}"></svg>
<div id="steps">${each(t.steps, (name, i) => `<button type="button" aria-pressed="${i === 2}">${i + 1}. ${name}</button>`)}</div>
<p id="explain" aria-live="polite">${steps[2]}</p></div></section>`;

const about = (t) => `
<section class="band"><div class="in"><div class="me"><div><h2>${t.title}</h2><p>${t.text}</p>
<div class="act">${each(t.links, ([name, url]) => `<a class="btn" href="${url}">${name}</a>`)}</div></div>
<ul class="choices">${each(t.choices, ([name, reason]) => `<li><h3>${name}</h3><p>${reason}</p></li>`)}</ul></div>
<p class="foot">${t.foot}</p></div></section>`;

export function page({ lang, language, text: t, data, format, color, style, scripts }) {
  const root = lang === 'id' ? '' : '../';
  const own = lang === 'id' ? address : `${address}${lang}/`;
  const other = lang === 'id' ? 'en/index.html' : '../index.html';
  const play = { recordings: data.recordings, capacity: data.capacity, seats: data.seats, latency: data.latency, latencyTarget: data.latencyTarget, rushes: data.rushes, locale: language.locale, text: t.script };
  const highest = Math.max(...data.violations.rules.map((rule) => rule.count));
  const { rushes, slowest } = data;
  const over = (values) => values.filter((value) => value > 0).length;
  const choice = (name, items) => each(items, ([value, label, checked]) => `<label><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span>${label}</span></label>`);

  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.description}"><meta name="author" content="Al Gibran"><meta name="theme-color" content="${color.paper}">
<link rel="canonical" href="${own}"><link rel="alternate" hreflang="id" href="${address}"><link rel="alternate" hreflang="en" href="${address}en/">
<meta property="og:type" content="website"><meta property="og:site_name" content="War KRS"><meta property="og:locale" content="${language.ogLocale}">
<meta property="og:url" content="${own}"><meta property="og:title" content="${t.title}"><meta property="og:description" content="${t.description}">
<meta property="og:image" content="${own}preview.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t.previewAlt}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml"><link rel="preload" href="${root}archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${style.replaceAll('url(archivo.woff2)', `url(${root}archivo.woff2)`)}</style></head><body>
<a class="skip" href="#sebab">${t.skip}</a>
<header class="hero"><div class="in">
<nav class="top" aria-label="${t.nav.label}"><b>War KRS</b><a href="#sebab">${t.nav.why}</a><a href="#bukti">${t.nav.proof}</a><a href="${t.nav.codeUrl}">${t.nav.code}</a><a href="${other}" hreflang="${language.other.code}" lang="${language.other.code}" aria-label="${language.other.code.toUpperCase()}, ${language.other.name}"><span class="wide">${language.other.name}</span><span class="narrow">${language.other.code.toUpperCase()}</span></a></nav>
<div class="stage"><div class="say">
<h1>${t.hero.title}</h1><p>${t.hero.lead}</p><p class="rec">${t.hero.recording}</p>
<div class="ctl"><button class="btn main" id="play" type="button">${t.script.play}</button>
<fieldset class="seg"><legend>${t.hero.speed}</legend>${choice('speed', [['0.25', '¼×'], ['1', '1×', true]])}</fieldset>
<fieldset class="seg"><legend>${t.hero.run}</legend><b aria-hidden="true">${t.hero.runName}</b>${choice('run', data.recordings.map((_, i) => [i, i + 1, i === 0]))}</fieldset></div></div>
<div class="arena" id="arena"><canvas id="seats" role="img" aria-label="${t.hero.arena}" data-popular="${t.hero.popular}"></canvas>
<div class="mid"><div class="pair"><div><b id="naive-total">0</b><span>${t.hero.naive}</span><strong id="too-many"></strong></div><div><b id="safe-total">0</b><span>${t.hero.safe}</span></div></div><div id="clock"></div></div>
<div class="tip" id="tip" hidden></div></div></div>
<div class="scrub"><svg id="curve" aria-hidden="true"></svg><input id="time" type="range" min="0" value="0" aria-label="${t.hero.timeline}"></div>
<p class="because">${t.hero.counts} ${t.hero.stops} ${t.hero.curve} <a href="${results}phase-6a-curve-analysis.md">${t.hero.curveLink}</a></p>
</div></header>
<main>${race(t.why, data, format)}${twice(t.twice)}${way(t.way, t.script.steps)}
<section class="band" id="bukti"><div class="in">
<div class="duo"><div><div class="huge">${format(data.violations.safe)}</div><p>${t.proof.text}</p></div>
<div><h3>${t.proof.rules}</h3><div class="rules">${each(data.violations.rules, ({ rule, count }) => `<div><span>${t.proof.names[rule]}</span><span class="v">${count ? `<i style="width:${((count / highest) * 84).toFixed(2)}%"></i>` : ''}<b>${format(count)}</b></span></div>`)}</div></div></div>
<div class="again" id="rebutan"><div><h3>${t.proof.rushes}</h3><p class="cap">${t.proof.rushesLead}</p></div>
<dl class="facts"><div class="bad"><dt>${t.proof.naive}: ${t.proof.naiveOver}</dt><dd>${format(over(rushes.naiveOver))}<small>${t.proof.of} ${format(rushes.count)}</small></dd></div>
<div><dt>${t.proof.safe}: ${t.proof.safeOver}</dt><dd>${format(over(rushes.safeOver))}<small>${t.proof.of} ${format(rushes.count)}</small></dd></div>
<div class="bad"><dt>${t.proof.fullest}</dt><dd>${format(rushes.fullest)}<small>${t.proof.of} ${format(data.capacity)}</small></dd></div></dl>
<div class="rushes" role="img" aria-label="${t.proof.rushesAlt}">${each([[t.proof.naive, rushes.naiveOver], [t.proof.safe, rushes.safeOver]], ([name, values]) => `<div><span>${name}</span><div class="sticks">${each(values, (value) => `<i style="height:${((value / Math.max(...rushes.naiveOver)) * 100).toFixed(1)}%"></i>`)}</div></div>`)}</div>
<p class="cap"><a href="${results}phase-7b-rushes.md">${t.proof.report}</a></p></div>
</div></section>
<section class="band"><div class="in"><h2>${t.latency.title}</h2><p class="lead">${t.latency.lead}</p>
<div class="chart" id="latency"><svg role="img" aria-label="${t.latency.alt}"></svg><div class="tip" hidden></div></div>
<details><summary>${t.latency.table}</summary><div class="wrap" tabindex="0"><table><thead><tr><th>${t.latency.run}</th><th>p50</th><th>p95</th><th>p99</th><th>${t.latency.slowest}</th></tr></thead><tbody>${each(data.latency, (row) => `<tr><th>${t.script[row.engine]} ${row.run}</th>${each(['p50', 'p95', 'p99', 'max'], (key) => `<td>${format(row[key])} ms</td>`)}</tr>`)}</tbody></table></div></details></div></section>
<section class="band"><div class="in"><h2>${t.crash.title}</h2><p class="lead">${t.crash.lead}</p>
<div class="kills">${each(data.kills, ({ component, kills, lost }) => `<div><div><strong>${t.crash.names[component][0]}</strong><p>${t.crash.names[component][1]}</p></div><div class="dots" role="img" aria-label="${kills} ${t.crash.times}">${'<i></i>'.repeat(kills)}</div><span>${format(lost)} ${t.crash.lost}</span></div>`)}</div></div></section>
<section class="band"><div class="in fix"><div><h2>${t.found.title}</h2>${each(t.found.text, (line) => `<p>${line}</p>`)}</div>
<div class="bars">${each([[t.found.before, slowest.before, 'before'], [t.found.after, slowest.after, '']], ([name, value, kind]) => `<div><span>${name}</span><i class="${kind}" style="width:${((value / slowest.before) * 100).toFixed(1)}%"></i><b>${format(value / 1000, 1)} ${t.found.seconds}</b></div>`)}</div></div></section>
<section class="band limits"><div class="in"><h2>${t.limits.title}</h2><ul>${each(t.limits.items, (item) => `<li>${item}</li>`)}</ul></div></section>${about(t.about)}
</main>
<script>{const DATA=${json(play)};
${scripts}}</script></body></html>
`;
}
