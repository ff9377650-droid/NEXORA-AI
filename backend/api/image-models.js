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
  const response = await fetch(url.replace(/\\/$/, "") + "/auth/v1/user", { headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000) });
  return response.ok;
}
const BANGUNWEB_MODELS = [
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
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const models = [];
  const providers = [];
  if (process.env.RUNCOMPUTER_API_KEY) {
    try {
      const response = await fetch("https://api.runcomputer.id/v1/models", {
        headers: { Authorization: "Bearer " + process.env.RUNCOMPUTER_API_KEY, Accept: "application/json" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Runcomputer model catalog returned " + response.status);
      const payload = await response.json();
      const items = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.models) ? payload.models : [];
      const imageItems = items.filter(item => {
        const modalities = item.architecture?.output_modalities || item.output_modalities || item.modalities || [];
        return modalities.some(value => String(value).toLowerCase().includes("image")) ||
          /image|vision.*generation|text-to-image/i.test(String(item.id || item.name || item.description || ""));
      });
      for (const item of imageItems) {
        const rawId = String(item.id || item.name || "").replace(/^models\\//, "");
        if (!rawId) continue;
        models.push({ id: "runcomputer:" + rawId, name: item.name || rawId, provider: "Runcomputer", outputModalities: ["image"], supportedParameters: item.supportedParameters || item.supported_parameters || {} });
      }
      providers.push({ provider: "Runcomputer", available: imageItems.length > 0 });
    } catch (error) {
      console.error("Runcomputer image catalog:", error?.message || error);
      providers.push({ provider: "Runcomputer", available: false, error: "Katalog gambar Runcomputer tidak tersedia." });
    }
  } else providers.push({ provider: "Runcomputer", available: false, error: "RUNCOMPUTER_API_KEY belum dikonfigurasi." });
  if (process.env.BANGUNWEB_API_KEY) {
    for (const item of BANGUNWEB_MODELS) models.push({ ...item, id: "bangunweb:" + item.id, provider: "BangunWeb", outputModalities: ["image"] });
    providers.push({ provider: "BangunWeb", available: true });
  } else providers.push({ provider: "BangunWeb", available: false, error: "BANGUNWEB_API_KEY belum dikonfigurasi." });
  res.setHeader("Cache-Control", "no-store, max-age=0");
  return res.status(200).json({ success: true, count: models.length, providers, models });
};
