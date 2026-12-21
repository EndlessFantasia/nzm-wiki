"use client";

import Image from "next/image";
import { ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  BuildGuideEditorCatalog,
  BuildGuideEditorPerkOption,
  BuildGuideEditorWeaponOption,
} from "@/lib/build-guide-editor";
import type { BuildGuideSource, BuildGuidePerkSlot } from "@/lib/build-guides";
import { getAssetPath } from "@/lib/path";
import { matchPinyin } from "@/lib/pinyin";

type Loadout = Pick<BuildGuideSource, "weapons" | "perks">;
type LoadoutCatalog = Pick<BuildGuideEditorCatalog, "weapons" | "perks">;
type WeaponRole = keyof Loadout["weapons"];
type RangedWeaponRole = keyof Loadout["perks"];
const BUILD_GUIDE_PERK_SLOTS = [1, 2, 3, 4] as const;

export const INPUT_CLASS =
  "h-11 w-full rounded-control border border-line bg-surface-inset px-3 text-sm text-foreground outline-none transition-colors placeholder:text-foreground-faint hover:border-line-strong focus-visible:border-[#d1ac69]";
export const TEXTAREA_CLASS =
  "w-full resize-y rounded-control border border-line bg-surface-inset px-3 py-3 text-sm leading-6 text-foreground outline-none transition-colors placeholder:text-foreground-faint hover:border-line-strong focus-visible:border-[#d1ac69]";
export const BUTTON_FOCUS =
  "focus-visible:outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4";

function isPerkApplicable(
  perk: BuildGuideEditorPerkOption,
  weapon: BuildGuideEditorWeaponOption,
): boolean {
  if (perk.weaponNames.length > 0) {
    return perk.weaponNames.includes(weapon.title);
  }
  if (perk.weaponType.length > 0) {
    return (
      weapon.weaponTypeId !== undefined &&
      perk.weaponType.includes(weapon.weaponTypeId)
    );
  }
  return true;
}

function getCompatiblePerks(
  catalog: LoadoutCatalog,
  weapon: BuildGuideEditorWeaponOption,
  slot: BuildGuidePerkSlot,
): BuildGuideEditorPerkOption[] {
  return catalog.perks.filter(
    (perk) => perk.slot === slot && isPerkApplicable(perk, weapon),
  );
}

export function changeWeapon<T extends Loadout>(current: T, catalog: LoadoutCatalog, role: WeaponRole, weaponSlug: string): T {
  const weapon = catalog.weapons.find((option) => option.slug === weaponSlug);
  if (!weapon) return current;
  const weapons = { ...current.weapons, [role]: weaponSlug };
  if (role === "melee") return { ...current, weapons };
  const nextPerks = { ...current.perks[role] };
  for (const slot of BUILD_GUIDE_PERK_SLOTS) {
    const key = String(slot) as "1" | "2" | "3" | "4";
    const compatible = getCompatiblePerks(catalog, weapon, slot);
    if (
      nextPerks[key] &&
      !compatible.some((perk) => perk.slug === nextPerks[key])
    ) {
      nextPerks[key] = "";
    }
  }
  return {
    ...current,
    weapons,
    perks: { ...current.perks, [role]: nextPerks },
  };
}

interface ImageSelectOption {
  value: string;
  label: string;
  image?: string;
}

export function ImageSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id?: string;
  label: string;
  value: string;
  options: ImageSelectOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);
  const filtered = query.trim()
    ? options.filter((option) => matchPinyin(option.label, query.trim()))
    : options;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}：${selected?.label ?? "未选择"}`}
        onClick={() => {
          setQuery("");
          setOpen((current) => !current);
        }}
        className={`${INPUT_CLASS} flex items-center justify-between gap-3 text-left ${BUTTON_FOCUS}`}
      >
        <span className="min-w-0 truncate">{selected?.label ?? "请选择"}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-foreground-subtle transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-card border border-line bg-surface-inset shadow-2xl shadow-black/50">
          {options.length > 8 && (
            <label className="sticky top-0 z-10 flex h-11 items-center gap-2 border-b border-line-subtle bg-surface-inset px-3">
              <Search className="h-4 w-4 shrink-0 text-foreground-faint" />
              <span className="sr-only">搜索{label}</span>
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`搜索${label}`}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground-faint"
              />
            </label>
          )}
          <div role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1">
            {filtered.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-1.5 text-left text-sm ${BUTTON_FOCUS} ${
                  option.value === value
                    ? "bg-[#d1ac69]/15 text-[#e2c38b]"
                    : "text-foreground-secondary hover:bg-surface-2 hover:text-foreground-strong"
                }`}
              >
                <span className="flex h-10 w-14 shrink-0 items-center justify-center">
                  {option.image ? (
                    <Image
                      src={getAssetPath(option.image)}
                      alt=""
                      width={56}
                      height={40}
                      className="h-10 w-14 object-contain"
                    />
                  ) : (
                    <span className="h-8 w-8 rounded-badge bg-surface-2" />
                  )}
                </span>
                <span className="min-w-0 flex-1 break-words">{option.label}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-4 text-center text-sm text-foreground-faint">
                没有匹配项
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function WeaponIcon({ weapon }: { weapon: BuildGuideEditorWeaponOption }) {
  return (
    <Image
      src={getAssetPath(weapon.icon)}
      alt=""
      width={96}
      height={56}
      className="h-12 w-20 shrink-0 object-contain"
    />
  );
}

function PerkSelect({
  catalog,
  weapon,
  slot,
  value,
  onChange,
}: {
  catalog: LoadoutCatalog;
  weapon: BuildGuideEditorWeaponOption;
  slot: BuildGuidePerkSlot;
  value: string;
  onChange: (value: string) => void;
}) {
  const options = getCompatiblePerks(catalog, weapon, slot);
  const selected = options.find((perk) => perk.slug === value);
  return (
    <div className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-2">
      <div className="flex h-9 w-9 items-center justify-center">
        {selected?.icon ? (
          <Image
            src={getAssetPath(selected.icon)}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 object-contain"
          />
        ) : (
          <span className="text-xs tabular-nums text-foreground-faint">{slot}</span>
        )}
      </div>
      <ImageSelect
        label={`${slot} 号槽插件`}
        value={value}
        options={[
          { value: "", label: `${slot} · 无插件` },
          ...options.map((perk) => ({
            value: perk.slug,
            label: `${slot} · ${perk.name}`,
            image: perk.icon,
          })),
        ]}
        onChange={onChange}
      />
    </div>
  );
}

export function LoadoutEditor({
  catalog,
  role,
  source,
  onWeaponChange,
  onPerkChange,
}: {
  catalog: LoadoutCatalog;
  role: RangedWeaponRole;
  source: Loadout;
  onWeaponChange: (role: WeaponRole, slug: string) => void;
  onPerkChange: (
    role: RangedWeaponRole,
    slot: BuildGuidePerkSlot,
    slug: string,
  ) => void;
}) {
  const useType = role === "primary" ? "主武器" : "副武器";
  const weapons = catalog.weapons.filter((weapon) => weapon.useType === useType);
  const weapon =
    weapons.find((option) => option.slug === source.weapons[role]) ?? weapons[0];
  if (!weapon) return null;

  return (
    <div className="min-w-0 py-4 first:pt-0 lg:py-0 lg:px-5 lg:first:pl-0 lg:last:pr-0">
      <div className="mb-3 flex items-center gap-3">
        <WeaponIcon weapon={weapon} />
        <div className="min-w-0 flex-1">
          <label
            htmlFor={`weapon-${role}`}
            className="mb-1 block text-xs font-medium text-foreground-subtle"
          >
            {useType}
          </label>
          <ImageSelect
            id={`weapon-${role}`}
            label={useType}
            value={weapon.slug}
            onChange={(value) => onWeaponChange(role, value)}
            options={weapons.map((option) => ({
              value: option.slug,
              label: option.title,
              image: option.icon,
            }))}
          />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
        {BUILD_GUIDE_PERK_SLOTS.map((slot) => (
          <PerkSelect
            key={slot}
            catalog={catalog}
            weapon={weapon}
            slot={slot}
            value={source.perks[role][String(slot) as "1" | "2" | "3" | "4"]}
            onChange={(slug) => onPerkChange(role, slot, slug)}
          />
        ))}
      </div>
    </div>
  );
}
