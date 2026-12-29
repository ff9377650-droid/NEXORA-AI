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
  const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/user", { headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000) });
  return response.ok;
}
function imageItem(result) {
  const item = result?.data?.[0] || result?.images?.[0] || result?.output?.[0];
  if (!item) return null;
  const url = item.url || item.image_url || item.imageUrl;
  const b64 = item.b64_json || item.base64 || item.image;
  return url || b64 ? { url, ...(b64 ? { b64_json: b64 } : {}), media_type: item.media_type || item.mime_type || "image/png" } : null;
}
async function bangunwebGenerate(model, prompt, size) {
  const key = process.env.BANGUNWEB_API_KEY;
  if (!key) throw new Error("BANGUNWEB_API_KEY belum dikonfigurasi untuk provider cadangan.");
  const response = await fetch("https://router.bangunweb.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, size, n: 1 }),
    signal: AbortSignal.timeout(150000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || result?.message || "BangunWeb gagal membuat gambar (HTTP " + response.status + ").");
  const item = imageItem(result);
  if (!item) throw new Error("BangunWeb tidak mengembalikan file gambar.");
  return { item, usage: result.usage || null };
}
module.exports = async function handler(req, res) {
  if (!cors(req, res, "POST")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
  if (!(await verifyUser(req))) return res.status(401).json({ error: "Authentication required or session expired" });
  const base=process.env.SUPABASE_URL?.replace(/\/$/,"");
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!service)return res.status(503).json({error:"Konfigurasi database belum lengkap."});
  const userResponse=await fetch(base+"/auth/v1/user",{headers:{apikey:process.env.SUPABASE_ANON_KEY,Authorization:req.headers.authorization},signal:AbortSignal.timeout(12000)});
  if(!userResponse.ok)return res.status(401).json({error:"Sesi login tidak valid."});
  const user=await userResponse.json();
  const premiumResponse=await fetch(base+"/rest/v1/nexora_topup_orders?user_id=eq."+encodeURIComponent(user.id)+"&status=eq.approved&amount_idr=gte.25000&select=id&limit=1",{headers:{apikey:service,Authorization:"Bearer "+service},signal:AbortSignal.timeout(12000)});
  if(!premiumResponse.ok)return res.status(503).json({error:"Status premium gagal diperiksa."});
  if(!(await premiumResponse.json()).length)return res.status(403).json({error:"Pembuatan gambar hanya tersedia untuk akun Premium. Top up minimal Rp25.000.",code:"PREMIUM_REQUIRED"});
  const body = req.body || {};
  const selected = String(body.model || "");
  const prompt = String(body.prompt || "").trim();
  if (!prompt || prompt.length > 5000) return res.status(400).json({ error: "Prompt gambar harus 1–5000 karakter." });
  const size = ["HD", "2K", "4K", "2048x2048"].includes(String(body.resolution || "").toUpperCase()) ? "2048x2048" : "1024x1024";
  if (!selected.startsWith("bangunweb:")) return res.status(400).json({error:"Pilih model gambar BangunWeb yang valid."});
  try {
    const model=selected.slice("bangunweb:".length);
    const generated=await bangunwebGenerate(model,prompt,size);
    return res.status(200).json({success:true,provider:"BangunWeb",model,data:[generated.item],usage:generated.usage});
  } catch(error) {
    console.error("BangunWeb image generation:",error?.message||error);
    return res.status(502).json({error:error?.message||"BangunWeb gagal membuat gambar.",tokenCharged:false});
  }
  } catch (error) {
    console.error("NEXORA image API error:", error?.message || error);
    return res.status(502).json({ error: error?.message || "Layanan gambar sementara tidak tersedia.", tokenCharged: false });
  }
};
