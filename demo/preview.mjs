// node demo/preview.mjs draws the picture that a shared link shows, with Chrome or Edge. Run build.mjs first.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { color, render } from './build.mjs';
import { folders } from './page.mjs';
import { serve, startBrowser } from './test/browser.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url));

/** The final result of the first run, drawn by the code of the page. */
export function preview(lang) {
  const { text, data, format } = render(lang);
  const counts = Object.fromEntries(['naive', 'safe'].map((engine) => [engine, data.recordings[0][engine].map((enrolled) => enrolled.at(-1))]));
  const { enrolled, tooMany } = data.finals[0].naive;
  const words = { naive: text.script.naive, safe: text.script.safe, capacity: `${format(data.capacity)} ${text.script.seats}` };
  return `<!doctype html><meta charset="utf-8"><link rel="icon" href="icon.svg"><style>
@font-face{font-family:Archivo;src:url(archivo.woff2);font-weight:400 800;font-stretch:62% 125%}
:root{${Object.entries(color).map(([name, value]) => `--${name}:${value}`).join(';')}}
body{margin:0;width:1200px;height:630px;background:var(--paper);color:var(--ink);font:400 27px/1.35 Archivo,sans-serif;display:grid;grid-template-columns:520px 580px;gap:26px;padding-left:60px;box-sizing:border-box;align-items:center;overflow:hidden}
h1{font-size:60px;line-height:1.05;font-weight:680;letter-spacing:-.025em;margin:26px 0 24px}h1 span{display:block}b{font-weight:760}p{margin:0;color:var(--soft);text-wrap:balance}
#wheel{position:relative;width:580px}.hub{position:absolute;inset:0;display:grid;place-content:center;text-align:center;font-size:21px;color:var(--soft)}.hub div{display:grid;grid-template-columns:auto auto;gap:16px}
.hub strong{display:block;font-size:32px;line-height:1.1;letter-spacing:-.03em;font-weight:700;color:var(--ink)}.hub span+span,.hub span+span strong{color:var(--primary)}em{font-style:normal;font-weight:680;color:var(--hot);margin-top:6px}
</style><div><b>War KRS</b><h1>${text.hero.title.replace('. ', '.</span> <span>').replace(/.*/, '<span>$&</span>')}</h1><p>${text.previewText}</p></div>
<div id="wheel"><canvas></canvas><div class="hub"><div><span><strong>${format(enrolled)}</strong>${words.naive}</span><span><strong>${format(data.finals[0].safe.enrolled)}</strong>${words.safe}</span></div><em>+${format(tooMany)} ${text.script.tooMany}</em></div></div>
<script>const DATA = ${JSON.stringify({ text: {}, locale: 'en' })};
${read('common.js')}
${read('player.js')}
${read('wheel.js')}
document.fonts.load('600 20px Archivo').then(() => drawWheel($('canvas'), ${JSON.stringify(counts)}, -1, ${data.capacity}, ${JSON.stringify(words)}));
</script>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = { 'archivo.woff2': read('archivo.woff2'), 'icon.svg': read('icon.svg') };
  for (const lang of Object.keys(folders)) files[`${lang}.html`] = preview(lang);
  const site = await serve((name) => files[name]);
  const browser = await startBrowser();
  try {
    for (const [lang, { overview }] of Object.entries(folders)) {
      const page = await browser.open(`${site.root}${lang}.html`, { width: 1200, height: 630 });
      const picture = await page.picture();
      if (page.problems.length) throw new Error(page.problems.join('\n'));
      const target = fileURLToPath(new URL(`dist/${overview}preview.png`, import.meta.url));
      writeFileSync(target, picture);
      console.log(`${target}, ${Math.round(picture.length / 1024)} KB`);
      await page.close();
    }
  } finally {
    await browser.stop();
    await site.stop();
  }
}
