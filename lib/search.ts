export interface SearchItem {
  title: string;
  path: string;
  category: string;
  keywords: string[];
  pinyin: string[];
  hint?: string;
}

const categoryAliases: Record<string, string> = {
  特性: "插件",
  状态效果: "buff",
  首领: "boss",
};

const collator = new Intl.Collator("zh-CN", { numeric: true });

export function normalizeQuery(query: string) {
  return query.trim().replace(/\s+/g, " ");
}

export function prepareSearchIndex(items: SearchItem[]) {
  const names = new Map<string, SearchItem[]>();
  const categories = new Set<string>();
  const nameKey = (item: SearchItem) => item.category + "/" + item.title;
  for (const item of items) {
    categories.add(item.category);
    const alias = categoryAliases[item.category];
    if (alias) categories.add(alias);
    const key = nameKey(item);
    const group = names.get(key);
    if (group) group.push(item);
    else names.set(key, [item]);
  }

  const documents = items.map((item) => ({
    item: { ...item, hint: distinguish(item, names.get(nameKey(item)) ?? []) },
    title: item.title.toLowerCase(),
    keywords: item.keywords.map((value) => String(value).toLowerCase()),
    pinyin: item.pinyin.map((value) => value.toLowerCase()),
    alias: categoryAliases[item.category],
  }));
  return { documents, categories };
}

// 同名同类条目优先展示能区分它们的关键词，最后才使用编号或路径。
function distinguish(item: SearchItem, group: SearchItem[]) {
  if (group.length < 2) return;
  const unique = item.keywords.map(String).filter((word) =>
    word && word !== item.title && !group.some((other) =>
      other !== item && other.keywords.includes(word)));
  const label = unique.find((word) => /[\u4e00-\u9fff]/.test(word) && !/[{}<>]/.test(word) && word.length <= 60);
  if (label) return label;
  const id = unique.find((word) => /^\d+$/.test(word));
  return id ? `ID ${id}` : item.path;
}

export function searchHint(item: SearchItem, terms: string[]) {
  if (item.hint) return item.hint;
  const title = item.title.toLowerCase();
  const missing = terms.filter((term) => !title.includes(term));
  if (!missing.length) return "";
  return item.keywords.filter((value) =>
    !/[{}<>]/.test(value) && missing.some((term) => String(value).toLowerCase().includes(term)),
  ).slice(0, 2).join(" · ");
}

type SearchIndex = ReturnType<typeof prepareSearchIndex>;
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

function termRank(doc: SearchDocument, term: string) {
  const title = matchRank(doc.title, term);
  if (title !== Infinity) return title;
  if (doc.item.category === term || doc.alias === term) return 3;
  const keyword = fieldRank(doc.keywords, term);
  if (/^[a-z0-9]+$/.test(term)) {
    // 首字母完整命中应优先于内部标识中的片段。
    if (doc.pinyin.includes(term)) return 3;
    if (keyword === Infinity && doc.pinyin.some((value) => value.includes(term))) return 6;
  }
  return 3 + keyword;
}

export function searchIndex(index: SearchIndex, query: string) {
  const phrase = normalizeQuery(query).toLowerCase();
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(" "))];
  const categoryTerm = terms.length > 1
    ? terms.find((term) => index.categories.has(term))
    : undefined;
  const matches: { item: SearchItem; rank: number }[] = [];
  for (const doc of index.documents) {
    if (categoryTerm && doc.item.category !== categoryTerm && doc.alias !== categoryTerm) continue;
    let rank = 0;
    for (const term of terms) {
      rank += termRank(doc, term);
      if (rank === Infinity) break;
    }
    if (rank === Infinity) continue;
    if (doc.title === phrase) rank = -1;
    matches.push({ item: doc.item, rank });
  }

  // 同分时优先展示武器本体，关联的状态效果排在实体之后。
  const priority = (item: SearchItem) =>
    item.category === "武器" ? -1 : item.category === "状态效果" ? 1 : 0;
  return matches.sort((a, b) =>
    a.rank - b.rank ||
    priority(a.item) - priority(b.item) ||
    collator.compare(a.item.title, b.item.title),
  ).map(({ item }) => item);
}
