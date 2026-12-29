// The first page: the result, the recording, and the evidence. It is complete without JavaScript, except for the recording.
import { each, folders, source } from './page.mjs';

const results = 'https://github.com/AlGibran18/war-krs/blob/main/docs/results/';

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

export function overview({ lang, text: t, data, format }) {
  const highest = Math.max(...data.violations.rules.map((rule) => rule.count));
  const { rushes } = data;
  const over = (values) => values.filter((value) => value > 0).length;
  const deep = `${'../'.repeat(folders[lang].overview.split('/').length - 1)}${folders[lang].deep}index.html`;
  const choice = (name, items) => each(items, ([value, label, checked]) => `<label><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span>${label}</span></label>`);

  return `
<div class="hero in"><div class="stage"><div class="say">
<h1>${t.hero.title}</h1><p>${t.hero.lead}</p><p class="rec">${t.hero.recording}</p>
<div class="ctl script"><button class="btn main" id="play" type="button">${t.script.play}</button>
<fieldset class="seg"><legend>${t.hero.speed}</legend>${choice('speed', [['0.25', '¼×'], ['1', '1×', true]])}</fieldset>
<fieldset class="seg"><legend>${t.hero.run}</legend><b aria-hidden="true">${t.hero.runName}</b>${choice('run', data.recordings.map((_, i) => [i, i + 1, i === 0]))}</fieldset></div></div>
<div class="arena script" id="arena"><canvas id="seats" role="img" aria-label="${t.hero.arena}" data-popular="${t.hero.popular}"></canvas>
<div class="mid"><div class="pair"><div><b id="naive-total">0</b><span>${t.hero.naive}</span><strong id="too-many"></strong></div><div><b id="safe-total">0</b><span>${t.hero.safe}</span></div></div><div id="clock"></div></div>
<div class="tip" id="tip" hidden></div></div></div>
<div class="scrub script"><svg id="curve" aria-hidden="true"></svg><input id="time" type="range" min="0" value="0" aria-label="${t.hero.timeline}"></div>
<p class="because">${t.hero.counts} ${t.hero.stops} ${t.hero.curve} <a href="${results}phase-6a-curve-analysis.md">${t.hero.curveLink}</a></p>
</div>${race(t.why, data, format)}${twice(t.twice)}${way(t.way, t.script.steps)}
<section class="band" id="bukti"><div class="in">
<div class="duo"><div><div class="huge">${format(data.violations.safe)}</div><p>${t.proof.text}</p></div>
<div><h3>${t.proof.rules}</h3><div class="rules">${each(data.violations.rules, ({ rule, count }) => `<div><span>${t.proof.names[rule]}</span><span class="v">${count ? `<i style="width:${((count / highest) * 84).toFixed(2)}%"></i>` : ''}<b>${format(count)}</b></span></div>`)}</div></div></div>
<div class="again" id="rebutan"><div><h3>${t.proof.rushes}</h3><p class="cap">${t.proof.rushesLead}</p></div>
<dl class="facts"><div class="bad"><dt>${t.proof.naive}: ${t.proof.naiveOver}</dt><dd>${format(over(rushes.naiveOver))}<small>${t.proof.of} ${format(rushes.count)}</small></dd></div>
<div><dt>${t.proof.safe}: ${t.proof.safeOver}</dt><dd>${format(over(rushes.safeOver))}<small>${t.proof.of} ${format(rushes.count)}</small></dd></div>
<div class="bad"><dt>${t.proof.fullest}</dt><dd>${format(rushes.fullest)}<small>${t.proof.of} ${format(data.capacity)}</small></dd></div></dl>
<div class="rushes" role="img" aria-label="${t.proof.rushesAlt}">${each([[t.proof.naive, rushes.naiveOver], [t.proof.safe, rushes.safeOver]], ([name, values]) => `<div><span>${name}</span><div class="sticks">${each(values, (value) => `<i style="height:${((value / Math.max(...rushes.naiveOver)) * 100).toFixed(1)}%"></i>`)}</div></div>`)}</div>
<p class="cap"><a href="${results}phase-7b-rushes.md">${t.proof.report}</a></p></div>${source(t, 'phase-7b-load', 'phase-7b-rushes')}
</div></section>
<section class="band limits"><div class="in"><h2>${t.limits.title}</h2><ul>${each(t.limits.items, (item) => `<li>${item}</li>`)}</ul></div></section>
<section class="band more"><div class="in"><h2>${t.more.title}</h2><p class="lead">${t.more.text}</p><div class="act"><a class="btn" href="${deep}">${t.more.link}</a></div></div></section>`;
}
