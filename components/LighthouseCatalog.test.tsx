import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { OverlimitBondCatalog } from "./OverlimitBondCatalog";
import { OverlimitCardDetail } from "./OverlimitCardDetail";
import { getLighthouseCard, getLighthouseCatalog } from "../lib/lighthouse";

test("shared Lighthouse bond UI never borrows same-name overlimit multiplier links", () => {
  const markup = renderToStaticMarkup(<OverlimitBondCatalog catalog={getLighthouseCatalog().bonds!}
    showSourceBadges={false} onSearchBond={() => undefined} />);
  assert.match(markup, /储钱罐/);
  assert.match(markup, /血怒/);
  for (const icon of ["Giant", "KillStreak", "SupremeSkill", "GoldCoin"]) {
    assert.match(markup, new RegExp(`/webp/icons/lighthouse/bonds/T_Icons_Rogue_${icon}_small\\.webp`));
  }
  for (const color of ["#FF976A", "#8080FF", "#5DD7AC", "#FFE473"]) assert.ok(markup.includes(color));
  assert.match(markup, /检索对应卡片/);
  assert.doesNotMatch(markup, /href="\/multiplier|href="\/overlimit/);
});

test("shared card detail keeps Lighthouse bonds and excludes overlimit source badges", () => {
  const markup = renderToStaticMarkup(<OverlimitCardDetail card={getLighthouseCard("1315204001")!} showSourceBadges={false} />);
  assert.match(markup, /疾风连/);
  assert.match(markup, /储钱罐/);
  assert.doesNotMatch(markup, /href="\/multiplier|href="\/overlimit/);
});

test("Lighthouse details and bonds render their own multiplier sources", () => {
  const card = renderToStaticMarkup(<OverlimitCardDetail card={getLighthouseCard("1315204001")!}
    sourceMode="lighthouse" sourceSeason="s4.5" />);
  const bonds = renderToStaticMarkup(<OverlimitBondCatalog catalog={getLighthouseCatalog().bonds!}
    sourceMode="lighthouse" sourceSeason="s4.5" onSearchBond={() => undefined} />);
  assert.match(card, /href="\/multiplier\?/);
  assert.match(bonds, /href="\/multiplier\?/);
  assert.match(card, /id="multiplier-provider"/);
  assert.doesNotMatch(card + bonds, /href="\/overlimit/);
  assert.doesNotMatch(card + bonds, /未核验|待核实/);
});
