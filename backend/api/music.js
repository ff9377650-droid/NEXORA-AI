function cors(req, res) {
  const allowed = (
    process.env.NEXORA_ALLOWED_ORIGINS ||
    "https://localhost,capacitor://localhost,http://localhost:3000"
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

  const clientId = process.env.JAMENDO_CLIENT_ID;
  const query = String(req.query.q || "").trim().slice(0, 100);

  if (!clientId) {
    return res.status(500).json({
      error: "Konfigurasi layanan musik belum tersedia"
    });
  }

  if (query.length < 2) {
    return res.status(400).json({
      error: "Masukkan minimal 2 karakter untuk mencari lagu"
    });
  }

  try {
    const params = new URLSearchParams({
      client_id: clientId,
      format: "json",
      namesearch: query,
      limit: "20",
      audioformat: "mp32",
      imagesize: "300",
      type: "single albumtrack"
    });

    const response = await fetch(
      `https://api.jamendo.com/v3.0/tracks/?${params}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "NEXORA-ONE-AI/1.0"
        },
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!response.ok) {
      throw new Error(`Jamendo returned ${response.status}`);
    }

    const data = await response.json();

    if (data.headers?.status !== "success") {
      throw new Error("Jamendo API returned an error");
    }

    const tracks = (data.results || []).map(track => ({
      id: String(track.id),
      title: track.name || "Unknown track",
      artist: track.artist_name || "Unknown artist",
      album: track.album_name || "",
      image: track.image || track.album_image || null,
      audio: track.audio || null,
      duration: Number(track.duration || 0),
      license: track.license_ccurl || null,
      downloadAllowed: track.audiodownload_allowed === true,
      downloadUrl:
        track.audiodownload_allowed === true
          ? track.audiodownload || null
          : null,
      source: "Jamendo"
    }));

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=120, stale-while-revalidate=300"
    );

    return res.status(200).json({
      success: true,
      source: "Jamendo",
      count: tracks.length,
      tracks
    });
  } catch (error) {
    console.error("Music API:", error.message);

    return res.status(502).json({
      error: "Pencarian musik sementara tidak dapat dimuat"
    });
  }
};
