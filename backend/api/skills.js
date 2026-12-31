function cors(req, res) {
  const defaults = [
    "https://nexora-ai-nu-three.vercel.app",
    "https://nexora-backend-mocha.vercel.app",
    "https://localhost",
    "capacitor://localhost",
    "http://localhost:3000"
  ];
  const configured = (process.env.NEXORA_ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  const origins = new Set([...defaults, ...configured]);
  const origin = req.headers.origin;
  // Permit this project's Vercel preview deployments without opening CORS to arbitrary sites.
  const isNexoraVercelPreview = typeof origin === "string" &&
    /^https:\/\/nexora-ai-[a-z0-9-]+\.vercel\.app$/i.test(origin);
  if (origin && !origins.has(origin) && !isNexoraVercelPreview) return false;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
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
      // skills.sh's documented /api/v1 endpoints require a Vercel OIDC/API token.
      // Use the same public search/download endpoints consumed by the official Skills CLI.
      const upstream = await fetch("https://skills.sh/api/search?q=" + encodeURIComponent(query), {
        headers: { Accept: "application/json", "User-Agent": "NEXORA-AI-Skills/1.0" },
        signal: AbortSignal.timeout(18000)
      });
      if (!upstream.ok) {
        console.error("Skills.sh search failed:", upstream.status);
        return json(res, 502, { error: "Katalog Skills.sh sedang tidak tersedia (HTTP " + upstream.status + ")." });
      }
      const payload = await upstream.json();
      const items = Array.isArray(payload.skills) ? payload.skills : Array.isArray(payload.data) ? payload.data : [];
      const skills = items.slice(0, 20).map(item => {
        const source = String(item.source || item.repository || "");
        const skillSlug = String(item.slug || item.skillId || item.name || "");
        const id = String(item.id || (source && skillSlug ? source + "/" + skillSlug : ""));
        return {
          id,
          name: String(item.name || skillSlug || "Skill"),
          source,
          installs: Number(item.installs || 0),
          url: typeof item.url === "string" ? item.url : (id ? "https://skills.sh/" + id : ""),
          installUrl: typeof item.installUrl === "string" ? item.installUrl : (source ? "https://github.com/" + source : "")
        };
      }).filter(item => /^[a-z0-9_.-]+\/[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(item.id));
      return json(res, 200, { skills });
    }

    if (action === "install") {
      const id = String(req.query.id || "");
      const match = id.match(/^([a-z0-9_.-]+)\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)$/i);
      if (!match) return json(res, 400, { error: "ID skill tidak valid." });
      const [, owner, repo, slug] = match;
      // Public download endpoint is used by the Skills CLI; v1 detail requires OIDC.
      const detailUrl = "https://skills.sh/api/download/" + [owner, repo, slug].map(encodeURIComponent).join("/");
      const detailResponse = await fetch(detailUrl, {
        headers: { Accept: "application/json", "User-Agent": "NEXORA-AI-Skills/1.0" },
        signal: AbortSignal.timeout(20000)
      });
      if (!detailResponse.ok) {
        console.error("Skills.sh download failed:", detailResponse.status);
        return json(res, 404, { error: "Detail skill tidak ditemukan atau sementara tidak tersedia." });
      }
      const detail = await detailResponse.json();
      const skillFiles = Array.isArray(detail.files) ? detail.files : Array.isArray(detail.data?.files) ? detail.data.files : [];
      const skillFile = skillFiles.find(file => String(file.path || "").toLowerCase() === "skill.md" || String(file.path || "").toLowerCase().endsWith("/skill.md"));
      if (!skillFile || typeof skillFile.contents !== "string") return json(res, 404, { error: "SKILL.md untuk skill ini belum tersedia di katalog." });
      const content = skillFile.contents;
      if (!content.trim() || content.length > 60000) return json(res, 400, { error: "Konten skill kosong atau melebihi 60.000 karakter." });
      return json(res, 200, { skill: { id, name: slug, source: owner + "/" + repo, content, sourceUrl: "https://github.com/" + owner + "/" + repo } });
    }
    return json(res, 400, { error: "Aksi Skills tidak dikenal." });
  } catch (error) {
    console.error("NEXORA skills error:", error?.message || error);
    return json(res, 502, { error: error?.message || "Layanan Skills sedang tidak tersedia." });
  }
};
