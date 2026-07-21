import re
import logging
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)


class ScamDetectorAgent:
    """
    Analytical text and metadata processor that evaluates inbound call vectors,
    SMS messages, and reported conversations for scam indicators.
    Implements a rigorous risk-scoring heuristic with psychological coercion
    language pattern detection and spoofing signature analysis.

    v3.0 — Integrates real scikit-learn ML classifier (TF-IDF + LinearSVC)
    alongside the heuristic engine for dual-signal scam detection.
    """

    def __init__(self):
        self._ml_classifier = None
        try:
            from app.ml.scam_classifier import ScamClassifier
            self._ml_classifier = ScamClassifier()
            logger.info("ML scam classifier loaded successfully")
        except Exception as e:
            logger.warning("ML classifier unavailable, using heuristic only: %s", e)


    COERCION_PATTERNS = {
        "authority_impersonation": {
            "patterns": [
                r"\b(cbi|central bureau|ed\b|enforcement directorate|nia\b)",
                r"\b(police|commissioner|inspector|superintendent|dsp|ssp)\b",
                r"\b(court|judge|magistrate|warrant|summons|subpoena)\b",
                r"\b(sebi|rbi|income tax|tax department|gst department)\b",
                r"\b(iti\s*act|ipc\b|section\s*\d+|bns\b)",
            ],
            "weight": 0.25,
            "description": "Impersonation of government/law enforcement agencies",
        },
        "digital_arrest": {
            "patterns": [
                r"digital\s+arrest",
                r"online\s+arrest",
                r"virtual\s+arrest",
                r"cyber\s+arrest",
                r"video\s+call\s+arrest",
                r"arrest\s+warrant",
                r"non[\s-]bailable\s+warrant",
                r"pan\s*card\s+(block|suspend|deactivat)",
                r"aadhaar\s+(block|suspend|deactivat)",
                r"kyc\s+(expire|block|suspend|invalid)",
            ],
            "weight": 0.30,
            "description": "Digital arrest / virtual arrest scam tactics",
        },
        "isolation_tactics": {
            "patterns": [
                r"(don'?t|do\s+not|never)\s+(tell|share|inform|reveal|disclose)",
                r"(keep|maintain)\s+(it\s+)?(secret|confidential|private)",
                r"(don'?t|do\s+not)\s+(talk|speak|communicate)\s+(to|with)\s+(anyone|family|bank)",
                r"(disconnect|deactivate|remove)\s+(whatsapp|social\s+media)",
                r"(go|move)\s+to\s+(private|secret)\s+(room|place|location)",
                r"(switch|change)\s+to\s+(google\s+meet|zoom|telegram)",
                r"line\s+(will|may)\s+be\s+(monitored|recorded|tapped)",
                r"this\s+is\s+(classified|confidential|secret)",
            ],
            "weight": 0.20,
            "description": "Isolation and secrecy tactics to prevent victim verification",
        },
        "financial_pressure": {
            "patterns": [
                r"transfer\s+(money|funds|amount)\s+(immediately|now|urgently|asap)",
                r"(send|share)\s+otp",
                r"(share|tell|give)\s+(your\s+)?(pin|password|cvv|atm\s+pin)",
                r"upi\s+(pin|password|amount)",
                r"(bank|account)\s+(details|number|balance)",
                r"safe\s+custody|vault|locker",
                r"(freeze|block|seize|attach)\s+(account|asset|property)",
                r"last\s+(chance|warning|opportunity)",
                r"legal\s+action|criminal\s+case|arrest",
                r"penalty|fine\s+of\s+(rupees|inr|rs)",
            ],
            "weight": 0.25,
            "description": "Financial pressure and urgency tactics",
        },
        "psychological_manipulation": {
            "patterns": [
                r"(time|clock)\s+(is\s+)?(running|ticking|limited)",
                r"(hurry|quickly|fast|soon|within\s+\d+\s+(hour|minute|second))",
                r"consequences|serious\s+(matter|issue|problem)",
                r"(your|the)\s+(fault|mistake|error|negligence)",
                r"(compensate|recover|refund)\s+(only\s+if|provided\s+you)",
                r"(we|the\s+department)\s+are\s+(recording|monitoring|tracking)",
                r"last\s+warning|final\s+notice",
                r"(prove|verify)\s+your\s+(identity|innocence|compliance)",
            ],
            "weight": 0.15,
            "description": "Psychological pressure and manipulation tactics",
        },
    }

    SPOOFING_INDICATORS = {
        "known_scam_numbers": [
            "140", "1800", "180", "100", "112",
        ],
        "impersonation_prefixes": [
            "+91-11", "+91-22", "+91-80",
        ],
        "caller_id_patterns": [
            r"^(\+91)?1[4-9]\d{8}$",
            r"^(011|022|080)\d{8}$",
        ],
    }

    SCAM_TYPE_SIGNATURES = {
        "digital_arrest_scam": [
            "digital arrest", "video call", "court warrant",
            "non-bailable", "cbi officer", "ed officer",
        ],
        "upi_phishing": [
            "upi", "qr code", "payment request",
            "google pay", "phonepe", "paytm",
        ],
        "telecom_fraud": [
            "sim", "port", "imei", "call forward",
            "network issue", "sim block",
        ],
        "bank_fraud": [
            "kyc", "atm card", "card block", "account freeze",
            "net banking", "otp", "cvv",
        ],
        "investment_scam": [
            "investment", "returns", "profit", "trading",
            "crypto", "mutual fund", "guaranteed returns",
        ],
        "identity_theft": [
            "aadhaar", "pan card", "passport",
            "photo copy", "document", "verification",
        ],
    }

    def analyze(
        self,
        text: str,
        phone_number: Optional[str] = None,
        caller_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> dict:
        metadata = metadata or {}
        result = {
            "is_scam": False,
            "scam_type": "unknown",
            "risk_score": 0.0,
            "confidence": 0.0,
            "flags": [],
            "psychological_tactics_detected": [],
            "spoofing_indicators": [],
            "recommended_actions": [],
            "analysis_details": {},
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        if not text or not text.strip():
            result["analysis_details"]["error"] = "Empty input text provided"
            return result

        text_normalized = text.lower().strip()

        coercion_scores = {}
        for category, config in self.COERCION_PATTERNS.items():
            matches = []
            for pattern in config["patterns"]:
                found = re.findall(pattern, text_normalized, re.IGNORECASE)
                matches.extend(found)
            if matches:
                coercion_scores[category] = {
                    "score": min(len(matches) * 0.15, 1.0) * config["weight"],
                    "matches": matches,
                    "description": config["description"],
                }
                result["psychological_tactics_detected"].append(category)

        total_coercion_score = sum(
            v["score"] for v in coercion_scores.values()
        )
        coercion_score_normalized = min(total_coercion_score / 0.5, 1.0)

        spoofing_score = 0.0
        if phone_number:
            for prefix in self.SPOOFING_INDICATORS["known_scam_numbers"]:
                if phone_number.startswith(prefix) or phone_number.endswith(prefix):
                    spoofing_score += 0.3
                    result["spoofing_indicators"].append(
                        f"Known scam number prefix/suffix: {prefix}"
                    )
            for pattern in self.SPOOFING_INDICATORS["caller_id_patterns"]:
                if re.match(pattern, phone_number):
                    spoofing_score += 0.2
                    result["spoofing_indicators"].append(
                        "Number matches known spoofable pattern"
                    )
        if caller_id:
            for prefix in self.SPOOFING_INDICATORS["known_scam_numbers"]:
                if caller_id.startswith(prefix):
                    spoofing_score += 0.4
                    result["spoofing_indicators"].append(
                        f"Caller ID uses spoofed number pattern: {prefix}"
                    )

        spoofing_score = min(spoofing_score, 1.0)

        scam_type_scores = {}
        for scam_type, keywords in self.SCAM_TYPE_SIGNATURES.items():
            score = sum(1 for kw in keywords if kw in text_normalized)
            if score > 0:
                scam_type_scores[scam_type] = score / len(keywords)

        detected_scam_type = max(
            scam_type_scores, key=scam_type_scores.get
        ) if scam_type_scores else "unknown"
        scam_type_confidence = scam_type_scores.get(detected_scam_type, 0.0)

        text_length_factor = min(len(text_normalized) / 500, 1.0)
        urgency_words = [
            "immediately", "urgent", "now", "asap", "hurry",
            "quickly", "fast", "time running", "last chance",
        ]
        urgency_count = sum(1 for w in urgency_words if w in text_normalized)
        urgency_score = min(urgency_count * 0.1, 1.0)

        composite_risk = (
            coercion_score_normalized * 0.40
            + spoofing_score * 0.25
            + scam_type_confidence * 0.20
            + urgency_score * 0.15
        )

        confidence_factors = []
        if coercion_scores:
            confidence_factors.append(0.3)
        if detected_scam_type != "unknown":
            confidence_factors.append(0.25)
        if spoofing_score > 0:
            confidence_factors.append(0.25)
        if urgency_count > 0:
            confidence_factors.append(0.10)
        if phone_number:
            confidence_factors.append(0.10)

        confidence = sum(confidence_factors) if confidence_factors else 0.1

        result["is_scam"] = composite_risk >= 0.4
        result["scam_type"] = detected_scam_type if composite_risk >= 0.4 else "unknown"
        result["risk_score"] = round(min(composite_risk, 1.0), 4)
        result["confidence"] = round(min(confidence, 1.0), 4)

        result["flags"] = []
        if coercion_scores:
            result["flags"].append("psychological_coercion_detected")
        if spoofing_score > 0.3:
            result["flags"].append("caller_spoofing_suspected")
        if detected_scam_type != "unknown":
            result["flags"].append(f"scam_type_{detected_scam_type}")
        if urgency_count >= 3:
            result["flags"].append("high_urgency_language")
        if result["is_scam"]:
            result["flags"].append("scam_confirmed")

        result["analysis_details"] = {
            "coercion_analysis": coercion_scores,
            "scam_type_scores": scam_type_scores,
            "spoofing_score": round(spoofing_score, 4),
            "urgency_score": round(urgency_score, 4),
            "text_length": len(text_normalized),
            "phone_number_analyzed": phone_number,
            "caller_id_analyzed": caller_id,
        }

        if self._ml_classifier is not None:
            ml_result = self._ml_classifier.predict(text)
            result["ml_prediction"] = ml_result
            result["analysis_details"]["ml_prediction"] = ml_result["prediction"]
            result["analysis_details"]["ml_confidence"] = ml_result["confidence"]
            result["analysis_details"]["ml_scam_probability"] = ml_result["scam_probability"]
            result["analysis_details"]["ml_top_risk_features"] = ml_result["top_risk_features"]
            result["analysis_details"]["ml_method"] = ml_result["method"]

            heuristic_score = composite_risk
            ml_score = ml_result["scam_probability"]

            combined_score = heuristic_score * 0.4 + ml_score * 0.6

            if ml_result["method"] == "ml":
                result["risk_score"] = round(min(combined_score, 1.0), 4)
                result["confidence"] = round(min(confidence * 0.7 + ml_result["confidence"] * 0.3, 1.0), 4)
                result["is_scam"] = combined_score >= 0.4
                if combined_score >= 0.4 and ml_result["prediction"] == "scam":
                    result["scam_type"] = detected_scam_type if detected_scam_type != "unknown" else "cybercrime"
                    result["flags"].append("ml_scamlab_classified")
                elif combined_score < 0.4 and ml_result["prediction"] == "legitimate":
                    result["is_scam"] = False
                    result["scam_type"] = "unknown"
        else:
            result["analysis_details"]["ml_method"] = "unavailable"

        result["recommended_actions"] = self._generate_recommendations(
            composite_risk, detected_scam_type, coercion_scores, spoofing_score
        )

        return result

    def _generate_recommendations(
        self,
        risk_score: float,
        scam_type: str,
        coercion_scores: dict,
        spoofing_score: float,
    ) -> list[str]:
        recommendations = []

        if risk_score >= 0.8:
            recommendations.append(
                "CRITICAL: Report immediately to National Cyber Crime Helpline (1930)"
            )
            recommendations.append("File complaint on cybercrime.gov.in")
            recommendations.append(
                "If money was transferred, contact your bank immediately to freeze the transaction"
            )
        elif risk_score >= 0.6:
            recommendations.append(
                "HIGH: Do NOT share any personal/financial information with the caller"
            )
            recommendations.append("Hang up immediately and report the number")
            recommendations.append("Report at cybercrime.gov.in or call 1930")
        elif risk_score >= 0.4:
            recommendations.append(
                "MEDIUM: Exercise extreme caution - suspicious activity detected"
            )
            recommendations.append("Do not share OTP, PIN, or CVV with anyone")
            recommendations.append("Verify independently by calling official numbers")
        else:
            recommendations.append(
                "LOW: Minimal risk detected but remain vigilant"
            )
            recommendations.append("Never share OTP or banking credentials")

        if "digital_arrest" in coercion_scores:
            recommendations.append(
                "Note: No law enforcement agency conducts 'digital arrests'. "
                "This is a known scam pattern."
            )

        if spoofing_score > 0.3:
            recommendations.append(
                "Caller ID appears spoofed. Do not trust the displayed number."
            )

        if "isolation_tactics" in coercion_scores:
            recommendations.append(
                "Scammer is attempting to isolate you from family/bank. "
                "This is a critical red flag."
            )

        recommendations.append(
            "Preserve all evidence: call recordings, screenshots, transaction IDs"
        )

        return recommendations
