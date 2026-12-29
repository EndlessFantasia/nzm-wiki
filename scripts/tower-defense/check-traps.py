"""Verify the ordinary TD projection, optionally against a separate spawn/level audit."""
import argparse
import subprocess
import sys
from pathlib import Path

from trap_sources import DATA, LEVELS, ROOT, read, require


def check_audit(traps, rows):
    index = {r["paramKey"]: r for r in rows}
    require(len(index) == len(rows) == len(traps), "The ordinary rosters disagree")
    for number, trap in traps.items():
        source = trap["source"]
        actor = index[source["param"]]
        name = trap["slug"]
        require("missingPreset" not in actor, f"Missing preset for {name}")
        require(actor["towerIds"] == [int(number)] and actor["towerKey"] == source["towerKey"], name)
        require(Path(actor["presetSource"]).stem == source["preset"]
                and Path(actor["characterSource"]).stem == source["actor"], name)
        require(actor["coinCost"] == trap["price"], name)
        conflict = source.get("levelConflict")
        for i, level in enumerate(LEVELS):
            key = f"{actor['towerKey']}_{level}"
            row = actor["levels"][key]
            expected = conflict["embedded"] if conflict and conflict["row"] == level else level
            require(row["UpgradeKey"] == expected and row["MaxHealth"] == trap["hp"][i]
                    and row["SpellPower"] == trap["power"][i], key)
    print(f"Cross-checked {len(traps)} presets and {len(traps) * len(LEVELS)} levels against the audit.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit", type=Path, help="Local JSON output of scripts/audit-trap-sources.py")
    parser.add_argument("--support", type=Path, help="Preset, curve and montage exports under NZM/Content")
    parser.add_argument("--snapshots", nargs="+", type=Path, help="Selected Kismet folders with manifests")
    args = parser.parse_args()
    if bool(args.support) != bool(args.snapshots):
        parser.error("--support and --snapshots must be supplied together")

    def check(script, *options):
        subprocess.run([sys.executable, "-B", ROOT / "scripts/tower-defense" / script, *options], check=True)

    if args.support:
        check("trap_events.py", "--support", args.support, "--snapshots", *args.snapshots)
    check("project-tech.py")
    check("project-traps.py")
    if args.audit:
        check_audit(read(DATA / "traps.json"), read(args.audit))
