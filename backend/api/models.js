const BASE_URL = "https://router.bangunweb.com/v1";

function cors(req, res) {
  const origins = (process.env.NEXORA_ALLOWED_ORIGINS ||
    "https://localhost,capacitor://localhost,http://localhost:3000")
    .split(",").map(x => x.trim());

  const origin = req.headers.origin;

  if (origin && !origins.includes(origin)) {
    return false;
  }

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

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const response = await fetch(`${BASE_URL}/models`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000)
    });

    if (!response.ok) {
      return res.status(502).json({
        error: "Unable to retrieve model catalog"
      });
    }

    const result = await response.json();
    const models = (result.data || []).filter(model => {
      const outputs = model.architecture?.output_modalities;
      return !outputs || outputs.includes("text") ||
        model.bangunweb?.kind === "mode";
    });

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=600"
    );

    return res.status(200).json({
      success: true,
      count: models.length,
      models
    });
  } catch (error) {
    console.error("Model catalog error:", error.message);
    return res.status(502).json({
      error: "Model catalog temporarily unavailable"
    });
  }
};
