// Local stand-in for the Claude Messages API, for UI work without an API key or cost.
// Usage: node scripts/mock-claude.mjs, then run the app with ANTHROPIC_BASE_URL=http://127.0.0.1:4010
// Always returns the same sample score. Never use in production.
import http from "node:http";
const result = {
  score: 84, priority: "high", confidence: "medium",
  confidenceRationale: "Budget, timeline, intent and source are stated; the buying committee is unknown.",
  summary: "VP Operations at a 201-500 person logistics company with an approved budget, asking for a demo to fix manual lead routing next quarter.",
  reasons: [
    { factor: "buying_intent", impact: "positive", evidence: "Can we see a demo?", explanation: "An explicit demo request is a strong buying signal." },
    { factor: "budget", impact: "positive", evidence: "$40k/year approved", explanation: "Budget is stated and already approved." },
    { factor: "timeline", impact: "positive", evidence: "Want to go live next quarter", explanation: "A near-term go-live date suggests an active project." },
    { factor: "decision_authority", impact: "positive", evidence: "VP Operations", explanation: "A VP title usually carries budget influence for operational tools." },
    { factor: "problem_clarity", impact: "positive", evidence: "dispatch team loses hours to manual lead routing", explanation: "A concrete, quantifiable problem." },
    { factor: "previous_interactions", impact: "neutral", evidence: "Attended our webinar last month", explanation: "Prior engagement, but no direct sales conversation yet." }
  ],
  missingInformation: ["Who else is involved in the purchase decision?", "Which tools do they use for routing today?", "Is the $40k for this project alone?"],
  recommendedNextAction: "Have the account executive book a 30-minute demo within 2 business days focused on automated dispatch routing.",
  followUpEmail: { subject: "Demo: automating your dispatch lead routing", body: "Hi Jane,\n\nThanks for reaching out, and for joining our webinar last month. You mentioned your dispatch team loses hours to manual lead routing and that you're aiming to go live next quarter.\n\nWould you have 30 minutes this week for a demo? I'll focus on how routing can be automated for a team like yours.\n\nBest,\n[Your name]" },
  risks: ["Other decision makers have not been identified."]
};
http.createServer((req, res) => {
  let b = ""; req.on("data", c => b += c); req.on("end", () => {
    const body = JSON.parse(b || "{}");
    console.log("mock-claude: scored request for model", body.model);
    setTimeout(() => {
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_mock" });
      res.end(JSON.stringify({ id: "msg_mock", type: "message", role: "assistant", model: body.model, content: [{ type: "text", text: JSON.stringify(result) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1450, output_tokens: 610 } }));
    }, 1200);
  });
}).listen(4010, () => console.log("mock on 4010"));
