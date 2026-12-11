// Canvas pages size their layout once from the window size, so rebuild
// the page when the window changes shape (e.g. a phone is rotated or a
// desktop window is resized). Small height changes, like a mobile address
// bar sliding in and out, are ignored.
(() => {
  const startW = window.innerWidth;
  const startH = window.innerHeight;
  const startLandscape = startW > startH;
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const flipped = (w > h) !== startLandscape;
      const widthChanged = Math.abs(w - startW) > startW * 0.05;
      const heightChanged = Math.abs(h - startH) > startH * 0.25;
      if (flipped || widthChanged || heightChanged) location.reload();
    }, 300);
  });
})();
