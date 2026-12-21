"use client";

import Image from "next/image";
import {
  ArrowLeft,
  Check,
  Clipboard,
  ExternalLink,
  FilePlus2,
  Save,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatBuildGuideMdx } from "@/lib/build-guide-editor-format";
import type {
  BuildGuideEditorCatalog,
  BuildGuideEditorDocument,
} from "@/lib/build-guide-editor";
import type { BuildGuidePerkSlot, BuildGuideSource } from "@/lib/build-guides";
import { DESKTOP_BEFORE_AUTO_RELOAD_EVENT } from "@/lib/desktop";
import { getAssetPath } from "@/lib/path";
import {
  BUTTON_FOCUS, INPUT_CLASS, TEXTAREA_CLASS, ImageSelect, LoadoutEditor, WeaponIcon, changeWeapon,
} from "./LoadoutEditor";

type WeaponRole = keyof BuildGuideSource["weapons"];
type RangedWeaponRole = keyof BuildGuideSource["perks"];
type EditorTab = "content" | "mdx";

function plainDescription(value: string): string {
  return value.replace(/<[^>]*>/g, "").replaceAll("\n", " ");
}

function makeDefaultPerkSet(): BuildGuideSource["perks"]["primary"] {
  return {
    "1": "",
    "2": "",
    "3": "",
    "4": "",
  };
}

function makeBlankDocument(catalog: BuildGuideEditorCatalog): BuildGuideEditorDocument {
  const primary = catalog.weapons.find((weapon) => weapon.useType === "主武器");
  const secondary = catalog.weapons.find((weapon) => weapon.useType === "副武器");
  const melee = catalog.weapons.find((weapon) => weapon.useType === "近战武器");
  if (!primary || !secondary || !melee) {
    throw new Error("攻略编辑器缺少可用武器");
  }
  return {
    file: "",
    slug: "s3-build",
    source: {
      title: "S3 搭配攻略",
      summary: "",
      source: "幻想延续",
      season: "s3",
      draft: true,
      tags: [],
      weapons: {
        primary: primary.slug,
        secondary: secondary.slug,
        melee: melee.slug,
      },
      perks: {
        primary: makeDefaultPerkSet(),
        secondary: makeDefaultPerkSet(),
      },
      talent: {
        tree: catalog.talentTrees[0]?.id ?? "zero",
        passive: catalog.passives[0]?.id ?? "",
        route: "11111",
      },
    },
    content: "## 手法教学\n\n",
  };
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-foreground-muted">
        {label}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-xs text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}


function validateEditorState(slug: string, source: BuildGuideSource) {
  const errors: Record<string, string> = {};
  if (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)) {
    errors.slug = "使用文字、数字和单个连字符，不要包含空格或路径符号";
  }
  if (!source.title.trim()) errors.title = "标题不能为空";
  if (!source.summary.trim()) errors.summary = "摘要不能为空";
  if (!source.source.trim()) errors.source = "来源不能为空";
  if (!/^[1-4]{5}$/.test(source.talent.route)) {
    errors.route = "路线必须包含五个 1–4 数字";
  }
  return errors;
}

export function BuildGuideEditor({
  catalog,
  initialDocument,
}: {
  catalog: BuildGuideEditorCatalog;
  initialDocument: BuildGuideEditorDocument;
}) {
  const [slug, setSlug] = useState(initialDocument.slug);
  const [source, setSource] = useState<BuildGuideSource>(initialDocument.source);
  const [content, setContent] = useState(initialDocument.content);
  const [tagsText, setTagsText] = useState(initialDocument.source.tags.join(", "));
  const [currentFile, setCurrentFile] = useState(initialDocument.file);
  const [availableFiles, setAvailableFiles] = useState(catalog.files);
  const [tab, setTab] = useState<EditorTab>("content");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<
    | { kind: "idle" }
    | { kind: "saving" }
    | { kind: "success"; message: string }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  const snapshot = JSON.stringify({ slug, source, content });
  const [savedSnapshot, setSavedSnapshot] = useState(() => snapshot);
  const dirty = snapshot !== savedSnapshot;
  const generatedMdx = useMemo(
    () => formatBuildGuideMdx(source, content),
    [source, content],
  );

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    // 桌面端发现新部署时不自动重载有未保存编辑的页面
    const preventAutoReload = (event: Event) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener(DESKTOP_BEFORE_AUTO_RELOAD_EVENT, preventAutoReload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener(DESKTOP_BEFORE_AUTO_RELOAD_EVENT, preventAutoReload);
    };
  }, [dirty]);

  const updateSource = <K extends keyof BuildGuideSource>(
    key: K,
    value: BuildGuideSource[K],
  ) => {
    setSource((current) => ({ ...current, [key]: value }));
    setStatus({ kind: "idle" });
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const handleWeaponChange = (role: WeaponRole, weaponSlug: string) => {
    setSource((current) => changeWeapon(current, catalog, role, weaponSlug));
    setStatus({ kind: "idle" });
  };

  const handlePerkChange = (
    role: RangedWeaponRole,
    slot: BuildGuidePerkSlot,
    perkSlug: string,
  ) => {
    const key = String(slot) as "1" | "2" | "3" | "4";
    setSource((current) => ({
      ...current,
      perks: {
        ...current.perks,
        [role]: { ...current.perks[role], [key]: perkSlug },
      },
    }));
    setStatus({ kind: "idle" });
  };

  const handleNew = () => {
    if (dirty && !window.confirm("当前修改尚未保存，确定新建攻略吗？")) return;
    const blank = makeBlankDocument(catalog);
    setSlug(blank.slug);
    setSource(blank.source);
    setContent(blank.content);
    setTagsText("");
    setCurrentFile("");
    setSavedSnapshot(
      JSON.stringify({
        slug: blank.slug,
        source: blank.source,
        content: blank.content,
      }),
    );
    setErrors({});
    setStatus({ kind: "idle" });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedMdx);
      setStatus({ kind: "success", message: "MDX 已复制" });
    } catch {
      setStatus({ kind: "error", message: "复制失败，请在 MDX 视图中手动复制" });
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateEditorState(slug, source);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus({ kind: "error", message: "请修正标记的字段后再保存" });
      return;
    }

    setStatus({ kind: "saving" });
    try {
      const response = await fetch(getAssetPath("/api/editor/builds"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          originalFile: currentFile || undefined,
          source,
          content,
        }),
      });
      const result = (await response.json()) as {
        file?: string;
        slug?: string;
        error?: string;
      };
      if (!response.ok || !result.file) {
        throw new Error(result.error ?? "保存失败");
      }
      setCurrentFile(result.file);
      setAvailableFiles((current) =>
        [
          ...current.filter(
            (file) => file !== currentFile && file !== result.file,
          ),
          result.file as string,
        ].sort((left, right) => left.localeCompare(right, "zh-CN")),
      );
      setSavedSnapshot(snapshot);
      setStatus({ kind: "success", message: `已保存 ${result.file}` });
      const nextUrl = getAssetPath(
        `/editor/builds?file=${encodeURIComponent(result.file)}`,
      );
      window.history.replaceState({}, "", nextUrl);
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "保存失败",
      });
    }
  };

  const meleeWeapons = catalog.weapons.filter(
    (weapon) => weapon.useType === "近战武器",
  );
  const meleeWeapon =
    meleeWeapons.find((weapon) => weapon.slug === source.weapons.melee) ??
    meleeWeapons[0];
  const selectedTree = catalog.talentTrees.find(
    (tree) => tree.id === source.talent.tree,
  );
  const selectedPassive = catalog.passives.find(
    (passive) => passive.id === source.talent.passive,
  );

  return (
    <div className="min-h-[calc(100dvh-var(--site-header-height))] bg-background text-foreground">
      <form onSubmit={handleSave}>
        <header className="sticky top-(--site-header-height) z-30 border-b border-line-subtle bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 xl:px-8">
            <a
              href={getAssetPath("/editor")}
              aria-label="返回内容编辑器"
              title="返回内容编辑器"
              className={`flex h-11 w-11 shrink-0 items-center justify-center text-foreground-muted hover:text-foreground-strong ${BUTTON_FOCUS}`}
            >
              <ArrowLeft className="h-5 w-5" />
            </a>
            <div className="mr-auto min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-foreground-strong sm:text-lg">
                  攻略编辑器
                </h1>
                {dirty && (
                  <span className="text-xs text-[#d1ac69]">未保存</span>
                )}
              </div>
              <p className="truncate text-xs text-foreground-subtle">
                {currentFile || "新攻略"}
              </p>
            </div>
            <label className="order-3 min-w-0 flex-1 sm:order-none sm:max-w-64">
              <span className="sr-only">切换攻略文件</span>
              <select
                value={currentFile}
                onChange={(event) => {
                  if (dirty && !window.confirm("当前修改尚未保存，确定切换文件吗？")) {
                    event.currentTarget.value = currentFile;
                    return;
                  }
                  window.location.href = getAssetPath(
                    `/editor/builds?file=${encodeURIComponent(event.target.value)}`,
                  );
                }}
                className={INPUT_CLASS}
              >
                {!currentFile && <option value="">新攻略</option>}
                {availableFiles.map((file) => (
                  <option key={file} value={file}>
                    {file.replace(/^builds\//, "").replace(/\.mdx$/, "")}
                  </option>
                ))}
              </select>
            </label>
            <div className="order-2 ml-auto flex items-center gap-1 sm:order-none sm:ml-0">
              <button
                type="button"
                onClick={handleNew}
                title="新建攻略"
                className={`flex h-11 items-center gap-2 px-3 text-sm text-foreground-muted hover:text-foreground-strong ${BUTTON_FOCUS}`}
              >
                <FilePlus2 className="h-4 w-4" />
                <span className="hidden sm:inline">新建</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                title="复制 MDX"
                className={`flex h-11 w-11 items-center justify-center text-foreground-muted hover:text-foreground-strong ${BUTTON_FOCUS}`}
              >
                <Clipboard className="h-4 w-4" />
              </button>
              <a
                href={getAssetPath(`/builds/${encodeURIComponent(slug)}`)}
                target="_blank"
                rel="noreferrer"
                title="打开攻略"
                aria-label="打开攻略"
                className={`flex h-11 w-11 items-center justify-center text-foreground-muted hover:text-foreground-strong ${BUTTON_FOCUS}`}
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                type="submit"
                disabled={status.kind === "saving"}
                className={`flex h-11 items-center gap-2 rounded-control border border-[#d1ac69]/55 bg-[#d1ac69]/15 px-4 text-sm font-semibold text-[#e2c38b] hover:bg-[#d1ac69]/20 disabled:cursor-wait disabled:opacity-60 ${BUTTON_FOCUS}`}
              >
                {status.kind === "success" ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {status.kind === "saving" ? "保存中" : "保存"}
              </button>
            </div>
          </div>
          {status.kind !== "idle" && status.kind !== "saving" && (
            <div
              role={status.kind === "error" ? "alert" : "status"}
              className={`mx-auto max-w-[1600px] px-4 pb-2 text-xs sm:px-6 xl:px-8 ${
                status.kind === "error" ? "text-red-400" : "text-emerald-400"
              }`}
            >
              {status.message}
            </div>
          )}
        </header>

        <div className="mx-auto grid max-w-[1600px] gap-0 px-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_28rem] xl:px-8">
          <main className="min-w-0 xl:pr-8">
            <section className="border-b border-line-subtle py-6">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-foreground-secondary">基础信息</h2>
                <label className="flex h-11 cursor-pointer items-center gap-2 text-sm text-foreground-muted">
                  <input
                    type="checkbox"
                    checked={source.draft}
                    onChange={(event) => updateSource("draft", event.target.checked)}
                    className="h-4 w-4 accent-[#d1ac69]"
                  />
                  草稿
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="guide-slug" label="文件名" error={errors.slug}>
                  <div className="flex items-center rounded-control border border-line bg-surface-inset focus-within:border-[#d1ac69]">
                    <span className="pl-3 text-xs text-foreground-faint">builds/</span>
                    <input
                      id="guide-slug"
                      value={slug}
                      onChange={(event) => {
                        setSlug(event.target.value);
                        setErrors((current) => ({ ...current, slug: "" }));
                        setStatus({ kind: "idle" });
                      }}
                      className="h-11 min-w-0 flex-1 bg-transparent px-1 text-sm text-foreground outline-none"
                    />
                    <span className="pr-3 text-xs text-foreground-faint">.mdx</span>
                  </div>
                </Field>
                <Field id="guide-source" label="搭配来源" error={errors.source}>
                  <input
                    id="guide-source"
                    value={source.source}
                    onChange={(event) => updateSource("source", event.target.value)}
                    className={INPUT_CLASS}
                  />
                </Field>
                <Field id="guide-title" label="标题" error={errors.title}>
                  <input
                    id="guide-title"
                    value={source.title}
                    onChange={(event) => updateSource("title", event.target.value)}
                    className={INPUT_CLASS}
                  />
                </Field>
                <Field id="guide-tags" label="标签">
                  <input
                    id="guide-tags"
                    value={tagsText}
                    onChange={(event) => {
                      const value = event.target.value;
                      setTagsText(value);
                      updateSource(
                        "tags",
                        value
                          .split(/[,，]/)
                          .map((tag) => tag.trim())
                          .filter(Boolean),
                      );
                    }}
                    className={INPUT_CLASS}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field id="guide-summary" label="缩略摘要" error={errors.summary}>
                    <input
                      id="guide-summary"
                      value={source.summary}
                      onChange={(event) => updateSource("summary", event.target.value)}
                      className={INPUT_CLASS}
                    />
                  </Field>
                </div>
              </div>
            </section>

            <section className="border-b border-line-subtle py-6">
              <h2 className="mb-4 text-sm font-semibold text-foreground-secondary">
                武器与插件
              </h2>
              <div className="divide-y divide-line-subtle lg:grid lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <LoadoutEditor
                  catalog={catalog}
                  role="primary"
                  source={source}
                  onWeaponChange={handleWeaponChange}
                  onPerkChange={handlePerkChange}
                />
                <LoadoutEditor
                  catalog={catalog}
                  role="secondary"
                  source={source}
                  onWeaponChange={handleWeaponChange}
                  onPerkChange={handlePerkChange}
                />
              </div>
              {meleeWeapon && (
                <div className="mt-4 flex items-center gap-3 border-t border-line-subtle pt-4">
                  <WeaponIcon weapon={meleeWeapon} />
                  <div className="min-w-0 flex-1">
                    <Field id="weapon-melee" label="近战武器">
                      <ImageSelect
                        id="weapon-melee"
                        label="近战武器"
                        value={meleeWeapon.slug}
                        onChange={(value) => handleWeaponChange("melee", value)}
                        options={meleeWeapons.map((weapon) => ({
                          value: weapon.slug,
                          label: weapon.title,
                          image: weapon.icon,
                        }))}
                      />
                    </Field>
                  </div>
                </div>
              )}
            </section>

            <section className="py-6">
              <h2 className="mb-4 text-sm font-semibold text-foreground-secondary">S3 天赋</h2>
              <div className="grid gap-2 sm:grid-cols-3">
                {catalog.talentTrees.map((tree) => {
                  const selected = source.talent.tree === tree.id;
                  return (
                    <button
                      key={tree.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        updateSource("talent", { ...source.talent, tree: tree.id })
                      }
                      className={`flex min-h-16 items-center gap-3 rounded-control border px-3 py-2 text-left transition-colors ${BUTTON_FOCUS} ${
                        selected
                          ? "border-[#d1ac69]/65 bg-[#d1ac69]/10 text-foreground-strong"
                          : "border-line-subtle bg-surface-2/60 text-foreground-muted hover:border-line hover:text-foreground-secondary"
                      }`}
                    >
                      <Image
                        src={getAssetPath(tree.icon)}
                        alt=""
                        width={44}
                        height={44}
                        className="h-11 w-11 object-contain"
                      />
                      <span className="text-sm font-medium">{tree.name}</span>
                    </button>
                  );
                })}
              </div>
              {selectedTree && (
                <p className="mt-2 text-xs leading-5 text-foreground-subtle">
                  {plainDescription(selectedTree.description)}
                </p>
              )}

              <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_13rem]">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedPassive && (
                    <Image
                      src={getAssetPath(selectedPassive.icon)}
                      alt=""
                      width={52}
                      height={52}
                      className="h-13 w-13 shrink-0 object-contain"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <Field id="talent-passive" label="被动天赋卡">
                      <ImageSelect
                        id="talent-passive"
                        label="被动天赋卡"
                        value={source.talent.passive}
                        onChange={(value) =>
                          updateSource("talent", {
                            ...source.talent,
                            passive: value,
                          })
                        }
                        options={catalog.passives.map((passive) => ({
                          value: passive.id,
                          label: passive.name,
                          image: passive.icon,
                        }))}
                      />
                    </Field>
                  </div>
                </div>
                <Field id="talent-route" label="路线码" error={errors.route}>
                  <input
                    id="talent-route"
                    inputMode="numeric"
                    maxLength={5}
                    value={source.talent.route}
                    onChange={(event) =>
                      updateSource("talent", {
                        ...source.talent,
                        route: event.target.value.replace(/[^1-4]/g, ""),
                      })
                    }
                    className={`${INPUT_CLASS} font-mono font-semibold tabular-nums text-[#e2c38b]`}
                  />
                </Field>
              </div>
              {selectedPassive && (
                <p className="mt-2 text-xs leading-5 text-foreground-subtle">
                  {plainDescription(selectedPassive.description)}
                </p>
              )}

              <div className="mt-5 grid gap-2 sm:grid-cols-5">
                {catalog.routeStages.map((stage, index) => {
                  const selected = stage.options.find(
                    (option) => option.value === source.talent.route[index],
                  );
                  return (
                    <div key={stage.phase} className="min-w-0 border-t border-line-subtle pt-3">
                      <div className="mb-2 flex items-center gap-2">
                        {selected && (
                          <Image
                            src={getAssetPath(selected.icon)}
                            alt=""
                            width={36}
                            height={36}
                            className="h-9 w-9 shrink-0 object-contain"
                          />
                        )}
                        <span className="text-xs text-foreground-subtle">第 {index + 1} 阶段</span>
                      </div>
                      <ImageSelect
                        label={`第 ${index + 1} 阶段路线`}
                        value={source.talent.route[index] ?? "1"}
                        onChange={(value) => {
                          const route = source.talent.route.padEnd(5, "1").split("");
                          route[index] = value;
                          updateSource("talent", {
                            ...source.talent,
                            route: route.join(""),
                          });
                        }}
                        options={stage.options.map((option) => ({
                          value: option.value,
                          label: `${option.value} · ${option.name}`,
                          image: option.icon,
                        }))}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </main>

          <aside className="min-w-0 border-t border-line-subtle py-6 xl:border-l xl:border-t-0 xl:pl-8">
            <div className="xl:sticky xl:top-32">
              <div className="mb-4 flex h-11 border-b border-line-subtle" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "content"}
                  onClick={() => setTab("content")}
                  className={`flex-1 text-sm font-medium ${BUTTON_FOCUS} ${
                    tab === "content"
                      ? "border-b border-[#d1ac69] text-[#e2c38b]"
                      : "text-foreground-subtle hover:text-foreground-secondary"
                  }`}
                >
                  正文
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "mdx"}
                  onClick={() => setTab("mdx")}
                  className={`flex-1 text-sm font-medium ${BUTTON_FOCUS} ${
                    tab === "mdx"
                      ? "border-b border-[#d1ac69] text-[#e2c38b]"
                      : "text-foreground-subtle hover:text-foreground-secondary"
                  }`}
                >
                  MDX
                </button>
              </div>
              {tab === "content" ? (
                <textarea
                  aria-label="攻略正文"
                  value={content}
                  onChange={(event) => {
                    setContent(event.target.value);
                    setStatus({ kind: "idle" });
                  }}
                  spellCheck={false}
                  className={`${TEXTAREA_CLASS} min-h-[34rem] font-mono`}
                />
              ) : (
                <pre className="max-h-[calc(100dvh-10rem)] min-h-[34rem] overflow-y-auto whitespace-pre-wrap break-words rounded-card border border-line-subtle bg-surface-inset p-4 font-mono text-xs leading-5 text-foreground-muted">
                  {generatedMdx}
                </pre>
              )}
            </div>
          </aside>
        </div>
      </form>
    </div>
  );
}
