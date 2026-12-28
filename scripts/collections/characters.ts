/** Run from the repository root. Default is read-only, --write regenerates the catalog. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const content = "refs/Exports/NZM/Content";
const catalog = "data/collections/characters.json";
const images = "/webp/collections/characters";
const write = process.argv.includes("--write");

type Localized = { LocalizedString?: string; SourceString?: string };
type Role = {
  RolePropId: number; RolePropName: string; bUserSelectable: boolean;
  Quality: number; RoleVariant: string;
};
type Variant = { AvatarID: number; RolePropId: number; RolePropName: Localized; DefaultCard: string };
type Item = {
  ItemID: number; ItemModelID: number; ItemDisplayType: number; bIsCook: boolean;
  Name: Localized; Description: Localized; NarrativeDesc: Localized; Access: Localized;
  Quality: number; CommonTagIDs: string;
};
type Card = {
  CardType: number; BelongedRoleID: string; StaticImagedPath: { AssetPathName: string };
};
type Recommend = { item_id: number; name: string; info: string };

function rows<T>(file: string): Record<string, T> {
  return JSON.parse(fs.readFileSync(`${content}/DataTables/${file}.json`, "utf8"))[0].Rows;
}

const text = (value: Localized) => (value.LocalizedString ?? value.SourceString ?? "").trim();
const split = (value: string, separator = "|") => value.split(separator).map(s => s.trim()).filter(Boolean);

// These families are editorial. RoleVariant only connects switchable forms of one item.
// The first appearance in each family is its catalog original. Captions describe the default cards.
const families: Record<string, [id: string, caption: string][]> = {
  金战云: [
    ["10001000021", "蓝色护目镜搭配深色短袖作战服，双臂配有护甲。"],
    ["10001000034", "深蓝重甲覆盖全身，胸甲和拳甲间闪着蓝色电光。"],
  ],
  贝拉: [
    ["10002000026", "银白短发，身穿黑色短上衣和长裤，手持黄绿色消音手枪。"],
    ["10002000029", "浅紫短发配耳麦，身穿高领短裙和长手套。"],
  ],
  安琪儿: [
    ["10002000008", "红色短发上斜戴小帽，黑色披肩两侧系着红缎带。"],
    ["10002000053", "黑色双马尾，身着白色战甲，长刀与发梢泛着橙红火光。"],
  ],
  Jason: [["10001000025", "银黑色贴身战甲，肩部与手臂覆有分层甲片。"]],
  缇娜: [["10002000027", "亮粉色短发，黑色战斗服的肩甲和臂甲也以粉色点缀。"]],
  茉莉: [
    ["10002000028", "金色短发，银灰短外套内搭绿色背心，腰间挂着小饰物。"],
    ["10002000054", "银灰长发束成高马尾，白金装甲中央嵌着紫色圆环。"],
  ],
  万飞: [["10001000030", "黑色战术服外覆灰白胸甲，腰间佩有装备包。"]],
  万阳: [["10001000031", "白色无袖上衣带有红色竖纹，手臂与腰间系着黑色束带。"]],
  柏翼: [["10001000032", "银发配白色高领背心，黑色机械臂上方悬着一只机械蝶。"]],
  部哥: [["10001000038", "红色镜片配白色耳机，身穿无袖短外套，腰侧垂着金链。"]],
  黑寡妇: [["10002000039", "头戴贝雷帽和护目镜，身穿绿色作战服，肩扛重型武器。"]],
  雪莉杨: [["10002000041", "长发束成高马尾，白衬衫外系着黑色背带，手中握着匕首。"]],
  胡八一: [["10001000042", "棕色皮夹克内搭绿色连帽衫，护目镜挂在颈间。"]],
  云飞: [["10001000043", "深色作战服配厚重肩甲，双手持蓝色枪械，俯身前进。"]],
  精绝女王: [
    ["10002000044", "手持镶有紫色宝珠的权杖，紫金长蛇从身后探出。"],
    ["10002010044", "兜帽下的金色面饰遮住双眼，身后两条巨蛇盘绕在石座旁。"],
  ],
  悦: [
    ["10002000045", "粉色长发搭配白色短礼服，腰间系着红色束带，双手握剑。"],
    ["10002000055", "浅金长发上戴着银色冠饰，白色礼服的裙摆层叠垂落。"],
  ],
  安吉拉: [["10002000046", "黑色露背礼服配长手套，鬓边别着银色花饰，手持一杯红酒。"]],
  幽魂骑士: [
    ["10001000048", "长发披肩，黑色铠甲和巨镰上燃着幽绿色火焰。"],
    ["10001010048", "戴双角头盔，手持长镰，骑着眼中泛着绿光的黑马。"],
  ],
  莉莉丝: [["10002000050", "红色短发，棕色短夹克内搭绿色背心，手中横握短刀。"]],
  克里格: [["10001000051", "金属面具遮住整张脸，胸前交叉绑着皮带，下身穿橙色长裤。"]],
  帅杰克: [["10001000052", "深色长外套内搭棕色马甲，指间夹着纸牌，身侧飘着钞票。"]],
  白月魁: [["10002000057", "银白短发，肩披带毛领的长斗篷，单手横举长刀。"]],
  艾玛: [["10002000061", "白色机械装甲覆盖全身，头盔正面是一整块蓝色面罩。"]],
};

function generate() {
  const roles = rows<Role>("LuaDataTable/DefaultRoleInfoTable");
  const variants = rows<Variant>("LuaDataTable/RoleVariantTable");
  const items = rows<Item>("System/Items/CommonItemDataTable");
  const models = rows<{ Description: string; bIsCook: boolean }>("Avatar/Character/NZAvatarModelConfig_Character");
  const cards = rows<Card>("CharacterPersonality/RoleCard");
  const qualities = rows<{ QualityName: Localized }>("LuaDataTable/ItemQualityTable");
  const tags = rows<{ TagDesc: string }>("TagInfo");
  const goods = rows<{ prop_id: number }>("Store/StoreGoodsDataTable");
  const recommendations = rows<Recommend>("Store/StoreRecommendDataTable");

  const selected = new Map<string, string>();
  for (const [id, role] of Object.entries(roles)) {
    if (!role.bUserSelectable) continue;
    assert.equal(String(role.RolePropId), id);
    for (const avatar of new Set([id, ...split(role.RoleVariant, ",")])) {
      assert(!selected.has(avatar), `Duplicate role binding: ${avatar}`);
      selected.set(avatar, id);
    }
  }
  const reviewed = Object.values(families).flat().map(([id]) => id);
  assert.deepEqual(reviewed.toSorted(), [...selected.keys()].sort(), "Review changes to selectable appearances");

  return Object.entries(families).flatMap(([character, appearances]) =>
    appearances.map(([id, caption], index) => {
      const owner = selected.get(id)!;
      const role = roles[owner];
      const variant = variants[id];
      const item = items[id];
      const model = models[id];
      assert(item.bIsCook && model.bIsCook && item.ItemDisplayType === 29, id);
      assert.equal(String(variant.RolePropId), owner);
      for (const key of [item.ItemID, item.ItemModelID, variant.AvatarID]) assert.equal(String(key), id);
      const name = text(item.Name);
      assert.equal(name, text(variant.RolePropName));
      assert.equal(name, role.RolePropName);
      assert(name.split("·").includes(character), id);
      assert.equal(item.Quality, role.Quality);
      const rarity = text(qualities[item.Quality].QualityName);
      const story = text(item.NarrativeDesc);
      const access = split(text(item.Access));
      assert(rarity && story && access.length, id);

      // Two forms share the parent name and acquisition, but have distinct models and cards.
      const form = id !== owner ? model.Description.slice(name.length) : "";
      if (id !== owner) assert(model.Description.startsWith(name) && form && index > 0, id);
      for (const [key, rec] of Object.entries(recommendations)) {
        // 七实赠礼 is an event banner with no goods ID. Guard its reviewed association by name.
        const event = key === "49" && owner === "10002000054" && rec.item_id === 0;
        if (!event && String(goods[rec.item_id]?.prop_id) !== owner) continue;
        if (rec.name === name && rec.info.includes(name) && !access.includes(rec.info)) access.push(rec.info);
      }

      const card = split(variant.DefaultCard, ",").map(key => cards[key]).find(c => c.CardType === 1);
      assert(card && split(card.BelongedRoleID, ",").some(key => selected.get(key) === owner), id);
      const asset = card.StaticImagedPath.AssetPathName.split(".")[0];
      assert(/^\/Game\/UI\/[\w/]+$/.test(asset), asset);
      return {
        source: path.join(content, asset.slice("/Game/".length) + ".png"),
        entry: {
          id, name: form ? `${name}（${form}）` : name, rarity, image: `${images}/${id}.webp`,
          access, description: text(item.Description) || caption, character, original: index === 0, story,
          tags: split(item.CommonTagIDs).map(key => {
            assert(tags[key]?.TagDesc, `Unknown tag ${key} on ${id}`);
            return tags[key].TagDesc;
          }),
        },
      };
    }),
  );
}

async function main() {
  const entries = generate();
  const outputs = new Map<string, Buffer>();
  const directory = "public" + images;
  for (const { source, entry } of entries) {
    const { data, info } = await sharp(source).webp({ quality: 92, alphaQuality: 100 }).toBuffer({ resolveWithObject: true });
    assert(info.width === 604 && info.height === 944 && info.channels === 4, source);
    outputs.set("public" + entry.image, data);
  }
  assert.equal(new Set(entries.map(x => x.source)).size, entries.length, "Duplicate portrait");
  if (fs.existsSync(directory)) {
    const stale = fs.readdirSync(directory).filter(file => !outputs.has(`${directory}/${file}`));
    assert.deepEqual(stale, [], "Review obsolete portraits");
  }
  outputs.set(catalog, Buffer.from(JSON.stringify(entries.map(x => x.entry), null, 2) + "\n"));
  for (const [file, data] of outputs) {
    if (fs.existsSync(file) && fs.readFileSync(file).equals(data)) continue;
    assert(write, `Outdated: ${file}. Run with --write`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  console.log(`${Object.keys(families).length} characters, ${entries.length} appearances`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
