/* Opt-in local diagnostic. Measures requestAnimationFrame cadence, not display refresh or actual rendered frames. */
(() => {
  if (new URLSearchParams(location.search).get('fps') !== '1') return;
  const panel = document.createElement('div');
  panel.id = 'fps-diagnostic';
  panel.textContent = 'Cadence JS : mesure…';
  panel.style.cssText = 'position:fixed;z-index:9999;bottom:max(12px,env(safe-area-inset-bottom));left:12px;padding:8px 11px;border-radius:10px;background:#111;color:#fff;font:600 12px/1.3 monospace;pointer-events:none;white-space:nowrap;box-shadow:0 2px 6px #0003';
  document.body.append(panel);
  let frameCount = 0, sampleStart = 0;
  let previous = 0;
  let intervals = [];
  function frame(now) {
    if (document.hidden || !previous || now - previous > 1000) {
      frameCount = 0;
      sampleStart = now;
      intervals = [];
    } else {
      frameCount++;
      intervals.push(now - previous);
      if (now - sampleStart >= 750) {
        const fps = Math.round(frameCount * 1000 / (now - sampleStart));
        const sorted = intervals.slice().sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        panel.textContent = 'Cadence JS : ' + fps + ' i/s · ' + (median || 0).toFixed(1) + ' ms';
        sampleStart = now;
        frameCount = 0;
        intervals = [];
      }
    }
    previous = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
