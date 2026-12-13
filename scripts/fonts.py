"""把页面用到的字体裁小、写进 src/styles/fonts.css（base64 内嵌，页面离线也有字）。

用法：python scripts/fonts.py <西文 woff2 目录> <思源宋体 OTF 目录>
    西文：Google Fonts 的 latin 切片（Pinyon Script、Bodoni Moda 斜体、Cormorant Garamond 300 正/斜、
          IBM Plex Mono 300、Italiana），文件名见下面 LATIN。
    中文：NotoSerifSC-Light.otf / NotoSerifSC-Regular.otf（github.com/notofonts/noto-cjk · Serif/SubsetOTF/SC）。
    需要 fonttools 和 brotli。这些字体都是 SIL OFL 1.1。

中文只留 src/ 里出现过的字：改了页面上的中文（指标名、短笺）后重跑一次；没裁进去的字退回系统宋体。
"""
import base64, io, pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
ACCENTS = "àâçéèêëîïôùûüœæÀÂÇÉÈÊËÎÏÔÙÛÜŒÆ"
LOWER = "abcdefghijklmnopqrstuvwxyz" + ACCENTS[:15] + " ’'-·"
CAPS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + ACCENTS[15:]
DIGITS = "0123456789"
# 文件名 → (font-family, style, weight, 留哪些字, 固定哪些可变轴)
LATIN = {
    "pinyon-script-normal-400-latin.woff2": ("Pinyon Script", "normal", 400, LOWER + CAPS, {}),
    "bodoni-moda-italic-400-latin.woff2": ("Bodoni Moda", "italic", 400, LOWER + CAPS, {"opsz": 14, "wght": 400}),
    "cormorant-garamond-normal-300-latin.woff2": ("Cormorant Garamond", "normal", 300, DIGITS + " .:/%+−—", {}),
    "cormorant-garamond-italic-300-latin.woff2": ("Cormorant Garamond", "italic", 300, LOWER, {}),
    "ibm-plex-mono-normal-300-latin.woff2": ("IBM Plex Mono", "normal", 300, DIGITS + CAPS + " .:/%°·-", {}),
    "italiana-normal-400-latin.woff2": ("Italiana", "normal", 400, DIGITS + CAPS + " ·", {}),
}
CJK = re.compile(r"[　-〿㐀-鿿＀-￯‐-‧·]")


def page_chars():
    s = set()
    for p in SRC.rglob("*"):
        if p.suffix in (".html", ".js") and p.is_file():
            t = p.read_text("utf-8")
            t = re.sub(r"/\*.*?\*/|<!--.*?-->", "", t, flags=re.S)  # 注释里的字不上屏
            t = re.sub(r"(?m)(^|[\s;{}(,])//.*$", r"\1", t)
            s |= set(CJK.findall(t))
    return s | set("0123456789 ·")


def cut(font, chars):
    opt = subset.Options()
    opt.flavor = "woff2"
    opt.layout_features = ["*"]
    opt.notdef_outline = True
    sub = subset.Subsetter(opt)
    sub.populate(unicodes=[ord(c) for c in chars])
    sub.subset(font)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def face(family, style, weight, data):
    b64 = base64.b64encode(data).decode()
    return (f"@font-face{{font-family:'{family}';font-style:{style};font-weight:{weight};font-display:block;"
            f"src:url(data:font/woff2;base64,{b64}) format('woff2')}}")


def main(latin_dir, cjk_dir):
    out = ["/* 由 scripts/fonts.py 生成，不要手改。Pinyon Script、Bodoni Moda、Cormorant Garamond、IBM Plex Mono、Italiana、"
           "Noto Serif SC（思源宋体），均为 SIL Open Font License 1.1 */"]
    total = 0
    for name, (family, style, weight, chars, axes) in LATIN.items():
        f = TTFont(pathlib.Path(latin_dir) / name)
        if axes and "fvar" in f:
            have = {a.axisTag for a in f["fvar"].axes}
            f = instancer.instantiateVariableFont(f, {k: v for k, v in axes.items() if k in have})
        data = cut(f, chars)
        total += len(data)
        print(f"{family} {style} {weight}: {len(data) / 1024:.1f} KB")
        out.append(face(family, style, weight, data))
    chars = page_chars()
    for weight, file in ((300, "NotoSerifSC-Light.otf"), (400, "NotoSerifSC-Regular.otf")):
        data = cut(TTFont(pathlib.Path(cjk_dir) / file), chars)
        total += len(data)
        print(f"Noto Serif SC {weight}（{len(chars)} 字）: {len(data) / 1024:.1f} KB")
        out.append(face("Noto Serif SC", "normal", weight, data))
    (SRC / "styles/fonts.css").write_text("\n".join(out) + "\n", "utf-8")
    print(f"共 {total / 1024:.0f} KB")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
