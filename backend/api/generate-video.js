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
  if (!cors(req, res, "GET, POST")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const key = process.env.BANGUNWEB_API_KEY;
  if (!key) return res.status(503).json({ error: "BANGUNWEB_API_KEY belum dikonfigurasi di backend Vercel." });
  const base = "https://router.bangunweb.com/v1/studio/videos";
  try {
    if (req.method === "POST") {
      const body = req.body || {};
      const prompt = String(body.prompt || "").trim();
      const duration = Number(body.duration || 10);
      if (prompt.length < 3 || prompt.length > 5000) return res.status(400).json({ error: "Prompt video harus 3–5000 karakter." });
      if (![10,20,30,40,50,60].includes(duration)) return res.status(400).json({ error: "Durasi video harus 10, 20, 30, 40, 50, atau 60 detik." });
      const payload = {
        type: "video_ai", prompt, duration,
        aspect_ratio: ["9:16","16:9","1:1","4:5"].includes(body.aspect_ratio) ? body.aspect_ratio : "9:16",
        language: body.language === "en" ? "en" : "id"
      };
      const upstream = await fetch(base, {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(45000)
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return res.status(upstream.status >= 500 ? 502 : upstream.status).json({ error: data?.error?.message || data?.message || "BangunWeb gagal memulai video.", details: data?.error?.code || null });
      return res.status(202).json({ success: true, video: data });
    }
    if (req.method === "GET") {
      const id = String(req.query?.id || "").trim();
      if (!/^[a-zA-Z0-9_-]{4,100}$/.test(id)) return res.status(400).json({ error: "ID video tidak valid." });
      const upstream = await fetch(base + "/" + encodeURIComponent(id), {
        headers: { Authorization: "Bearer " + key }, signal: AbortSignal.timeout(30000)
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return res.status(upstream.status >= 500 ? 502 : upstream.status).json({ error: data?.error?.message || data?.message || "Status video gagal dimuat." });
      return res.status(200).json({ success: true, video: data });
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("BangunWeb video:", error?.message || error);
    return res.status(502).json({ error: error?.name === "TimeoutError" ? "Koneksi layanan video terlalu lama. Coba periksa status video lagi." : "Layanan video BangunWeb sementara tidak tersedia." });
  }
};
