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
const ALLOWED_MODELS = new Set(["bwr-image", "nano-banana-2", "nano-banana-pro", "gpt-image-2", "grok-imagine", "grok-imagine-quality", "grok-imagine-2.0", "qwen-image-3", "seedream-5.5", "z-image-turbo"]);
module.exports = async function handler(req, res) {
  if (!cors(req, res, "POST")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const key = process.env.BANGUNWEB_API_KEY;
  if (!key) return res.status(503).json({ error: "BANGUNWEB_API_KEY belum dikonfigurasi di backend Vercel." });
  const body = req.body || {};
  const model = String(body.model || "bwr-image");
  const prompt = String(body.prompt || "").trim();
  if (!ALLOWED_MODELS.has(model) || !prompt || prompt.length > 5000) return res.status(400).json({ error: "Model gambar tidak valid atau prompt kosong (maksimal 5000 karakter)." });
  const size = body.resolution === "HD" || body.resolution === "2K" ? "2048x2048" : "1024x1024";
  try {
    const response = await fetch("https://router.bangunweb.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, size, n: 1 }),
      signal: AbortSignal.timeout(150000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = result?.error?.message || result?.message || "BangunWeb gagal membuat gambar.";
      return res.status(response.status >= 500 ? 502 : response.status).json({ error: message, provider: "BangunWeb" });
    }
    const item = result?.data?.[0];
    if (!item?.b64_json && !item?.url) return res.status(502).json({ error: "BangunWeb tidak mengembalikan data gambar.", provider: "BangunWeb" });
    return res.status(200).json({ success: true, provider: "BangunWeb", model, data: [item], usage: result.usage || null });
  } catch (error) {
    console.error("BangunWeb image generation:", error?.message || error);
    return res.status(502).json({ error: error?.name === "TimeoutError" ? "Pembuatan gambar terlalu lama. Silakan coba lagi." : "Layanan gambar BangunWeb sementara tidak tersedia.", provider: "BangunWeb" });
  }
};
