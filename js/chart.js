// Gráfico de linha em SVG puro, com cursor arrastável (mouse, toque e teclado).

const NS = "http://www.w3.org/2000/svg";
const M = { l: 58, r: 14, t: 28, b: 28 }; // margens internas
const DAY = 86400000;

const parseTime = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

function niceTicks(min, max, count = 4) {
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(v);
  return { ticks, step };
}

const monthFmt = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });

/** Marcações do eixo X: anos para períodos longos, meses para curtos. */
function timeTicks(t0, t1, plotW) {
  const maxTicks = Math.max(2, Math.floor(plotW / 70));
  const spanYears = (t1 - t0) / (365.25 * DAY);
  const out = [];
  if (spanYears > 2.5) {
    const y0 = new Date(t0).getUTCFullYear() + 1;
    const y1 = new Date(t1).getUTCFullYear();
    const step = [1, 2, 5, 10].find((s) => (y1 - y0) / s + 1 <= maxTicks) ?? 10;
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) out.push({ t: Date.UTC(y, 0, 1), label: String(y) });
  } else {
    const spanMonths = (t1 - t0) / (30.44 * DAY);
    const step = [1, 2, 3, 6].find((s) => spanMonths / s <= maxTicks) ?? 6;
    const d = new Date(t0);
    let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    for (;; m += 1) {
      const t = Date.UTC(y, m, 1);
      if (t > t1) break;
      if (m % step === 0 || step === 1) out.push({ t, label: monthFmt.format(t) });
    }
  }
  return out;
}

function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/**
 * @param root     elemento que recebe o gráfico
 * @param onSelect (índice) => void, chamado quando o usuário move o cursor
 */
export function createChart(root, { onSelect }) {
  root.tabIndex = 0;
  root.setAttribute("role", "slider");

  const svg = el("svg", { class: "chart-svg" });
  const staticLayer = el("g");
  const dynLayer = el("g");
  svg.append(staticLayer, dynLayer);
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  root.append(svg, tip);

  let data = null; // { dates, values, start, end, sel, formatRate, formatDate, ariaText }
  let times = null;
  let W = 0, H = 0, geo = null;
  let dragging = false;
  let hoverIdx = -1;

  const xOf = (t) => M.l + ((t - geo.t0) / (geo.t1 - geo.t0 || 1)) * (W - M.l - M.r);
  const yOf = (v) => M.t + (1 - (v - geo.min) / (geo.max - geo.min)) * (H - M.t - M.b);

  function layout() {
    W = Math.max(280, root.clientWidth);
    H = W < 520 ? 250 : 330;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    const { values, start, end } = data;
    let min = Infinity, max = -Infinity;
    for (let i = start; i <= end; i++) {
      if (values[i] < min) min = values[i];
      if (values[i] > max) max = values[i];
    }
    const pad = (max - min) * 0.1 || max * 0.05;
    geo = { t0: times[start], t1: times[end], min: min - pad, max: max + pad };
  }

  /** Um ponto por coluna de pixel (mín. e máx.), para não perder picos nem desenhar 7 mil pontos. */
  function buildPoints() {
    const { values, start, end } = data;
    const n = end - start + 1;
    const plotW = W - M.l - M.r;
    const pts = [];
    if (n <= plotW * 2) {
      for (let i = start; i <= end; i++) pts.push([xOf(times[i]), yOf(values[i])]);
      return pts;
    }
    const buckets = Math.floor(plotW);
    for (let b = 0; b < buckets; b++) {
      const i0 = start + Math.floor((b * n) / buckets);
      const i1 = start + Math.floor(((b + 1) * n) / buckets) - 1;
      let iMin = i0, iMax = i0;
      for (let i = i0; i <= i1; i++) {
        if (values[i] < values[iMin]) iMin = i;
        if (values[i] > values[iMax]) iMax = i;
      }
      for (const i of iMin < iMax ? [iMin, iMax] : iMin > iMax ? [iMax, iMin] : [iMin]) {
        pts.push([xOf(times[i]), yOf(values[i])]);
      }
    }
    return pts;
  }

  function drawStatic() {
    const { values, start, end, formatRate } = data;
    const plotW = W - M.l - M.r;
    const bottom = H - M.b;
    staticLayer.replaceChildren();

    const { ticks, step } = niceTicks(geo.min, geo.max);
    const digits = Math.min(6, Math.max(0, -Math.floor(Math.log10(step))));
    for (const v of ticks) {
      const y = yOf(v);
      staticLayer.append(el("line", { class: "grid", x1: M.l, x2: W - M.r, y1: y, y2: y }));
      const label = el("text", { class: "axis", x: M.l - 8, y: y + 4, "text-anchor": "end" });
      label.textContent = v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
      staticLayer.append(label);
    }
    for (const { t, label } of timeTicks(geo.t0, geo.t1, plotW)) {
      const x = xOf(t);
      staticLayer.append(el("line", { class: "grid faint", x1: x, x2: x, y1: M.t, y2: bottom }));
      const text = el("text", { class: "axis", x, y: H - 8, "text-anchor": "middle" });
      text.textContent = label;
      staticLayer.append(text);
    }

    const pts = buildPoints();
    const line = "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L");
    staticLayer.append(
      el("path", { class: "area", d: `${line}L${pts.at(-1)[0].toFixed(1)},${bottom}L${pts[0][0].toFixed(1)},${bottom}Z` }),
      el("path", { class: "line", d: line }),
    );

    // Linha de referência: a cotação mais recente.
    const last = values[end];
    const yLast = yOf(last);
    staticLayer.append(el("line", { class: "today-line", x1: M.l, x2: W - M.r, y1: yLast, y2: yLast }));
    // À esquerda: à direita a linha do gráfico costuma passar por cima do rótulo.
    const todayLabel = el("text", { class: "today-label", x: M.l + 4, y: yLast - 6, "text-anchor": "start" });
    todayLabel.textContent = `hoje ${formatRate(last)}`;
    staticLayer.append(todayLabel);
  }

  function drawDynamic() {
    const { dates, values, sel, start, end, formatDate } = data;
    dynLayer.replaceChildren();
    const bottom = H - M.b;

    if (hoverIdx >= start && hoverIdx <= end && hoverIdx !== sel) {
      const x = xOf(times[hoverIdx]);
      dynLayer.append(el("line", { class: "hover-line", x1: x, x2: x, y1: M.t, y2: bottom }));
    }

    const x = xOf(times[sel]);
    const y = yOf(values[sel]);
    dynLayer.append(
      el("line", { class: "sel-line", x1: x, x2: x, y1: M.t - 6, y2: bottom }),
      el("circle", { class: "sel-dot", cx: x, cy: y, r: 5.5 }),
    );
    const anchor = x < M.l + 50 ? "start" : x > W - M.r - 50 ? "end" : "middle";
    const label = el("text", { class: "sel-label", x, y: M.t - 12, "text-anchor": anchor });
    label.textContent = formatDate(dates[sel]);
    dynLayer.append(label);
  }

  function showTip(idx, clientX) {
    if (idx < 0) { tip.hidden = true; return; }
    const { dates, values, formatDate, formatRate } = data;
    tip.textContent = `${formatDate(dates[idx])} · ${formatRate(values[idx])}`;
    tip.hidden = false;
    const rect = root.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(clientX - rect.left, half + 4), rect.width - half - 4);
    tip.style.left = `${x}px`;
  }

  function indexAt(clientX) {
    const rect = svg.getBoundingClientRect();
    const px = Math.min(Math.max(clientX - rect.left, M.l), W - M.r);
    const t = geo.t0 + ((px - M.l) / (W - M.l - M.r)) * (geo.t1 - geo.t0);
    let lo = data.start, hi = data.end;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < t) lo = mid + 1; else hi = mid;
    }
    // vizinho mais próximo
    return lo > data.start && t - times[lo - 1] < times[lo] - t ? lo - 1 : lo;
  }

  svg.addEventListener("pointerdown", (e) => {
    if (!data) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    root.focus({ preventScroll: true });
    onSelect(indexAt(e.clientX));
  });
  svg.addEventListener("pointermove", (e) => {
    if (!data) return;
    if (dragging) { onSelect(indexAt(e.clientX)); return; }
    hoverIdx = indexAt(e.clientX);
    drawDynamic();
    showTip(hoverIdx, e.clientX);
  });
  const endDrag = () => { dragging = false; };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);
  svg.addEventListener("pointerleave", () => {
    hoverIdx = -1;
    tip.hidden = true;
    if (data) drawDynamic();
  });

  root.addEventListener("keydown", (e) => {
    if (!data) return;
    const jump = { ArrowLeft: -1, ArrowRight: 1, PageDown: -250, PageUp: 250 }[e.key];
    let next = null;
    if (jump !== undefined) next = data.sel + jump * (e.shiftKey ? 21 : 1);
    else if (e.key === "Home") next = data.start;
    else if (e.key === "End") next = data.end;
    if (next === null) return;
    e.preventDefault();
    onSelect(Math.min(Math.max(next, data.start), data.end));
  });

  function render() {
    layout();
    drawStatic();
    drawDynamic();
    root.setAttribute("aria-valuemin", data.start);
    root.setAttribute("aria-valuemax", data.end);
    root.setAttribute("aria-valuenow", data.sel);
    root.setAttribute("aria-valuetext", data.ariaText);
  }

  new ResizeObserver(() => { if (data && root.clientWidth !== W) render(); }).observe(root);

  return {
    update(next) {
      // Pares inversos compartilham o array de datas, então compara os valores também.
      const sameSeries = data && data.values === next.values && data.start === next.start && data.end === next.end;
      data = next;
      if (!times || times.length !== next.dates.length || !sameSeries) {
        times = next.dates.map(parseTime);
      }
      if (sameSeries && geo) {
        // Só o cursor mudou: não redesenha a série inteira.
        drawDynamic();
        root.setAttribute("aria-valuenow", data.sel);
        root.setAttribute("aria-valuetext", data.ariaText);
      } else {
        render();
      }
    },
  };
}
