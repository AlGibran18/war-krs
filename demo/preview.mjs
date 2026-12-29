// node demo/preview.mjs draws the picture that a shared link shows, with Chrome or Edge. Run build.mjs first.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { color, render } from './build.mjs';
import { folders } from './page.mjs';
import { serve, startBrowser } from './test/browser.mjs';

const { fullestRush, rushesOver } = createRequire(import.meta.url)('./rushes.js');
const read = (name) => readFileSync(new URL(name, import.meta.url));

/** The fullest of the 100 rushes in both halls, drawn by the code of the page. */
export function preview(lang) {
  const { text, data, format } = render(lang);
  const rushes = { naive: data.rushes.naiveFullest, safe: data.rushes.safeFullest };
  const engines = Object.keys(rushes);
  const hall = (engine) => `<div class="${engine}"><canvas id="${engine}"></canvas><p><b>${format(rushesOver(rushes[engine], data.capacity, data.rushes.count))}</b><span><strong>${text.script.engines[engine]}</strong>${text.hero.count}</span></p></div>`;
  return `<!doctype html><meta charset="utf-8"><link rel="icon" href="logo.svg"><style>
@font-face{font-family:Archivo;src:url(archivo.woff2);font-weight:400 800;font-stretch:62% 125%}
:root{${Object.entries(color).map(([name, value]) => `--${name}:${value}`).join(';')}}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;padding:34px 48px;background:var(--paper);color:var(--ink);font:400 21px/1.3 Archivo,sans-serif;overflow:hidden}
header{display:flex;align-items:center;gap:14px;font-size:28px;font-weight:800;font-stretch:120%}header img{width:52px;height:52px}
h1{margin:12px 0 22px;font-size:58px;line-height:1;font-weight:800;font-stretch:110%;letter-spacing:-.035em;white-space:nowrap}
main{display:grid;grid-template-columns:1fr 1fr;gap:28px}canvas{display:block;width:100%;height:324px;border-radius:18px}
p{display:flex;align-items:center;gap:16px;margin-top:16px;color:var(--soft)}b{font-size:84px;line-height:.85;font-weight:800;letter-spacing:-.05em}strong{display:block;color:var(--ink);font-size:25px}.naive b{color:var(--hot)}.safe b{color:var(--safe)}
</style><header><img src="logo.svg" alt="">War KRS</header><h1>${text.hero.title}</h1><main>${engines.map(hall).join('')}</main>
<script>const DATA = ${JSON.stringify({ text: {}, locale: 'en' })};
${['common.js', 'rushes.js', 'hall.js'].map(read).join('\n')}
const rushes = ${JSON.stringify(rushes)};
const rush = fullestRush(rushes.naive);
for (const engine of ${JSON.stringify(engines)}) {
  const over = withoutSeat(rushes[engine][rush], ${data.capacity});
  const perRow = ${data.capacity} / ROWS;
  const plan = seating(rush, { students: rushes[engine][rush] - over, capacity: ${data.capacity}, perRow, late: over, joined: false });
  drawHall($(\`#\${engine}\`), engine, { plan, progress: DONE, accepted: over > 0, perRow, light: 1 });
}
</script>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = { 'archivo.woff2': read('archivo.woff2'), 'logo.svg': read('logo.svg') };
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
