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
  if (!cors(req, res, "GET")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({ error: "OpenRouter is not configured" });
  try {
    const response = await fetch("https://openrouter.ai/api/v1/images/models", {
      headers: { Authorization: "Bearer " + process.env.OPENROUTER_API_KEY },
      signal: AbortSignal.timeout(20000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(502).json({ error: "Image model catalog unavailable" });
    const models = (payload.data || []).map(item => ({
      id: item.id, name: item.name || item.id,
      inputModalities: item.architecture?.input_modalities || [],
      outputModalities: item.architecture?.output_modalities || [],
      supportedParameters: item.supported_parameters || []
    }));
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).json({ success: true, count: models.length, models });
  } catch (error) {
    console.error("Image model catalog:", error?.message || error);
    return res.status(502).json({ error: "Image model catalog temporarily unavailable" });
  }
};
