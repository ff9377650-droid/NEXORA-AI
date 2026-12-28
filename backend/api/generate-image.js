const cors = (req, res, methods) => {
  const defaults = ["https://nexora-ai-nu-three.vercel.app", "https://localhost", "capacitor://localhost", "http://localhost:3000"];
  const configured = (process.env.NEXORA_ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (origin && !new Set([...defaults, ...configured]).has(origin)) return false;
  if (origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Methods", methods + ", OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return true;
};
async function verifyUser(req) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  const auth = req.headers.authorization || "";
  if (!url || !key || !auth.startsWith("Bearer ")) return false;
  const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/user", {
    headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000)
  });
  return response.ok;
}

module.exports = async function handler(req, res) {
  if (!cors(req, res, "POST")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return res.status(503).json({ error: "OpenRouter is not configured" });
  const body = req.body || {};
  const model = String(body.model || "");
  const prompt = String(body.prompt || "").trim();
  if (!model || !prompt || prompt.length > 5000) return res.status(400).json({ error: "Model and prompt are required (maximum 5000 characters)" });
  const allowedResolutions = new Set(["512", "768", "1K", "1.5K", "2K", "2.5K", "3.5K", "4K", "8K"]);
  const resolution = allowedResolutions.has(String(body.resolution)) ? String(body.resolution) : "1K";
  try {
    const catalogResponse = await fetch("https://openrouter.ai/api/v1/images/models", {
      headers: { Authorization: "Bearer " + key }, signal: AbortSignal.timeout(20000)
    });
    const catalog = await catalogResponse.json().catch(() => ({}));
    const selected = (catalog.data || []).find(item => item.id === model);
    if (!catalogResponse.ok || !selected) return res.status(400).json({ error: "Selected model is not in the current image generation catalog" });
    const supported = selected.supported_parameters || {};
    const requestBody = { model, prompt, response_format: "url" };
    const resolutionValues = supported.resolution?.values || [];
    if (resolutionValues.includes(resolution)) requestBody.resolution = resolution;
    else if (resolutionValues.includes("1K")) requestBody.resolution = "1K";
    const response = await fetch("https://openrouter.ai/api/v1/images", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(110000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status >= 500 ? 502 : response.status).json({ error: result?.error?.message || "Image generation failed" });
    return res.status(200).json({ success: true, model, data: result.data || [], usage: result.usage || null });
  } catch (error) {
    console.error("Image generation error:", error?.message || error);
    return res.status(502).json({ error: "Image generation service temporarily unavailable" });
  }
};
