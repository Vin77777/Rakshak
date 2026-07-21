"""
ML-powered scam classifier using scikit-learn TF-IDF + LinearSVC.

Trains on a realistic dataset of Indian scam messages, legitimate messages,
and borderline cases. Provides probability-calibrated predictions with
explainability (top contributing features per prediction).

Pipeline version: 3.0.0
"""

import os
import logging
import hashlib
import json
from datetime import datetime, timezone
from typing import Optional

import numpy as np

logger = logging.getLogger(__name__)

MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "ml_models")
MODEL_PATH = os.path.join(MODEL_DIR, "scam_classifier_v3.joblib")
VECTORIZER_PATH = os.path.join(MODEL_DIR, "tfidf_vectorizer_v3.joblib")
METADATA_PATH = os.path.join(MODEL_DIR, "model_metadata.json")


class ScamClassifier:
    """
    TF-IDF + LinearSVC scam classifier trained on Indian cybercrime data.
    
    Features:
    - TF-IDF on unigrams + bigrams (character and word level)
    - LinearSVC with calibrated probabilities via Platt scaling
    - Feature importance for explainable predictions
    - Fallback to heuristic if model not trained
    """

    def __init__(self):
        self._model = None
        self._vectorizer = None
        self._metadata = None
        self._loaded = False
        self._ensure_model()

    def _ensure_model(self):
        """Load or train the model."""
        if self._loaded:
            return

        try:
            if (
                os.path.exists(MODEL_PATH)
                and os.path.exists(VECTORIZER_PATH)
                and os.path.exists(METADATA_PATH)
            ):
                import joblib
                self._model = joblib.load(MODEL_PATH)
                self._vectorizer = joblib.load(VECTORIZER_PATH)
                with open(METADATA_PATH, "r") as f:
                    self._metadata = json.load(f)
                self._loaded = True
                logger.info("Loaded pre-trained scam classifier v%s", self._metadata.get("version", "3.0.0"))
            else:
                self._train_model()
        except Exception as e:
            logger.warning("Failed to load/train ML model: %s — falling back to heuristic", e)

    def _train_model(self):
        """Train the classifier from scratch with evaluation metrics."""
        import joblib
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.svm import LinearSVC
        from sklearn.calibration import CalibratedClassifierCV
        from sklearn.model_selection import cross_val_score, StratifiedKFold
        from sklearn.metrics import classification_report, confusion_matrix
        import numpy as np

        from app.ml.training_data import get_augmented_texts

        augmented = get_augmented_texts()
        texts = [item[0] for item in augmented]
        labels = [item[1] for item in augmented]

        unique_labels = list(set(labels))
        min_class_count = min(labels.count(l) for l in unique_labels)
        cv_folds = min(3, min_class_count)

        logger.info("Training scam classifier on %d samples (augmented from %d base)...",
                     len(texts), len([1 for _ in texts]))

        vectorizer = TfidfVectorizer(
            analyzer="word",
            ngram_range=(1, 3),
            max_features=5000,
            sublinear_tf=True,
            min_df=1,
            max_df=0.95,
            strip_accents="unicode",
            token_pattern=r"(?u)\b\w[\w+#]+\b",
        )

        X = vectorizer.fit_transform(texts)
        y = np.array(labels)

        base_svm = LinearSVC(
            C=1.0,
            class_weight="balanced",
            max_iter=5000,
            random_state=42,
        )

        calibrated = CalibratedClassifierCV(base_svm, cv=3, method="sigmoid")
        calibrated.fit(X, y)

        cv_scores = cross_val_score(calibrated, X, y, cv=cv_folds, scoring="accuracy")

        skf = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=42)
        all_y_true = []
        all_y_pred = []
        for train_idx, test_idx in skf.split(X, y):
            X_train, X_test = X[train_idx], X[test_idx]
            y_train, y_test = y[train_idx], y[test_idx]
            temp_model = CalibratedClassifierCV(LinearSVC(C=1.0, class_weight="balanced", max_iter=5000, random_state=42), cv=2, method="sigmoid")
            temp_model.fit(X_train, y_train)
            preds = temp_model.predict(X_test)
            all_y_true.extend(y_test)
            all_y_pred.extend(preds)

        report = classification_report(all_y_true, all_y_pred, target_names=["legitimate", "scam"], output_dict=True)
        cm = confusion_matrix(all_y_true, all_y_pred)

        os.makedirs(MODEL_DIR, exist_ok=True)

        import joblib as jl
        jl.dump(calibrated, MODEL_PATH)
        jl.dump(vectorizer, VECTORIZER_PATH)

        self._model = calibrated
        self._vectorizer = vectorizer

        feature_names = vectorizer.get_feature_names_out().tolist()
        self._metadata = {
            "version": "4.0.0",
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "training_samples": len(texts),
            "base_samples": len(augmented),
            "scam_samples": int(sum(1 for l in labels if l == 1)),
            "legit_samples": int(sum(1 for l in labels if l == 0)),
            "cv_folds": cv_folds,
            "cv_accuracy": round(float(np.mean(cv_scores)), 4),
            "cv_accuracy_std": round(float(np.std(cv_scores)), 4),
            "precision_legitimate": round(report["legitimate"]["precision"], 4),
            "recall_legitimate": round(report["legitimate"]["recall"], 4),
            "f1_legitimate": round(report["legitimate"]["f1-score"], 4),
            "precision_scam": round(report["scam"]["precision"], 4),
            "recall_scam": round(report["scam"]["recall"], 4),
            "f1_scam": round(report["scam"]["f1-score"], 4),
            "f1_weighted": round(report["weighted avg"]["f1-score"], 4),
            "accuracy": round(report["accuracy"], 4),
            "confusion_matrix": cm.tolist(),
            "feature_count": len(feature_names),
            "model_hash": hashlib.md5(str(calibrated).encode()).hexdigest()[:12],
        }

        with open(METADATA_PATH, "w") as f:
            json.dump(self._metadata, f, indent=2)

        self._loaded = True
        logger.info(
            "Trained v%s: %d samples, CV accuracy=%.2f%% (+/-%.2f), F1 weighted=%.4f",
            self._metadata["version"], len(texts), np.mean(cv_scores) * 100,
            np.std(cv_scores) * 100, report["weighted avg"]["f1-score"],
        )

    def predict(self, text: str) -> dict:
        """
        Classify text as scam/legitimate with probability and explanation.
        
        Returns:
            {
                "prediction": "scam" | "legitimate",
                "confidence": float (0-1),
                "scam_probability": float (0-1),
                "legitimate_probability": float (0-1),
                "top_risk_features": [{"feature": str, "weight": float}],
                "top_safe_features": [{"feature": str, "weight": float}],
                "model_version": str,
                "method": "ml" | "heuristic",
            }
        """
        if not text or not text.strip():
            return {
                "prediction": "legitimate",
                "confidence": 0.5,
                "scam_probability": 0.0,
                "legitimate_probability": 1.0,
                "top_risk_features": [],
                "top_safe_features": [],
                "model_version": self._metadata.get("version", "0.0.0") if self._metadata else "0.0.0",
                "method": "heuristic",
            }

        if (self._loaded or self._model is not None) and self._model is not None:
            return self._predict_ml(text)
        else:
            return self._predict_heuristic(text)

    def _predict_ml(self, text: str) -> dict:
        """Make ML-based prediction with feature importance."""
        X = self._vectorizer.transform([text])
        prediction = int(self._model.predict(X)[0])
        probabilities = self._model.predict_proba(X)[0]

        scam_prob = float(probabilities[1]) if len(probabilities) > 1 else float(probabilities[0])
        legit_prob = float(probabilities[0]) if len(probabilities) > 1 else 1.0 - scam_prob

        if scam_prob >= legit_prob:
            pred_label = "scam"
            confidence = scam_prob
        else:
            pred_label = "legitimate"
            confidence = legit_prob

        feature_names = self._vectorizer.get_feature_names_out().tolist()
        X_dense = X.toarray()[0]

        coefs = self._model.estimators_[1].coef_[0] if hasattr(self._model, "estimators_") else None
        if coefs is None:
            try:
                coefs = self._model.named_estimators_["estimator"].coef_[0]
            except (AttributeError, IndexError):
                coefs = np.zeros(len(feature_names))

        feature_weights = coefs * X_dense
        nonzero_mask = feature_weights != 0

        risk_features = []
        safe_features = []

        if np.any(nonzero_mask):
            indices = np.where(nonzero_mask)[0]
            weights_at_indices = feature_weights[indices]
            sorted_idx = indices[np.argsort(np.abs(weights_at_indices))[::-1]]

            for idx in sorted_idx[:10]:
                entry = {"feature": feature_names[idx], "weight": round(float(feature_weights[idx]), 4)}
                if feature_weights[idx] > 0:
                    risk_features.append(entry)
                else:
                    safe_features.append(entry)

        return {
            "prediction": pred_label,
            "confidence": round(confidence, 4),
            "scam_probability": round(scam_prob, 4),
            "legitimate_probability": round(legit_prob, 4),
            "top_risk_features": risk_features[:5],
            "top_safe_features": safe_features[:5],
            "model_version": self._metadata.get("version", "3.0.0") if self._metadata else "3.0.0",
            "method": "ml",
        }

    def _predict_heuristic(self, text: str) -> dict:
        """Fallback heuristic when ML model is unavailable."""
        import re
        text_lower = text.lower()

        scam_signals = [
            (r"(share|send|tell)\s+(your\s+)?(otp|pin|cvv|password)", 0.4),
            (r"(digital|online|virtual)\s+arrest", 0.5),
            (r"(non[\s-]bailable|arrest\s+warrant|criminal\s+case)", 0.4),
            (r"(will\s+be\s+(frozen|blocked|deactivated|cancelled))", 0.3),
            (r"(pay|transfer|send)\s+(rs|inr|₹)\s*[\d,]+", 0.2),
            (r"(upi|google\s+pay|phonepe|paytm)\s+(pin|password)", 0.35),
            (r"(lucky\s+draw|lottery|won\s+(rs|inr|₹))", 0.4),
            (r"(guaranteed\s+(returns?|profit|income))", 0.35),
            (r"(cbi|ed\b|enforcement\s+directorate|nia\b|sebi|rbi)", 0.25),
            (r"(classified|confidential|secret|don'?t\s+tell)", 0.3),
            (r"(immediately|urgently|within\s+\d+\s+(hour|minute))", 0.15),
            (r"(click\s+this\s+link|share\s+your\s+(bank|aadhaar|pan))", 0.3),
        ]

        score = 0.0
        matched = []
        for pattern, weight in scam_signals:
            if re.search(pattern, text_lower):
                score += weight
                matched.append(pattern)

        score = min(score, 1.0)
        scam_prob = score
        legit_prob = 1.0 - score

        if scam_prob >= 0.4:
            pred_label = "scam"
            confidence = scam_prob
        else:
            pred_label = "legitimate"
            confidence = legit_prob

        return {
            "prediction": pred_label,
            "confidence": round(confidence, 4),
            "scam_probability": round(scam_prob, 4),
            "legitimate_probability": round(legit_prob, 4),
            "top_risk_features": [{"feature": p, "weight": round(w, 4)} for p, w in scam_signals if re.search(p, text_lower)][:5],
            "top_safe_features": [],
            "model_version": "heuristic-1.0.0",
            "method": "heuristic",
        }

    def retrain(self) -> dict:
        """Force retrain the model. Returns training metadata."""
        import joblib

        for p in [MODEL_PATH, VECTORIZER_PATH, METADATA_PATH]:
            if os.path.exists(p):
                os.remove(p)

        self._loaded = False
        self._model = None
        self._vectorizer = None
        self._metadata = None

        self._train_model()

        return {
            "status": "retrained",
            "metadata": self._metadata,
        }

    def get_info(self) -> dict:
        """Return model metadata."""
        has_model = self._model is not None
        if self._metadata:
            return {
                "loaded": self._loaded or has_model,
                "method": "ml" if (self._loaded and self._model is not None) else "heuristic",
                **self._metadata,
            }
        return {"loaded": has_model, "method": "ml" if has_model else "heuristic"}

    def get_metrics(self) -> dict:
        """Return comprehensive model metrics including per-class and feature importance."""
        if not self._metadata:
            return {"error": "Model not trained"}

        metrics = {
            "model_version": self._metadata.get("version", "unknown"),
            "trained_at": self._metadata.get("trained_at"),
            "training_samples": self._metadata.get("training_samples", 0),
            "base_samples": self._metadata.get("base_samples", 0),
            "scam_samples": self._metadata.get("scam_samples", 0),
            "legit_samples": self._metadata.get("legit_samples", 0),
            "accuracy": self._metadata.get("accuracy", 0),
            "cv_accuracy": self._metadata.get("cv_accuracy", 0),
            "cv_accuracy_std": self._metadata.get("cv_accuracy_std", 0),
            "f1_weighted": self._metadata.get("f1_weighted", 0),
            "confusion_matrix": self._metadata.get("confusion_matrix", [[0, 0], [0, 0]]),
            "per_class": {
                "legitimate": {
                    "precision": self._metadata.get("precision_legitimate", 0),
                    "recall": self._metadata.get("recall_legitimate", 0),
                    "f1": self._metadata.get("f1_legitimate", 0),
                },
                "scam": {
                    "precision": self._metadata.get("precision_scam", 0),
                    "recall": self._metadata.get("recall_scam", 0),
                    "f1": self._metadata.get("f1_scam", 0),
                },
            },
        }

        if self._model is not None and self._vectorizer is not None:
            try:
                feature_names = self._vectorizer.get_feature_names_out().tolist()
                coefs = None
                if hasattr(self._model, "estimators_"):
                    coefs = self._model.estimators_[1].coef_[0]
                elif hasattr(self._model, "named_estimators_"):
                    coefs = self._model.named_estimators_["estimator"].coef_[0]

                if coefs is not None:
                    abs_coefs = np.abs(coefs)
                    top_idx = np.argsort(abs_coefs)[::-1][:30]
                    metrics["top_discriminative_features"] = [
                        {"feature": feature_names[i], "weight": round(float(coefs[i]), 4)}
                        for i in top_idx
                    ]
            except Exception:
                pass

        cm = self._metadata.get("confusion_matrix", [[0, 0], [0, 0]])
        if len(cm) == 2 and len(cm[0]) == 2:
            tn, fp, fn, tp = cm[0][0], cm[0][1], cm[1][0], cm[1][1]
            metrics["false_positives"] = fp
            metrics["false_negatives"] = fn
            metrics["true_positives"] = tp
            metrics["true_negatives"] = tn
            if tp + fp > 0:
                metrics["positive_predictive_value"] = round(tp / (tp + fp), 4)
            if tp + fn > 0:
                metrics["true_positive_rate"] = round(tp / (tp + fn), 4)
            if tn + fp > 0:
                metrics["true_negative_rate"] = round(tn / (tn + fp), 4)

        return metrics

    def explain_prediction(self, text: str) -> dict:
        """Provide detailed explanation of a single prediction."""
        base = self.predict(text)

        explanation = {
            **base,
            "text_length": len(text),
            "word_count": len(text.split()),
            "has_phone_number": bool(__import__("re").search(r"\b\d{10}\b", text)),
            "has_upi_id": bool(__import__("re").search(r"[\w.-]+@[\w]+", text)),
            "has_url": bool(__import__("re").search(r"https?://|www\.", text)),
            "has_amount": bool(__import__("re").search(r"(rs|inr|₹)\s*[\d,]+", text, __import__("re").IGNORECASE)),
            "has_urgency_words": bool(__import__("re").search(r"(immediately|urgent|hurry|within\s+\d+\s+(hour|minute|day))", text, __import__("re").IGNORECASE)),
            "has_authority_words": bool(__import__("re").search(r"(cbi|ed\b|police|court|nia|sebi|rbi|income\s+tax|gst)", text, __import__("re").IGNORECASE)),
            "has_threat_words": bool(__import__("re").search(r"(arrest|warrant|frozen|blocked|deactivated|penalty|fine)", text, __import__("re").IGNORECASE)),
            "has_celebration_words": bool(__import__("re").search(r"(congratulations|won|lucky|prize|lottery|reward)", text, __import__("re").IGNORECASE)),
        }

        signals = []
        if explanation["has_phone_number"]:
            signals.append("Contains a phone number")
        if explanation["has_upi_id"]:
            signals.append("Contains a UPI ID")
        if explanation["has_url"]:
            signals.append("Contains a URL/link")
        if explanation["has_amount"]:
            signals.append("Mentions a monetary amount")
        if explanation["has_urgency_words"]:
            signals.append("Uses urgency language")
        if explanation["has_authority_words"]:
            signals.append("References an authority figure/department")
        if explanation["has_threat_words"]:
            signals.append("Contains threatening language")
        if explanation["has_celebration_words"]:
            signals.append("Uses celebration/prize language")

        explanation["linguistic_signals"] = signals
        return explanation
