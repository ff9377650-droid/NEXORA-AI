const PROVIDERS = {
  bangunweb: {
    label: "BangunWeb",
    baseUrl: "https://router.bangunweb.com/v1",
    apiKey: process.env.BANGUNWEB_API_KEY
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: process.env.GROQ_API_KEY
  }
};

function cors(req, res) {
  const origins = (process.env.NEXORA_ALLOWED_ORIGINS ||
    "https://localhost,capacitor://localhost,http://localhost:3000")
    .split(",").map(value => value.trim());
  const origin = req.headers.origin;

  if (origin && !origins.includes(origin)) return false;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return true;
}

async function verifyUser(req) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!supabaseUrl || !supabaseKey || !accessToken) return null;

  const response = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`,
    {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${accessToken}`
      },
      signal: AbortSignal.timeout(15000)
    }
  );
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

function sendProviderRequest(provider, model, messages, maxTokens) {
  const config = PROVIDERS[provider];
  return fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      ...(provider === "openrouter" ? {
        "HTTP-Referer": process.env.NEXORA_SITE_URL || "https://nexora.ai",
        "X-OpenRouter-Title": "NEXORA AI"
      } : {})
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens
    }),
    signal: AbortSignal.timeout(110000)
  });
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const user = await verifyUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required or session expired" });
    }

    const body = req.body || {};
    const modelRef = String(body.model || "");
    const separator = modelRef.indexOf(":");
    if (separator < 1) {
      return res.status(400).json({ error: "Model must include its provider prefix" });
    }

    const provider = modelRef.slice(0, separator);
    const model = modelRef.slice(separator + 1);
    const config = PROVIDERS[provider];
    const messages = body.messages;

    if (!config || !config.apiKey) {
      return res.status(503).json({ error: `${config?.label || "Selected provider"} is not configured on the server` });
    }
    if (!model || !Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
      return res.status(400).json({ error: "Invalid model or messages" });
    }

    const validMessages = messages.every(item => {
      if (!item || !["system", "user", "assistant"].includes(item.role)) return false;
      if (typeof item.content === "string") return item.content.length <= 20000;
      if (!Array.isArray(item.content) || item.content.length > 8) return false;
      return item.content.every(part => {
        if (!part || typeof part !== "object") return false;
        if (part.type === "text") return typeof part.text === "string" && part.text.length <= 30000;
        if (part.type === "image_url") return typeof part.image_url?.url === "string" && part.image_url.url.startsWith("data:image/");
        return false;
      });
    });
    if (!validMessages) {
      return res.status(400).json({ error: "Invalid message format" });
    }

    const maxTokens = Math.min(Math.max(Number(body.max_tokens) || 1024, 1), 4096);
    const requestBody = { model, messages, max_tokens: maxTokens };
    if (body.web_search || body.deep_research) {
      if (provider !== "openrouter") {
        return res.status(400).json({ error: "Web Search dan Deep Research saat ini tersedia untuk model OpenRouter. Pilih model OpenRouter." });
      }
      requestBody.tools = [{
        type: "openrouter:web_search",
        parameters: body.deep_research
          ? { engine: "exa", mode: "deep", max_uses: 5, max_total_results: 20, search_context_size: "high" }
          : { engine: "exa", max_uses: 2, max_total_results: 8, search_context_size: "medium" }
      }];
      requestBody.max_tool_calls = body.deep_research ? 8 : 3;
    }
    const response = await fetch(config.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.apiKey,
        "Content-Type": "application/json",
        ...(provider === "openrouter" ? {
          "HTTP-Referer": process.env.NEXORA_SITE_URL || "https://nexora.ai",
          "X-OpenRouter-Title": "NEXORA AI"
        } : {})
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(110000)
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error(`${provider} provider error:`, response.status, result?.error?.message || "");
      return res.status(response.status >= 500 ? 502 : response.status).json({
        error: result?.error?.message || `${config.label} request failed`,
        provider
      });
    }

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      provider,
      model: result.model || model,
      choices: result.choices || [],
      usage: result.usage || null,
      annotations: result.choices?.[0]?.message?.annotations || [],
      webSearchRequests: result.usage?.server_tool_use_details?.web_search_requests || 0
    });
  } catch (error) {
    console.error("NEXORA chat error:", error?.message || error);
    return res.status(502).json({ error: "AI service temporarily unavailable" });
  }
};
