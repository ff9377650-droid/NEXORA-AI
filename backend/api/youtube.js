function cors(req, res) {
  const allowed = (
    process.env.NEXORA_ALLOWED_ORIGINS ||
    "https://nexora-ai-nu-three.vercel.app,https://localhost,capacitor://localhost,http://localhost:3000"
  ).split(",").map(value => value.trim());

  const origin = req.headers.origin;

  if (origin && !allowed.includes(origin)) return false;

  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  return true;
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  const query = String(req.query.q || "").trim().slice(0, 100);
  const requestedLimit = Number.parseInt(String(req.query.limit || "15"), 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 25)
    : 15;

  if (!apiKey) {
    return res.status(500).json({
      error: "Konfigurasi pencarian YouTube belum tersedia"
    });
  }

  if (query.length < 2) {
    return res.status(400).json({
      error: "Masukkan minimal 2 karakter untuk mencari video"
    });
  }

  try {
    const params = new URLSearchParams({
      key: apiKey,
      part: "snippet",
      type: "video",
      q: query,
      maxResults: String(limit),
      videoEmbeddable: "true",
      videoSyndicated: "true",
      safeSearch: "moderate",
      regionCode: "ID",
      relevanceLanguage: "id"
    });

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "NEXORA-ONE-AI/1.0"
        },
        signal: AbortSignal.timeout(15000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const reason = data.error?.errors?.[0]?.reason;
      console.error("YouTube API:", response.status, reason || data.error?.message);

      if (response.status === 403) {
        return res.status(502).json({
          error: "Akses YouTube API ditolak. Periksa API key, aktivasi API, dan kuota."
        });
      }

      return res.status(502).json({
        error: "Pencarian YouTube sementara tidak dapat dimuat"
      });
    }

    const videos = (data.items || [])
      .filter(item => item.id?.videoId)
      .map(item => {
        const snippet = item.snippet || {};
        const thumbnails = snippet.thumbnails || {};

        return {
          id: String(item.id.videoId),
          videoId: String(item.id.videoId),
          title: snippet.title || "Video tanpa judul",
          artist: snippet.channelTitle || "Kanal YouTube",
          channelId: snippet.channelId || null,
          description: snippet.description || "",
          image:
            thumbnails.high?.url ||
            thumbnails.medium?.url ||
            thumbnails.default?.url ||
            null,
          publishedAt: snippet.publishedAt || null,
          url: `https://www.youtube.com/watch?v=${encodeURIComponent(item.id.videoId)}`,
          source: "YouTube"
        };
      });

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=120"
    );

    return res.status(200).json({
      success: true,
      source: "YouTube",
      count: videos.length,
      videos
    });
  } catch (error) {
    console.error("YouTube search API:", error.message);

    return res.status(502).json({
      error: "Pencarian YouTube gagal. Silakan coba lagi."
    });
  }
};
