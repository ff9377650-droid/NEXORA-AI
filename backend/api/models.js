const PROVIDERS = {
  bangunweb: {
    label: "BangunWeb",
    baseUrl: "https://router.bangunweb.com/v1",
    apiKey: process.env.BANGUNWEB_API_KEY
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: process.env.GROQ_API_KEY
  },
  cloudflare: {
    label: "Cloudflare Workers AI",
    baseUrl: process.env.CLOUDFLARE_ACCOUNT_ID
      ? `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`
      : "",
    apiKey: process.env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_API_KEY
  }
};

function cors(req, res) {
  // Permit the known NEXORA production frontend plus explicitly configured origins.
  const defaults = [
    "https://nexora-ai-nu-three.vercel.app",
    "https://localhost",
    "capacitor://localhost",
    "http://localhost:3000"
  ];
  const configured = (process.env.NEXORA_ALLOWED_ORIGINS || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const origins = new Set([...defaults, ...configured]);
  const origin = req.headers.origin;
  if (origin && !origins.has(origin)) return false;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return true;
}

async function hasPremiumAccess(req) {
  const baseRaw = process.env.SUPABASE_URL || "";
  const base = baseRaw.endsWith("/") ? baseRaw.slice(0, -1) : baseRaw;
  const anon=process.env.SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorization=req.headers.authorization||"";
  if(!base||!anon||!service||!authorization.startsWith("Bearer "))return {valid:false,premium:false};
  const userResponse=await fetch(base+"/auth/v1/user",{headers:{apikey:anon,Authorization:authorization},signal:AbortSignal.timeout(12000)});
  if(!userResponse.ok)return {valid:false,premium:false};
  const user=await userResponse.json();
  const response=await fetch(base+"/rest/v1/nexora_topup_orders?user_id=eq."+encodeURIComponent(user.id)+"&status=eq.approved&amount_idr=gte.25000&select=id&limit=1",{headers:{apikey:service,Authorization:"Bearer "+service},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error("Status akses premium gagal diperiksa.");
  return {valid:true,premium:(await response.json()).length>0};
}
async function loadProviderModels(provider, config) {
  // BangunWeb publishes its model catalog publicly; do not hide it when the
  // server key is absent. Chat requests still require the key in chat.js.
  if (provider !== "bangunweb" && !config.apiKey) {
    return { provider, label: config.label, configured: false, count: 0, models: [] };
  }
  if (provider === "cloudflare" && !process.env.CLOUDFLARE_ACCOUNT_ID) {
    return { provider, label: config.label, configured: false, count: 0, models: [] };
  }

  if (provider === "cloudflare") {
    const curated = [
      ["@cf/google/gemma-4-26b-a4b-it", "Gemma 4 26B"],
      ["@cf/openai/gpt-oss-120b", "GPT OSS 120B"],
      ["@cf/openai/gpt-oss-20b", "GPT OSS 20B"],
      ["@cf/meta/llama-3.1-8b-instruct", "Llama 3.1 8B Instruct"]
    ];
    return {
      provider, label: config.label, configured: true, count: curated.length,
      models: curated.map(([id, name]) => ({
        id: `cloudflare:${id}`, model: id, provider, providerName: config.label,
        name, capabilities: ["text"]
      }))
    };
  }

  const endpoint = `${config.baseUrl}/models`;
  const response = await fetch(endpoint, {
    headers: {
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    throw new Error(`${config.label} returned ${response.status}`);
  }

  const payload = await response.json();
  const items = Array.isArray(payload.data) ? payload.data :
    Array.isArray(payload.models) ? payload.models : [];
  const models = items
    .filter(item => {
      const outputs = item.architecture?.output_modalities;
      const kind = String(item.bangunweb?.kind || "").toLowerCase();
      return !outputs || outputs.some(value => String(value).toLowerCase() === "text") ||
        kind === "text" || kind === "mode";
    })
    .map(item => {
      const rawId = String(item.id || item.name || "").replace(/^models\//, "");
      return {
      id: `${provider}:${rawId}`,
      model: rawId,
      provider,
      providerName: config.label,
      accessTier: provider === "bangunweb" ? "premium" : "free",
      name: item.name || item.id,
      created: item.created || null,
      description: item.description || "",
      contextLength: item.context_length || null,
      pricing: item.pricing || null,
      capabilities: item.architecture?.output_modalities || ["text"]
    }; });

  return { provider, label: config.label, configured: true, count: models.length, models };
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const access=await hasPremiumAccess(req);
    if(!access.valid)return res.status(401).json({error:"Silakan login untuk memuat model AI."});
    // Free accounts never query the BangunWeb catalog. They only receive
    // models from the free providers configured for NEXORA (Groq/Cloudflare).
    const visibleProviders = Object.entries(PROVIDERS).filter(([provider]) =>
      access.premium || provider !== "bangunweb"
    );
    const entries = await Promise.all(visibleProviders.map(async ([provider, config]) => {
      try {
        return await loadProviderModels(provider, config);
      } catch (error) {
        console.error(`${provider} model catalog error:`, error?.message || error);
        return {
          provider,
          label: config.label,
          configured: Boolean(config.apiKey),
          error: "Model catalog temporarily unavailable",
          models: []
        };
      }
    }));

    const models = entries.flatMap(entry => entry.models || []);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.status(200).json({
      success: true,
      accessTier: access.premium ? "premium" : "free",
      count: models.length,
      providers: entries.map(({ provider, label, configured, count, error }) => ({
        provider, label, configured, count: count || 0, ...(error ? { error } : {})
      })),
      models
    });
  } catch (error) {
    console.error("Model catalog error:", error?.message || error);
    return res.status(502).json({ error: "Model catalog temporarily unavailable" });
  }
};
