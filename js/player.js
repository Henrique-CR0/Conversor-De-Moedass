// Reproduz a viagem no tempo: move o cursor sozinho até o presente.

import { playbackIndex } from "./stats.js";

/**
 * @param onFrame (índice) => void, chamado a cada quadro
 * @param onStop  (motivo: "end" | "user") => void
 */
export function createPlayer({ onFrame, onStop }) {
  let raf = 0;
  let playing = false;

  function stop(reason = "user") {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(raf);
    onStop(reason);
  }

  return {
    get playing() { return playing; },
    stop,
    /** Anda de `from` até `to` (índices da série). Dura mais para trechos longos, de 2,5 s a 10 s. */
    start(from, to) {
      if (playing || to <= from) return;
      playing = true;
      const duration = Math.min(Math.max((to - from) * 4, 2500), 10000);
      const t0 = performance.now();
      const tick = (now) => {
        if (!playing) return;
        const progress = (now - t0) / duration;
        onFrame(playbackIndex(from, to, progress));
        if (progress >= 1) stop("end");
        else raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
  };
}
