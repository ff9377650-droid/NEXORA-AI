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
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  const auth = req.headers.authorization || "";
  if (!url || !key || !auth.startsWith("Bearer ")) return false;
  const response = await fetch(url.replace(/\\/$/, "") + "/auth/v1/user", { headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000) });
  return response.ok;
}
function jsonError(data, fallback) { return data?.error?.message || data?.message || fallback; }
module.exports = async function handler(req, res) {
  if (!cors(req, res, "GET, POST")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const runKey = process.env.RUNCOMPUTER_API_KEY;
  const bwKey = process.env.BANGUNWEB_API_KEY;
  try {
    if (req.method === "POST") {
      const body = req.body || {}, prompt = String(body.prompt || "").trim();
      const duration = Math.max(2, Math.min(45, Number(body.duration || 10)));
      const resolution = ["480p","720p","1080p"].includes(body.resolution) ? body.resolution : "720p";
      const aspect = ["16:9","9:16","1:1","4:3","3:4","21:9","adaptive"].includes(body.aspect_ratio) ? body.aspect_ratio : "9:16";
      if (prompt.length < 3 || prompt.length > 5000 || !Number.isFinite(duration)) return res.status(400).json({ error: "Prompt video harus 3–5000 karakter dan durasi 2–45 detik." });
      let primaryError = null;
      if (runKey) {
        try {
          const upstream = await fetch("https://api.runcomputer.id/v1/videos/generations", {
            method: "POST", headers: { Authorization: "Bearer " + runKey, "Content-Type": "application/json" },
            body: JSON.stringify({ model: "happywan", prompt, duration, resolution, aspect_ratio: aspect }),
            signal: AbortSignal.timeout(45000)
          });
          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok || !data.id) throw new Error(jsonError(data, "Runcomputer gagal memulai video (HTTP " + upstream.status + ")."));
          return res.status(202).json({ success: true, provider: "Runcomputer", video: { id: data.id, status: data.status || "queued", provider: "runcomputer", duration, resolution } });
        } catch (error) { primaryError = error?.message || "Runcomputer gagal."; console.error("Runcomputer video start:", primaryError); }
      } else primaryError = "RUNCOMPUTER_API_KEY belum dikonfigurasi.";
      if (!bwKey) return res.status(502).json({ error: "Runcomputer gagal: " + primaryError + " BangunWeb fallback tidak dikonfigurasi." });
      const upstream = await fetch("https://router.bangunweb.com/v1/studio/videos", {
        method: "POST", headers: { Authorization: "Bearer " + bwKey, "Content-Type": "application/json" },
        body: JSON.stringify({ type: "video_ai", prompt, duration: Math.min(60, Math.max(10, Math.ceil(duration / 10) * 10)), aspect_ratio: aspect, language: "id" }),
        signal: AbortSignal.timeout(45000)
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return res.status(502).json({ error: "Runcomputer: " + primaryError + " BangunWeb: " + jsonError(data, "fallback gagal.") });
      const video = data.video || data;
      return res.status(202).json({ success: true, provider: "BangunWeb", fallback: true, fallbackReason: primaryError, video: { ...video, id: video.id || video.job_id, provider: "bangunweb" } });
    }
    if (req.method === "GET") {
      const id = String(req.query?.id || "").trim();
      const provider = String(req.query?.provider || "runcomputer");
      if (!/^[a-zA-Z0-9_-]{4,120}$/.test(id)) return res.status(400).json({ error: "ID video tidak valid." });
      if (provider === "bangunweb") {
        if (!bwKey) return res.status(503).json({ error: "BangunWeb tidak dikonfigurasi." });
        const upstream = await fetch("https://router.bangunweb.com/v1/studio/videos/" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + bwKey }, signal: AbortSignal.timeout(30000) });
        const data = await upstream.json().catch(() => ({}));
        if (!upstream.ok) return res.status(502).json({ error: jsonError(data, "Status video BangunWeb gagal dimuat.") });
        return res.status(200).json({ success: true, provider: "BangunWeb", video: data.video || data });
      }
      if (!runKey) return res.status(503).json({ error: "RUNCOMPUTER_API_KEY belum dikonfigurasi." });
      if (req.query?.content === "1") {
        const upstream = await fetch("https://api.runcomputer.id/v1/videos/" + encodeURIComponent(id) + "/content", { headers: { Authorization: "Bearer " + runKey }, signal: AbortSignal.timeout(60000) });
        if (!upstream.ok) return res.status(502).json({ error: "Unduhan MP4 dari Runcomputer gagal." });
        const buffer = Buffer.from(await upstream.arrayBuffer());
        res.setHeader("Content-Type", upstream.headers.get("content-type") || "video/mp4");
        res.setHeader("Content-Length", String(buffer.length));
        res.setHeader("Cache-Control", "private, no-store");
        return res.status(200).send(buffer);
      }
      const upstream = await fetch("https://api.runcomputer.id/v1/videos/" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + runKey }, signal: AbortSignal.timeout(30000) });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return res.status(502).json({ error: jsonError(data, "Status video Runcomputer gagal dimuat.") });
      const status = String(data.status || "").toLowerCase();
      const normalized = status === "done" ? "completed" : status === "failed" ? "failed" : status;
      return res.status(200).json({ success: true, provider: "Runcomputer", video: { ...data, id, status: normalized, provider: "runcomputer" } });
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Video generation:", error?.message || error);
    return res.status(502).json({ error: error?.name === "TimeoutError" ? "Layanan video terlalu lama merespons. Silakan coba lagi." : error?.message || "Layanan video sementara tidak tersedia." });
  }
};
