import test from "node:test";
import assert from "node:assert/strict";
import { sortedCopy, percentileRank, lastIndexBefore, ago, rankChanges, playbackIndex } from "../js/stats.js";

test("percentileRank: fração de valores menores", () => {
  const s = sortedCopy([5, 1, 3, 2, 4]);
  assert.equal(percentileRank(s, 1), 0);
  assert.equal(percentileRank(s, 3), 0.4);
  assert.equal(percentileRank(s, 5), 0.8);
  assert.equal(percentileRank(s, 99), 1);
});

test("lastIndexBefore: acha o último índice que satisfaz o teste", () => {
  const v = [1, 9, 3, 8, 2, 5];
  assert.equal(lastIndexBefore(v, 5, (x) => x > 5), 3);
  assert.equal(lastIndexBefore(v, 3, (x) => x > 5), 1);
  assert.equal(lastIndexBefore(v, 1, (x) => x > 5), -1);
  assert.equal(lastIndexBefore(v, 5, (x) => x < 0), -1);
});

test("ago: dias, meses e anos em português", () => {
  assert.equal(ago("2026-12-02", "2026-12-02"), "hoje");
  assert.equal(ago("2026-12-01", "2026-12-02"), "há 1 dia");
  assert.equal(ago("2026-11-22", "2026-12-02"), "há 10 dias");
  assert.equal(ago("2026-10-02", "2026-12-02"), "há 2 meses");
  assert.equal(ago("2025-12-02", "2026-12-02"), "há 1 ano");
  assert.equal(ago("2024-09-02", "2026-12-02"), "há 2 anos e 3 meses");
});

test("rankChanges: ordena, ignora moedas ausentes e calcula o log", () => {
  const before = { EUR: 1, JPY: 100, OLD: 5, ZAR: 0 };
  const now = { EUR: 2, JPY: 50, ZAR: 3, NEW: 7 };
  const { rows, skipped } = rankChanges(before, now);
  assert.deepEqual(rows.map((r) => r.code), ["EUR", "JPY"]);
  assert.equal(skipped, 2); // ZAR (antes = 0) e NEW (não existia antes)
  assert.equal(rows[0].change, 1);
  assert.equal(rows[1].change, -0.5);
  assert.ok(Math.abs(rows[0].log + rows[1].log) < 1e-12); // +100% e −50% são simétricos no log
});

test("playbackIndex: começa, termina e é monótono", () => {
  assert.equal(playbackIndex(10, 110, 0), 10);
  assert.equal(playbackIndex(10, 110, 1), 110);
  assert.equal(playbackIndex(10, 110, 0.5), 60);
  assert.equal(playbackIndex(10, 110, -3), 10);
  assert.equal(playbackIndex(10, 110, 7), 110);
  let prev = -Infinity;
  for (let p = 0; p <= 1; p += 0.05) {
    const i = playbackIndex(0, 1000, p);
    assert.ok(i >= prev);
    prev = i;
  }
});
