// node demo/preview.mjs draws the picture that a shared link shows, with Chrome or Edge. Run build.mjs first.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { render } from './build.mjs';

const browser = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((path) => path && existsSync(path));
if (!browser) throw new Error('No Chrome or Edge found. Set CHROME to its path.');

/** The final picture of the first run: the same places of the seats as in page.js, as SVG. */
function seats({ recordings, capacity }) {
  const gap = 0.055;
  const [radius, inner, outer] = [285, 121, 256];
  let dots = '';
  ['naive', 'safe'].forEach((name, engine) => {
    const sections = recordings[0][name];
    const wedge = (Math.PI - 2 * gap) / sections.length;
    sections.forEach((enrolled, section) => {
      const middle = -Math.PI / 2 + (engine ? 1 : -1) * (gap + (section + 0.5) * wedge);
      for (let seat = 0; seat < enrolled.at(-1); seat++) {
        const without = seat >= capacity;
        const distance = without ? radius * 0.955 : inner + ((outer - inner) / (capacity / 2)) * ((seat >> 1) + 0.5);
        const angle = middle + (without ? 0 : (seat % 2 ? 1 : -1) * wedge * 0.235);
        const size = without ? 5.5 : Math.min(distance * wedge * 0.2, 2.8);
        dots += `<circle cx="${(distance * Math.cos(angle)).toFixed(1)}" cy="${(distance * Math.sin(angle)).toFixed(1)}" r="${size.toFixed(2)}" fill="${without ? '#ff6b5e' : engine ? '#7fe0ff' : '#fff'}"/>`;
      }
    });
  });
  return `<svg viewBox="-290 -290 580 580" width="580" height="580">${dots}</svg>`;
}

const folder = mkdtempSync(join(tmpdir(), 'war-krs-preview-'));
for (const [lang, target] of [['id', 'dist/preview.png'], ['en', 'dist/en/preview.png']]) {
  const { text, data, format } = render(lang);
  const last = (name) => format(data.recordings[0][name].reduce((all, section) => all + section.at(-1), 0));
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Archivo;src:url(${new URL('archivo.woff2', import.meta.url)});font-weight:400 800;font-stretch:62% 125%}
body{margin:0;width:1200px;height:630px;background:#17227a;color:#fff;font:400 27px/1.35 Archivo,sans-serif;display:grid;grid-template-columns:510px 580px;gap:26px;padding-left:64px;box-sizing:border-box;align-items:center;overflow:hidden}
h1{font-size:62px;line-height:1.04;font-weight:750;font-stretch:108%;letter-spacing:-.025em;margin:26px 0 24px}b{font-size:25px;font-stretch:120%;font-weight:800}p{margin:0;color:#c5cdfb}
div{position:relative}.mid{position:absolute;inset:0;display:grid;grid-template-columns:104px 104px;gap:14px;place-content:center;text-align:center;font-size:21px}.mid strong{display:block;font-size:38px;line-height:1.1;letter-spacing:-.03em}.mid span+span{color:#7fe0ff}svg{display:block}
</style><div><b>War KRS</b><h1>${text.hero.title}</h1><p>${text.previewText}</p></div>
<div>${seats(data)}<div class="mid"><span><strong>${last('naive')}</strong>${text.hero.naive}</span><span><strong>${last('safe')}</strong>${text.hero.safe}</span></div></div>`;
  const page = join(folder, `${lang}.html`);
  const picture = fileURLToPath(new URL(target, import.meta.url));
  writeFileSync(page, html);
  execFileSync(browser, ['--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--user-data-dir=${join(folder, 'profile')}`, '--window-size=1200,630', '--virtual-time-budget=3000', `--screenshot=${picture}`, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60000 });
  console.log(`${picture}, ${Math.round(statSync(picture).size / 1024)} KB`);
}
