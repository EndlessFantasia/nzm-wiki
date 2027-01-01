export interface SearchItem {
  title: string;
  path: string;
  category: string;
  subtitle?: string;
  icon?: string;
  keywords: string[];
  pinyin: string[];
  /** 入口简称完整匹配时按标题处理，避免被同名前缀的资料条目挤到后面。 */
  exactAliases?: string[];
  /** 每行对应一次出场或结算，引用 [...keywords, ...pinyin] 的下标，首项是地图。 */
  locations?: number[][];
  /** 同名双模式武器只占一条搜索结果。 */
  towerPath?: string;
  hint?: string;
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

const categoryAliases: Record<string, readonly string[]> = {
  特性: ["插件"],
  状态效果: ["buff", "debuff"],
  首领: ["boss"],
  掉落物: ["掉落"],
  武器涂装: ["涂装"],
  陷阱涂装: ["涂装"],
};

// 模式只约束武器，不把同样包含“塔防”的陷阱、敌人等排除在整个搜索之外。
const towerTerms = new Set(["塔防", "塔防武器", "塔防模式", "td", "tf", "tfwq", "tafang", "tafangwuqi"]);
const hunterTerms = new Set(["猎场", "猎场武器", "猎场模式", "lc", "lcwq", "liechang", "liechangwuqi"]);

const CATEGORY_LABELS: Record<string, string> = {
  特性: "插件",
};

const CATEGORY_COLORS: Record<string, string> = {
  武器: "text-amber-400",
  特性: "text-purple-400",
  超限卡片: "text-yellow-300",
  超限图鉴: "text-yellow-300",
  灯塔保卫战: "text-sky-400",
  原点强化: "text-teal-400",
  原点图鉴: "text-teal-400",
  赛季天赋: "text-indigo-400",
  生存战图鉴: "text-lime-400",
  陷阱: "text-green-400",
  首领: "text-red-400",
  敌人图鉴: "text-red-400",
  猎场怪物: "text-red-400",
  塔防敌人: "text-orange-400",
  猎场竞速: "text-blue-400",
  时空追猎: "text-cyan-400",
  状态效果: "text-cyan-400",
  召唤物: "text-emerald-400",
  攻略机制: "text-blue-300",
  文章: "text-foreground-muted",
  搭配攻略: "text-amber-300",
  工具: "text-amber-400",
};

const collator = new Intl.Collator("zh-CN", { numeric: true });
const TEMPLATE_PATTERN = /[{}<>]/;

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function getCategoryColor(category: string): string {
  if (CATEGORY_COLORS[category]) return CATEGORY_COLORS[category];
  if (category.includes("更新内容")) return "text-rose-400";
  return "text-foreground-muted";
}

export function normalizeQuery(query: string) {
  return query.trim().replace(/\s+/g, " ");
}

function searchKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replaceAll("×", "x");
}

function cleanDisplaySnippet(value: string, maxLength = 56): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

export function splitHighlightSegments(
  text: string,
  terms: readonly string[],
): HighlightSegment[] {
  const validTerms = [...new Set(terms.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  if (!text || validTerms.length === 0) {
    return text ? [{ text, highlight: false }] : [];
  }

  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const term of validTerms) {
    let offset = 0;
    while (offset < lower.length) {
      const index = lower.indexOf(term, offset);
      if (index === -1) break;
      ranges.push([index, index + term.length]);
      offset = index + term.length;
    }
  }

  if (ranges.length === 0) {
    return [{ text, highlight: false }];
  }

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && range[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], range[1]);
    } else {
      merged.push([range[0], range[1]]);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), highlight: false });
    }
    segments.push({ text: text.slice(start, end), highlight: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlight: false });
  }
  return segments;
}

export function prepareSearchIndex(items: SearchItem[]) {
  const names = new Map<string, SearchItem[]>();
  const categories = new Set<string>();
  const nameKey = (item: SearchItem) => item.category + "/" + item.title;
  for (const item of items) {
    categories.add(item.category);
    for (const alias of categoryAliases[item.category] ?? []) {
      categories.add(alias);
    }
    const key = nameKey(item);
    const group = names.get(key);
    if (group) group.push(item);
    else names.set(key, [item]);
  }

  const documents = items.map((item) => {
    const keywords = item.keywords.map((value) => searchKey(String(value)));
    const pinyin = item.pinyin.map(searchKey);
    let locations;
    if (item.locations?.length) {
      const fields = [...keywords, ...pinyin];
      const scoped = new Set(item.locations.flat());
      const rows = item.locations.map(row => row.map(i => fields[i]));
      // 灯塔保卫战既是图鉴分类也是掉落地图，不能强制把查询限定在该分类。
      for (const row of rows) categories.delete(row[0]);
      locations = { rows, shared: fields.filter((_, i) => !scoped.has(i)) };
    }
    return {
      item: { ...item, hint: distinguish(item, names.get(nameKey(item)) ?? []) },
      title: searchKey(item.title),
      keywords,
      pinyin,
      aliases: categoryAliases[item.category] ?? [],
      locations,
    };
  });
  return { documents, categories };
}

// 同名同类条目优先展示能区分它们的副标题或中文关键词，最后才使用编号或路径。
function distinguish(item: SearchItem, group: SearchItem[]) {
  if (group.length < 2) return;
  if (
    item.subtitle &&
    !group.some((other) => other !== item && other.subtitle === item.subtitle)
  ) {
    return item.subtitle;
  }

  const unique = item.keywords.map(String).filter((word) =>
    word && word !== item.title && !group.some((other) =>
      other !== item && other.keywords.includes(word)));
  const label = unique.find(
    (word) =>
      /[\u4e00-\u9fff]/.test(word) &&
      !TEMPLATE_PATTERN.test(word) &&
      !/-\d{4,}$/.test(word) &&
      word.length <= 60,
  );
  if (label) return cleanDisplaySnippet(label, 60);

  const longChinese = unique.find(
    (word) =>
      /[\u4e00-\u9fff]/.test(word) &&
      !TEMPLATE_PATTERN.test(word) &&
      !/-\d{4,}$/.test(word),
  );
  if (longChinese) return cleanDisplaySnippet(longChinese, 48);

  if (item.subtitle) return item.subtitle;
  return undefined;
}

export function searchHint(item: SearchItem, terms: string[]) {
  if (item.hint) return item.hint;
  const title = item.title.toLowerCase();
  const missing = terms.filter((term) => !title.includes(term));
  if (!missing.length) return "";
  const direct = item.keywords
    .filter((value) => {
      const text = String(value);
      return !TEMPLATE_PATTERN.test(text) && missing.some((term) => text.toLowerCase().includes(term));
    })
    .slice(0, 2)
    .map((value) => cleanDisplaySnippet(String(value), 48))
    .join(" · ");
  if (direct) return direct;
  if (item.subtitle) return item.subtitle;
  return "";
}

export function searchContextLine(item: SearchItem, terms: string[]): string {
  if (item.hint) {
    if (!item.subtitle) return item.hint;
    if (item.hint === item.subtitle || item.hint.startsWith(`${item.subtitle} `)) {
      return item.hint;
    }
    return `${item.subtitle} ${item.hint}`;
  }
  if (item.subtitle) return item.subtitle;
  const hint = searchHint(item, terms);
  if (!hint || hint.length > 24) return "";
  return hint;
}

export type SearchIndex = ReturnType<typeof prepareSearchIndex>;
type SearchDocument = SearchIndex["documents"][number];

function matchRank(value: string, term: string) {
  if (value === term) return 0;
  if (value.startsWith(term)) return 1;
  return value.includes(term) ? 2 : Infinity;
}

function fieldRank(values: string[], term: string) {
  let best = Infinity;
  for (const value of values) {
    best = Math.min(best, matchRank(value, term));
    if (best === 0) break;
  }
  return best;
}

function matchesCategory(doc: SearchDocument, term: string) {
  return doc.item.category === term || doc.aliases.includes(term);
}

function matchesLocation(doc: SearchDocument, terms: string[]) {
  const { locations } = doc;
  if (!locations || terms.length < 2) return true;
  // 名称、物品属性和分类可与任意记录组合。其余词必须在同一行命中。
  const required = terms.filter(term => !doc.title.includes(term) && !matchesCategory(doc, term)
    && fieldRank(locations.shared, term) === Infinity);
  return required.length < 2 ||
    locations.rows.some(row => required.every(term => fieldRank(row, term) !== Infinity));
}

function termRank(doc: SearchDocument, term: string) {
  const title = matchRank(doc.title, term);
  if (title !== Infinity) return title;
  if (matchesCategory(doc, term)) return 3;
  const keyword = fieldRank(doc.keywords, term);
  if (/^[a-z0-9]+$/.test(term)) {
    // 首字母完整命中应优先于内部标识中的片段。
    if (doc.pinyin.includes(term)) return 3;
    if (keyword === Infinity && doc.pinyin.some((value) => value.includes(term))) return 6;
  }
  return 3 + keyword;
}

const CATEGORY_PRIORITY: Record<string, number> = {
  武器: -2,
  特性: -1,
  赛季天赋: -1,
  首领: -1,
  敌人图鉴: -1,
  超限卡片: 1,
  超限图鉴: 1,
  灯塔保卫战: 1,
  原点强化: 1,
  原点图鉴: 1,
  生存战图鉴: 1,
  猎场竞速: 1,
  时空追猎: 1,
  状态效果: 2,
};

export function searchIndex(index: SearchIndex, query: string) {
  const phrase = searchKey(normalizeQuery(query));
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(" "))];
  // “武器 掉落”和“掉落 武器”都要命中类型为武器的掉落物，不依赖词序。
  const categoryTerms = terms.length > 1 ? terms.filter(term => index.categories.has(term)) : [];
  // 单搜 tf、lc 等仍按原本的拼音排序，避免所有武器抢在导航和精确命中之前。
  const tower = phrase === "塔防武器" || (terms.length > 1 && terms.some(term => towerTerms.has(term)));
  const hunter = phrase === "猎场武器" || (terms.length > 1 && terms.some(term => hunterTerms.has(term)));
  const matches: { item: SearchItem; rank: number }[] = [];
  for (const doc of index.documents) {
    if (categoryTerms.length && !categoryTerms.some(term => matchesCategory(doc, term))) continue;
    const weaponMode = (tower || hunter) && doc.item.category === "武器";
    if (weaponMode && tower && (!doc.item.towerPath || hunter)) continue;
    if (weaponMode && hunter && doc.item.path === doc.item.towerPath) continue;
    let rank = 0;
    for (const term of terms) {
      rank += weaponMode && (towerTerms.has(term) || hunterTerms.has(term)) ? 3 : termRank(doc, term);
      if (rank === Infinity) break;
    }
    if (rank === Infinity || !matchesLocation(doc, terms)) continue;
    if (doc.title === phrase || doc.item.exactAliases?.includes(phrase)) rank = -1;
    const item = tower && doc.item.towerPath && doc.item.towerPath !== doc.item.path
      ? { ...doc.item, path: doc.item.towerPath, subtitle: ["塔防", doc.item.subtitle].filter(Boolean).join(" ") }
      : doc.item;
    matches.push({ item, rank });
  }

  // 同分优先级：武器 > 插件/赛季天赋/首领 > 其他常规条目 > 玩法图鉴 > 状态效果。
  const priority = (item: SearchItem) => CATEGORY_PRIORITY[item.category] ?? 0;
  return matches.sort((a, b) =>
    a.rank - b.rank ||
    priority(a.item) - priority(b.item) ||
    collator.compare(a.item.title, b.item.title),
  ).map(({ item }) => item);
}
