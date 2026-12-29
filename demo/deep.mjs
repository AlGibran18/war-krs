// The second page, for technical readers: how it works, why, and what the tests measured.
import { each, source } from './page.mjs';

/** The place of a response time on a logarithmic scale from 1 ms to 10 seconds, in percent. */
const place = (ms) => ((Math.log10(ms) / 4) * 100).toFixed(2);

const responseTimes = (t, data, format) => `
<div class="times" role="img" aria-label="${t.latency.alt}">${each(data.latency, (row, i) => `
<div class="row${data.latency[i - 1]?.engine === row.engine ? '' : ' first'} ${row.engine}"><span>${t.script[row.engine]} ${row.run}</span><div><s style="left:${place(data.latencyTarget)}%"></s><u style="left:${place(row.p50)}%;right:${(100 - place(row.max)).toFixed(2)}%"></u>${each(['p50', 'p99', 'max', 'p95'], (key) => `<i class="${key}" style="left:${place(row[key])}%"></i>`)}</div></div>`)}
<div class="axis"><span></span><div>${each([1, 10, 100, 1000, 10000], (ms) => `<span style="left:${place(ms)}%">${ms < 1000 ? `${ms} ms` : `${ms / 1000} ${t.script.short}`}</span>`)}</div></div></div>
<p class="cap">${t.latency.range} ${t.latency.dashed}</p>
<details><summary>${t.latency.table}</summary><div class="wrap" tabindex="0" role="region" aria-label="${t.latency.alt}"><table><thead><tr>${each([t.latency.run, 'p50', 'p95', 'p99', t.latency.slowest], (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(data.latency, (row) => `<tr><th scope="row">${t.script[row.engine]} ${row.run}</th>${each(['p50', 'p95', 'p99', 'max'], (key) => `<td>${format(row[key])} ms</td>`)}</tr>`)}</tbody></table></div></details>`;

export function deep({ text: t, data, format }) {
  const { slowest } = data;
  const parts = {
    decisions: `<h2>${t.deep.decisions}</h2>
<ul class="choices">${each(t.about.choices, ([name, reason]) => `<li><h3>${name}</h3><p>${reason}</p></li>`)}</ul>`,

    performance: `<h2>${t.latency.title}</h2><p class="lead">${t.latency.lead}</p>${responseTimes(t, data, format)}${source(t, 'phase-7b-load')}
<div class="fix"><div><h3>${t.found.title}</h3>${each(t.found.text, (line) => `<p>${line}</p>`)}</div>
<div><div class="bars">${each([[t.found.before, slowest.before, 'before'], [t.found.after, slowest.after, '']], ([name, value, kind]) => `<div><span>${name}</span><i class="${kind}" style="width:${((value / slowest.before) * 100).toFixed(1)}%"></i><b>${format(value / 1000, 1)} ${t.found.seconds}</b></div>`)}</div>${source(t, 'phase-5b-before', 'phase-7b-load')}</div></div>`,

    reliability: `<h2>${t.crash.title}</h2><p class="lead">${t.crash.lead}</p>
<div class="kills">${each(data.kills, ({ component, kills, lost }) => `<div><div><strong>${t.crash.names[component][0]}</strong><p>${t.crash.names[component][1]}</p></div><div class="dots" role="img" aria-label="${kills} ${t.crash.times}">${'<i></i>'.repeat(kills)}</div><span>${format(lost)} ${t.crash.lost}</span></div>`)}</div>${source(t, 'phase-4-crashes', 'phase-5a-queue')}`,
  };
  const items = t.deep.items.filter(([part]) => parts[part]);

  return `
<div class="in opening"><h1>${t.deep.title}</h1><p class="lead">${t.deep.lead}</p></div>
<div class="contents"><nav class="in" aria-label="${t.deep.contents}"><button type="button" id="contents-open" aria-expanded="false" aria-controls="contents-list" hidden><span>${t.deep.contents}</span></button>
<div id="contents-list">${each(items, ([, id, name]) => `<a href="#${id}">${name}</a>`)}</div><a class="up" href="#main">${t.deep.up}</a></nav></div>${each(items, ([part, id]) => `
<section class="band" id="${id}"><div class="in">${parts[part]}</div></section>`)}`;
}
