"""Use the already catalogued OFL Moon Stars Kai source for the night-town HUD."""
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
from types import SimpleNamespace

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib import woff2

root = Path(__file__).resolve().parents[2]
audit = runpy.run_path(str(root / "tools/check-ui-font-coverage.py"))
source = root / "scratch/a6-b3/fonts/MoonStarsKaiT-Bold.ttf"
target = root / "assets/fonts/YokaiNightTownKai-Bold.woff2"
if not hasattr(woff2, "brotli"):
    def compress(data, mode):
        script = ("const z=require('node:zlib'); const input=require('node:fs').readFileSync(0);"
                  "process.stdout.write(z.brotliCompressSync(input,{params:{[z.constants.BROTLI_PARAM_MODE]:"
                  "z.constants.BROTLI_MODE_FONT,[z.constants.BROTLI_PARAM_QUALITY]:11}}))")
        return subprocess.check_output(["node", "-e", script], input=data)
    woff2.brotli = SimpleNamespace(compress=compress, MODE_FONT=2)
cmd = "process.stdout.write(JSON.stringify(require('./js/night-town-boss-hud.js').groups))"
groups = json.loads(subprocess.check_output(["node", "-e", cmd], cwd=root).decode("utf-8"))
fixed = set("".join(s for lines in groups.values() for s in lines))
fixed.update(chr(code) for code in range(32, 127))
fixed.update("未破損再生階段改成前王將法師普通攻擊第二第三快測閉")
dynamic = audit["glyphs"]("delivery-lexicon.js") | audit["glyphs"]("words.js")
license_record = json.loads((source.parent / "manifest.json").read_text(encoding="utf-8"))
hash_of = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
assert hash_of(source) == next(row["sourceSHA256"] for row in license_record["files"] if row["weight"] == "Bold")
with TTFont(source) as font:
    font.recalcTimestamp = False
    available = set(map(chr, font.getBestCmap()))
    assert not fixed - available, f"Moon Stars Kai missing fixed text: {fixed-available}"
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(text="".join(sorted((fixed | dynamic) & available)))
    sub.subset(font)
    # The site uses its own family name. Preserve attribution and license records.
    for entry in font["name"].names:
        if entry.nameID in (1, 4, 6, 16):
            name = "YokaiNightTownKai-Bold" if entry.nameID == 6 else "Yokai Night Town Kai"
            entry.string = name.encode(entry.getEncoding())
    font.flavor = "woff2"
    font.save(target)
with TTFont(target) as font, TTFont(root / "assets/fonts/YokaiUIHanWangYanKai.woff2") as local:
    output = set(map(chr, font.getBestCmap()))
    assert not fixed - output
    coverage = {
        "sourceSHA256": hash_of(source), "outputSHA256": hash_of(target),
        "groups": {name: len(lines) for name, lines in groups.items()},
        "hanwangMissing": "".join(sorted(fixed - set(map(chr, local.getBestCmap())))),
        "moonStarsMissing": "".join(sorted(fixed - output)),
        "dynamicMissing": "".join(sorted(dynamic - output)),
        "glyphs": len(output), "bytes": target.stat().st_size,
    }
    (root / "scratch/balance-round2/c3b5-font-coverage.json").write_text(
        json.dumps(coverage, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(coverage, ensure_ascii=False))
