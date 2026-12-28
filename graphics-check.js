// Explicitly started, local-only test for the physical tablet. Measures browser
// frame intervals including scheduling and presentation pressure, not GPU time.
export function createGraphicsCheck(camera, redraw) {
  const button = document.createElement("button");
  button.id = "graphics-check";
  document.querySelector("#stage").append(button);
  const label = "Run 10-second graphics check";
  button.textContent = label;
  let state = null;
  function finish(result) {
    Object.assign(camera, state.original);
    state = null;
    button.textContent = result;
    redraw();
  }
  button.onclick = () => {
    if (state) {
      finish(label);
      return;
    }
    state = {
      original: { ...camera },
      start: null,
      previous: null,
      times: [],
      scaled: false,
    };
    button.textContent = "Stop graphics check";
  };
  return {
    frame(now, scale) {
      if (!state) return;
      const s = state;
      if (s.start === null) s.start = now;
      const elapsed = now - s.start;
      if (s.previous !== null) s.times.push(now - s.previous);
      s.previous = now;
      if (scale < 1) s.scaled = true;
      if (elapsed >= 10000) {
        const times = s.times.sort((a, b) => a - b);
        const fps = ((times.length * 1000) / elapsed).toFixed(1);
        const p95 = Math.round(times[Math.ceil(times.length * 0.95) - 1]);
        finish(
          fps +
            " fps · p95 " +
            p95 +
            " ms · " +
            (s.scaled ? "Adaptive" : "Full") +
            " · Run again",
        );
        return;
      }
      camera.yaw = s.original.yaw + 0.27 * Math.sin((elapsed * Math.PI) / 5000);
      camera.dist =
        s.original.dist * (1 - 0.14 * Math.sin((elapsed * Math.PI) / 10000));
      // Include the shadow refresh that normally occurs during sculpting.
      redraw();
    },
    dispose() {
      button.remove();
    },
  };
}
