// The first page: the result, the recording, and the evidence. It is complete without JavaScript, except for the recording.
import { each, folders, source } from './page.mjs';
import { raceExample } from './race.mjs';

const results = 'https://github.com/AlGibran18/war-krs/blob/main/docs/results/';

export function overview({ lang, text: t, data, format }) {
  const deep = `${'../'.repeat(folders[lang].overview.split('/').length - 1)}${folders[lang].deep}index.html`;
  const choice = (name, items) => each(items, ([value, label, checked]) => `<label><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span>${label}</span></label>`);

  const step = (id, name, path) => `<button class="btn" id="${id}" type="button" aria-label="${name}" title="${name}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg></button>`;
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
<div class="script">${legend([['naive', replay.naive], ['safe', replay.safe], ['free', wheel.free], ['limit', wheel.limit], ['over', wheel.over]])}
<div class="controls"><button class="btn main" id="play" type="button">${t.script.play}</button><div class="pair">${step('back', replay.back, 'M13 1v14L5 8zM2 1h2.4v14H2z')}${step('forward', replay.forward, 'M3 1v14l8-7zM11.6 1H14v14h-2.4z')}</div>
<button class="btn" id="next-over" type="button">${replay.next}</button></div>
<p id="over-here"></p>
<div class="line"><svg id="curve" aria-hidden="true"></svg><input id="time" type="range" min="0" value="0" step="1" aria-label="${hero.timeline}"></div>
<p class="once"><i></i>${replay.once}: <b id="once"></b> ${t.script.enrollments}</p>
<div class="class"><label for="section">${replay.choose}</label><input id="section" type="range" min="1" max="${data.sections}" value="1" step="1"><p class="chosen"><b></b> <span></span></p><p id="class-more"></p></div>
<div class="controls"><fieldset class="seg"><legend>${replay.run}</legend>${choice('run', data.recordings.map((_, i) => [i, i + 1, i === 0]))}</fieldset>
<fieldset class="seg"><legend>${replay.speed}</legend>${choice('speed', [['0.25', '¼×'], ['1', '1×', true], ['2', '2×']])}</fieldset>
<button class="btn" id="copy" type="button">${replay.copy}</button></div>
<p id="link-said" aria-live="polite"></p><input id="link" type="text" readonly hidden aria-label="${replay.link}">
<p class="cap">${replay.marks} ${replay.distinct}</p><p class="cap keys">${replay.keys}</p></div>
<p class="cap">${replay.note} ${hero.counts} ${hero.stops} ${hero.curve} <a href="${results}phase-6a-curve-analysis.md">${hero.curveLink}</a></p>
<details><summary>${replay.table}</summary><div class="wrap" tabindex="0" role="region" aria-label="${replay.table}"><table class="finals"><thead><tr>${each(replay.columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(data.finals, (run, i) => `<tr><th scope="row">${i + 1}</th>${each([run.naive, run.safe], ({ enrolled, tooMany }) => `<td>${format(enrolled)}</td><td>${format(tooMany)}</td>`)}</tr>`)}</tbody></table></div></details>${source(t, 'phase-7b-load')}</div></section>
<section class="band" id="sebab"><div class="in cause"><div><h2>${t.cause.title}</h2><p class="lead">${t.cause.text}</p>
<div class="act"><a class="btn main" href="${deep}#${t.deep.items.find(([part]) => part === 'race')[1]}">${t.cause.link}</a></div></div>
<div><div class="why">${raceExample(t, data, format)}</div><p class="cap">${t.cause.illustration}</p></div></div></section>
<section class="band" id="bukti"><div class="in"><h2>${t.proof.title}</h2><p class="lead"><b>${format(data.violations.safe)}</b> ${t.proof.text}</p>
<table class="results"><thead><tr>${each(t.proof.columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(t.proof.rows, ({ id, test, naive, safe, bad, reports }) => `
<tr${id ? ` id="${id}"` : ''}><th scope="row">${test}</th><td data-name="${t.proof.columns[1]}"${bad ? ' class="bad"' : ''}><b>${naive}</b></td><td data-name="${t.proof.columns[2]}" class="good"><b>${safe}</b></td><td>${source(t, ...reports)}</td></tr>`)}</tbody></table>
<p class="cap">${t.proof.after} <a href="${deep}#${t.deep.items.at(-1)[1]}">${t.proof.details}</a></p></div></section>
<section class="band limits"><div class="in"><h2>${t.limits.title}</h2><ul>${each(t.limits.items, (item) => `<li>${item}</li>`)}</ul></div></section>
<section class="band more"><div class="in"><h2>${t.more.title}</h2><p class="lead">${t.more.text}</p><div class="act"><a class="btn" href="${deep}">${t.more.link}</a></div></div></section>`;
}
