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
    // Astro's scoped styles match on data-astro-cid-…: without it the player loses its size
    for (const { name, value } of btn.attributes) if (name.startsWith('data-astro-cid')) frame.setAttribute(name, value);
    btn.replaceWith(frame);
  }, { once: true });
});
