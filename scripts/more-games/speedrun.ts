import assert from "node:assert/strict";
import cards from "../../data/cards-data.json";
import guide from "../../data/guides/hunting-speedrun.json";
import { effectDefaults, icon, save, shared, table, type Asset, type Localized } from "./source";

const seasonId = 9;
const config = <T>(name: string) => table<T>(`HunterRank/NZHunterRank${name}ConfigTable`);
const seasonRows = <T>(name: string) =>
  Object.values(config<T & { Season_Id: number }>(name)).filter(row => row.Season_Id === seasonId);

type Pool = { ProgressGapThreshold: number } & Record<
  `RandomPropShopItem${"" | "Weight"}_${"Normal" | "Leading" | "Behind"}`, number[]
>;

// 仅核对已人工审过的配置。词缀的 GPRowNameParameters 缺失，不按编号推导新绑定。
function checkCardEffects() {
  const effects = table<{ MGEClass: Asset }>("MGE/GPModularGameplayEffectTable");
  const numerical = table<{ Settlements: { TagName: string }[]; HpCalBase: number; HpCalScale: number }>("numerical_config_composite");
  const reload = effectDefaults(effects[1502052001].MGEClass);
  const summon = effectDefaults(effects[1502051001].MGEClass);
  const shield = effectDefaults(effects[1502054001].MGEClass);
  assert.equal(reload.NumericalID, 99011);
  for (const [key, type] of [["99011_1", "CostHealth"], ["1130206107_1", "CharStandardHealing"]]) {
    const row = numerical[key];
    assert(row.Settlements.some(s => s.TagName === "Numerical.SettlementType.Health." + type), key);
    assert.equal(row.HpCalBase, 0, key);
    assert.equal(row.HpCalScale, 0.05, key);
  }
  assert.equal(summon.SummonNum, 2);
  assert.equal(shield.Probability, 0.2);
}

async function main() {
  checkCardEffects();
  const season = config<{ SeasonID: number; Season_Name: string }>("Seasson")[seasonId];
  const divisions = seasonRows<{
    BigRank_Id: number; SmallRank_Name: string; Upgrade_Points: number; RankLevel_Upgrade_ServerRanking: number;
    SmallRank_CardRange_Id: number; GameCard_Num: number;
  }>("SeasonSmallRank");
  const range = shared(divisions.map(row => row.SmallRank_CardRange_Id));
  const draw = Object.values(config<{ CardRange_Id: number; Card_Id: number; Card_Weight: number }>("CardDraw"))
    .filter(row => row.CardRange_Id === range);
  const cardWeights = Object.fromEntries(draw.map(row => [row.Card_Id, row.Card_Weight]));
  assert.equal(Object.keys(cardWeights).length, draw.length);
  for (const row of draw) assert(guide.cards.some(card => card.cardId === row.Card_Id), `未收录卡片 ${row.Card_Id}`);

  const sourceCards = config<{
    Card_Name: Localized; Card_Type: string; Card_Icon1: Asset;
    Card_Function1_Id: number; Card_Function2_Id: number; Card_Function3_Id: number;
  }>("Card");
  for (const { cardId, slug, functionIds } of guide.cards) {
    const card = cards[slug as keyof typeof cards];
    const row = sourceCards[cardId];
    assert.equal(row.Card_Name.SourceString, card.title, slug);
    assert.equal(row.Card_Type, "ECardType::" + (card.type === "buff" ? "Advantage" : "Disadvantage"), slug);
    assert.deepEqual([row.Card_Function1_Id, row.Card_Function2_Id, row.Card_Function3_Id].filter(Boolean), functionIds, slug);
    // 旧卡沿用已有的 PNG 和站内 WebP。新增卡面直接生成 WebP。
    if (card.icon.endsWith(".webp")) await icon(row.Card_Icon1, card.icon);
  }

  const props = Object.values(config<{
    Id: number; Name: Localized; IsDisplay: number; EffectType: string; ReleaseDelay: number;
  }>("Prop")).filter(row => row.IsDisplay === 1);
  assert.deepEqual(props.map(row => [row.Id, row.Name.SourceString]), guide.tacticalProps.map(row => [row.id, row.name]));
  const pools = table<Pool>("HunterRank/HunterRankRandomPropPoolTable");
  const maps = seasonRows<{ Map: string; RegionNum: number; dungeon_id: string }>("MapInfo").map(row => {
    const id = shared(row.dungeon_id.split(";").map(pair => pair.split(":")[1]));
    const pool = pools[id];
    function weights(state: "Normal" | "Leading" | "Behind") {
      return props.map(prop => {
        const index = pool[`RandomPropShopItem_${state}`].indexOf(prop.Id);
        const weight = pool[`RandomPropShopItemWeight_${state}`][index];
        assert(Number.isFinite(weight), `${row.Map} 缺少道具 ${prop.Id} 权重`);
        return weight;
      });
    }
    return { name: row.Map, regions: row.RegionNum, threshold: pool.ProgressGapThreshold,
      normal: weights("Normal"), leading: weights("Leading"), behind: weights("Behind") };
  });
  const ranks = [];
  for (const rank of seasonRows<{ BigRank_Id: number; BigRank_Name: string; BigRank_Icon: Asset }>("SeasonBigRank")) {
    const rows = divisions.filter(row => row.BigRank_Id === rank.BigRank_Id);
    ranks.push({
      name: rank.BigRank_Name,
      icon: await icon(rank.BigRank_Icon, `/icons/hunting-speedrun/rank-${rank.BigRank_Id}.webp`, 160),
      divisions: rows.map(row => row.SmallRank_Name.slice(rank.BigRank_Name.length)).filter(Boolean),
      points: shared(rows.map(row => row.Upgrade_Points)),
      ranking: shared(rows.map(row => row.RankLevel_Upgrade_ServerRanking)),
    });
  }
  save("data/guides/hunting-speedrun-season.json", {
    season: `S${season.SeasonID} ${season.Season_Name}`,
    handSize: shared(divisions.map(row => row.GameCard_Num)),
    cardWeights,
    props: props.map(row => ({ id: row.Id, ally: row.EffectType.endsWith("::Ally"), delay: row.ReleaseDelay })),
    maps, ranks,
  });
}

void main();
