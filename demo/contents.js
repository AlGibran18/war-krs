// The contents bar of the deep dive: it names the current part, and opens as a list on a small screen.
const contents = $('.contents');
const contentsOpen = $('#contents-open');
const contentsLinks = [...document.querySelectorAll('#contents-list a')];
const contentsParts = contentsLinks.map((link) => $(link.getAttribute('href')));

function unfold(open) {
  contentsOpen.setAttribute('aria-expanded', open);
  contents.classList.toggle('unfolded', open);
}

function markCurrent() {
  const line = contents.offsetHeight + innerHeight * 0.3;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const current = atEnd ? contentsParts.length - 1 : contentsParts.findLastIndex((part) => part.getBoundingClientRect().top < line);
  contentsLinks.forEach((link, i) => {
    if (i === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  const name = current < 0 ? T.contents : contentsLinks[current].textContent;
  const shown = $('span', contentsOpen);
  if (shown.textContent === name) return;
  shown.textContent = name;
  contentsOpen.setAttribute('aria-label', current < 0 ? name : `${name}, ${T.contents}`);
}

contents.classList.add('live');
contentsOpen.hidden = false;
contentsOpen.onclick = () => unfold(contentsOpen.getAttribute('aria-expanded') !== 'true');
for (const link of contentsLinks) link.addEventListener('click', () => unfold(false));
document.addEventListener('click', (event) => {
  if (!contents.contains(event.target)) unfold(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !contents.classList.contains('unfolded')) return;
  unfold(false);
  contentsOpen.focus();
});
contents.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !contents.contains(event.relatedTarget)) unfold(false);
});

let markFrame;
addEventListener('scroll', () => {
  markFrame ??= requestAnimationFrame(() => {
    markFrame = undefined;
    markCurrent();
  });
}, { passive: true });
addEventListener('resize', markCurrent);
markCurrent();
