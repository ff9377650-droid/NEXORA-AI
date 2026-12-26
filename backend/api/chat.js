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

  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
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

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.BANGUNWEB_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;

  if (!apiKey || !supabaseUrl || !supabaseKey) {
    return res.status(503).json({
      error: "Backend configuration incomplete"
    });
  }

  try {
    const authorization = req.headers.authorization || "";
    const accessToken = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!accessToken) {
      return res.status(401).json({
        error: "Authentication required"
      });
    }

    const userResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${accessToken}`
        },
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!userResponse.ok) {
      return res.status(401).json({
        error: "Invalid or expired user session"
      });
    }

    const user = await userResponse.json();

    if (!user.id) {
      return res.status(401).json({
        error: "User verification failed"
      });
    }

    const body = req.body || {};
    const model = String(body.model || "");
    const messages = body.messages;

    if (!model || !Array.isArray(messages) ||
        messages.length === 0 || messages.length > 40) {
      return res.status(400).json({
        error: "Invalid model or messages"
      });
    }

    const validMessages = messages.every(message =>
      ["system", "user", "assistant"].includes(message.role) &&
      typeof message.content === "string" &&
      message.content.length <= 20000
    );

    if (!validMessages) {
      return res.status(400).json({
        error: "Invalid message format"
      });
    }

    const catalogResponse = await fetch(`${BASE_URL}/models`, {
      signal: AbortSignal.timeout(15000)
    });

    if (!catalogResponse.ok) {
      return res.status(502).json({
        error: "Unable to validate selected model"
      });
    }

    const catalog = await catalogResponse.json();
    const allowed = (catalog.data || []).some(item =>
      item.id === model &&
      (
        !item.architecture?.output_modalities ||
        item.architecture.output_modalities.includes("text") ||
        item.bangunweb?.kind === "mode"
      )
    );

    if (!allowed) {
      return res.status(400).json({
        error: "Selected model is not available"
      });
    }

    const aiResponse = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: Math.min(
          Math.max(Number(body.max_tokens) || 1024, 1),
          4096
        )
      }),
      signal: AbortSignal.timeout(110000)
    });

    const result = await aiResponse.json();

    if (!aiResponse.ok) {
      console.error("BangunWeb error:", aiResponse.status);
      return res.status(aiResponse.status).json({
        error: result.error?.message || "AI provider request failed"
      });
    }

    res.setHeader("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      model: result.model || model,
      choices: result.choices,
      usage: result.usage || null
    });
  } catch (error) {
    console.error("Chat error:", error.message);

    return res.status(502).json({
      error: "AI service temporarily unavailable"
    });
  }
};
