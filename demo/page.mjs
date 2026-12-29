// What both pages share: the head, the navigation, the end of the page, and small pieces of HTML.
import { readFileSync } from 'node:fs';

export const address = 'https://algibran18.github.io/war-krs/';
export const repository = 'https://github.com/AlGibran18/war-krs';

/** The shapes of logo.svg, without what a picture inside the page does not need. A screen reader reads the name next to it. */
const logo = readFileSync(new URL('logo.svg', import.meta.url), 'utf8')
  .replace(/<metadata[\s\S]*?<\/metadata>/, '')
  .replace(/<svg[^>]*>/, '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">');

/** The folder of every page. The overviews keep the addresses of version 1.0.0. */
export const folders = {
  id: { overview: '', deep: 'teknis/' },
  en: { overview: 'en/', deep: 'en/engineering/' },
};

export const each = (items, html) => items.map(html).join('');
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

/** The saved reports that a part of the page is made from. */
export const source = (text, ...reports) =>
  `<p class="src"><span>${text.source}: </span>${reports.map((name) => `<a href="${repository}/blob/main/docs/results/${name}.md">${name}.md</a>`).join(', ')}</p>`;

/** main is the content. data is what the scripts need, and scripts is their code. */
export function page({ kind, lang, languages, text: t, color, style, main, data, scripts }) {
  const root = '../'.repeat(folders[lang][kind].split('/').length - 1);
  const own = `${address}${folders[lang][kind]}`;
  const to = (language, name) => `${root}${folders[language][name]}index.html`;
  const { title, description } = t.pages[kind];

  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}"><meta name="author" content="Al Gibran"><meta name="theme-color" content="${color.paper}">
<link rel="canonical" href="${own}">${each(['id', 'en'], (code) => `<link rel="alternate" hreflang="${code}" href="${address}${folders[code][kind]}">`)}
<meta property="og:type" content="website"><meta property="og:site_name" content="War KRS"><meta property="og:locale" content="${languages[lang].ogLocale}">
<meta property="og:url" content="${own}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
<meta property="og:image" content="${address}${folders[lang].overview}preview.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t.previewAlt}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}logo.svg" type="image/svg+xml"><link rel="preload" href="${root}archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${style.replaceAll('url(archivo.woff2)', `url(${root}archivo.woff2)`)}</style><noscript><style>.script{display:none!important}</style></noscript></head><body>
<a class="skip" href="#main">${t.skip}</a>
<header class="in top"><b>${logo}War KRS</b><nav aria-label="${t.nav.label}">${each(['overview', 'deep'], (name) => `<a href="${to(lang, name)}"${name === kind ? ' aria-current="page"' : ''}>${t.nav[name]}</a>`)}</nav>
<a href="${repository}">${t.nav.code}</a><div class="lang" role="group" aria-label="${t.nav.language}">${each(['id', 'en'], (code) => `<a href="${to(code, kind)}" hreflang="${code}" lang="${code}" aria-label="${code.toUpperCase()}, ${languages[code].name}"${code === lang ? ' aria-current="true"' : ''}>${code.toUpperCase()}</a>`)}</div></header>
<main id="main">${main}</main>
<footer class="band"><div class="in"><h2>${t.about.title}</h2><p class="lead">${t.about.text}</p>
<div class="act">${each(t.about.links, ([name, url], i) => `<a class="btn${i ? '' : ' main'}" href="${url}">${name}</a>`)}</div>
<p class="foot">${t.about.foot}</p></div></footer>
<script>{const DATA=${json(data)};
${scripts}}</script></body></html>
`;
}
