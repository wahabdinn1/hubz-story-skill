#!/usr/bin/env python3
"""Hubz Story v6 Generic Dual Thumbnail Generator (16:9 + 9:16, 0 Flow Credits).

Supports Season 2 color-coded pillars (`--pillar sejarah` Terracotta vs `--pillar sains` Teal)
with cross-platform font lookup (Windows, macOS, Linux) and zero hardcoded user paths.

Usage:
  python make_thumbnails.py \
    --pillar sejarah --ep "S2-01" --kicker "SEJARAH DUNIA" \
    --words "BATU TANPA MESIN?" --source "ARKEOLOGI GIZA" \
    --art-dir projects/season-<N>/<ep>/remotion/public/art --out-dir projects/season-<N>/<ep>/publishing \
    --bg bg_giza_dusk.png --hero prop_pyramid.png --actor char_explorer_act_2.png
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PILLAR_THEMES = {
    "islamic": {
        "pill_bg": (26, 26, 46, 238),
        "pill_outline": (255, 215, 0, 255),
        "pill_text": (255, 215, 0, 255),
        "accent_word": (255, 215, 0, 255),
        "glow": (255, 206, 86),
        "default_kicker": "KISAH ISLAMI",
    },
    "sejarah": {
        "pill_bg": (26, 26, 46, 238),
        "pill_outline": (255, 215, 0, 255),
        "pill_text": (255, 215, 0, 255),
        "accent_word": (255, 215, 0, 255),
        "glow": (255, 215, 96),
        "default_kicker": "SEJARAH DUNIA",
    },
    "sains": {
        "pill_bg": (26, 26, 46, 238),
        "pill_outline": (255, 215, 0, 255),
        "pill_text": (255, 215, 0, 255),
        "accent_word": (255, 215, 0, 255),
        "glow": (255, 215, 96),
        "default_kicker": "SAINS POPULER",
    },
}


def find_font_file(names: list[str]) -> str | None:
    font_dirs: list[Path] = []
    windir = os.environ.get("WINDIR")
    if windir:
        font_dirs.append(Path(windir) / "Fonts")
    font_dirs.extend([
        Path("/System/Library/Fonts/Supplemental"),
        Path("/System/Library/Fonts"),
        Path("/Library/Fonts"),
        Path("/usr/share/fonts/truetype/dejavu"),
        Path("/usr/share/fonts/truetype/liberation"),
        Path("/usr/share/fonts/truetype/msttcorefonts"),
    ])
    for d in font_dirs:
        if not d.is_dir():
            continue
        for name in names:
            p = d / name
            if p.exists():
                return str(p)
    return None


def load_font(size: int, heavy: bool = True) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    names = (
        ["ariblk.ttf", "Arial Black.ttf", "arialbd.ttf", "Impact.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]
        if heavy
        else ["segoeuib.ttf", "arialbd.ttf", "Arial Bold.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]
    )
    hit = find_font_file(names)
    return ImageFont.truetype(hit, size) if hit else ImageFont.load_default()


def load_signature_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Heavy bold sans-serif matching Longform 3-Bet Hubz Signature cards."""
    names = [
        "segoeuib.ttf",
        "Segoe UI Bold.ttf",
        "ariblk.ttf",
        "Arial Black.ttf",
        "arialbd.ttf",
        "Impact.ttf",
        "DejaVuSans-Bold.ttf",
        "LiberationSans-Bold.ttf",
    ]
    hit = find_font_file(names)
    return ImageFont.truetype(hit, size) if hit else ImageFont.load_default()


def cover_crop(img: Image.Image, target_w: int, target_h: int, focus_x: float = 0.5) -> Image.Image:
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    nw, nh = int(round(src_w * scale)), int(round(src_h * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    focus_x = max(0.0, min(1.0, focus_x))
    left = int(round((nw - target_w) * focus_x))
    top = (nh - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h))


def add_radial_glow(canvas: Image.Image, cx: int, cy: int, radius: int, color=(255, 224, 130), max_alpha=155):
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    steps = 28
    for i in range(steps, 0, -1):
        r = int(radius * (i / steps))
        a = int(max_alpha * ((1.0 - (i - 1) / steps) ** 2.1))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*color, a))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(12, radius // 8)))
    return Image.alpha_composite(canvas, glow)


def add_vertical_scrim(
    canvas: Image.Image,
    top_h: int,
    top_alpha: int,
    bot_h: int,
    bot_alpha: int,
    color: tuple[int, int, int] = (12, 12, 16),
) -> Image.Image:
    w, h = canvas.size
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(scrim)
    for y in range(top_h):
        a = int(top_alpha * ((1.0 - y / max(1, top_h)) ** 1.6))
        draw.line([(0, y), (w, y)], fill=(*color, a))
    for y in range(bot_h):
        a = int(bot_alpha * ((1.0 - y / max(1, bot_h)) ** 1.7))
        draw.line([(0, h - 1 - y), (w, h - 1 - y)], fill=(*color, a))
    return Image.alpha_composite(canvas, scrim)


def sanitize_sprite(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if min(r, b) - g > 28 or g - max(r, b) > 34:
                px[x, y] = (r, g, b, 0)
    return rgba


def paste_scaled(canvas: Image.Image, sprite: Image.Image, target_h: int, cx: int, bottom_y: int, shadow=True, max_w: int | None = None):
    sprite = sanitize_sprite(sprite)
    w, h = sprite.size
    scale = target_h / h
    if max_w is not None and w * scale > max_w:
        scale = max_w / w
    nw, nh = int(round(w * scale)), int(round(h * scale))
    sp = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    x = cx - nw // 2
    y = bottom_y - nh
    if shadow:
        pad = 48
        sh = Image.new("RGBA", (nw + pad * 2, nh + pad * 2), (0, 0, 0, 0))
        alpha = sp.split()[3].point(lambda p: int(p * 0.45))
        sh.paste((12, 10, 10, 255), (pad, pad), alpha)
        sh = sh.filter(ImageFilter.GaussianBlur(radius=14))
        canvas.alpha_composite(sh, (x + 8 - pad, y + 10 - pad))
    canvas.alpha_composite(sp, (x, y))


def draw_stroked_text(draw, pos, text, font, fill, stroke_fill=(16, 12, 10, 255), stroke_width=12, anchor="mm"):
    x, y = pos
    draw.text((x + 5, y + 7), text, font=font, fill=(0, 0, 0, 175), stroke_width=stroke_width, stroke_fill=(0, 0, 0, 175), anchor=anchor)
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill, anchor=anchor)


def blend_two_backdrops(
    bg1: Image.Image,
    bg2: Image.Image,
    target_w: int,
    target_h: int,
    orientation: str = "horizontal",
    focus_x: float = 0.5,
) -> Image.Image:
    """Smoothly cross-blend two 3D scene frames (e.g. volcano + glowing cutaway jet engine)."""
    a = cover_crop(bg1, target_w, target_h, focus_x=focus_x).convert("RGBA")
    b = cover_crop(bg2, target_w, target_h, focus_x=0.5).convert("RGBA")
    mask = Image.new("L", (target_w, target_h), 0)
    md = ImageDraw.Draw(mask)
    if orientation == "horizontal":
        # Left ~42% bg1 (volcano) smoothly transitions into right ~58% bg2 (3D jet cutaway)
        x0 = int(target_w * 0.34)
        x1 = int(target_w * 0.62)
        for x in range(target_w):
            v = 0 if x <= x0 else (255 if x >= x1 else int(255 * (x - x0) / max(1, x1 - x0)))
            md.line([(x, 0), (x, target_h)], fill=v)
    else:
        # 9:16 portrait: top ~46% bg1 (erupting volcano sky) blends smoothly into lower ~54% bg2 (glowing 3D engine)
        y0 = int(target_h * 0.36)
        y1 = int(target_h * 0.58)
        for y in range(target_h):
            v = 0 if y <= y0 else (255 if y >= y1 else int(255 * (y - y0) / max(1, y1 - y0)))
            md.line([(0, y), (target_w, y)], fill=v)
    return Image.composite(b, a, mask)


def fit_signature_font(
    draw_obj: ImageDraw.ImageDraw,
    text: str,
    start_size: int,
    max_w: int,
    min_size: int = 34,
    stroke_w: int = 12,
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    sz = start_size
    while sz > min_size:
        f = load_signature_font(sz)
        bb = draw_obj.textbbox((0, 0), text, font=f, stroke_width=stroke_w)
        if (bb[2] - bb[0]) <= max_w:
            return f
        sz -= 3
    return load_signature_font(min_size)


def draw_signature_line(
    draw_obj: ImageDraw.ImageDraw,
    text: str,
    x_anchor: int,
    y_visual_top: int,
    font,
    fill,
    align: str = "center",
    stroke_fill=(8, 20, 36, 255),
    stroke_w: int = 13,
) -> int:
    """Draw text with exact visual top alignment, drop shadow, and thick navy stroke; return bottom Y."""
    bb0 = draw_obj.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bb0[2] - bb0[0]
    th = bb0[3] - bb0[1]
    x = x_anchor - tw // 2 if align == "center" else x_anchor
    # Offset by -bb0[0], -bb0[1] so glyph+stroke visual bounds start cleanly at (x, y_visual_top)
    draw_obj.text(
        (x - bb0[0] + 5, y_visual_top - bb0[1] + 7),
        text,
        font=font,
        fill=(0, 0, 0, 175),
        stroke_width=stroke_w,
        stroke_fill=(0, 0, 0, 175),
    )
    draw_obj.text(
        (x - bb0[0], y_visual_top - bb0[1]),
        text,
        font=font,
        fill=fill,
        stroke_width=stroke_w,
        stroke_fill=stroke_fill,
    )
    return y_visual_top + th


def draw_crimson_ribbon(
    canvas: Image.Image,
    text: str,
    cx: int,
    y_top: int,
    max_w: int,
    start_size: int = 50,
    angle: float = 3.5,
) -> Image.Image:
    """Composite tilted crimson stamp ribbon (#DC2626 + white border) onto RGBA canvas."""
    probe = ImageDraw.Draw(canvas)
    sz = start_size
    pad_x, pad_y = 38, 18
    while sz > 26:
        f = load_signature_font(sz)
        bb = probe.textbbox((0, 0), text, font=f)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        if tw + pad_x * 2 <= max_w:
            break
        sz -= 2
    else:
        f = load_signature_font(26)
        bb = probe.textbbox((0, 0), text, font=f)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]

    bw = tw + pad_x * 2
    bh = th + pad_y * 2
    rib = Image.new("RGBA", (bw + 16, bh + 16), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rib)
    rd.rounded_rectangle(
        [8, 8, bw + 8, bh + 8],
        radius=18,
        fill=(220, 38, 38, 255),
        outline=(255, 255, 255, 255),
        width=6,
    )
    rd.text((8 + pad_x - bb[0], 8 + pad_y - bb[1]), text, font=f, fill=(255, 255, 255, 255))
    rib_rot = rib.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)

    rx = max(24, min(canvas.width - rib_rot.width - 24, cx - rib_rot.width // 2))
    # Drop shadow under stamp
    sh_alpha = rib_rot.split()[3].point(lambda p: int(p * 0.55))
    shadow = Image.new("RGBA", rib_rot.size, (0, 0, 0, 0))
    shadow.paste((6, 10, 18, 255), (0, 0), sh_alpha)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6))
    canvas.alpha_composite(shadow, (rx + 6, y_top + 8))
    canvas.alpha_composite(rib_rot, (rx, y_top))
    return canvas


def render_shorts_card(args: argparse.Namespace) -> int:
    """Render Hubz Signature Longform-style headline onto clean Full-3D scene frame."""
    if not args.src or not args.out or not args.line1:
        raise SystemExit("--shorts-card requires --src, --out, and --line1")
    src_img = Image.open(args.src).convert("RGBA")
    args.out.parent.mkdir(parents=True, exist_ok=True)

    navy_stroke = (8, 20, 36, 255)
    white_fill = (255, 255, 255, 255)
    gold_fill = (255, 215, 0, 255)
    cyan_fill = (56, 189, 248, 255)
    line1_fill = gold_fill if args.line1_gold else white_fill

    if args.split_16x9:
        W, H = 1280, 720
        canvas = Image.new("RGBA", (W, H), (15, 33, 56, 255))
        left_split_x = int(W * 0.44)
        rw = W - left_split_x
        bw, bh = src_img.size
        if bw / max(1, bh) >= 1.1:
            crop_w = min(bw, int(round(bh * (rw / H))))
            focus = max(0.0, min(1.0, args.bg_focus_x))
            x0 = int(round((bw - crop_w) * focus))
            right_img = src_img.crop((x0, 0, x0 + crop_w, bh)).resize((rw, H), Image.Resampling.LANCZOS)
        else:
            right_img = cover_crop(src_img, rw, H, focus_x=args.bg_focus_x)
        canvas.paste(right_img, (left_split_x, 0))

        panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pd = ImageDraw.Draw(panel)
        top_x, bot_x = int(W * 0.50), int(W * 0.45)
        pd.polygon([(0, 0), (top_x, 0), (bot_x, H), (0, H)], fill=(14, 30, 52, 255))
        pd.line([(top_x, 0), (bot_x, H)], fill=(250, 204, 21, 255), width=10)
        canvas = Image.alpha_composite(canvas, panel)

        draw = ImageDraw.Draw(canvas)
        max_left_w = 505
        x_left = 50
        f1 = fit_signature_font(draw, args.line1, 108, max_left_w, stroke_w=11)
        f2 = fit_signature_font(draw, args.line2, 114, max_left_w, stroke_w=11) if args.line2 else None
        fs = fit_signature_font(draw, args.subline, 58, max_left_w, stroke_w=8) if args.subline else None

        y = 82 if (args.ribbon and args.line2) else (130 if args.line2 or args.ribbon else 190)
        y = draw_signature_line(draw, args.line1, x_left, y, f1, line1_fill, align="left", stroke_fill=navy_stroke, stroke_w=11)
        if args.line2 and f2 is not None:
            y = draw_signature_line(draw, args.line2, x_left, y + 18, f2, gold_fill, align="left", stroke_fill=navy_stroke, stroke_w=11)
        if args.subline and fs is not None:
            y = draw_signature_line(draw, args.subline, x_left, y + 18, fs, cyan_fill, align="left", stroke_fill=navy_stroke, stroke_w=8)
        if args.ribbon:
            canvas = draw_crimson_ribbon(
                canvas,
                args.ribbon,
                cx=x_left + max_left_w // 2,
                y_top=max(y + 34, 495),
                max_w=515,
                start_size=52,
                angle=4.0,
            )
        canvas.convert("RGB").save(args.out, "PNG", optimize=True)
        print("SHORTS_CARD_OK:", args.out)
        return 0

    # --- 9:16 Hubz Signature Shorts Card (1080x1920) ---
    W9, H9 = 1080, 1920
    canvas = src_img if src_img.size == (W9, H9) else cover_crop(src_img, W9, H9, focus_x=args.bg_focus_x)
    canvas = add_vertical_scrim(canvas, top_h=460, top_alpha=175, bot_h=0, bot_alpha=0, color=(7, 17, 31))
    draw = ImageDraw.Draw(canvas)

    align = args.align
    max_w = args.max_w
    x_anchor = 56 if align == "left" else W9 // 2
    cx_ribbon = (x_anchor + max_w // 2) if align == "left" else W9 // 2
    sw = 12 if max_w <= 620 else 14

    start_l1 = 102 if (args.line2 and args.ribbon) else 124
    start_l2 = 112 if args.ribbon else 132
    f1 = fit_signature_font(draw, args.line1, start_l1, max_w, stroke_w=sw)
    f2 = fit_signature_font(draw, args.line2, start_l2, max_w, stroke_w=sw) if args.line2 else None
    fs = fit_signature_font(draw, args.subline, 58, max_w, stroke_w=9) if args.subline else None

    y = args.y_top
    y = draw_signature_line(draw, args.line1, x_anchor, y, f1, line1_fill, align=align, stroke_fill=navy_stroke, stroke_w=sw)
    if args.line2 and f2 is not None:
        y = draw_signature_line(draw, args.line2, x_anchor, y + 14, f2, gold_fill, align=align, stroke_fill=navy_stroke, stroke_w=sw)
    if args.subline and fs is not None:
        y = draw_signature_line(draw, args.subline, x_anchor, y + 14, fs, cyan_fill, align=align, stroke_fill=navy_stroke, stroke_w=9)
    if args.ribbon:
        canvas = draw_crimson_ribbon(
            canvas,
            args.ribbon,
            cx=cx_ribbon,
            y_top=y + 22,
            max_w=min(max_w + 20, 760),
            start_size=48 if max_w <= 620 else 54,
            angle=3.5,
        )

    canvas.convert("RGB").save(args.out, "PNG", optimize=True)
    print("SHORTS_CARD_OK:", args.out)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Hubz Story v6 color-coded dual thumbnail generator (16:9 + 9:16)")
    ap.add_argument("--shorts-card", action="store_true", help="Overlay Hubz Signature Longform-style headline on a clean 3D frame")
    ap.add_argument("--src", type=Path, help="Source clean 3D frame PNG (--shorts-card)")
    ap.add_argument("--out", type=Path, help="Output PNG path (--shorts-card)")
    ap.add_argument("--line1", default="", help="Top bold headline line (--shorts-card)")
    ap.add_argument("--line2", default="", help="Second bold gold headline line (--shorts-card)")
    ap.add_argument("--subline", default="", help="Optional cyan #38BDF8 subline (--shorts-card)")
    ap.add_argument("--ribbon", default="", help="Optional tilted crimson stamp ribbon (--shorts-card)")
    ap.add_argument("--align", choices=["center", "left"], default="center", help="Headline alignment in 9:16 upper safe zone")
    ap.add_argument("--max-w", type=int, default=960, help="Horizontal max width for auto-fitting headline (--shorts-card)")
    ap.add_argument("--y-top", type=int, default=115, help="Top Y offset for 9:16 headline lockup (--shorts-card)")
    ap.add_argument("--split-16x9", action="store_true", help="Render 1280x720 Hubz 3D Split-Focus card (--shorts-card)")
    ap.add_argument("--line1-gold", action="store_true", help="Render --line1 in #FFD700 gold instead of white (--shorts-card)")
    ap.add_argument("--pillar", choices=sorted(PILLAR_THEMES.keys()))
    ap.add_argument("--art-dir", type=Path)
    ap.add_argument("--out-dir", type=Path)
    ap.add_argument("--ep", default="", help="Optional episode badge (omit or use --clean for uncluttered high-CTR thumbnails)")
    ap.add_argument("--kicker", default="", help="Optional pillar kicker override")
    ap.add_argument("--words", default="", help="2-3 bold headline words, e.g. 'KACA DI MESIN?'")
    ap.add_argument("--source", default="", help="Optional short primary source tag")
    ap.add_argument("--clean", action="store_true", help="Clean high-CTR mode: zero episode/source pills, max visual + 3-word punch")
    ap.add_argument("--stat-badge", default="", help="Optional crisp 1-value focal callout badge, e.g. '2.000°C'")
    ap.add_argument("--bg", default="", help="Backdrop filename inside art-dir")
    ap.add_argument("--bg2", default="", help="Optional second 3D backdrop filename to smoothly cross-blend")
    ap.add_argument("--hero", default="", help="Optional hero prop/object PNG inside art-dir")
    ap.add_argument("--actor", default="", help="Optional White-Glove Stickman PNG inside art-dir")
    ap.add_argument("--sparkle", default="", help="Optional FX glow PNG inside art-dir")
    ap.add_argument("--bg-focus-x", type=float, default=0.5, help="Horizontal crop anchor (0.0=left .. 1.0=right)")
    ap.add_argument("--actor-cx-16", type=int, default=600)
    ap.add_argument("--actor-cx-9", type=int, default=350)
    ap.add_argument("--actor-h-16", type=int, default=520)
    ap.add_argument("--actor-h-9", type=int, default=800)
    ap.add_argument("--hero-cx-16", type=int, default=965)
    ap.add_argument("--hero-bottom-16", type=int, default=555)
    ap.add_argument("--hero-h-16", type=int, default=410)
    ap.add_argument("--hero-maxw-16", type=int, default=640)
    ap.add_argument("--hero-cx-9", type=int, default=685)
    ap.add_argument("--hero-bottom-9", type=int, default=1245)
    ap.add_argument("--hero-h-9", type=int, default=540)
    ap.add_argument("--hero-maxw-9", type=int, default=760)
    args = ap.parse_args()

    if args.shorts_card:
        return render_shorts_card(args)
    if not (args.pillar and args.art_dir and args.out_dir and args.words and args.bg):
        ap.error("Dual mode requires --pillar, --art-dir, --out-dir, --words, and --bg (or pass --shorts-card)")

    theme = PILLAR_THEMES[args.pillar]
    kicker = (args.kicker.strip() or theme["default_kicker"]).upper()
    art = args.art_dir
    out = args.out_dir
    out.mkdir(parents=True, exist_ok=True)

    words = args.words.strip().split()
    if len(words) < 2:
        raise SystemExit("Provide 2-3 headline words via --words")
    w1 = words[0]
    w2 = words[1] if len(words) >= 3 else ""
    w3 = words[-1]
    top_line_9x16 = " ".join(words[:-1])
    bot_line_9x16 = words[-1]

    bg = Image.open(art / args.bg).convert("RGBA")
    bg2 = Image.open(art / args.bg2).convert("RGBA") if args.bg2 and (art / args.bg2).exists() else None
    hero = Image.open(art / args.hero).convert("RGBA") if args.hero and (art / args.hero).exists() else None
    actor = Image.open(art / args.actor).convert("RGBA") if args.actor and (art / args.actor).exists() else None
    sparkle = Image.open(art / args.sparkle).convert("RGBA") if args.sparkle and (art / args.sparkle).exists() else None

    # --- 16:9 (1280x720) ---
    W, H = 1280, 720
    base16 = blend_two_backdrops(bg, bg2, W, H, "horizontal") if bg2 else cover_crop(bg, W, H)
    c16 = add_vertical_scrim(base16, top_h=240, top_alpha=155, bot_h=170, bot_alpha=125)
    c16 = add_radial_glow(c16, cx=930, cy=360, radius=270, color=theme["glow"], max_alpha=145)
    if actor:
        paste_scaled(c16, actor, target_h=args.actor_h_16, cx=args.actor_cx_16, bottom_y=735, shadow=True)
    if hero:
        paste_scaled(c16, hero, target_h=args.hero_h_16, cx=args.hero_cx_16, bottom_y=args.hero_bottom_16, shadow=True, max_w=args.hero_maxw_16)
    if sparkle:
        sp = sparkle.resize((260, int(260 * sparkle.height / sparkle.width)), Image.Resampling.LANCZOS)
        c16.alpha_composite(sp, (780, 95))

    d16 = ImageDraw.Draw(c16)
    if not args.clean and args.ep:
        pf = load_font(26, heavy=False)
        pt = f"{args.ep}  ·  {kicker}"
        bb = d16.textbbox((0, 0), pt, font=pf)
        pw, ph = (bb[2] - bb[0]) + 48, (bb[3] - bb[1]) + 26
        d16.rounded_rectangle((54, 62, 54 + pw, 62 + ph), radius=ph // 2, fill=theme["pill_bg"], outline=theme["pill_outline"], width=3)
        d16.text((54 + pw // 2, 62 + ph // 2 - 1), pt, font=pf, fill=theme["pill_text"], anchor="mm")

    def fit_font(draw_obj, text: str, start_size: int, max_w: int, min_size: int = 40):
        sz = start_size
        while sz > min_size:
            f = load_font(sz, heavy=True)
            b = draw_obj.textbbox((0, 0), text, font=f)
            if (b[2] - b[0]) <= max_w:
                return f
            sz -= 3
        return load_font(min_size, heavy=True)

    head_max_w = 560 if args.clean else (690 - 54)
    if args.clean:
        # High-CTR clean 2-line lockup on left: "KACA DI" (White) / "MESIN?" (Gold #FFD700)
        h_top = fit_font(d16, top_line_9x16, 102, head_max_w)
        h_bot = fit_font(d16, bot_line_9x16, 118, head_max_w)
        draw_stroked_text(d16, (56, 235), top_line_9x16, h_top, (255, 253, 245, 255), stroke_fill=(26, 26, 46, 255), stroke_width=14, anchor="lm")
        draw_stroked_text(d16, (56, 375), bot_line_9x16, h_bot, theme["accent_word"], stroke_fill=(26, 26, 46, 255), stroke_width=15, anchor="lm")
        if args.stat_badge:
            bf = load_font(44, heavy=True)
            bb = d16.textbbox((0, 0), args.stat_badge, font=bf)
            bw, bh = (bb[2] - bb[0]) + 46, (bb[3] - bb[1]) + 26
            bx, by = 56, 485
            d16.rounded_rectangle((bx, by, bx + bw, by + bh), radius=18, fill=(210, 42, 24, 240), outline=(255, 215, 0, 255), width=4)
            d16.text((bx + bw // 2, by + bh // 2 - 2), args.stat_badge, font=bf, fill=(255, 255, 255, 255), anchor="mm")
    else:
        h1f = fit_font(d16, w1, 84, head_max_w)
        h2f = fit_font(d16, w3, 90, head_max_w)
        if w2:
            draw_stroked_text(d16, (54, 232), w1, h1f, (255, 253, 245, 255), stroke_width=12, anchor="lm")
            draw_stroked_text(d16, (54, 344), w2, h1f, theme["accent_word"], stroke_width=12, anchor="lm")
            draw_stroked_text(d16, (54, 460), w3, h2f, theme["accent_word"], stroke_width=13, anchor="lm")
        else:
            draw_stroked_text(d16, (54, 285), w1, h1f, (255, 253, 245, 255), stroke_width=12, anchor="lm")
            draw_stroked_text(d16, (54, 405), w3, h2f, theme["accent_word"], stroke_width=13, anchor="lm")
        if args.source:
            sf = load_font(26, heavy=False)
            sb = d16.textbbox((0, 0), args.source, font=sf)
            sw, sh = (sb[2] - sb[0]) + 38, (sb[3] - sb[1]) + 20
            d16.rounded_rectangle((56, 610, 56 + sw, 610 + sh), radius=18, fill=theme["pill_bg"], outline=theme["pill_outline"], width=2)
            d16.text((56 + sw // 2, 610 + sh // 2 - 1), args.source, font=sf, fill=theme["pill_text"], anchor="mm")
    c16.convert("RGB").save(out / "thumbnail-16x9.png", "PNG", optimize=True)

    # --- 9:16 (1080x1920) ---
    W9, H9 = 1080, 1920
    base9 = blend_two_backdrops(bg, bg2, W9, H9, "vertical", focus_x=args.bg_focus_x) if bg2 else cover_crop(bg, W9, H9, focus_x=args.bg_focus_x)
    c9 = add_vertical_scrim(base9, top_h=680, top_alpha=185, bot_h=440, bot_alpha=185)
    c9 = add_radial_glow(c9, cx=660, cy=1050, radius=360, color=theme["glow"], max_alpha=150)
    if hero:
        paste_scaled(c9, hero, target_h=args.hero_h_9, cx=args.hero_cx_9, bottom_y=args.hero_bottom_9, shadow=True, max_w=args.hero_maxw_9)
    if actor:
        paste_scaled(c9, actor, target_h=args.actor_h_9, cx=args.actor_cx_9, bottom_y=1665, shadow=True)
    if sparkle:
        sp9 = sparkle.resize((340, int(340 * sparkle.height / sparkle.width)), Image.Resampling.LANCZOS)
        c9.alpha_composite(sp9, (485, 650))

    d9 = ImageDraw.Draw(c9)
    if not args.clean and args.ep:
        pf9 = load_font(36, heavy=False)
        pt9 = f"{args.ep}  ·  {kicker}"
        bb9 = d9.textbbox((0, 0), pt9, font=pf9)
        pw9, ph9 = (bb9[2] - bb9[0]) + 72, (bb9[3] - bb9[1]) + 34
        px9, py9 = (W9 - pw9) // 2, 198
        d9.rounded_rectangle((px9, py9, px9 + pw9, py9 + ph9), radius=ph9 // 2, fill=theme["pill_bg"], outline=theme["pill_outline"], width=4)
        d9.text((W9 // 2, py9 + ph9 // 2 - 2), pt9, font=pf9, fill=theme["pill_text"], anchor="mm")

    y_top9 = 335 if args.clean else 430
    y_bot9 = 490 if args.clean else 568
    draw_stroked_text(d9, (W9 // 2, y_top9), top_line_9x16, fit_font(d9, top_line_9x16, 128 if args.clean else 112, W9 - 110, 52), (255, 253, 245, 255), stroke_fill=(26, 26, 46, 255), stroke_width=16, anchor="mm")
    draw_stroked_text(d9, (W9 // 2, y_bot9), bot_line_9x16, fit_font(d9, bot_line_9x16, 144 if args.clean else 124, W9 - 110, 52), theme["accent_word"], stroke_fill=(26, 26, 46, 255), stroke_width=18, anchor="mm")
    if args.clean and args.stat_badge:
        bf9 = load_font(54, heavy=True)
        bb9 = d9.textbbox((0, 0), args.stat_badge, font=bf9)
        bw9, bh9 = (bb9[2] - bb9[0]) + 56, (bb9[3] - bb9[1]) + 30
        bx9, by9 = (W9 - bw9) // 2, 608
        d9.rounded_rectangle((bx9, by9, bx9 + bw9, by9 + bh9), radius=22, fill=(210, 42, 24, 242), outline=(255, 215, 0, 255), width=4)
        d9.text((W9 // 2, by9 + bh9 // 2 - 2), args.stat_badge, font=bf9, fill=(255, 255, 255, 255), anchor="mm")
    c9.convert("RGB").save(out / "thumbnail-9x16.png", "PNG", optimize=True)

    print("DUAL_THUMBNAILS_OK:", out / "thumbnail-16x9.png", out / "thumbnail-9x16.png")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
