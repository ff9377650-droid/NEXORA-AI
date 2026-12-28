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
const IMAGE_MODELS = [
  { id: "bwr-image", name: "BangunWeb Image" },
  { id: "nano-banana-2", name: "Nano Banana 2" },
  { id: "nano-banana-pro", name: "Nano Banana Pro" },
  { id: "gpt-image-2", name: "GPT Image 2" },
  { id: "grok-imagine", name: "Grok Imagine" },
  { id: "grok-imagine-quality", name: "Grok Imagine Quality" },
  { id: "grok-imagine-2.0", name: "Grok Imagine 2.0" },
  { id: "qwen-image-3", name: "Qwen Image 3" },
  { id: "seedream-5.5", name: "Seedream 5.5" },
  { id: "z-image-turbo", name: "Z Image Turbo" }
];
module.exports = async function handler(req, res) {
  if (!cors(req, res, "GET")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.BANGUNWEB_API_KEY) return res.status(503).json({ error: "BANGUNWEB_API_KEY belum dikonfigurasi di backend Vercel." });
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  return res.status(200).json({ success: true, provider: "BangunWeb", count: IMAGE_MODELS.length, models: IMAGE_MODELS.map(x => ({ ...x, outputModalities: ["image"] })) });
};
