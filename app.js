"use strict";

const API = "https://api.frankfurter.dev/v1";
const TIMEOUT_MS = 8000;

// Usada se a lista de moedas da API não carregar.
const FALLBACK_CURRENCIES = {
  USD: "Dólar americano",
  BRL: "Real brasileiro",
  EUR: "Euro",
  GBP: "Libra esterlina",
  JPY: "Iene japonês",
  CAD: "Dólar canadense",
  AUD: "Dólar australiano",
  CHF: "Franco suíço",
};

const els = {
  form: document.getElementById("form"),
  amount: document.getElementById("amount"),
  amountError: document.getElementById("amount-error"),
  from: document.getElementById("from"),
  to: document.getElementById("to"),
  swap: document.getElementById("swap"),
  result: document.getElementById("result"),
};

// Estado: o que o usuário vê depende só disto.
// status: "loading" | "success" | "stale" | "error"
const state = {
  status: "loading",
  rate: null,       // cotação de 1 unidade de "from" em "to"
  date: null,       // data da cotação (informada pela API)
  savedAt: null,    // quando salvamos no cache (só para "stale")
  errorMessage: "",
};

let controller = null; // permite cancelar a requisição anterior
let requestId = 0;     // ignora respostas de requisições já substituídas

/* ---------- Utilidades ---------- */

function parseAmount(text) {
  let t = text.trim().replace(/\s/g, "");
  if (t === "") return NaN;
  // "1.234,56" -> 1234.56 | "1234.56" -> 1234.56
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^\d*\.?\d+$|^\d+\.?$/.test(t) ? Number(t) : NaN;
}

function formatMoney(value, currency) {
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function formatDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function cacheKey(from, to) {
  return `rate:${from}:${to}`;
}

function readCache(from, to) {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(from, to)));
  } catch {
    return null;
  }
}

function writeCache(from, to, data) {
  try {
    localStorage.setItem(cacheKey(from, to), JSON.stringify(data));
  } catch {
    /* localStorage indisponível: seguimos sem cache */
  }
}

/* ---------- API ---------- */

async function fetchJson(url, controller = new AbortController()) {
  // Se a API demorar demais, abortamos e tratamos como erro.
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function loadCurrencies() {
  let list = FALLBACK_CURRENCIES;
  try {
    const data = await fetchJson(`${API}/currencies`);
    if (data && typeof data === "object") list = data;
  } catch {
    /* usa a lista reserva */
  }
  let names = null;
  try {
    names = new Intl.DisplayNames(["pt-BR"], { type: "currency" });
  } catch {
    /* navegador sem suporte: usa o nome vindo da API */
  }
  for (const select of [els.from, els.to]) {
    select.replaceChildren(
      ...Object.entries(list).map(([code, name]) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${code} — ${names?.of(code) ?? name}`;
        return opt;
      })
    );
  }
  els.from.value = "USD";
  els.to.value = "BRL";
}

async function loadRate() {
  const from = els.from.value;
  const to = els.to.value;

  if (from === to) {
    controller?.abort();
    requestId++;
    setState({ status: "success", rate: 1, date: null });
    return;
  }

  controller?.abort();
  controller = new AbortController();
  const id = ++requestId;

  setState({ status: "loading" });

  try {
    const data = await fetchJson(`${API}/latest?base=${from}&symbols=${to}`, controller);
    const rate = data?.rates?.[to];
    if (typeof rate !== "number") throw new Error("Resposta inesperada da API");

    if (id !== requestId) return;
    writeCache(from, to, { rate, date: data.date, savedAt: Date.now() });
    setState({ status: "success", rate, date: data.date });
  } catch (err) {
    if (id !== requestId) return; // outra requisição assumiu
    // API fora do ar / sem internet: mostra a última cotação salva, se houver.
    const cached = readCache(from, to);
    if (cached) {
      setState({ status: "stale", rate: cached.rate, date: cached.date, savedAt: cached.savedAt });
    } else {
      setState({
        status: "error",
        errorMessage: navigator.onLine
          ? "Não foi possível buscar a cotação agora. O serviço pode estar fora do ar."
          : "Você parece estar sem internet.",
      });
    }
  }
}

/* ---------- Renderização ---------- */

function setState(patch) {
  Object.assign(state, patch);
  render();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render() {
  const box = els.result;
  box.className = "result";
  box.setAttribute("aria-busy", String(state.status === "loading"));

  if (state.status === "loading") {
    box.replaceChildren(el("div", "skeleton line"), el("div", "skeleton big"), el("div", "skeleton small"));
    return;
  }

  if (state.status === "error") {
    box.classList.add("is-error");
    const retry = el("button", "retry", "Tentar de novo");
    retry.type = "button";
    retry.addEventListener("click", loadRate);
    box.replaceChildren(el("p", "notice error", state.errorMessage), retry);
    return;
  }

  // success ou stale: precisa de um valor válido para mostrar
  const amount = parseAmount(els.amount.value);
  if (Number.isNaN(amount)) {
    box.replaceChildren(el("p", "result-label", "Digite um valor válido para converter."));
    return;
  }

  const from = els.from.value;
  const to = els.to.value;
  const converted = amount * state.rate;

  const children = [
    el("p", "result-label", `${formatMoney(amount, from)} =`),
    el("p", "result-value", formatMoney(converted, to)),
  ];

  if (from !== to) {
    const rateText = `1 ${from} = ${state.rate.toLocaleString("pt-BR", { maximumFractionDigits: 6 })} ${to}`;
    children.push(el("p", "result-meta", `${rateText} · cotação de ${formatDate(state.date)}`));
  }

  if (state.status === "stale") {
    box.classList.add("is-stale");
    const when = new Date(state.savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    const retry = el("button", "retry", "Atualizar");
    retry.type = "button";
    retry.addEventListener("click", loadRate);
    children.push(
      el("p", "notice warn", `Serviço indisponível. Mostrando a última cotação salva (${when}).`),
      retry
    );
  }

  box.replaceChildren(...children);
}

/* ---------- Eventos ---------- */

function validateAmount() {
  const invalid = Number.isNaN(parseAmount(els.amount.value));
  els.amount.setAttribute("aria-invalid", String(invalid));
  els.amountError.hidden = !invalid;
  els.amountError.textContent = invalid ? "Digite um número, por exemplo 100 ou 1.250,50." : "";
}

els.amount.addEventListener("input", () => {
  validateAmount();
  // Digitar não busca nada na rede: só recalcula com a cotação que já temos.
  if (state.status === "success" || state.status === "stale") render();
});

els.from.addEventListener("change", loadRate);
els.to.addEventListener("change", loadRate);

els.swap.addEventListener("click", () => {
  [els.from.value, els.to.value] = [els.to.value, els.from.value];
  loadRate();
});

els.form.addEventListener("submit", (e) => e.preventDefault());

/* ---------- Início ---------- */

(async function init() {
  render(); // mostra o loading já no primeiro frame
  await loadCurrencies();
  loadRate();
})();
