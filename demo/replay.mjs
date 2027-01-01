// The recorded load test with its controls, as plain HTML. replay.js moves it.
import { each, repository, source } from './page.mjs';

export function replay(t, data, format) {
  const { replay: r, script } = t;
  const choice = (name, items) => each(items, ([value, label, checked]) => `<label><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span>${label}</span></label>`);
  const step = (id, name, path) => `<button class="btn" id="${id}" type="button" aria-label="${name}" title="${name}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg></button>`;
  const legend = [['naive', r.naive], ['safe', r.safe], ['free', r.free], ['limit', r.limit], ['over', r.over]];

  return `<h2>${r.title}</h2><p class="lead">${r.recording}</p><p class="moment script"></p><p class="cap script">${r.key}</p>
<noscript><p class="lead">${r.noScript}</p></noscript><p id="said" class="unseen" aria-live="polite"></p>
<div class="halls script">${each(['naive', 'safe'], (engine) => `<div class="${engine}"><div class="count"><h3>${script.engines[engine]}</h3><b id="${engine}-total"></b><span>${script.enrollments}</span><strong id="${engine}-over"></strong><small id="${engine}-final"></small></div><canvas id="${engine}-seats" role="img"></canvas></div>`)}</div>
<div class="script"><div class="legend">${each(legend, ([kind, name]) => `<span><i class="${kind}"></i>${name}</span>`)}</div>
<div class="controls"><p class="chosen" aria-hidden="true"><b></b> <span></span></p><button class="btn main" id="play" type="button">${script.play}</button><div class="pair">${step('back', r.back, 'M13 1v14L5 8zM2 1h2.4v14H2z')}${step('forward', r.forward, 'M3 1v14l8-7zM11.6 1H14v14h-2.4z')}</div>
<button class="btn" id="next-over" type="button">${r.next}</button></div>
<p id="over-here"></p>
<div class="line"><svg id="curve" aria-hidden="true"></svg><input id="time" type="range" min="0" value="0" step="1" aria-label="${r.timeline}"></div>
<p class="once"><i></i>${r.once}: <b id="once"></b> ${script.enrollments}</p>
<div class="class"><label for="section">${r.choose}</label><input id="section" type="range" min="1" max="${data.sections}" value="1" step="1"><p class="chosen"><b></b> <span></span></p><p id="class-more"></p></div>
<div class="controls"><fieldset class="seg"><legend>${r.run}</legend>${choice('run', data.recordings.map((_, i) => [i, i + 1, i === 0]))}</fieldset>
<fieldset class="seg"><legend>${r.speed}</legend>${choice('speed', [['0.25', '¼×'], ['1', '1×', true], ['2', '2×']])}</fieldset>
<button class="btn" id="copy" type="button">${r.copy}</button></div>
<p id="link-said" aria-live="polite"></p><input id="link" type="text" readonly hidden aria-label="${r.link}">
<p class="cap">${r.marks} ${r.distinct}</p><p class="cap keys">${r.keys}</p></div>
<p class="cap">${r.note} ${r.counts} ${r.stops} ${r.curve} <a href="${repository}/blob/main/docs/results/phase-6a-curve-analysis.md">${r.curveLink}</a></p>
<details><summary>${r.table}</summary><div class="wrap" tabindex="0" role="region" aria-label="${r.table}"><table class="finals"><thead><tr>${each(r.columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(data.finals, (run, i) => `<tr><th scope="row">${i + 1}</th>${each([run.naive, run.safe], ({ enrolled, tooMany }) => `<td>${format(enrolled)}</td><td>${format(tooMany)}</td>`)}</tr>`)}</tbody></table></div></details>${source(t, 'phase-7b-load')}`;
}
