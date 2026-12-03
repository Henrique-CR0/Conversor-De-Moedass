// Camada de dados: tudo que fala com a Frankfurter (ou com o cache) passa por aqui.
// A tela nunca chama fetch direto, então os estados de erro ficam em um lugar só.

const API = "https://api.frankfurter.dev/v1";
const TIMEOUT_MS = 15000; // a série completa tem ~190 KB
const MAX_CACHED_PAIRS = 4;

// Usada se a lista de moedas da API não carregar.
const FALLBACK_CURRENCIES = {
  USD: "US Dollar", BRL: "Brazilian Real", EUR: "Euro", GBP: "British Pound",
  JPY: "Japanese Yen", CAD: "Canadian Dollar", AUD: "Australian Dollar", CHF: "Swiss Franc",
};

/** Séries já baixadas nesta sessão: "USD>BRL" -> { from, to, dates[], values[] } */
const memory = new Map();

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getCurrencies() {
  try {
    const data = await fetchJson(`${API}/currencies`);
    if (data && typeof data === "object" && Object.keys(data).length > 1) return data;
  } catch {
    /* cai na lista reserva */
  }
  return FALLBACK_CURRENCIES;
}

/* ---------- Séries ---------- */

const keyOf = (from, to) => `${from}>${to}`;

/** O par inverso é 1/x: trocar USD→BRL por BRL→USD não precisa de rede. */
function invert(series) {
  return { from: series.to, to: series.from, dates: series.dates, values: series.values.map((v) => 1 / v) };
}

function parseSeries(from, to, data) {
  const rates = data?.rates;
  if (!rates || typeof rates !== "object") throw new Error("Resposta inesperada da API");
  const dates = Object.keys(rates).sort();
  const values = dates.map((d) => rates[d]?.[to]);
  if (dates.length < 2 || values.some((v) => typeof v !== "number" || !(v > 0))) {
    throw new Error("Resposta inesperada da API");
  }
  return { from, to, dates, values };
}

/* ---------- Cache offline (localStorage) ---------- */

function readIndex() {
  try {
    return JSON.parse(localStorage.getItem("series:index")) ?? [];
  } catch {
    return [];
  }
}

function writeCache(series) {
  const key = keyOf(series.from, series.to);
  const payload = JSON.stringify({ dates: series.dates, values: series.values, savedAt: Date.now() });
  const save = () => {
    localStorage.setItem(`series:${key}`, payload);
    const index = [key, ...readIndex().filter((k) => k !== key)];
    for (const old of index.splice(MAX_CACHED_PAIRS)) localStorage.removeItem(`series:${old}`);
    localStorage.setItem("series:index", JSON.stringify(index));
  };
  try {
    save();
  } catch {
    try { // cota cheia: limpa os pares antigos e tenta uma vez
      for (const k of readIndex()) localStorage.removeItem(`series:${k}`);
      localStorage.removeItem("series:index");
      save();
    } catch { /* sem cache: o app segue funcionando */ }
  }
}

function readCache(from, to) {
  const read = (key) => {
    try {
      const c = JSON.parse(localStorage.getItem(`series:${key}`));
      return c?.dates?.length > 1 ? c : null;
    } catch {
      return null;
    }
  };
  const direct = read(keyOf(from, to));
  if (direct) return { series: { from, to, dates: direct.dates, values: direct.values }, savedAt: direct.savedAt };
  const reverse = read(keyOf(to, from));
  if (reverse) {
    return { series: invert({ from: to, to: from, dates: reverse.dates, values: reverse.values }), savedAt: reverse.savedAt };
  }
  return null;
}

/**
 * Histórico diário completo do par, numa única requisição.
 * Retorna { series, stale, savedAt }. `stale` = a API falhou e estamos mostrando o cache.
 * Lança erro se a API falhar e não houver nada salvo.
 */
export async function getSeries(from, to) {
  const key = keyOf(from, to);

  if (memory.has(key)) return { series: memory.get(key), stale: false };
  const reverse = memory.get(keyOf(to, from));
  if (reverse) {
    const series = invert(reverse);
    memory.set(key, series);
    return { series, stale: false };
  }

  try {
    const data = await fetchJson(`${API}/1999-01-04..?base=${from}&symbols=${to}`);
    const series = parseSeries(from, to, data);
    memory.set(key, series);
    writeCache(series);
    return { series, stale: false };
  } catch (err) {
    const cached = readCache(from, to);
    if (cached) return { series: cached.series, stale: true, savedAt: cached.savedAt };
    throw err;
  }
}

/* ---------- Fotografia de todas as moedas num dia ---------- */

const snapshots = new Map();

/**
 * Cotação de 1 unidade de `base` em todas as outras moedas, num dia (AAAA-MM-DD) ou "latest".
 * Duas fotografias (um dia no passado e hoje) bastam para comparar todas as moedas.
 */
export async function getSnapshot(base, date) {
  const key = `${base}|${date}`;
  if (snapshots.has(key)) return snapshots.get(key);
  const data = await fetchJson(`${API}/${date}?base=${base}`);
  if (!data?.rates || typeof data.rates !== "object") throw new Error("Resposta inesperada da API");
  const snap = { date: data.date, rates: data.rates };
  snapshots.set(key, snap);
  return snap;
}

/* ---------- Busca por data ---------- */

/** Índice do último dia com cotação em ou antes de `date` (fins de semana e feriados caem no dia útil anterior). */
export function indexOnOrBefore(dates, date) {
  let lo = 0, hi = dates.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= date) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
