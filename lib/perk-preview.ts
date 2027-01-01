import rawPreview from "@/data/perk-preview/preview.json";
import { getActivePreview, getPreviewSeasonKey, type PreviewRelease } from "@/lib/content-preview";
import { parsePerkPreviewCatalog, getChangedPerkPreviewEntries } from "@/lib/perk-preview-catalog";

export function parseRegisteredPerkPreview(value: unknown, active: PreviewRelease | undefined) {
  if (value === null) return null;
  const catalog = parsePerkPreviewCatalog(value);
  if (!active || catalog.season.id !== active.version || catalog.season.key !== getPreviewSeasonKey(active)) {
    throw new Error("Perk preview must match the registered preview version and season");
  }
  return catalog;
}

let preview: ReturnType<typeof parseRegisteredPerkPreview> | undefined;
export function getPerkPreviewCatalog() {
  if (preview === undefined) {
    const registered = parseRegisteredPerkPreview(rawPreview, getActivePreview());
    preview = registered ? { ...registered, entries: getChangedPerkPreviewEntries(registered) } : null;
  }
  return preview;
}

export function getPerkPreviewEntry(slug: string) {
  return getPerkPreviewCatalog()?.entries.find(entry => entry.perk.slug === slug);
}
