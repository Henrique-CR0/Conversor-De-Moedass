// Cartão compartilhável: desenha uma imagem 1080x1350 (formato de post/story) em canvas
// com a comparação "naquele dia" x "hoje" e o gráfico do período.

const W = 1080;
const H = 1350;
const COLORS = {
  bg1: "#0f172a", bg2: "#1e293b", text: "#f1f5f9", muted: "#94a3b8",
  accent: "#f97316", border: "#334155", up: "#22c55e", down: "#ef4444",
};
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawChart(ctx, { values, sel }, box) {
  const n = values.length;
  let min = Infinity, max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  const pad = (max - min) * 0.1 || max * 0.05;
  min -= pad; max += pad;
  const x = (i) => box.x + (i / (n - 1)) * box.w;
  const y = (v) => box.y + (1 - (v - min) / (max - min)) * box.h;

  // Um ponto por coluna de pixel: mínimo e máximo, para não perder picos.
  const cols = Math.floor(box.w);
  const pts = [];
  const step = n / cols;
  for (let c = 0; c < cols; c++) {
    const i0 = Math.floor(c * step), i1 = Math.max(i0, Math.floor((c + 1) * step) - 1);
    let iMin = i0, iMax = i0;
    for (let i = i0; i <= i1; i++) {
      if (values[i] < values[iMin]) iMin = i;
      if (values[i] > values[iMax]) iMax = i;
    }
    for (const i of iMin < iMax ? [iMin, iMax] : iMin > iMax ? [iMax, iMin] : [iMin]) pts.push([x(i), y(values[i])]);
  }

  ctx.save();
  const area = new Path2D();
  area.moveTo(pts[0][0], box.y + box.h);
  for (const [px, py] of pts) area.lineTo(px, py);
  area.lineTo(pts.at(-1)[0], box.y + box.h);
  area.closePath();
  const grad = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  grad.addColorStop(0, "rgba(249,115,22,.35)");
  grad.addColorStop(1, "rgba(249,115,22,0)");
  ctx.fillStyle = grad;
  ctx.fill(area);

  ctx.beginPath();
  pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Cursor no dia escolhido e ponto em hoje.
  const sx = x(sel), sy = y(values[sel]);
  ctx.strokeStyle = COLORS.text;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(sx, box.y);
  ctx.lineTo(sx, box.y + box.h);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [px, py, color] of [[sx, sy, COLORS.accent], [x(n - 1), y(values[n - 1]), COLORS.text]]) {
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = COLORS.bg1;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * @param d {
 *   pair, dateLong, thenLabel, thenValue, nowLabel, nowValue,
 *   changeText, changeUp, summary, values (período inteiro), sel (índice em values), footer
 * }
 * @returns Promise<Blob> PNG
 */
export function buildCard(d) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, COLORS.bg1);
  bg.addColorStop(1, COLORS.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const left = 80;
  const inner = W - left * 2;
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = COLORS.accent;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText("MÁQUINA DO TEMPO DO CÂMBIO", left, 110);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 34px ${FONT}`;
  ctx.fillText(d.pair, left, 160);

  ctx.fillStyle = COLORS.text;
  ctx.font = `700 64px ${FONT}`;
  let y = 270;
  for (const line of wrapText(ctx, d.dateLong, inner)) { ctx.fillText(line, left, y); y += 76; }

  // Dois blocos: naquele dia e hoje.
  y += 20;
  const gap = 32;
  const bw = (inner - gap) / 2;
  const blocks = [
    { x: left, label: d.thenLabel, value: d.thenValue, color: COLORS.text, border: COLORS.accent },
    { x: left + bw + gap, label: d.nowLabel, value: d.nowValue, color: COLORS.accent, border: COLORS.border },
  ];
  for (const b of blocks) {
    roundRect(ctx, b.x, y, bw, 190, 28);
    ctx.fillStyle = "rgba(15,23,42,.6)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = b.border;
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText(b.label, b.x + 32, y + 56);
    ctx.fillStyle = b.color;
    let size = 56;
    ctx.font = `800 ${size}px ${FONT}`;
    while (ctx.measureText(b.value).width > bw - 64 && size > 28) { size -= 2; ctx.font = `800 ${size}px ${FONT}`; }
    ctx.fillText(b.value, b.x + 32, y + 135);
  }
  y += 190 + 110;

  // Variação.
  ctx.font = `800 72px ${FONT}`;
  ctx.fillStyle = d.changeUp ? COLORS.up : COLORS.down;
  ctx.fillText(d.changeText, left, y);
  y += 20;
  ctx.font = `500 32px ${FONT}`;
  ctx.fillStyle = COLORS.muted;
  for (const line of wrapText(ctx, d.summary, inner)) { y += 44; ctx.fillText(line, left, y); }

  // Gráfico ocupa o espaço que sobrou.
  const chartTop = y + 50;
  const chartBottom = H - 150;
  drawChart(ctx, { values: d.values, sel: d.sel }, { x: left, y: chartTop, w: inner, h: chartBottom - chartTop });

  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 26px ${FONT}`;
  ctx.fillText(d.footer, left, H - 70);
  ctx.fillText("Dados: Banco Central Europeu (Frankfurter). Cotações nominais.", left, H - 34);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Falha ao gerar a imagem"))), "image/png");
  });
}
