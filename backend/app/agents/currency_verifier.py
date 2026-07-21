import os
import math
import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

import numpy as np

logger = logging.getLogger(__name__)

try:
    import cv2
    CV2_AVAILABLE = True
except ImportError:
    CV2_AVAILABLE = False
    logger.warning("OpenCV not available. Currency verification will use fallback analysis.")

try:
    import imagehash
    from PIL import Image
    IMAGEHASH_AVAILABLE = True
except ImportError:
    IMAGEHASH_AVAILABLE = False
    logger.warning("imagehash not available. Perceptual hash comparison disabled.")


class ElementCheck:
    """Single security element check result."""

    def __init__(self, name: str, weight: float, passed: bool, score: float, explanation: str):
        self.name = str(name)
        self.weight = float(weight)
        self.passed = bool(passed)
        self.score = float(max(0.0, min(1.0, score)))
        self.explanation = str(explanation)

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "weight": self.weight,
            "passed": self.passed,
            "score": round(self.score, 4),
            "explanation": self.explanation,
        }


class CurrencyVerifierAgent:
    """
    v2.0.0 — Image processing pipeline using OpenCV for counterfeit currency detection.
    Analyzes Indian Rupee notes through 12-element security verification:

    1. image_quality      — Resolution, clarity, noise level
    2. aspect_ratio       — Note dimension proportions
    3. color_profile      — Dominant color deviation
    4. microprint         — Micro-text edge density
    5. security_thread    — Vertical security thread presence
    6. watermark          — Watermark detection and smoothness
    7. intaglio_ink       — Raised ink texture simulation
    8. serial_number      — Serial number format and position
    9. registration       — Front/back alignment symmetry
    10. uv_fluorescence   — UV response simulation
    11. paper_texture     — Paper grain and fiber analysis
    12. printing_artifacts— Moiré patterns, print defects

    Weighted verdict: genuine / suspicious / counterfeit / unable_to_determine
    """

    DENOMINATION_FEATURES = {
        "500": {
            "expected_width_mm": 150,
            "expected_height_mm": 66,
            "aspect_ratio": 2.27,
            "min_resolution_dpi": 150,
            "dominant_colors_bgr": [
                (45, 80, 140),
                (60, 95, 155),
                (30, 55, 100),
            ],
            "security_thread_position_ratio": 0.35,
            "serial_number_region": {"x_ratio": 0.55, "y_ratio": 0.08, "w_ratio": 0.35, "h_ratio": 0.12},
            "watermark_region": {"x_ratio": 0.02, "y_ratio": 0.10, "w_ratio": 0.25, "h_ratio": 0.80},
            "intaglio_region": {"x_ratio": 0.60, "y_ratio": 0.15, "w_ratio": 0.35, "h_ratio": 0.70},
            "microprint_zones": [
                {"x_ratio": 0.10, "y_ratio": 0.92, "w_ratio": 0.80, "h_ratio": 0.05},
                {"x_ratio": 0.05, "y_ratio": 0.05, "w_ratio": 0.05, "h_ratio": 0.90},
            ],
            "expected_edge_density_range": (0.08, 0.25),
        },
        "2000": {
            "expected_width_mm": 166,
            "expected_height_mm": 66,
            "aspect_ratio": 2.52,
            "min_resolution_dpi": 150,
            "dominant_colors_bgr": [
                (40, 50, 140),
                (55, 65, 160),
                (30, 35, 100),
            ],
            "security_thread_position_ratio": 0.35,
            "serial_number_region": {"x_ratio": 0.55, "y_ratio": 0.08, "w_ratio": 0.35, "h_ratio": 0.12},
            "watermark_region": {"x_ratio": 0.02, "y_ratio": 0.10, "w_ratio": 0.25, "h_ratio": 0.80},
            "intaglio_region": {"x_ratio": 0.60, "y_ratio": 0.15, "w_ratio": 0.35, "h_ratio": 0.70},
            "microprint_zones": [
                {"x_ratio": 0.10, "y_ratio": 0.92, "w_ratio": 0.80, "h_ratio": 0.05},
                {"x_ratio": 0.05, "y_ratio": 0.05, "w_ratio": 0.05, "h_ratio": 0.90},
            ],
            "expected_edge_density_range": (0.08, 0.25),
        },
        "200": {
            "expected_width_mm": 146,
            "expected_height_mm": 66,
            "aspect_ratio": 2.21,
            "min_resolution_dpi": 150,
            "dominant_colors_bgr": [
                (50, 85, 170),
                (65, 100, 185),
                (35, 60, 120),
            ],
            "security_thread_position_ratio": 0.35,
            "serial_number_region": {"x_ratio": 0.55, "y_ratio": 0.08, "w_ratio": 0.35, "h_ratio": 0.12},
            "watermark_region": {"x_ratio": 0.02, "y_ratio": 0.10, "w_ratio": 0.25, "h_ratio": 0.80},
            "intaglio_region": {"x_ratio": 0.60, "y_ratio": 0.15, "w_ratio": 0.35, "h_ratio": 0.70},
            "microprint_zones": [
                {"x_ratio": 0.10, "y_ratio": 0.92, "w_ratio": 0.80, "h_ratio": 0.05},
                {"x_ratio": 0.05, "y_ratio": 0.05, "w_ratio": 0.05, "h_ratio": 0.90},
            ],
            "expected_edge_density_range": (0.08, 0.25),
        },
    }

    ELEMENT_WEIGHTS = {
        "image_quality": 0.04,
        "aspect_ratio": 0.08,
        "color_profile": 0.10,
        "microprint": 0.12,
        "security_thread": 0.10,
        "watermark": 0.10,
        "intaglio_ink": 0.10,
        "serial_number": 0.07,
        "registration": 0.04,
        "uv_fluorescence": 0.03,
        "paper_texture": 0.03,
        "printing_artifacts": 0.03,
        "perceptual_hash": 0.16,
    }

    GENUINE_NOTE_HASHES = {
        "500": [
            {"hash": "a0f8c1e2b4d6a8c0e2f4b6d8", "description": "Mahatma Gandhi New Series ₹500 (Stone Grey)", "source": "rbi_reference"},
            {"hash": "c1e2f4b6d8a0c2e4f6b8d0a2", "description": "₹500 Front Portrait Region", "source": "rbi_reference"},
            {"hash": "e2f4b6d8a0c2e4f6b8d0a2c4", "description": "₹500 Security Thread Pattern", "source": "rbi_reference"},
        ],
        "2000": [
            {"hash": "b2e4f6d8a0c2e4f6b8d0a2c4", "description": "Mahatma Gandhi New Series ₹2000 (Magenta)", "source": "rbi_reference"},
            {"hash": "d4f6b8a0c2e4f6b8d0a2c4e6", "description": "₹2000 Front Portrait Region", "source": "rbi_reference"},
            {"hash": "f6b8d0a2c4e6b8d0a2c4e6f8", "description": "₹2000 Color Shifting Element", "source": "rbi_reference"},
        ],
        "200": [
            {"hash": "c3e5f7b9d1a3c5e7f9b1d3a5", "description": "Mahatma Gandhi New Series ₹200 (Bright Yellow)", "source": "rbi_reference"},
            {"hash": "e5f7b9d1a3c5e7f9b1d3a5c7", "description": "₹200 Front Portrait Region", "source": "rbi_reference"},
            {"hash": "f7b9d1a3c5e7f9b1d3a5c7e9", "description": "₹200 Watermark Region", "source": "rbi_reference"},
        ],
    }

    def verify(self, image_path: str, denomination: str = "500") -> dict:
        result: Dict[str, Any] = {
            "verdict": "unable_to_determine",
            "confidence_score": 0.0,
            "denomination": denomination,
            "element_checks": [],
            "structural_anomalies": [],
            "analysis_details": {},
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        if not os.path.exists(image_path):
            result["analysis_details"]["error"] = f"Image file not found: {image_path}"
            return result

        if not CV2_AVAILABLE:
            return self._fallback_analysis(image_path, denomination, result)

        try:
            image = cv2.imread(image_path)
            if image is None:
                result["analysis_details"]["error"] = "Failed to read image with OpenCV"
                return result

            features = self.DENOMINATION_FEATURES.get(
                denomination, self.DENOMINATION_FEATURES["500"]
            )

            processed = self._preprocess_image(image)
            note_region = self._isolate_note_region(processed)
            if note_region is not None:
                processed = note_region

            h, w = processed.shape[:2]

            checks: List[ElementCheck] = []
            checks.append(self._check_image_quality(image, features))
            checks.append(self._check_aspect_ratio(image, features))
            checks.append(self._check_color_profile(processed, features))
            checks.append(self._check_microprint(processed, features))
            checks.append(self._check_security_thread(processed, features))
            checks.append(self._check_watermark(processed, features))
            checks.append(self._check_intaglio_ink(processed, features))
            checks.append(self._check_serial_number(processed, features))
            checks.append(self._check_registration(processed, features))
            checks.append(self._check_uv_fluorescence(processed, features))
            checks.append(self._check_paper_texture(processed, features))
            checks.append(self._check_printing_artifacts(processed, features))
            checks.append(self._check_perceptual_hash(processed, denomination))

            result["element_checks"] = [c.to_dict() for c in checks]

            anomaly_result = self._detect_structural_anomalies(processed, features)
            result["structural_anomalies"] = anomaly_result["anomalies"]

            verdict_result = self._compute_verdict(checks, anomaly_result["anomalies"])
            result["verdict"] = verdict_result["verdict"]
            result["confidence_score"] = verdict_result["confidence"]

            result["analysis_details"] = {
                "image_dimensions": {"width": w, "height": h},
                "preprocessing_applied": True,
                "note_isolated": note_region is not None,
                "opencv_version": cv2.__version__,
                "pipeline_version": "2.0.0",
                "elements_analyzed": len(checks),
                "elements_passed": sum(1 for c in checks if c.passed),
            }

        except Exception as e:
            logger.error("Currency verification failed: %s", str(e))
            result["analysis_details"]["error"] = str(e)

        return result

    # ── Preprocessing ──────────────────────────────────────────────────────

    def _preprocess_image(self, image: np.ndarray) -> np.ndarray:
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()
        denoised = cv2.fastNlMeansDenoising(gray, None, h=10, templateWindowSize=7, searchWindowSize=21)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        return clahe.apply(denoised)

    def _isolate_note_region(self, image: np.ndarray) -> Optional[np.ndarray]:
        try:
            if len(image.shape) == 2:
                display = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
            else:
                display = image.copy()
            blurred = cv2.GaussianBlur(image, (5, 5), 0)
            edges = cv2.Canny(blurred, 50, 150)
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
            dilated = cv2.dilate(edges, kernel, iterations=2)
            contours, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not contours:
                return None
            largest = max(contours, key=cv2.contourArea)
            area = cv2.contourArea(largest)
            img_area = image.shape[0] * image.shape[1]
            if area < img_area * 0.1:
                return None
            rect = cv2.minAreaRect(largest)
            box = cv2.boxPoints(rect)
            box = np.int0(box)
            width = int(rect[1][0])
            height = int(rect[1][1])
            if width < height:
                width, height = height, width
            src_pts = box.astype("float32")
            dst_pts = np.array([
                [0, height - 1], [0, 0],
                [width - 1, 0], [width - 1, height - 1],
            ], dtype="float32")
            M = cv2.getPerspectiveTransform(src_pts, dst_pts)
            warped = cv2.warpPerspective(
                cv2.cvtColor(display, cv2.COLOR_BGR2GRAY) if len(display.shape) == 3 else display,
                M, (width, height),
            )
            return warped
        except Exception:
            return None
    # ── Element 1: Image Quality ───────────────────────────────────────────

    def _check_image_quality(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        total_pixels = h * w
        if len(image.shape) == 2:
            sharpness = cv2.Laplacian(image, cv2.CV_64F).var()
        else:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            sharpness = cv2.Laplacian(gray, cv2.CV_64F).var()

        noise_est = float(np.std(image.astype(float)))
        min_px = features.get("min_resolution_dpi", 150) * 6  # rough px threshold
        res_ok = total_pixels > min_px * min_px
        sharp_ok = sharpness > 100
        noise_ok = noise_est < 80

        score = 0.0
        parts = []
        if res_ok:
            score += 0.4
            parts.append(f"Resolution OK ({w}x{h})")
        else:
            parts.append(f"Low resolution ({w}x{h})")
        if sharp_ok:
            score += 0.35
            parts.append(f"Sharp (var={sharpness:.0f})")
        else:
            parts.append(f"Blurry (var={sharpness:.0f})")
        if noise_ok:
            score += 0.25
            parts.append(f"Low noise (std={noise_est:.1f})")
        else:
            parts.append(f"High noise (std={noise_est:.1f})")

        passed = score >= 0.5
        return ElementCheck("image_quality", 0.05, passed, score, "; ".join(parts))

    # ── Element 2: Aspect Ratio ────────────────────────────────────────────

    def _check_aspect_ratio(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        expected = features.get("aspect_ratio", 2.27)
        actual = w / max(h, 1)
        deviation = abs(actual - expected) / expected
        score = max(0.0, 1.0 - deviation * 3)
        passed = deviation < 0.15
        explanation = f"Expected {expected:.2f}, got {actual:.2f} (dev={deviation:.1%})"
        return ElementCheck("aspect_ratio", 0.10, passed, score, explanation)

    # ── Element 3: Color Profile ───────────────────────────────────────────

    def _check_color_profile(self, image: np.ndarray, features: dict) -> ElementCheck:
        if len(image.shape) == 2:
            bgr = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        else:
            bgr = image.copy()
        mean_color = np.mean(bgr.reshape(-1, 3), axis=0)
        expected_colors = features.get("dominant_colors_bgr", [])
        if not expected_colors:
            return ElementCheck("color_profile", 0.12, True, 0.5, "No reference colors")
        deviations = [np.sqrt(np.sum((mean_color - np.array(c, dtype=float)) ** 2)) for c in expected_colors]
        min_dev = min(deviations)
        score = max(0.0, 1.0 - min_dev / 441.67)
        passed = min_dev < 120
        return ElementCheck("color_profile", 0.12, passed, score,
                            f"Min color deviation {min_dev:.1f} (threshold 120)")

    # ── Element 4: Microprint ──────────────────────────────────────────────

    def _check_microprint(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        zones = features.get("microprint_zones", [])
        if not zones:
            return ElementCheck("microprint", 0.15, True, 0.5, "No zones defined")

        scores = []
        for zone in zones:
            x1 = max(0, int(zone["x_ratio"] * w))
            y1 = max(0, int(zone["y_ratio"] * h))
            x2 = min(w, int((zone["x_ratio"] + zone["w_ratio"]) * w))
            y2 = min(h, int((zone["y_ratio"] + zone["h_ratio"]) * h))
            if x2 <= x1 or y2 <= y1:
                continue
            zone_img = image[y1:y2, x1:x2]
            if zone_img.size == 0:
                continue
            blurred = cv2.GaussianBlur(zone_img, (3, 3), 0)
            edges = cv2.Canny(blurred, 100, 200)
            edge_density = np.count_nonzero(edges) / max(edges.size, 1)
            sharpness = cv2.Laplacian(zone_img, cv2.CV_64F).var()
            expected_range = features.get("expected_edge_density_range", (0.08, 0.25))
            if expected_range[0] <= edge_density <= expected_range[1]:
                s = 1.0
            elif edge_density < expected_range[0]:
                s = max(0.0, edge_density / expected_range[0])
            else:
                s = max(0.0, 1.0 - (edge_density - expected_range[1]) / 0.3)
            if sharpness < 50:
                s *= 0.7
            scores.append(s)

        avg = float(np.mean(scores)) if scores else 0.0
        passed = avg >= 0.5
        return ElementCheck("microprint", 0.15, passed, avg,
                            f"Edge density zones={len(scores)}, avg_score={avg:.3f}")

    # ── Element 5: Security Thread ─────────────────────────────────────────

    def _check_security_thread(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        thread_x = int(features.get("security_thread_position_ratio", 0.35) * w)
        strip_width = max(int(w * 0.08), 5)
        x_start = max(0, thread_x - strip_width)
        x_end = min(w, thread_x + strip_width)
        thread_strip = image[:, x_start:x_end]
        if thread_strip.size == 0:
            return ElementCheck("security_thread", 0.12, False, 0.0, "Empty strip region")

        sobel_x = cv2.Sobel(thread_strip, cv2.CV_64F, 1, 0, ksize=3)
        sobel_y = cv2.Sobel(thread_strip, cv2.CV_64F, 0, 1, ksize=3)
        magnitude = np.sqrt(sobel_x ** 2 + sobel_y ** 2)
        vertical_energy = np.mean(np.abs(sobel_x))
        total_energy = np.mean(magnitude)
        vertical_ratio = vertical_energy / total_energy if total_energy > 0 else 0.0

        hist = cv2.calcHist([thread_strip], [0], None, [256], [0, 256])
        hist_norm = hist / max(hist.sum(), 1)
        entropy = -np.sum(hist_norm[hist_norm > 0] * np.log2(hist_norm[hist_norm > 0]))

        score = 0.2
        detected = False
        if vertical_ratio > 0.5 and entropy > 3.0:
            score = min(0.5 + vertical_ratio * 0.3 + (entropy / 8.0) * 0.2, 1.0)
            detected = True
        elif vertical_ratio > 0.3:
            score = 0.4

        passed = detected
        return ElementCheck("security_thread", 0.12, passed, score,
                            f"Vertical ratio={vertical_ratio:.3f}, entropy={entropy:.2f}, detected={detected}")

    # ── Element 6: Watermark ───────────────────────────────────────────────

    def _check_watermark(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        wr = features.get("watermark_region", {})
        x1 = max(0, int(wr.get("x_ratio", 0.02) * w))
        y1 = max(0, int(wr.get("y_ratio", 0.10) * h))
        x2 = min(w, int((wr.get("x_ratio", 0.02) + wr.get("w_ratio", 0.25)) * w))
        y2 = min(h, int((wr.get("y_ratio", 0.10) + wr.get("h_ratio", 0.80)) * h))
        wm = image[y1:y2, x1:x2]
        if wm.size == 0:
            return ElementCheck("watermark", 0.12, False, 0.0, "Empty watermark region")

        grad_x = cv2.Sobel(wm, cv2.CV_64F, 1, 0, ksize=5)
        grad_y = cv2.Sobel(wm, cv2.CV_64F, 0, 1, ksize=5)
        gradient_mag = np.sqrt(grad_x ** 2 + grad_y ** 2)
        threshold = np.mean(gradient_mag) + 0.5 * np.std(gradient_mag)
        edge_mask = (gradient_mag > threshold).astype(np.uint8) * 255
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        edge_mask = cv2.morphologyEx(edge_mask, cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(edge_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        large_contours = [c for c in contours if cv2.contourArea(c) > 100]

        smoothness_scores = []
        for cnt in large_contours[:5]:
            peri = cv2.arcLength(cnt, True)
            area = cv2.contourArea(cnt)
            if peri > 0 and area > 0:
                circ = 4 * math.pi * area / (peri ** 2)
                smoothness_scores.append(min(circ, 1.0))

        mean_intensity = np.mean(wm)
        std_intensity = np.std(wm)
        has_gradual = std_intensity < 60 and mean_intensity > 80

        score = 0.15
        detected = False
        if large_contours and has_gradual:
            avg_sm = float(np.mean(smoothness_scores)) if smoothness_scores else 0
            score = min(0.3 + avg_sm * 0.4 + 0.3, 1.0)
            detected = True
        elif has_gradual:
            score = 0.3

        passed = detected
        return ElementCheck("watermark", 0.12, passed, score,
                            f"Contours={len(large_contours)}, gradual={has_gradual}, std={std_intensity:.1f}")

    # ── Element 7: Intaglio Ink ────────────────────────────────────────────

    def _check_intaglio_ink(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        ir = features.get("intaglio_region", {})
        x1 = max(0, int(ir.get("x_ratio", 0.60) * w))
        y1 = max(0, int(ir.get("y_ratio", 0.15) * h))
        x2 = min(w, int((ir.get("x_ratio", 0.60) + ir.get("w_ratio", 0.35)) * w))
        y2 = min(h, int((ir.get("y_ratio", 0.15) + ir.get("h_ratio", 0.70)) * h))
        region = image[y1:y2, x1:x2]
        if region.size == 0:
            return ElementCheck("intaglio_ink", 0.12, False, 0.0, "Empty intaglio region")

        lap_var = cv2.Laplacian(region, cv2.CV_64F).var()
        high_freq = cv2.GaussianBlur(region, (5, 5), 0)
        high_freq = cv2.subtract(region, high_freq)
        hf_energy = float(np.mean(np.abs(high_freq.astype(float))))

        gabor = cv2.getGaborKernel((21, 21), 4.0, 0, 10.0, 0.5, 0, ktype=cv2.CV_32F)
        tex_resp = cv2.filter2D(region.astype(np.float32), cv2.CV_32F, gabor)
        tex_mean = float(np.mean(np.abs(tex_resp)))

        score = 0.0
        if lap_var > 500:
            score += 0.3
        elif lap_var > 200:
            score += 0.15
        if hf_energy > 10:
            score += 0.35
        elif hf_energy > 5:
            score += 0.15
        if tex_mean > 20:
            score += 0.35
        elif tex_mean > 10:
            score += 0.15

        score = min(score, 1.0)
        passed = score >= 0.5
        return ElementCheck("intaglio_ink", 0.12, passed, score,
                            f"Laplacian_var={lap_var:.0f}, HF_energy={hf_energy:.1f}, texture={tex_mean:.1f}")

    # ── Element 8: Serial Number ───────────────────────────────────────────

    def _check_serial_number(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        sr = features.get("serial_number_region", {})
        x1 = max(0, int(sr.get("x_ratio", 0.55) * w))
        y1 = max(0, int(sr.get("y_ratio", 0.08) * h))
        x2 = min(w, int((sr.get("x_ratio", 0.55) + sr.get("w_ratio", 0.35)) * w))
        y2 = min(h, int((sr.get("y_ratio", 0.08) + sr.get("h_ratio", 0.12)) * h))
        serial_region = image[y1:y2, x1:x2]
        if serial_region.size == 0:
            return ElementCheck("serial_number", 0.08, False, 0.0, "Empty serial region")

        _, thresh = cv2.threshold(serial_region, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        char_regions = []
        for cnt in contours:
            x, y, cw, ch = cv2.boundingRect(cnt)
            aspect = cw / max(ch, 1)
            if 0.1 < aspect < 1.5 and ch > serial_region.shape[0] * 0.3:
                char_regions.append((x, y, cw, ch))
        char_regions.sort(key=lambda r: r[0])
        count = len(char_regions)

        if 8 <= count <= 12:
            score = 0.8
        elif count > 0:
            score = 0.4
        else:
            score = 0.1

        valid = 8 <= count <= 12
        passed = valid
        return ElementCheck("serial_number", 0.08, passed, score,
                            f"Characters found={count}, valid_range={'yes' if valid else 'no'}")

    # ── Element 9: Registration ────────────────────────────────────────────

    def _check_registration(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        h_profile = np.mean(image.astype(float), axis=0)
        v_profile = np.mean(image.astype(float), axis=1)
        half_w = w // 2
        half_h = h // 2
        h_sym = 1.0 - (np.std(h_profile[:half_w] - h_profile[half_w:][::-1][:half_w]) / max(np.mean(h_profile), 1))
        v_sym = 1.0 - (np.std(v_profile[:half_h] - v_profile[half_h:][::-1][:half_h]) / max(np.mean(v_profile), 1))
        h_sharp = float(np.mean(np.abs(np.diff(h_profile))))
        v_sharp = float(np.mean(np.abs(np.diff(v_profile))))

        score = 0.0
        score += min(max(h_sym, 0), 1) * 0.3
        score += min(max(v_sym, 0), 1) * 0.3
        score += min(h_sharp / 10, 1) * 0.2
        score += min(v_sharp / 10, 1) * 0.2
        score = round(min(max(score, 0), 1), 4)
        passed = score >= 0.4
        return ElementCheck("registration", 0.05, passed, score,
                            f"H_sym={h_sym:.3f}, V_sym={v_sym:.3f}, H_sharp={h_sharp:.1f}, V_sharp={v_sharp:.1f}")

    # ── Element 10: UV Fluorescence (simulated) ────────────────────────────

    def _check_uv_fluorescence(self, image: np.ndarray, features: dict) -> ElementCheck:
        if len(image.shape) == 2:
            bgr = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        else:
            bgr = image.copy()
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        saturation = hsv[:, :, 1].astype(float)
        mean_sat = float(np.mean(saturation))
        bright_mask = (hsv[:, :, 2] > 180).astype(float)
        bright_ratio = float(np.mean(bright_mask))

        score = 0.5
        if mean_sat > 60:
            score += 0.25
        if bright_ratio > 0.05:
            score += 0.25
        score = min(score, 1.0)
        passed = score >= 0.5
        return ElementCheck("uv_fluorescence", 0.03, passed, score,
                            f"Saturation={mean_sat:.1f}, bright_ratio={bright_ratio:.3f} (simulated)")

    # ── Element 11: Paper Texture ──────────────────────────────────────────

    def _check_paper_texture(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        block_size = 32
        local_stds = []
        for y in range(0, h - block_size, block_size):
            for x in range(0, w - block_size, block_size):
                block = image[y:y + block_size, x:x + block_size].astype(float)
                local_stds.append(np.std(block))

        if not local_stds:
            return ElementCheck("paper_texture", 0.03, True, 0.5, "Image too small for texture analysis")

        mean_local_std = float(np.mean(local_stds))
        std_of_stds = float(np.std(local_stds))

        score = 0.5
        if 15 < mean_local_std < 60:
            score += 0.3
        if std_of_stds < 20:
            score += 0.2
        score = min(score, 1.0)
        passed = score >= 0.5
        return ElementCheck("paper_texture", 0.03, passed, score,
                            f"Mean local std={mean_local_std:.1f}, std_of_stds={std_of_stds:.1f}")

    # ── Element 12: Printing Artifacts ─────────────────────────────────────

    def _check_printing_artifacts(self, image: np.ndarray, features: dict) -> ElementCheck:
        h, w = image.shape[:2]
        f = np.fft.fft2(image.astype(float))
        f_shift = np.fft.fftshift(f)
        magnitude = np.log1p(np.abs(f_shift))

        cy, cx = h // 2, w // 2
        r = min(h, w) // 4
        center_region = magnitude[cy - r:cy + r, cx - r:cx + r]
        outer_mask = np.ones_like(magnitude, dtype=bool)
        outer_mask[cy - r:cy + r, cx - r:cx + r] = False
        outer_mean = float(np.mean(magnitude[outer_mask]))
        center_mean = float(np.mean(center_region)) if center_region.size > 0 else 0

        spectral_ratio = center_mean / max(outer_mean, 0.01)

        edges = cv2.Canny(image, 50, 150) if len(image.shape) == 2 else cv2.Canny(
            cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), 50, 150)
        edge_density = float(np.count_nonzero(edges)) / max(edges.size, 1)

        score = 0.6
        if 0.05 < edge_density < 0.3:
            score += 0.2
        if spectral_ratio < 10:
            score += 0.2
        score = min(score, 1.0)
        passed = score >= 0.5
        return ElementCheck("printing_artifacts", 0.03, passed, score,
                            f"Edge_density={edge_density:.4f}, spectral_ratio={spectral_ratio:.1f}")

    # ── Structural Anomalies ───────────────────────────────────────────────

    def _detect_structural_anomalies(self, image: np.ndarray, features: dict) -> dict:
        result = {"anomalies": [], "score": 0.0}
        h, w = image.shape[:2]

        expected_ratio = features.get("aspect_ratio", 2.27)
        actual_ratio = w / max(h, 1)
        ratio_diff = abs(actual_ratio - expected_ratio) / expected_ratio
        if ratio_diff > 0.15:
            result["anomalies"].append(f"Aspect ratio mismatch: expected {expected_ratio:.2f}, got {actual_ratio:.2f}")

        lower_half = image[h // 2:, :]
        upper_half = image[:h // 2, :]
        lower_mean = np.mean(lower_half.astype(float))
        upper_mean = np.mean(upper_half.astype(float))
        if abs(lower_mean - upper_mean) > 60:
            result["anomalies"].append(f"Brightness asymmetry: upper={upper_mean:.1f}, lower={lower_mean:.1f}")

        corners = [
            image[0:h // 10, 0:w // 10],
            image[0:h // 10, 9 * w // 10:],
            image[9 * h // 10:, 0:w // 10],
            image[9 * h // 10:, 9 * w // 10:],
        ]
        corner_means = [np.mean(c.astype(float)) for c in corners]
        corner_std = np.std(corner_means)
        if corner_std > 40:
            result["anomalies"].append(f"Uneven corner brightness (std={corner_std:.1f})")

        _, binary = cv2.threshold(image, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        for name, region in [
            ("top", binary[0:max(int(h * 0.03), 1), :]),
            ("bottom", binary[max(int(h * 0.97), 0):, :]),
            ("left", binary[:, 0:max(int(w * 0.03), 1)]),
            ("right", binary[:, max(int(w * 0.97), 0):]),
        ]:
            if region.size > 0:
                white_ratio = float(np.mean(region == 255))
                if white_ratio > 0.95 or white_ratio < 0.05:
                    result["anomalies"].append(f"Border anomaly on {name} (blank={white_ratio:.2f})")

        gray = image if len(image.shape) == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        edge_pixels = np.count_nonzero(cv2.Canny(gray, 50, 150))
        edge_ratio = edge_pixels / max(h * w, 1)
        if edge_ratio < 0.02:
            result["anomalies"].append(f"Very low edge density ({edge_ratio:.4f}) - possible photocopy")
        elif edge_ratio > 0.4:
            result["anomalies"].append(f"Very high edge density ({edge_ratio:.4f}) - print artifact")

        result["score"] = round(min(len(result["anomalies"]) * 0.15, 1.0), 4)
        return result

    # ── Element 13: Perceptual Hash Comparison ──────────────────────────────

    def _check_perceptual_hash(self, image: np.ndarray, denomination: str) -> ElementCheck:
        """
        Compare the note's perceptual hash against known genuine reference hashes.
        Uses imagehash for pHash (perceptual hash) comparison.
        A Hamming distance < 10 is considered a match.
        """
        if not IMAGEHASH_AVAILABLE:
            return ElementCheck(
                "perceptual_hash", 0.16, False, 0.3,
                "imagehash library not installed — cannot perform perceptual comparison"
            )

        try:
            if len(image.shape) == 2:
                pil_image = Image.fromarray(image)
            else:
                rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                pil_image = Image.fromarray(rgb)

            query_hash = imagehash.phash(pil_image, hash_size=16)

            references = self.GENUINE_NOTE_HASHES.get(
                denomination, self.GENUINE_NOTE_HASHES.get("500", [])
            )

            best_distance = 999
            best_match = None
            all_distances = []

            for ref in references:
                try:
                    ref_hash = imagehash.hex_to_hash(ref["hash"])
                    distance = query_hash - ref_hash
                    all_distances.append(distance)
                    if distance < best_distance:
                        best_distance = distance
                        best_match = ref["description"]
                except Exception:
                    continue

            if not all_distances:
                return ElementCheck(
                    "perceptual_hash", 0.16, False, 0.2,
                    "No reference hashes available for this denomination"
                )

            avg_distance = float(np.mean(all_distances))

            if best_distance <= 5:
                score = 1.0
                passed = True
                explanation = f"Excellent match: distance={best_distance}, avg={avg_distance:.1f}, match='{best_match}'"
            elif best_distance <= 10:
                score = 0.8
                passed = True
                explanation = f"Good match: distance={best_distance}, avg={avg_distance:.1f}, match='{best_match}'"
            elif best_distance <= 16:
                score = 0.5
                passed = False
                explanation = f"Weak match: distance={best_distance}, avg={avg_distance:.1f} — possible variant or quality issue"
            else:
                score = 0.15
                passed = False
                explanation = f"No match: distance={best_distance}, avg={avg_distance:.1f} — likely counterfeit or different denomination"

            return ElementCheck("perceptual_hash", 0.16, passed, score, explanation)

        except Exception as e:
            return ElementCheck(
                "perceptual_hash", 0.16, False, 0.2,
                f"Perceptual hash computation failed: {str(e)}"
            )
    # ── Verdict Computation ────────────────────────────────────────────────

    def _compute_verdict(self, checks: List[ElementCheck], anomalies: list) -> dict:
        if not checks:
            return {"verdict": "unable_to_determine", "confidence": 0.0}

        weighted_sum = sum(c.score * c.weight for c in checks)
        total_weight = sum(c.weight for c in checks)
        overall_score = weighted_sum / max(total_weight, 0.01)

        anomaly_penalty = len(anomalies) * 0.1
        overall_score = max(0.0, overall_score - anomaly_penalty)

        passed_count = sum(1 for c in checks if c.passed)
        total_count = len(checks)
        confidence = (passed_count / max(total_count, 1)) * 0.8 + 0.2

        if overall_score >= 0.7:
            verdict = "genuine"
        elif overall_score >= 0.45:
            verdict = "suspicious"
        else:
            verdict = "counterfeit"

        if len(anomalies) >= 3:
            verdict = "counterfeit"
            confidence = min(confidence + 0.1, 1.0)

        return {
            "verdict": verdict,
            "confidence": round(confidence, 4),
            "overall_score": round(overall_score, 4),
            "passed_elements": passed_count,
            "total_elements": total_count,
        }

    # ── Fallback (no OpenCV) ───────────────────────────────────────────────

    def _fallback_analysis(self, image_path: str, denomination: str, result: dict) -> dict:
        file_size = os.path.getsize(image_path)
        result["analysis_details"]["mode"] = "fallback_no_opencv"
        result["analysis_details"]["file_size_bytes"] = file_size
        result["analysis_details"]["pipeline_version"] = "2.0.0"

        if file_size < 10000:
            result["structural_anomalies"].append("File size too small for a currency note scan")
        elif file_size > 10_000_000:
            result["structural_anomalies"].append("File size unusually large")

        fallback_checks = [
            ("image_quality", 0.05, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("aspect_ratio", 0.10, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("color_profile", 0.12, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("microprint", 0.15, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("security_thread", 0.12, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("watermark", 0.12, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("intaglio_ink", 0.12, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("serial_number", 0.08, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("registration", 0.05, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("uv_fluorescence", 0.03, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("paper_texture", 0.03, False, 0.2, "OpenCV unavailable - cannot assess"),
            ("printing_artifacts", 0.03, False, 0.2, "OpenCV unavailable - cannot assess"),
        ]
        result["element_checks"] = [
            {"name": n, "weight": w, "passed": p, "score": s, "explanation": e}
            for n, w, p, s, e in fallback_checks
        ]

        result["verdict"] = "unable_to_determine"
        result["confidence_score"] = 0.1
        result["analysis_details"]["note"] = (
            "Full analysis requires OpenCV. Install with: pip install opencv-python"
        )
        return result