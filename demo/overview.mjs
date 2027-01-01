// The first page: two lecture halls with the result of 100 rushes, the cause, and the evidence. Without JavaScript, the numbers stand there without the halls.
import { createRequire } from 'node:module';
import { each, folders, source } from './page.mjs';
import { raceExample } from './race.mjs';

const { rushesOver } = createRequire(import.meta.url)('./rushes.js');

/** The deep dive, as seen from the overview of the same language. */
export const deepLink = (lang) => `${'../'.repeat(folders[lang].overview.split('/').length - 1)}${folders[lang].deep}index.html`;

export function overview({ lang, text: t, data, format }) {
  const deep = deepLink(lang);
  const part = (name) => `${deep}#${t.deep.items.find(([kind]) => kind === name)[1]}`;
  const { hero, script } = t;
  const { count: rushes, naiveFullest: naive, safeFullest: safe } = data.rushes;
  const hall = ([engine, students]) => {
    const over = rushesOver(students, data.capacity, rushes);
    return `<figure class="${engine}${over ? ' bad' : ''}"><p class="now script"><b>${script.engines[engine]}</b> <span id="${engine}-now"></span></p><canvas class="script" id="${engine}-hall" role="img" aria-label="${script.halls.halls[engine]}"></canvas><figcaption><b id="${engine}-count">${format(over)}</b><span><strong>${script.engines[engine]}</strong>${hero.count}</span></figcaption></figure>`;
  };

  // A rush is narrower than a finger on a phone. There, these buttons go one rush back or forward.
  const beside = (id, name, path) => `<button class="btn" id="${id}" type="button" aria-label="${name}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg></button>`;

  return `
<div class="in hero"><h1>${hero.title}</h1><p class="lead">${hero.lead}</p>
<div class="rooms">${each([['naive', naive], ['safe', safe]], hall)}</div>
<div class="bar script"><div><button class="btn main" id="rush-play" type="button">${script.play}</button><button class="btn" id="join" type="button">${hero.join}</button></div>
<div class="pick"><div aria-hidden="true">${'<i></i>'.repeat(rushes)}</div><input id="rush" type="range" min="1" max="${rushes}" value="1" aria-label="${hero.pick}"></div><div class="at">${beside('rush-back', hero.before, 'M11 1v14L3 8z')}<p><span id="rush-at"></span><small id="worst" hidden>${hero.worst}</small></p>${beside('rush-next', hero.after, 'M5 1v14l8-7z')}</div></div>
<p id="rush-said" class="unseen" aria-live="polite"></p><p id="join-why" hidden><a href="${part('race')}">${hero.why}</a></p>
<p class="note">${hero.note}</p></div>
<section class="alt band" id="sebab"><div class="in cause"><div><h2>${t.cause.title}</h2><p class="lead">${t.cause.text}</p>
<div class="act"><a class="btn main" href="${part('race')}">${t.cause.link}</a></div></div>
<div><div class="why">${raceExample(t, data, format)}</div><p class="cap">${t.cause.illustration}</p></div></div></section>
<section class="light band" id="bukti"><div class="in"><h2>${t.proof.title}</h2><p class="lead"><b>${format(data.violations.safe)}</b> ${t.proof.text}</p>
<table class="results"><thead><tr>${each(t.proof.columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(t.proof.rows, ({ id, test, naive: one, safe: other, bad, reports }) => `
<tr${id ? ` id="${id}"` : ''}><th scope="row">${test}</th><td data-name="${t.proof.columns[1]}"${bad ? ' class="bad"' : ''}><b>${one}</b></td><td data-name="${t.proof.columns[2]}" class="good"><b>${other}</b></td><td>${source(t, ...reports)}</td></tr>`)}</tbody></table>
<p class="cap">${t.proof.after} <a href="${part('reliability')}">${t.proof.details}</a></p></div></section>
<section class="band limits"><div class="in"><h2>${t.limits.title}</h2><ul>${each(t.limits.items, (item) => `<li>${item}</li>`)}</ul></div></section>
<section class="band more" id="replay"><div class="in"><h2>${t.more.title}</h2><p class="lead">${t.more.text}</p><div class="act"><a class="btn" href="${deep}">${t.more.link}</a></div></div></section>`;
}
