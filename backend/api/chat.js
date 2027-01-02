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
  const defaults = "https://nexora-ai-nu-three.vercel.app,https://localhost,capacitor://localhost,http://localhost:3000";
  const origins = (process.env.NEXORA_ALLOWED_ORIGINS || defaults).split(",").map(value => value.trim());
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
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!supabaseUrl || !supabaseKey || !accessToken) return null;
  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

function supabaseAdminHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.");
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

async function getWalletBalance(userId) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  if (!base) throw new Error("SUPABASE_URL belum dikonfigurasi.");
  const response = await fetch(`${base}/rest/v1/nexora_wallets?user_id=eq.${encodeURIComponent(userId)}&select=token_balance&limit=1`, {
    headers: supabaseAdminHeaders(), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("Saldo token gagal diperiksa.");
  const rows = await response.json();
  return Number(rows?.[0]?.token_balance || 0);
}

async function hasPremiumAccess(userId) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const response = await fetch(`${base}/rest/v1/nexora_topup_orders?user_id=eq.${encodeURIComponent(userId)}&status=eq.approved&amount_idr=gte.25000&select=id&limit=1`, {
    headers: supabaseAdminHeaders(), signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("Status akses premium gagal diperiksa.");
  const rows = await response.json();
  return Array.isArray(rows) && rows.length > 0;
}

async function chargeUsage(userId, tokens, model, promptTokens, completionTokens, costUsd) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const response = await fetch(`${base}/rest/v1/rpc/nexora_charge_chat_usage`, {
    method: "POST",
    headers: { ...supabaseAdminHeaders(), Prefer: "return=representation" },
    body: JSON.stringify({
      p_user_id: userId,
      p_tokens: tokens,
      p_model: model,
      p_prompt_tokens: promptTokens,
      p_completion_tokens: completionTokens,
      p_cost_usd: costUsd
    }),
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("NEXORA wallet charge failed:", response.status, data);
    throw new Error("Pemotongan saldo gagal. Jawaban tidak dapat dikirim; hubungi admin jika saldo berubah.");
  }
  return Array.isArray(data) ? data[0] : data;
}

// Wallet package baseline: Rp25.000 = 6.000.000 NEXORA tokens.
// Estimated conversion: 1 IDR = 240 NEXORA tokens. Override USD/IDR in Vercel env.
function estimateUsage(usage, provider) {
  const promptTokens = Number(usage?.prompt_tokens);
  const completionTokens = Number(usage?.completion_tokens);
  if (!Number.isFinite(promptTokens) || !Number.isFinite(completionTokens) ||
      promptTokens < 0 || completionTokens < 0) return null;

  const usdIdr = Math.max(1, Number(process.env.NEXORA_USD_IDR) || 16000);
  // Lower default conversion from 240 to 60 tokens per IDR (about 75% lower charges).
  const tokensPerIdr = Math.max(1, Number(process.env.NEXORA_TOKENS_PER_IDR) || 60);
  const reportedCost = Number(usage?.cost ?? usage?.total_cost);
  let costUsd;
  let pricingSource;

  if (Number.isFinite(reportedCost) && reportedCost >= 0) {
    costUsd = reportedCost;
    pricingSource = "provider";
  } else {
    const defaultPromptRate = provider === "groq" ? 0.10 : 0.15;
    const defaultCompletionRate = provider === "groq" ? 0.30 : 0.60;
    const promptRate = Math.max(0, Number(process.env.NEXORA_EST_PROMPT_USD_PER_MILLION) || defaultPromptRate);
    const completionRate = Math.max(0, Number(process.env.NEXORA_EST_COMPLETION_USD_PER_MILLION) || defaultCompletionRate);
    costUsd = (promptTokens * promptRate + completionTokens * completionRate) / 1000000;
    pricingSource = "estimated";
  }

  const chargedTokens = Math.max(1, Math.ceil(costUsd * usdIdr * tokensPerIdr));
  return { promptTokens, completionTokens, costUsd, chargedTokens, pricingSource };
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const user = await verifyUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required or session expired" });

    const body = req.body || {};
    const modelRef = String(body.model || "");
    const separator = modelRef.indexOf(":");
    if (separator < 1) return res.status(400).json({ error: "Model must include its provider prefix" });

    const provider = modelRef.slice(0, separator);
    const model = modelRef.slice(separator + 1);
    const config = PROVIDERS[provider];
    const messages = body.messages;

    if (!config || !config.apiKey) return res.status(503).json({ error: `${config?.label || "Selected provider"} is not configured on the server` });
    if (provider === "bangunweb" && !(await hasPremiumAccess(user.id))) {
      return res.status(403).json({ error: "Model BangunWeb termasuk fitur Premium. Lakukan top up minimal Rp25.000 untuk membuka akses permanen.", code: "PREMIUM_REQUIRED", premiumMinimumIdr: 25000 });
    }
    if (!model || !Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
      return res.status(400).json({ error: "Invalid model or messages" });
    }

    const validMessages = messages.every(item => {
      if (!item || !["system", "user", "assistant"].includes(item.role)) return false;
      if (typeof item.content === "string") return item.role === "system" ? item.content.length <= 60000 : item.content.length <= 20000;
      if (!Array.isArray(item.content) || item.content.length > 8) return false;
      return item.content.every(part => {
        if (!part || typeof part !== "object") return false;
        if (part.type === "text") return typeof part.text === "string" && part.text.length <= 30000;
        if (part.type === "image_url") return typeof part.image_url?.url === "string" && part.image_url.url.startsWith("data:image/");
        return false;
      });
    });
    if (!validMessages) return res.status(400).json({ error: "Invalid message format" });

    const balanceBefore = await getWalletBalance(user.id);
    if (balanceBefore <= 0) {
      return res.status(402).json({ error: "Token Anda habis. Silakan top up untuk melanjutkan.", code: "INSUFFICIENT_TOKENS", tokenBalance: balanceBefore });
    }

    const maxTokens = Math.min(Math.max(Number(body.max_tokens) || 1024, 1), 4096);
    if (body.web_search || body.deep_research) {
      return res.status(400).json({
        error: "Web Search dan Deep Research belum tersedia pada provider yang dipilih.",
        code: "TOOL_UNAVAILABLE"
      });
    }
    const requestBody = { model, messages, max_tokens: maxTokens };
    const reasoningEffort = String(body.reasoning_effort || "medium");
    if (["minimal", "low", "medium", "high", "xhigh"].includes(reasoningEffort)) {
      requestBody.reasoning_effort = reasoningEffort;
    }
    const requestUrl = config.baseUrl + "/chat/completions";
    const response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(110000)
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok || result?.error) {
      const providerMessage = result?.error?.message || result?.message || `${config.label} request failed`;
      console.error(`${provider} provider error:`, response.status, providerMessage);
      return res.status(response.status >= 500 || response.status === 200 ? 502 : response.status).json({
        error: providerMessage, provider, code: "PROVIDER_FAILED", tokenCharged: false
      });
    }

    const choice = result.choices?.[0];
    const answer = choice?.message?.content;
    const usableAnswer = typeof answer === "string"
      ? answer.trim().length > 0
      : Array.isArray(answer) && answer.some(part =>
          part && (part.type === "text" && typeof part.text === "string" && part.text.trim() ||
            part.type === "image_url" && typeof part.image_url?.url === "string" ||
            part.type === "image" && (typeof part.url === "string" || typeof part.image_url?.url === "string"))
        );
    if (choice?.finish_reason === "content_filter" || !usableAnswer) {
      return res.status(502).json({
        error: "Provider gagal menghasilkan jawaban yang dapat digunakan. Token tidak dipotong.",
        provider, code: "NO_USABLE_ANSWER", tokenCharged: false
      });
    }

    // Preserve multimodal assistant output instead of forcing every response into plain text.
    const normalizedAnswer = typeof answer === "string" ? answer : answer.map(part => {
      if (!part || typeof part !== "object") return null;
      if (part.type === "text" && typeof part.text === "string") return { type: "text", text: part.text };
      if (part.type === "image_url" && typeof part.image_url?.url === "string") return { type: "image_url", image_url: { url: part.image_url.url } };
      if (part.type === "image" && typeof (part.url || part.image_url?.url) === "string") return { type: "image_url", image_url: { url: part.url || part.image_url.url } };
      return null;
    }).filter(Boolean);

    const estimate = estimateUsage(result.usage, provider);
    if (!estimate) {
      return res.status(502).json({
        error: "Provider tidak mengirim data pemakaian token. Saldo tidak dipotong; silakan coba model lain.",
        code: "USAGE_UNAVAILABLE"
      });
    }

    const charge = await chargeUsage(
      user.id, estimate.chargedTokens, result.model || model,
      estimate.promptTokens, estimate.completionTokens, estimate.costUsd
    );
    if (!charge?.success) {
      return res.status(402).json({
        error: "Saldo token tidak mencukupi untuk pemakaian model ini. Silakan top up.",
        code: "INSUFFICIENT_TOKENS",
        tokenBalance: Number(charge?.token_balance ?? balanceBefore),
        requiredTokens: estimate.chargedTokens
      });
    }

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      provider,
      model: result.model || model,
      choices: [{ ...choice, message: { ...choice.message, content: normalizedAnswer } }],
      assistantContent: normalizedAnswer,
      usage: result.usage || null,
      chargedTokens: estimate.chargedTokens,
      tokenBalance: Number(charge.token_balance),
      estimatedCostUsd: estimate.costUsd,
      pricingSource: estimate.pricingSource,
      annotations: result.choices?.[0]?.message?.annotations || [],
      webSearchRequests: result.usage?.server_tool_use_details?.web_search_requests || 0
    });
  } catch (error) {
    console.error("NEXORA chat error:", error?.message || error);
    return res.status(502).json({ error: error?.message || "AI service temporarily unavailable" });
  }
};
