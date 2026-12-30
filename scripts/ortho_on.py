"""Switch the orthophoto's tiles on (issue #36): web/data/ortho, cut by pipeline s18, stands in git beside the map.

    python3 scripts/ortho_on.py

The page asks for tiles only when data/current.json names their folder, so a site without them is whole: its ground and
roofs keep their mean colours. A deploy runs this before it goes out: a tile the index names and that is not there, or
one that is there and in no index, stops it. Only the standard library, because the deploy has nothing else.
"""
import argparse
import json
import sys
from pathlib import Path

DATA = Path("web/data")


def switch_on(data: Path) -> int:
    """How many tiles there are, once every one of them is accounted for."""
    ortho = data / "ortho"
    if not (ortho / "index.json").exists():
        raise SystemExit(f"no tiles at {ortho}")
    index = json.loads((ortho / "index.json").read_text())
    named = {f"{level['dir']}/{x}_{z}.{index['ext']}" for level in index["levels"] for x, z in level["tiles"]}
    there = {p.relative_to(ortho).as_posix() for p in ortho.rglob("*") if p.is_file()} - {"index.json"}
    if named - there:
        raise SystemExit(f"the index names a tile that is not there: {min(named - there)} and {len(named - there) - 1} more")
    if there - named:
        raise SystemExit(f"a tile that no index names: {min(there - named)} and {len(there - named) - 1} more")
    current = json.loads((data / "current.json").read_text())
    current["ortho"] = {"base": "data/ortho/"}
    (data / "current.json").write_text(json.dumps(current, separators=(",", ":")) + "\n")
    return len(named)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--data", type=Path, default=DATA)
    args = ap.parse_args(argv)
    print(f"{switch_on(args.data)} tiles")
    return 0


if __name__ == "__main__":
    sys.exit(main())
