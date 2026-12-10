// Third-party players (Vimeo, YouTube, SoundCloud) only load after a click,
// so visitors aren't tracked just by opening a page.
document.querySelectorAll<HTMLButtonElement>('button[data-embed-src]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = btn.dataset.embedSrc!;
    frame.title = btn.dataset.embedTitle ?? 'Embedded player';
    frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    frame.setAttribute('allowfullscreen', '');
    frame.className = btn.className;
    frame.style.cssText = btn.style.cssText;
    btn.replaceWith(frame);
  }, { once: true });
});
