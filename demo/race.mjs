// The race for the last seat and the double click, as plain HTML. explain.js moves the race.
import { createRequire } from 'node:module';
import { each, repository } from './page.mjs';

const { raceForLastSeat } = createRequire(import.meta.url)('./player.js');
const CLOSE = 10; // The second student presses the button shortly after the first one.

const track = (t, parts) => each(parts, ({ kind, from, length }) => `<i class="${kind}" style="left:${from}%;width:${length}%">${kind === 'wait' && length < 18 ? '' : t.script.race[kind]}</i>`);

/** Both engines after the race, without the code. result is the HTML below an engine. */
function engines(t, data, format, result) {
  const race = raceForLastSeat(CLOSE);
  return each(['naive', 'safe'], (engine) => {
    const { students, savedAt } = race[engine];
    const taken = data.capacity - 1 + savedAt.length;
    return `
<article id="race-${engine}" class="${taken > data.capacity ? 'bad' : ''}"><header><h3>${t.why[engine].name}</h3><div><b>${format(taken)}</b><small>${t.why.of} ${format(data.capacity)}</small></div></header>${each(['Ani', 'Budi'], (name, i) => `
<div class="lane"><span>${name}</span><div class="track">${track(t, students[i])}</div></div>`)}${result(engine)}</article>`;
  });
}

export const raceExample = (t, data, format) => engines(t, data, format, () => '');

const file = (name) => `<a href="${repository}/blob/main/app/src/main/kotlin/io/github/algibran18/warkrs/enrollment/${name}.kt">${name}.kt</a>`;
/** part is the name of the part of the page, because every engine has code in two of them. */
const code = (t, engine, part) => `<pre tabindex="0" role="region" aria-label="SQL, ${engine.name}, ${t.deep.items.find(([kind]) => kind === part)[2]}"><code>${engine.code}</code></pre><p class="cap">${engine.note}</p><p class="src">${t.code}: ${engine.files.map(file).join(', ')}</p>`;

export const race = (t, data, format) => `<h2>${t.why.title}</h2><p class="lead">${t.why.lead}</p>
<div class="gap script"><label for="gap">${t.why.gap}</label><span>${t.why.together}</span><input id="gap" type="range" min="0" max="52" value="${CLOSE}"><span>${t.why.later}</span></div>
<div class="act"><button class="btn main script" id="start-race" type="button">${t.why.start}</button><p>${t.why.illustration}</p></div>
<div class="why pairs">${engines(t, data, format, (engine) => `
<p class="result" aria-live="polite">${t.script.race[`${engine}Close`]}</p>`)}${each(['naive', 'safe'], (engine) => `
<div class="how ${engine}"><h3>${t.why[engine].name}</h3>${code(t, t.why[engine], 'race')}</div>`)}</div>`;

export const twice = (t) => `<h2>${t.twice.title}</h2><p class="lead">${t.twice.lead}</p>
<div class="why">${each(['naive', 'safe'], (name) => {
  const engine = t.twice[name];
  const click = (who) => (who ? `<b>${who[0]}</b>${who[1]}` : '');
  return `
<article><header><h3>${engine.name}</h3><span>${engine.how}</span></header>
<ol class="seq">${each(engine.steps, ([left, count, right]) => `<li><div class="a">${click(left)}</div><div class="n${count > 1 ? ' over' : ''}">${count}<small>${t.twice.unit}</small></div><div class="b">${click(right)}</div></li>`)}</ol>${code(t, engine, 'twice')}</article>`;
})}</div>`;
