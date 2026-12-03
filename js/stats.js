// Funções puras de cálculo: sem DOM e sem rede, por isso são fáceis de testar (tests/stats.test.js).

/** Cópia ordenada, para consultar percentis em O(log n). */
export function sortedCopy(values) {
  return Float64Array.from(values).sort();
}

/** Fração (0 a 1) dos valores estritamente menores que `v`. `sorted` vem de sortedCopy. */
export function percentileRank(sorted, v) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < v) lo = mid + 1; else hi = mid;
  }
  return lo / sorted.length;
}

/** Último índice antes de `before` cujo valor satisfaz `test`, ou -1. */
export function lastIndexBefore(values, before, test) {
  for (let i = before - 1; i >= 0; i--) if (test(values[i])) return i;
  return -1;
}

/** "há 3 meses", "há 2 anos e 1 mês"... entre duas datas ISO (AAAA-MM-DD). */
export function ago(fromIso, toIso) {
  const days = Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86400000);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (days < 1) return "hoje";
  if (days < 45) return `há ${plural(days, "dia", "dias")}`;
  const totalMonths = Math.round(days / 30.44);
  if (totalMonths < 12) return `há ${plural(totalMonths, "mês", "meses")}`;
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  return months === 0
    ? `há ${plural(years, "ano", "anos")}`
    : `há ${plural(years, "ano", "anos")} e ${plural(months, "mês", "meses")}`;
}

/**
 * Compara duas fotografias de cotações (moeda -> valor de 1 unidade da base) e devolve,
 * por moeda, quanto a base valorizou (+) ou desvalorizou (−) frente a ela.
 * Só entram moedas presentes nas duas fotos (moedas extintas ficam de fora).
 * `log` = ln(agora/antes): escala simétrica, boa para desenhar barras.
 */
export function rankChanges(before, now) {
  const rows = [];
  let skipped = 0;
  for (const [code, rateNow] of Object.entries(now)) {
    const rateBefore = before[code];
    if (!(rateBefore > 0) || !(rateNow > 0)) { skipped++; continue; }
    rows.push({ code, change: rateNow / rateBefore - 1, log: Math.log(rateNow / rateBefore) });
  }
  rows.sort((a, b) => b.change - a.change);
  return { rows, skipped };
}

/** Índice no instante `progress` (0 a 1) de uma viagem de `from` até `to`, com partida e chegada suaves. */
export function playbackIndex(from, to, progress) {
  const p = Math.min(Math.max(progress, 0), 1);
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * p);
  return Math.round(from + (to - from) * eased);
}
