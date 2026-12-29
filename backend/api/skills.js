function cors(req, res) {
  const defaults = "https://nexora-ai-nu-three.vercel.app,https://localhost,capacitor://localhost,http://localhost:3000";
  const origins = (process.env.NEXORA_ALLOWED_ORIGINS || defaults).split(",").map(value => value.trim());
  const origin = req.headers.origin;
  if (origin && !origins.includes(origin)) return false;
  if (origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return true;
}

async function verifyUser(req) {
  const base = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_ANON_KEY || "";
  const auth = req.headers.authorization || "";
  if (!base || !key || !auth.startsWith("Bearer ")) return null;
  const response = await fetch(base + "/auth/v1/user", {
    headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

function json(res, status, data) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(data);
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) return json(res, 403, { error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  try {
    const user = await verifyUser(req);
    if (!user) return json(res, 401, { error: "Silakan login untuk menggunakan Skills." });
    const action = String(req.query.action || "search");
    if (action === "search") {
      const query = String(req.query.q || "").trim();
      if (query.length < 2) return json(res, 200, { skills: [] });
      if (query.length > 100) return json(res, 400, { error: "Kata pencarian terlalu panjang." });
      const upstream = await fetch("https://skills.sh/api/search?q=" + encodeURIComponent(query) + "&limit=20", {
        headers: { Accept: "application/json", "User-Agent": "NEXORA-AI-Skills/1.0" },
        signal: AbortSignal.timeout(18000)
      });
      if (!upstream.ok) return json(res, 502, { error: "Katalog Skills.sh tidak dapat dijangkau." });
      const payload = await upstream.json();
      const items = Array.isArray(payload.skills) ? payload.skills : Array.isArray(payload.data) ? payload.data : [];
      return json(res, 200, { skills: items.slice(0, 20).map(item => ({
        id: String(item.id || item.skillId || ""),
        name: String(item.name || item.skillId || "Skill"),
        source: String(item.source || ""),
        installs: Number(item.installs || 0),
        url: typeof item.url === "string" ? item.url : "",
        installUrl: typeof item.installUrl === "string" ? item.installUrl : ""
      })).filter(item => /^[a-z0-9_.-]+\/[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(item.id)) });
    }

    if (action === "install") {
      const id = String(req.query.id || "");
      const match = id.match(/^([a-z0-9_.-]+)\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)$/i);
      if (!match) return json(res, 400, { error: "ID skill tidak valid." });
      const [, owner, repo, slug] = match;
      const repoResponse = await fetch("https://api.github.com/repos/" + owner + "/" + repo, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "NEXORA-AI-Skills/1.0" },
        signal: AbortSignal.timeout(15000)
      });
      if (!repoResponse.ok) return json(res, 404, { error: "Repository skill tidak ditemukan atau tidak publik." });
      const repoData = await repoResponse.json();
      const branch = String(repoData.default_branch || "main");
      const treeResponse = await fetch("https://api.github.com/repos/" + owner + "/" + repo + "/git/trees/" + encodeURIComponent(branch) + "?recursive=1", {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "NEXORA-AI-Skills/1.0" },
        signal: AbortSignal.timeout(20000)
      });
      if (!treeResponse.ok) return json(res, 502, { error: "Daftar file skill tidak dapat dimuat." });
      const tree = await treeResponse.json();
      const files = Array.isArray(tree.tree) ? tree.tree : [];
      const candidates = files.filter(file => file.type === "blob" && /(^|\/)SKILL\.md$/i.test(file.path || ""));
      const chosen = candidates.find(file => {
        const parts = String(file.path).split("/");
        return parts.length >= 2 && parts[parts.length - 2].toLowerCase() === slug.toLowerCase();
      }) || (candidates.length === 1 ? candidates[0] : null);
      if (!chosen) return json(res, 404, { error: "SKILL.md untuk skill ini tidak ditemukan. Coba unggah file SKILL.md secara manual." });
      const rawUrl = "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" + encodeURIComponent(branch) + "/" + chosen.path.split("/").map(encodeURIComponent).join("/");
      const fileResponse = await fetch(rawUrl, { signal: AbortSignal.timeout(15000) });
      if (!fileResponse.ok) return json(res, 502, { error: "Konten SKILL.md gagal diunduh." });
      const content = await fileResponse.text();
      if (!content.trim() || content.length > 60000) return json(res, 400, { error: "Konten skill kosong atau melebihi 60.000 karakter." });
      return json(res, 200, { skill: { id, name: slug, source: owner + "/" + repo, content, sourceUrl: "https://github.com/" + owner + "/" + repo + "/blob/" + branch + "/" + chosen.path } });
    }
    return json(res, 400, { error: "Aksi Skills tidak dikenal." });
  } catch (error) {
    console.error("NEXORA skills error:", error?.message || error);
    return json(res, 502, { error: error?.message || "Layanan Skills sedang tidak tersedia." });
  }
};
