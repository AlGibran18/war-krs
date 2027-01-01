// node demo/pictures.mjs draws the pictures of both README files into docs/images, with Chrome or Edge. Run build.mjs first.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { color, render } from './build.mjs';
import { folders } from './page.mjs';
import { serve, startBrowser } from './test/browser.mjs';

const { fullestRush } = createRequire(import.meta.url)('./rushes.js');
const read = (name) => readFileSync(new URL(name, import.meta.url));

const words = {
  en: { title: 'Course registration<br>that stays correct<br>under a rush', of: 'students, 40 seats', same: 'The same requests. The fullest class of 100 rushes.' },
  id: { title: 'Pengisian KRS<br>yang tetap benar<br>saat diserbu', of: 'mahasiswa, 40 kursi', same: 'Permintaan yang sama. Kelas terpenuh dari 100 serbuan.' },
};

/** The fullest class of the naive engine, and the same rush with the safe engine. The code of the page draws both. */
function banner(lang) {
  const { text, data, format } = render(lang);
  const rush = fullestRush(data.rushes.naiveFullest);
  const students = { naive: data.rushes.naiveFullest[rush], safe: data.rushes.safeFullest[rush] };
  const write = (line) => line.replace('40', format(data.capacity)).replace('100', format(data.rushes.count));
  const hall = (engine) => `<div class="${engine}"><canvas id="${engine}"></canvas><p><b>${format(students[engine])}</b><span><strong>${text.script.engines[engine]}</strong>${write(words[lang].of)}</span></p></div>`;
  return `<!doctype html><meta charset="utf-8"><link rel="icon" href="logo.svg"><style>
@font-face{font-family:Archivo;src:url(archivo.woff2);font-weight:400 800;font-stretch:62% 125%}
:root{${Object.entries(color).map(([name, value]) => `--${name}:${value}`).join(';')}}
*{box-sizing:border-box;margin:0}body{width:1280px;height:400px;padding:0 44px;background:var(--paper);color:var(--ink);font:400 17px/1.35 Archivo,sans-serif;overflow:hidden;display:grid;grid-template-columns:410px 1fr;gap:36px;align-items:center}
header{display:flex;align-items:center;gap:12px;font-size:24px;font-weight:800;font-stretch:120%}header img{width:46px;height:46px}
h1{margin:22px 0 24px;font-size:43px;line-height:1.02;font-weight:800;font-stretch:108%;letter-spacing:-.035em;white-space:nowrap}
.stack{color:var(--primary);font-weight:650;white-space:nowrap}
main{display:grid;grid-template-columns:1fr 1fr;gap:18px}canvas{display:block;width:100%;height:230px;border-radius:14px}
main p{display:flex;align-items:center;gap:12px;margin-top:12px;color:var(--soft);white-space:nowrap}b{font-size:58px;line-height:.85;font-weight:800;letter-spacing:-.05em}strong{display:block;color:var(--ink);font-size:20px}.naive b{color:var(--hot)}.safe b{color:var(--safe)}
.same{grid-column:1/-1;margin:0;font-size:15px}
</style><div><header><img src="logo.svg" alt="">War KRS</header><h1>${words[lang].title}</h1><p class="stack">Kotlin · Spring Boot · PostgreSQL · Redis</p></div>
<main>${Object.keys(students).map(hall).join('')}<p class="same">${write(words[lang].same)}</p></main>
<script>const DATA = ${JSON.stringify({ text: {}, locale: 'en' })};
${['common.js', 'rushes.js', 'hall.js'].map(read).join('\n')}
const students = ${JSON.stringify(students)};
for (const engine of Object.keys(students)) {
  const over = withoutSeat(students[engine], ${data.capacity});
  const perRow = ${data.capacity} / ROWS;
  const plan = seating(${rush}, { students: students[engine] - over, capacity: ${data.capacity}, perRow, late: over, joined: false });
  drawHall($(\`#\${engine}\`), engine, { plan, progress: DONE, accepted: over > 0, perRow, light: 1 });
}
</script>`;
}

/** Parts of the deep dive, as a visitor sees them, without the rest of the page and without what comes after the last element. */
const parts = { race: { section: '#start-race', last: '.result' }, replay: { section: '.halls', last: '.once' } };

const banners = Object.fromEntries(Object.keys(folders).map((lang) => [`${lang}.html`, banner(lang)]));
const built = (name) => new URL(`dist/${name}`, import.meta.url);
const site = await serve((name) => banners[name] ?? (existsSync(built(name)) ? readFileSync(built(name)) : undefined));
const browser = await startBrowser();
const save = async (page, name, lang, height) => {
  if (page.problems.length) throw new Error(page.problems.join('\n'));
  const target = fileURLToPath(new URL(`../docs/images/${name}${lang === 'en' ? '' : `.${lang}`}.png`, import.meta.url));
  const picture = await page.picture(height);
  writeFileSync(target, picture);
  console.log(`${target}, ${Math.round(picture.length / 1024)} KB`);
  await page.close();
};
try {
  await Promise.all(
    Object.entries(folders).map(async ([lang, { deep }]) => {
      await save(await browser.open(`${site.root}${lang}.html`, { width: 1280, height: 400, scale: 1.5 }), 'banner', lang);
      for (const [name, { section, last }] of Object.entries(parts)) {
        const page = await browser.open(`${site.root}${deep}`, { width: 1280, height: 1200, scale: 1.5 });
        const height = await page.run(
          (inside, end) => {
            const part = document.querySelector(inside).closest('section');
            const style = document.createElement('style');
            style.textContent = `body>:not(main),main>:not(#${part.id}),.contents{display:none!important}#${part.id}{padding-top:44px}.how,.class{visibility:hidden}`;
            document.head.append(style);
            scrollTo(0, 0);
            return Math.round(Math.max(...[...part.querySelectorAll(end)].map((element) => element.getBoundingClientRect().bottom)) + 24);
          },
          section,
          last,
        );
        await page.frames();
        await save(page, name, lang, height);
      }
    }),
  );
} finally {
  await browser.stop();
  await site.stop();
}
