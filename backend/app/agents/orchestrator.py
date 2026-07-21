import logging
import time
from datetime import datetime
from typing import Literal
from uuid import uuid4

from app.schemas.agent import AgentState

logger = logging.getLogger(__name__)


class SafetyOrchestrator:
    """
    Multi-agent state graph orchestrator for the Digital Public Safety Intelligence Platform.
    Routes incoming data through specialized agents based on content type and context.
    Manages agent lifecycle, state transitions, and result aggregation.
    """

    VALID_STATES = {
        "start",
        "triage",
        "scam_detection",
        "currency_verification",
        "graph_analysis",
        "spatial_analysis",
        "citizen_shield",
        "aggregate_results",
        "generate_ncrb",
        "complete",
        "error",
    }

    AGENT_MAP = {
        "scam_detection": "scam_detector",
        "currency_verification": "currency_verifier",
        "graph_analysis": "graph_analyst",
        "spatial_analysis": "spatial_planner",
        "citizen_shield": "citizen_shield",
    }

    def __init__(self):
        self._scam_detector = None
        self._currency_verifier = None
        self._graph_analyst = None
        self._spatial_planner = None
        self._citizen_shield = None

    @property
    def scam_detector(self):
        if self._scam_detector is None:
            from app.agents.scam_detector import ScamDetectorAgent
            self._scam_detector = ScamDetectorAgent()
        return self._scam_detector

    @property
    def currency_verifier(self):
        if self._currency_verifier is None:
            from app.agents.currency_verifier import CurrencyVerifierAgent
            self._currency_verifier = CurrencyVerifierAgent()
        return self._currency_verifier

    @property
    def graph_analyst(self):
        if self._graph_analyst is None:
            from app.agents.graph_analyst import GraphAnalystAgent
            self._graph_analyst = GraphAnalystAgent()
        return self._graph_analyst

    @property
    def spatial_planner(self):
        if self._spatial_planner is None:
            from app.agents.spatial_planner import SpatialPlannerAgent
            self._spatial_planner = SpatialPlannerAgent()
        return self._spatial_planner

    @property
    def citizen_shield(self):
        if self._citizen_shield is None:
            from app.agents.citizen_shield import CitizenShieldAgent
            self._citizen_shield = CitizenShieldAgent()
        return self._citizen_shield

    async def process(self, state: AgentState) -> AgentState:
        start_time = time.time()
        if not state.incident_id:
            state.incident_id = str(uuid4())
        state.current_step = "triage"
        state = self._triage(state)
        logger.info(
            "Triage complete for incident %s. "
            "Agents to run: %s",
            state.incident_id,
            state.flags,
        )
        if "scam_detection" in state.flags:
            state.current_step = "scam_detection"
            try:
                state = await self._run_scam_detection(state)
                state.completed_agents.append("scam_detection")
            except Exception as e:
                logger.error("Scam detection failed: %s", str(e))
                state.analysis_results["scam_detection_error"] = str(e)

        if "currency_verification" in state.flags:
            state.current_step = "currency_verification"
            try:
                state = await self._run_currency_verification(state)
                state.completed_agents.append("currency_verification")
            except Exception as e:
                logger.error("Currency verification failed: %s", str(e))
                state.analysis_results["currency_verification_error"] = str(e)

        if "graph_analysis" in state.flags:
            state.current_step = "graph_analysis"
            try:
                state = await self._run_graph_analysis(state)
                state.completed_agents.append("graph_analysis")
            except Exception as e:
                logger.error("Graph analysis failed: %s", str(e))
                state.analysis_results["graph_analysis_error"] = str(e)

        if "spatial_analysis" in state.flags:
            state.current_step = "spatial_analysis"
            try:
                state = await self._run_spatial_analysis(state)
                state.completed_agents.append("spatial_analysis")
            except Exception as e:
                logger.error("Spatial analysis failed: %s", str(e))
                state.analysis_results["spatial_analysis_error"] = str(e)

        if "citizen_shield" in state.flags:
            state.current_step = "citizen_shield"
            try:
                state = await self._run_citizen_shield(state)
                state.completed_agents.append("citizen_shield")
            except Exception as e:
                logger.error("Citizen shield failed: %s", str(e))
                state.analysis_results["citizen_shield_error"] = str(e)

        state.current_step = "aggregate_results"
        state = self._aggregate_results(state)
        elapsed = time.time() - start_time
        logger.info(
            "Orchestration complete for incident %s in %.2fs. "
            "Risk score: %.2f, Confidence: %.2f",
            state.incident_id,
            elapsed,
            state.risk_score,
            state.confidence,
        )
        state.current_step = "complete"
        return state

    def _triage(self, state: AgentState) -> AgentState:
        flags = []
        if state.input_text and len(state.input_text.strip()) > 0:
            scam_keywords = [
                "digital arrest", "cbi", "ed ", "central bureau",
                "warrant", "court order", "pan card", "kyc",
                "upi", "otp", "atm", "block", "suspend",
                "investigation", "secret", "confidential",
                "immediately", "urgent", "last chance", "jail",
                "police", "arrest", "bail", "fine",
            ]
            text_lower = state.input_text.lower()
            keyword_hits = sum(1 for kw in scam_keywords if kw in text_lower)
            if keyword_hits >= 2 or any(phrase in text_lower for phrase in [
                "digital arrest", "cbi officer", "ed investigation",
                "court warrant", "your account will be blocked",
                "share your otp", "transfer money immediately"
            ]):
                flags.append("scam_detection")

        if state.phone_numbers and len(state.phone_numbers) > 0:
            flags.append("graph_analysis")

        if state.account_numbers and len(state.account_numbers) > 0:
            flags.append("graph_analysis")

        if state.device_fingerprints and len(state.device_fingerprints) > 0:
            flags.append("graph_analysis")

        if state.image_path:
            flags.append("currency_verification")

        if state.latitude is not None and state.longitude is not None:
            flags.append("spatial_analysis")

        flags.append("citizen_shield")

        state.flags = list(set(flags))
        return state

    async def _run_scam_detection(self, state: AgentState) -> AgentState:
        result = self.scam_detector.analyze(
            text=state.input_text,
            phone_number=state.phone_numbers[0] if state.phone_numbers else None,
            caller_id=None,
            metadata=state.analysis_results,
        )
        state.analysis_results["scam_detection"] = result
        scam_risk = result.get("risk_score", 0.0)
        state.risk_score = max(state.risk_score, scam_risk)
        state.confidence = max(state.confidence, result.get("confidence", 0.0))
        return state

    async def _run_currency_verification(self, state: AgentState) -> AgentState:
        result = self.currency_verifier.verify(image_path=state.image_path)
        state.analysis_results["currency_verification"] = result
        if result.get("verdict") == "counterfeit":
            state.risk_score = max(state.risk_score, 0.9)
            state.confidence = max(state.confidence, result.get("confidence_score", 0.0))
        elif result.get("verdict") == "suspicious":
            state.risk_score = max(state.risk_score, 0.6)
            state.confidence = max(state.confidence, result.get("confidence_score", 0.0))
        return state

    async def _run_graph_analysis(self, state: AgentState) -> AgentState:
        result = self.graph_analyst.analyze_network(
            phone_numbers=state.phone_numbers,
            account_numbers=state.account_numbers,
            device_fingerprints=state.device_fingerprints,
        )
        state.analysis_results["graph_analysis"] = result
        graph_risk = result.get("network_risk_score", 0.0)
        state.risk_score = max(state.risk_score, graph_risk)
        return state

    async def _run_spatial_analysis(self, state: AgentState) -> AgentState:
        result = self.spatial_planner.analyze_area(
            latitude=state.latitude,
            longitude=state.longitude,
        )
        state.analysis_results["spatial_analysis"] = result
        return state

    async def _run_citizen_shield(self, state: AgentState) -> AgentState:
        risk_context = {
            "risk_score": state.risk_score,
            "scam_type": state.analysis_results.get("scam_detection", {}).get("scam_type", "unknown"),
            "flags": state.flags,
        }
        result = self.citizen_shield.generate_advisory(
            input_text=state.input_text,
            risk_context=risk_context,
        )
        state.analysis_results["citizen_shield"] = result
        state.translations = result.get("translations", {})
        if result.get("ncrb_complaint_draft"):
            state.ncrb_payload = result["ncrb_complaint_draft"]
        return state

    def _aggregate_results(self, state: AgentState) -> AgentState:
        all_recommendations = []
        for agent_name, agent_result in state.analysis_results.items():
            if isinstance(agent_result, dict):
                recs = agent_result.get("recommended_actions", [])
                all_recommendations.extend(recs)
        state.recommendations = list(dict.fromkeys(all_recommendations))
        if state.risk_score >= 0.8:
            state.recommendations.insert(0, "CRITICAL: Immediate law enforcement escalation required")
        elif state.risk_score >= 0.6:
            state.recommendations.insert(0, "HIGH: Report to cybercrime portal immediately")
        elif state.risk_score >= 0.4:
            state.recommendations.insert(0, "MEDIUM: Monitor and report suspicious activity")
        return state

    def get_routing_graph(self) -> dict:
        return {
            "nodes": [
                {"id": "start", "type": "start"},
                {"id": "triage", "type": "decision"},
                {"id": "scam_detection", "type": "agent"},
                {"id": "currency_verification", "type": "agent"},
                {"id": "graph_analysis", "type": "agent"},
                {"id": "spatial_analysis", "type": "agent"},
                {"id": "citizen_shield", "type": "agent"},
                {"id": "aggregate_results", "type": "aggregator"},
                {"id": "complete", "type": "end"},
            ],
            "edges": [
                {"source": "start", "target": "triage"},
                {"source": "triage", "target": "scam_detection", "condition": "has_scam_indicators"},
                {"source": "triage", "target": "currency_verification", "condition": "has_currency_image"},
                {"source": "triage", "target": "graph_analysis", "condition": "has_network_entities"},
                {"source": "triage", "target": "spatial_analysis", "condition": "has_geo_coords"},
                {"source": "triage", "target": "citizen_shield", "condition": "always"},
                {"source": "scam_detection", "target": "aggregate_results"},
                {"source": "currency_verification", "target": "aggregate_results"},
                {"source": "graph_analysis", "target": "aggregate_results"},
                {"source": "spatial_analysis", "target": "aggregate_results"},
                {"source": "citizen_shield", "target": "aggregate_results"},
                {"source": "aggregate_results", "target": "complete"},
            ],
        }


orchestrator = SafetyOrchestrator()
