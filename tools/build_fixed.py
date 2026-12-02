"""Build the deployable site from tracked working-tree files: python tools/build_fixed.py."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
ASSET_DIRS = {"assets", "legacy-assets", "__grok"}
TEXT = {".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".xml", ".svg", ".php"}
# Root-relative local URLs, absolute kotly.pro URLs, and Vite's root-based dependency table.
URL = re.compile(rb"""(?P<start>https://kotly\.pro/|(?<![\w./:-])/)(?=(?:assets|legacy-assets|__grok)/)""")
VITE = re.compile(rb"""(["'`])(?=(?:assets|legacy-assets)/)""")


def main():
    archive, = ROOT.glob("*_fixed.zip")
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    files = sorted(name for name in tracked.decode().split("\0") if name
                   and not name.startswith(("tools/", "."))
                   and not name.endswith(".zip"))
    files.append(".htaccess")
    digest = hashlib.sha256()
    # Include the URL-rewriting logic itself: its output also defines the published bytes.
    digest.update(Path(__file__).read_bytes())
    for name in files:
        if name.split("/")[0] in ASSET_DIRS:
            digest.update(name.encode() + b"\0")
            digest.update(hashlib.sha256((ROOT / name).read_bytes()).digest())
    prefix = "_static/" + digest.hexdigest()[:20] + "/"
    encoded = prefix.encode()

    with tempfile.NamedTemporaryFile(dir=ROOT, delete=False) as handle:
        temp = Path(handle.name)
    try:
        with ZipFile(temp, "w", ZIP_DEFLATED) as output:
            for name in files:
                path = ROOT / name
                data = path.read_bytes()
                target = name
                if name.split("/")[0] in ASSET_DIRS:
                    target = prefix + name
                if path.suffix in TEXT and any(key in data for key in (b"assets/", b"__grok/")):
                    data = URL.sub(lambda m: m[0] + encoded, data)
                    if path.suffix == ".js" and b"__vite__mapDeps" in data:
                        data = VITE.sub(lambda m: m[0] + encoded, data)
                if name == ".htaccess":
                    # Keep old bookmarks/asset URLs usable on a clean Apache deployment.
                    rule = ("RewriteEngine On\nRewriteCond %{REQUEST_FILENAME} !-f\n"
                            "RewriteRule ^(assets|legacy-assets|__grok)/(.+)$ "
                            + prefix + "$1/$2 [END]")
                    data = data.replace(b"RewriteEngine On", rule.encode(), 1)
                output.writestr(target, data)
        with ZipFile(temp) as result:
            bad = result.testzip()
            if bad or len(result.namelist()) != len(files):
                raise ValueError(f"Invalid archive: {bad}")
        os.replace(temp, archive)
        print(f"{archive.name}: {len(files)} files, /{prefix}")
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
