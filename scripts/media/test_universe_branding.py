#!/usr/bin/env python3
"""Regression checks for first-party seven-colour CAPITAL-AI Universe assets."""
from __future__ import annotations

import copy
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capital_ai_media import (
    DEFAULT_TOKEN_PATH, CORPORATE_LOGO_PATH, CORPORATE_LOGO_SHA256, MediaRenderError, RenderScene,
    _corporate_logo_bytes,
    load_brand_palette, render_brand_card, render_scene_frame,
)

from render_chart_learning import draw_universe_markers

REPO = Path(__file__).resolve().parents[2]
FAMILIES = ("cyan", "violet", "gold", "pink", "rose", "blue", "green")


class UniverseBrandTests(unittest.TestCase):
    def test_canonical_seven_colors_agree_with_hub(self):
        colors = load_brand_palette().universe_colors
        self.assertEqual(len(colors), 7)
        hub = (REPO / "shared" / "hub-branding.mjs").read_text(encoding="utf-8")
        for name, actual in zip(FAMILIES, colors):
            match = re.search(r"\b" + name + r":\s*'(#(?:[a-fA-F0-9]{6}))'", hub)
            self.assertIsNotNone(match, f"hub colour missing: {name}")
            self.assertEqual(actual.lower(), match.group(1).lower())

    def test_missing_invalid_or_duplicate_colors_fail_closed(self):
        original = json.loads(DEFAULT_TOKEN_PATH.read_text(encoding="utf-8"))
        variants = []
        missing = copy.deepcopy(original)
        del missing["color"]["universe"]["green"]
        variants.append(missing)
        invalid = copy.deepcopy(original)
        invalid["color"]["universe"]["gold"]["$value"] = "not-a-color"
        variants.append(invalid)
        duplicate = copy.deepcopy(original)
        duplicate["color"]["universe"]["green"]["$value"] = original["color"]["universe"]["cyan"]["$value"]
        variants.append(duplicate)
        wrong_valid = copy.deepcopy(original)
        wrong_valid["color"]["universe"]["green"]["$value"] = "#FFFFFF"
        variants.append(wrong_valid)
        with tempfile.TemporaryDirectory() as tmp:
            token_file = Path(tmp) / "bad.json"
            for token in variants:
                token_file.write_text(json.dumps(token), encoding="utf-8")
                with self.assertRaisesRegex(MediaRenderError, r"UNIVERSE_PALETTE_"):
                    load_brand_palette(token_file)

    def test_alternative_token_file_cannot_change_render_contract(self):
        original = json.loads(DEFAULT_TOKEN_PATH.read_text(encoding="utf-8"))
        changes = (
            (("color", "background", "$value"), "#FFFFFF"),
            (("color", "foreground", "$value"), "#02050E"),
            (("color", "brand", "primary", "$value"), "#FFFFFF"),
            (("color", "print", "textPrimary", "$value"), "#000000"),
            (("publishReady",), True),
            (("universeDesign", "publicationAuthority"), "PUBLISH"),
            (("schemaVersion",), "OTHER"),
            (("authority", "logo"), "customer.jpg"),
        )
        with tempfile.TemporaryDirectory() as tmp:
            token_file = Path(tmp) / "tokens.json"
            token_file.write_text(json.dumps(original), encoding="utf-8")
            self.assertEqual(load_brand_palette(token_file), load_brand_palette())
            for path, replacement in changes:
                with self.subTest(path=path):
                    changed = copy.deepcopy(original)
                    node = changed
                    for key in path[:-1]:
                        node = node[key]
                    node[path[-1]] = replacement
                    token_file.write_text(json.dumps(changed), encoding="utf-8")
                    with self.assertRaisesRegex(MediaRenderError, r"UNIVERSE_PALETTE_(CANONICAL|CONTRACT)_MISMATCH"):
                        load_brand_palette(token_file)

    def test_corporate_logo_binding_rejects_customer_replacement(self):
        import hashlib
        data = _corporate_logo_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), CORPORATE_LOGO_SHA256)
        self.assertEqual(data, CORPORATE_LOGO_PATH.read_bytes())
        with tempfile.TemporaryDirectory() as tmp:
            fake = Path(tmp) / "fake.jpg"
            Image.new("RGB", (100, 100), "#FFFFFF").save(fake)
            palette = load_brand_palette()
            with self.assertRaisesRegex(MediaRenderError, "CORPORATE_LOGO_DIGEST_MISMATCH"):
                render_scene_frame(RenderScene("Test", "Test", 5), output_path=Path(tmp) / "frame.png",
                    palette=palette, scene_index=1, scene_count=1, logo_path=fake)
            with self.assertRaisesRegex(MediaRenderError, "CORPORATE_LOGO_DIGEST_MISMATCH"):
                render_brand_card(output_path=Path(tmp) / "card.png", width=1280, height=720,
                    title="Test", subtitle="Test", disclaimer="Test", palette=palette, logo_path=fake)

    def test_chart_learning_illustration_has_seven_hues(self):
        palette = load_brand_palette()
        image = Image.new("RGB", (1200, 675), palette.background)
        draw_universe_markers(ImageDraw.Draw(image), palette)
        for index, hue in enumerate(palette.universe_colors):
            self.assertEqual(
                image.getpixel((894 + index * 42, 657)),
                tuple(bytes.fromhex(hue[1:])),
            )

    def assert_spectrum_rail(self, image_path: Path, colors: tuple[str, ...]):
        with Image.open(image_path) as image:
            image = image.convert("RGB")
            width, height = image.size
            marker_width = max(12, width // 36)
            step = max(marker_width + 10, (width - 64) // 7)
            y = max(12, height // 30) + 2
            for index, color in enumerate(colors):
                x = 32 + index * step + marker_width // 2
                actual = image.getpixel((x, y))
                expected = tuple(bytes.fromhex(color[1:]))
                self.assertEqual(actual, expected, f"missing visible {FAMILIES[index]} in {image_path}")

    def test_both_image_and_video_frame_render_all_seven_colors(self):
        palette = load_brand_palette()
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            card = folder / "landscape.png"
            frame = folder / "portrait-frame.png"
            render_brand_card(
                output_path=card, width=1280, height=720,
                title="Datenuniversum", subtitle="Quellen und Analyse",
                disclaimer="Bildungsinhalt, keine Anlageberatung.",
                palette=palette,
            )
            render_scene_frame(
                RenderScene(title="Sieben Farben", body="Eine eigene Datenwelt", duration_seconds=5),
                output_path=frame, palette=palette, scene_index=1, scene_count=1,
            )
            self.assert_spectrum_rail(card, palette.universe_colors)
            self.assert_spectrum_rail(frame, palette.universe_colors)
            for width, height in [(1080, 1080), (1080, 1920)]:
                path = folder / f"brand-{width}x{height}.png"
                render_brand_card(
                    output_path=path, width=width, height=height,
                    title="Universe", subtitle="Sieben spektrale Markenfarben",
                    disclaimer="Nur ein deterministischer Entwurf",
                    palette=palette,
                )
                self.assert_spectrum_rail(path, palette.universe_colors)


if __name__ == "__main__":
    unittest.main()
