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

  const legend = (items) => `<div class="legend">${each(items, ([kind, name]) => `<span><i class="${kind}"></i>${name}</span>`)}</div>`;
  const { hero, wheel, replay } = t;

  return `
<div class="in hero"><h1>${hero.title}</h1>
<figure class="script" role="group" aria-label="${wheel.group}">
<div id="wheel" tabindex="0" role="slider" aria-label="${wheel.label}" aria-valuemin="1" aria-valuemax="${data.recordings[0].naive.length}" aria-valuenow="1"><canvas aria-hidden="true"></canvas>
<div class="hub" aria-hidden="true"><span id="hub-time"></span><div>${each(['naive', 'safe'], (engine) => `<p class="${engine}"><b id="hub-${engine}"></b><span>${t.script[engine]}</span></p>`)}</div><strong id="hub-over"></strong></div></div>
<p class="moment"></p><p class="chosen"><b></b> <span></span></p>
<figcaption>${legend([['naive', wheel.naive], ['safe', wheel.safe], ['free', wheel.free], ['limit', wheel.limit], ['over', wheel.over]])}<p>${wheel.key}</p></figcaption></figure>
<div class="say"><p>${hero.lead}</p><p class="rec">${hero.recording}</p>
<div class="act"><button class="btn main script" id="start" type="button">${hero.start}</button><a class="btn" href="${deep}">${hero.deep}</a></div></div></div>
<section class="band" id="replay"><div class="in">
<div class="beside"><div><h2>${replay.title}</h2><p class="moment script"></p><p class="cap script">${replay.unrolled}</p></div><div id="small-wheel" class="script"><canvas aria-hidden="true"></canvas></div></div>
<noscript><p class="lead">${replay.noScript}</p></noscript><p id="said" class="unseen" aria-live="polite"></p>
<div class="halls script">${each(['naive', 'safe'], (engine) => `<div class="${engine}"><div class="count"><h3>${t.script.engines[engine]}</h3><b id="${engine}-total"></b><span>${t.script.enrollments}</span><strong id="${engine}-over"></strong><small id="${engine}-final"></small></div><canvas id="${engine}-seats" role="img"></canvas></div>`)}</div>
<div class="script"><p class="chosen"><b></b> <span></span></p>${legend([['naive', replay.naive], ['safe', replay.safe], ['free', wheel.free], ['limit', wheel.limit], ['over', wheel.over]])}
<div class="controls"><button class="btn main" id="play" type="button">${t.script.play}</button>
<fieldset class="seg"><legend>${replay.speed}</legend>${choice('speed', [['0.25', '¼×'], ['1', '1×', true]])}</fieldset>
<fieldset class="seg"><legend>${replay.run}</legend>${choice('run', data.recordings.map((_, i) => [i, i + 1, i === 0]))}</fieldset></div>
<div class="line"><svg id="curve" aria-hidden="true"></svg><input id="time" type="range" min="0" value="0" step="1" aria-label="${hero.timeline}"></div>
<p class="cap">${replay.marks}</p></div>
<p class="cap">${replay.note} ${hero.counts} ${hero.stops} ${hero.curve} <a href="${results}phase-6a-curve-analysis.md">${hero.curveLink}</a></p>
<details><summary>${replay.table}</summary><div class="wrap" tabindex="0" role="region" aria-label="${replay.table}"><table class="finals"><thead><tr>${each(replay.columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(data.finals, (run, i) => `<tr><th scope="row">${i + 1}</th>${each([run.naive, run.safe], ({ enrolled, tooMany }) => `<td>${format(enrolled)}</td><td>${format(tooMany)}</td>`)}</tr>`)}</tbody></table></div></details>${source(t, 'phase-7b-load')}</div></section>${race(t.why, data, format)}${twice(t.twice)}${way(t.way, t.script.steps)}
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
