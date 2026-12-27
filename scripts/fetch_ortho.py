"""Bring the orthophoto's tiles into the site (issue #36): they are too many for git, so a release holds them.

    python3 scripts/fetch_ortho.py            # what web/data/ortho.json names, into web/data/ortho
    python3 scripts/fetch_ortho.py --local    # tiles already cut here (pipeline s18): only switch them on
    python3 scripts/fetch_ortho.py --pack ortho.tar      # and pack them for a new release

The page asks for tiles only when data/current.json names their folder, so a site without them is whole: its ground and
roofs keep their mean colours. That is also what happens while the release is not there; an archive that is there but is
not the one named stops the deploy. Only the standard library, because the deploy has nothing else.
"""
import argparse
import hashlib
import io
import json
import sys
import tarfile
import time
import urllib.error
import urllib.request
from pathlib import Path

DATA = Path("web/data")


def fetch(url: str, sha256: str, tries: int = 3) -> bytes | None:
    """The archive; None if there is none at that address."""
    for left in range(tries - 1, -1, -1):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                body = r.read()
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if not left:
                raise
            time.sleep(5)
        except OSError:
            if not left:
                raise
            time.sleep(5)
    got = hashlib.sha256(body).hexdigest()
    if got != sha256:
        raise SystemExit(f"{url}: sha256 is {got}, web/data/ortho.json says {sha256}")
    return body


def unpack(body: bytes, data: Path) -> int:
    with tarfile.open(fileobj=io.BytesIO(body)) as tar:
        names = [m.name for m in tar.getmembers() if m.isfile()]
        if "ortho/index.json" not in names or any(not n.startswith("ortho/") for n in names):
            raise SystemExit("the archive is not the tiles' folder")
        tar.extractall(data, filter="data")
    return len(names)


def switch_on(data: Path) -> None:
    index = json.loads((data / "ortho" / "index.json").read_text())
    for level in index["levels"]:
        for x, z in level["tiles"]:
            if not (data / "ortho" / level["dir"] / f"{x}_{z}.{index['ext']}").exists():
                raise SystemExit(f"the index names a tile that is not there: {level['dir']}/{x}_{z}")
    current = json.loads((data / "current.json").read_text())
    current["ortho"] = {"base": "data/ortho/"}
    (data / "current.json").write_text(json.dumps(current, separators=(",", ":")) + "\n")


def pack(data: Path, to: Path) -> None:
    """The same tiles always make the same archive: names in order, no dates, no owners."""
    def plain(m: tarfile.TarInfo) -> tarfile.TarInfo:
        m.mtime = m.uid = m.gid = 0
        m.uname = m.gname = ""
        m.mode = 0o755 if m.isdir() else 0o644
        return m
    with tarfile.open(to, "w") as tar:
        for p in sorted((data / "ortho").rglob("*")):
            if p.is_file():
                tar.add(p, p.relative_to(data).as_posix(), filter=plain)
    body = to.read_bytes()
    print(json.dumps({"sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--local", action="store_true")
    ap.add_argument("--pack", type=Path)
    args = ap.parse_args(argv)
    if args.pack:
        pack(args.data, args.pack)
        return 0
    if not args.local:
        named = json.loads((args.data / "ortho.json").read_text())
        body = fetch(named["url"], named["sha256"])
        if body is None:
            print(f"::warning::no orthophoto tiles at {named['url']}: the site goes out with the mean colours")
            return 0
        n = unpack(body, args.data)
        print(f"{n} files, {named['bytes'] / 1e6:.1f} MB")
    switch_on(args.data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
