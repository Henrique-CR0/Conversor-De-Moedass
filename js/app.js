import { getCurrencies, getSeries, indexOnOrBefore } from "./api.js";
import { createChart } from "./chart.js";

const $ = (id) => document.getElementById(id);
const els = {
  form: $("form"), amount: $("amount"), amountError: $("amount-error"),
  from: $("from"), to: $("to"), swap: $("swap"), date: $("date"),
  ranges: $("ranges"), chart: $("chart"), chartState: $("chart-state"),
  stale: $("stale"), dateNote: $("date-note"), insights: $("insights"),
  thenDate: $("then-date"), thenValue: $("then-value"), thenRate: $("then-rate"),
  nowDate: $("now-date"), nowValue: $("now-value"), nowRate: $("now-rate"),
  verdict: $("verdict"), stats: $("stats"), chips: $("chips"),
  share: $("share"), shareMsg: $("share-msg"),
};

const RANGES = [
  { key: "3M", label: "3M", months: 3 },
  { key: "1A", label: "1A", months: 12 },
  { key: "5A", label: "5A", months: 60 },
  { key: "10A", label: "10A", months: 120 },
  { key: "all", label: "Tudo", months: null },
];

// Fatos datados e neutros, para viajar no tempo com um clique.
const EVENTS = [
  { label: "Euro nas ruas (2002)", date: "2002-01-02" },
  { label: "Crise de 2008 (Lehman)", date: "2008-09-15" },
  { label: "Copa de 2014", date: "2014-06-12" },
  { label: "Votação do Brexit", date: "2016-06-23" },
  { label: "Pandemia declarada", date: "2020-03-11" },
  { label: "Copa de 2022", date: "2022-11-20" },
];
const RELATIVE = [
  { label: "Há 1 ano", years: 1 },
  { label: "Há 5 anos", years: 5 },
  { label: "Há 10 anos", years: 10 },
  { label: "Há 20 anos", years: 20 },
];

/* ---------- Estado ---------- */

// status: "loading" | "ready" | "error" | "same"
const state = {
  status: "loading",
  from: "USD", to: "BRL", amount: 100,
  date: null,        // "AAAA-MM-DD" (sempre um dia com cotação)
  range: "all",
  series: null,      // { from, to, dates[], values[] }
  stale: false, savedAt: null,
  note: "",          // aviso sobre ajuste de data
  error: "",
};
let requestId = 0;
let currencyNames = null;
let chart = null;

/* ---------- Formatação ---------- */

const fmtDate = (iso) => iso.split("-").reverse().join("/");
const fmtLong = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-BR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
const money = (v, c) => {
  try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: c }).format(v); }
  catch { return `${v.toFixed(2)} ${c}`; }
};
const fmtRate = (v) => v.toLocaleString("pt-BR", { maximumSignificantDigits: 5 });
const fmtPct = (v) => {
  const pct = v * 100;
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
};

function parseAmount(text) {
  let t = text.trim().replace(/\s/g, "");
  if (t === "") return NaN;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^\d*\.?\d+$|^\d+\.?$/.test(t) ? Number(t) : NaN;
}

function shiftDate(iso, { years = 0 }) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y - years, m - 1, d));
  return t.toISOString().slice(0, 10);
}

/* ---------- Lógica de datas e períodos ---------- */

const lastIndex = () => state.series.dates.length - 1;
const selectedIndex = () => indexOnOrBefore(state.series.dates, state.date);

function rangeStart(key) {
  const { dates } = state.series;
  const range = RANGES.find((r) => r.key === key);
  if (!range.months) return 0;
  const end = new Date(`${dates[dates.length - 1]}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() - range.months);
  const idx = indexOnOrBefore(dates, end.toISOString().slice(0, 10));
  return Math.max(idx, 0);
}

/** Muda a data selecionada. `fit` alarga o período do gráfico se a data ficou de fora. */
function setDate(requested, { fit = false, announce = false } = {}) {
  const { dates } = state.series;
  let idx = indexOnOrBefore(dates, requested);
  state.note = "";
  if (idx < 0) {
    idx = 0;
    state.note = `Este par só tem cotações a partir de ${fmtDate(dates[0])}.`;
  } else if (announce && dates[idx] !== requested && requested <= dates[dates.length - 1]) {
    state.note = `Sem cotação em ${fmtDate(requested)}. Usando o último dia útil anterior, ${fmtDate(dates[idx])}.`;
  }
  state.date = dates[idx];
  if (fit && idx < rangeStart(state.range)) {
    state.range = (RANGES.find((r) => idx >= rangeStart(r.key)) ?? RANGES.at(-1)).key;
  }
  syncHash();
  render();
}

/* ---------- Carregamento ---------- */

async function loadSeries() {
  if (state.from === state.to) {
    requestId++;
    setStatus("same");
    return;
  }
  const id = ++requestId;
  setStatus("loading");
  try {
    const result = await getSeries(state.from, state.to);
    if (id !== requestId) return; // o usuário já mudou de par
    state.series = result.series;
    state.stale = result.stale;
    state.savedAt = result.savedAt ?? null;
    state.status = "ready";
    const fallback = shiftDate(result.series.dates.at(-1), { years: 10 });
    setDate(state.date ?? fallback);
  } catch {
    if (id !== requestId) return;
    state.error = navigator.onLine
      ? "Não foi possível buscar o histórico agora. O serviço pode estar fora do ar."
      : "Você parece estar sem internet.";
    setStatus("error");
  }
}

function setStatus(status) {
  state.status = status;
  render();
}

/* ---------- Renderização ---------- */

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderChartState() {
  const box = els.chartState;
  if (state.status === "loading") {
    box.replaceChildren(h("div", "skeleton chart-skeleton"));
    box.setAttribute("aria-busy", "true");
  } else if (state.status === "error") {
    const retry = h("button", "btn primary", "Tentar de novo");
    retry.type = "button";
    retry.addEventListener("click", loadSeries);
    box.replaceChildren(h("p", "notice error", state.error), retry);
    box.setAttribute("aria-busy", "false");
  } else if (state.status === "same") {
    box.replaceChildren(h("p", "notice info", "Escolha duas moedas diferentes para ver o histórico."));
    box.setAttribute("aria-busy", "false");
  } else {
    box.replaceChildren();
    box.setAttribute("aria-busy", "false");
  }
}

function renderRanges() {
  els.ranges.replaceChildren(
    ...RANGES.map((r) => {
      const b = h("button", "range" + (r.key === state.range ? " active" : ""), r.label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(r.key === state.range));
      b.addEventListener("click", () => {
        state.range = r.key;
        if (selectedIndex() < rangeStart(r.key)) state.date = state.series.dates[rangeStart(r.key)];
        syncHash();
        render();
      });
      return b;
    }),
  );
}

function statButton(title, idx) {
  const { dates, values, to } = state.series;
  const b = h("button", "stat");
  b.type = "button";
  b.append(h("span", "stat-title", title), h("span", "stat-value", fmtRate(values[idx])), h("span", "stat-date", fmtDate(dates[idx])));
  b.setAttribute("aria-label", `${title}: ${fmtRate(values[idx])} ${to} em ${fmtDate(dates[idx])}. Ir para esta data.`);
  b.addEventListener("click", () => setDate(dates[idx]));
  return b;
}

function renderInsights(start, end, sel) {
  const { dates, values, from, to } = state.series;
  const amount = state.amount;
  const valid = !Number.isNaN(amount);
  const last = dates.length - 1;

  els.thenDate.textContent = fmtLong(dates[sel]);
  els.nowDate.textContent = fmtLong(dates[last]);
  els.thenRate.textContent = `1 ${from} = ${fmtRate(values[sel])} ${to}`;
  els.nowRate.textContent = `1 ${from} = ${fmtRate(values[last])} ${to}`;
  els.thenValue.textContent = valid ? money(amount * values[sel], to) : "—";
  els.nowValue.textContent = valid ? money(amount * values[last], to) : "—";

  if (sel === last) {
    els.verdict.textContent = "Você está no presente. Arraste o gráfico para voltar no tempo.";
  } else {
    const change = values[last] / values[sel] - 1;
    const verb = change >= 0 ? "valorizou" : "desvalorizou";
    els.verdict.textContent =
      `Desde ${fmtDate(dates[sel])}, ${from} ${verb} ${fmtPct(change).replace(/^[+−]/, "")} frente a ${to}` +
      (valid ? `: ${money(amount, from)} equivalem a ${money(amount * values[last], to)} hoje, contra ${money(amount * values[sel], to)} naquele dia.` : ".");
  }

  let iMin = start, iMax = start, sum = 0;
  for (let i = start; i <= end; i++) {
    if (values[i] < values[iMin]) iMin = i;
    if (values[i] > values[iMax]) iMax = i;
    sum += values[i];
  }
  const avg = sum / (end - start + 1);
  const avgBox = h("div", "stat static");
  avgBox.append(h("span", "stat-title", "Média"), h("span", "stat-value", fmtRate(avg)), h("span", "stat-date", `${fmtDate(dates[start])} a ${fmtDate(dates[end])}`));
  els.stats.replaceChildren(statButton("Máxima", iMax), statButton("Mínima", iMin), avgBox);

  const chips = [];
  for (const e of EVENTS) chips.push({ label: e.label, date: e.date });
  for (const r of RELATIVE) chips.push({ label: r.label, date: shiftDate(dates[last], { years: r.years }) });
  els.chips.replaceChildren(
    ...chips
      .filter((c) => c.date >= dates[0] && c.date <= dates[last])
      .map((c) => {
        const b = h("button", "chip", c.label);
        b.type = "button";
        b.addEventListener("click", () => setDate(c.date, { fit: true, announce: true }));
        return b;
      }),
  );
}

function render() {
  renderChartState();
  const ready = state.status === "ready";
  els.chart.hidden = !ready;
  els.insights.hidden = !ready;
  els.ranges.hidden = !ready;
  els.stale.hidden = !(ready && state.stale);
  els.dateNote.hidden = !(ready && state.note);
  els.dateNote.textContent = state.note;
  if (!ready) return;

  if (state.stale) {
    const when = new Date(state.savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    els.stale.replaceChildren(
      document.createTextNode(`Serviço indisponível. Mostrando o histórico salvo em ${when}. `),
    );
    const retry = h("button", "linklike", "Atualizar");
    retry.type = "button";
    retry.addEventListener("click", loadSeries);
    els.stale.append(retry);
  }

  const { dates } = state.series;
  const start = rangeStart(state.range);
  const end = dates.length - 1;
  const sel = Math.min(Math.max(selectedIndex(), start), end);
  state.date = dates[sel];

  els.date.min = dates[0];
  els.date.max = dates[end];
  els.date.value = state.date;

  renderRanges();
  chart.update({
    dates, values: state.series.values, start, end, sel,
    formatRate: fmtRate, formatDate: fmtDate,
    ariaText: `${fmtLong(dates[sel])}: 1 ${state.from} = ${fmtRate(state.series.values[sel])} ${state.to}`,
  });
  renderInsights(start, end, sel);
}

/* ---------- Link compartilhável (#USD/BRL/2016-12-02/100) ---------- */

function syncHash() {
  if (!state.series) return;
  const amount = Number.isNaN(state.amount) ? "" : state.amount;
  history.replaceState(null, "", `#${state.from}/${state.to}/${state.date}/${amount}`);
}

function readHash() {
  const [from, to, date, amount] = location.hash.slice(1).split("/");
  if (/^[A-Z]{3}$/.test(from ?? "") && /^[A-Z]{3}$/.test(to ?? "")) {
    state.from = from;
    state.to = to;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) state.date = date;
  const a = Number(amount);
  if (amount && Number.isFinite(a) && a > 0) state.amount = a;
}

/* ---------- Eventos ---------- */

function validateAmount() {
  const bad = Number.isNaN(parseAmount(els.amount.value));
  els.amount.setAttribute("aria-invalid", String(bad));
  els.amountError.hidden = !bad;
  els.amountError.textContent = bad ? "Digite um número, por exemplo 100 ou 1.250,50." : "";
  return !bad;
}

els.amount.addEventListener("input", () => {
  validateAmount();
  state.amount = parseAmount(els.amount.value);
  if (state.status === "ready") { syncHash(); render(); }
});

function onPairChange() {
  state.from = els.from.value;
  state.to = els.to.value;
  loadSeries();
}
els.from.addEventListener("change", onPairChange);
els.to.addEventListener("change", onPairChange);
els.swap.addEventListener("click", () => {
  [els.from.value, els.to.value] = [els.to.value, els.from.value];
  onPairChange();
});

els.date.addEventListener("change", () => {
  if (state.status !== "ready" || !els.date.value) return;
  setDate(els.date.value, { fit: true, announce: true });
});

els.share.addEventListener("click", async () => {
  let msg = "Link copiado.";
  try { await navigator.clipboard.writeText(location.href); }
  catch { msg = "Copie o link na barra de endereço."; }
  els.shareMsg.textContent = msg;
  setTimeout(() => { els.shareMsg.textContent = ""; }, 2500);
});

els.form.addEventListener("submit", (e) => e.preventDefault());

/* ---------- Início ---------- */

async function fillCurrencies() {
  const list = await getCurrencies();
  try { currencyNames = new Intl.DisplayNames(["pt-BR"], { type: "currency" }); } catch { /* usa o nome da API */ }
  for (const select of [els.from, els.to]) {
    select.replaceChildren(
      ...Object.entries(list).map(([code, name]) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${code} — ${currencyNames?.of(code) ?? name}`;
        return opt;
      }),
    );
  }
  // Se o link trouxe uma moeda que a API não lista, volta ao padrão.
  if (!(state.from in list)) state.from = "USD";
  if (!(state.to in list)) state.to = "BRL";
  els.from.value = state.from;
  els.to.value = state.to;
}

(async function init() {
  readHash();
  els.amount.value = String(state.amount).replace(".", ",");
  chart = createChart(els.chart, {
    onSelect: (idx) => setDate(state.series.dates[idx]),
  });
  render();
  await fillCurrencies();
  loadSeries();
})();
