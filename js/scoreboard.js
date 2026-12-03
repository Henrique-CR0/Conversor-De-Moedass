// "Placar das moedas": como a moeda de origem se saiu contra TODAS as outras
// entre o dia escolhido e hoje. Usa só duas requisições (uma foto do passado e uma de hoje).

import { getSnapshot } from "./api.js";
import { rankChanges } from "./stats.js";

const DEBOUNCE_MS = 300;

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * @param root    elemento que recebe o placar
 * @param options { nameOf(code), format(change), onPick(code) }
 */
export function createScoreboard(root, { nameOf, format, onPick }) {
  let timer = 0;
  let requestId = 0;
  let last = null; // última chamada de show(), para o botão "tentar de novo"
  let hasRows = false;

  function setLoading(on) {
    root.classList.toggle("is-loading", on);
    root.setAttribute("aria-busy", String(on));
    if (on && !hasRows) root.replaceChildren(h("div", "skeleton score-skeleton"));
  }

  function renderMessage(text, retry) {
    hasRows = false;
    const nodes = [h("p", "notice info", text)];
    if (retry) {
      const b = h("button", "btn", "Tentar de novo");
      b.type = "button";
      b.addEventListener("click", () => load(last));
      nodes.push(b);
    }
    root.replaceChildren(...nodes);
  }

  function renderRows({ rows, skipped }, args) {
    hasRows = true;
    const maxLog = Math.max(...rows.map((r) => Math.abs(r.log)), 0.01);
    const list = h("ul", "score-list");
    for (const row of rows) {
      const li = h("li");
      const btn = h("button", "score-row" + (row.code === args.highlight ? " current" : ""));
      btn.type = "button";
      btn.title = `Comparar ${args.base} com ${row.code}`;
      btn.setAttribute(
        "aria-label",
        `${row.code}, ${nameOf(row.code)}: ${args.base} ${row.change >= 0 ? "valorizou" : "desvalorizou"} ${format(row.change).replace(/^[+−]/, "")}. Selecionar esta moeda.`,
      );

      const label = h("span", "score-label");
      label.append(h("strong", "", row.code), h("span", "score-name", nameOf(row.code)));

      const track = h("span", "score-track");
      const bar = h("span", "score-bar " + (row.change >= 0 ? "up" : "down"));
      // Raiz quadrada: uma moeda extrema (ex.: lira turca) não esmaga as barras das outras.
      bar.style.width = `${Math.sqrt(Math.abs(row.log) / maxLog) * 50}%`;
      track.append(bar);

      btn.append(label, track, h("span", "score-pct " + (row.change >= 0 ? "up" : "down"), format(row.change)));
      btn.addEventListener("click", () => onPick(row.code));
      li.append(btn);
      list.append(li);
    }
    const nodes = [list];
    if (skipped > 0) {
      nodes.push(h("p", "score-foot", `${skipped} moeda${skipped > 1 ? "s" : ""} sem cotação em uma das duas datas ficou${skipped > 1 ? "ram" : ""} de fora.`));
    }
    root.replaceChildren(...nodes);
  }

  async function load(args) {
    const id = ++requestId;
    setLoading(true);
    try {
      const [before, now] = await Promise.all([getSnapshot(args.base, args.date), getSnapshot(args.base, "latest")]);
      if (id !== requestId) return;
      setLoading(false);
      const result = rankChanges(before.rates, now.rates);
      if (result.rows.length === 0) renderMessage("Sem dados para comparar nessa data.");
      else renderRows(result, args);
    } catch {
      if (id !== requestId) return;
      setLoading(false);
      renderMessage(
        navigator.onLine ? "Não foi possível carregar o placar agora." : "Sem internet: o placar precisa de conexão.",
        true,
      );
    }
  }

  return {
    /** Pede o placar para `base` desde `date`. Ao arrastar o gráfico, só a última data pedida é buscada. */
    show(args) {
      // Mesma base e mesma data: nada a buscar. Só atualiza o destaque (ex.: digitar o valor).
      if (last && last.base === args.base && last.date === args.date && last.today === args.today) {
        last.highlight = args.highlight;
        this.highlight(args.highlight);
        return;
      }
      last = args;
      clearTimeout(timer);
      if (args.date >= args.today) {
        requestId++;
        setLoading(false);
        renderMessage("Escolha uma data no passado para comparar com hoje.");
        return;
      }
      timer = setTimeout(() => load(args), DEBOUNCE_MS);
    },
    /** Destaca a moeda de destino sem buscar nada de novo. */
    highlight(code) {
      for (const el of root.querySelectorAll(".score-row")) {
        el.classList.toggle("current", el.querySelector("strong")?.textContent === code);
      }
      if (last) last.highlight = code;
    },
  };
}
