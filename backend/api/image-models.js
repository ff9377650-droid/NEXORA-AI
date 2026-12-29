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
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  const auth = req.headers.authorization || "";
  if (!url || !key || !auth.startsWith("Bearer ")) return false;
  const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/user", { headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(12000) });
  return response.ok;
}
const BANGUNWEB_MODELS = [
  { id: "bwr-image", name: "BangunWeb Image" },
  { id: "nano-banana-2", name: "Nano Banana 2" },
  { id: "nano-banana-pro", name: "Nano Banana Pro" },
  { id: "gpt-image-2", name: "GPT Image 2" },
  { id: "grok-imagine", name: "Grok Imagine" },
  { id: "grok-imagine-quality", name: "Grok Imagine Quality" },
  { id: "grok-imagine-2.0", name: "Grok Imagine 2.0" },
  { id: "qwen-image-3", name: "Qwen Image 3" },
  { id: "seedream-5.5", name: "Seedream 5.5" },
  { id: "z-image-turbo", name: "Z Image Turbo" }
];
module.exports = async function handler(req, res) {
  if (!cors(req, res, "GET")) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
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
  const premiumRows=await premiumResponse.json();
  if(!premiumRows.length)return res.status(403).json({error:"Generate Image dan HD Image hanya tersedia untuk akun Premium. Top up minimal Rp25.000.",code:"PREMIUM_REQUIRED"});
  const models=BANGUNWEB_MODELS.map(item=>({...item,id:"bangunweb:"+item.id,provider:"BangunWeb",outputModalities:["image"]}));
  res.setHeader("Cache-Control","no-store, max-age=0");
  return res.status(200).json({success:true,count:models.length,providers:[{provider:"BangunWeb",available:Boolean(process.env.BANGUNWEB_API_KEY)}],models:process.env.BANGUNWEB_API_KEY?models:[]});
  } catch (error) {
    console.error("NEXORA image model catalog error:", error?.message || error);
    return res.status(502).json({ error: error?.message || "Layanan gambar sementara tidak tersedia.", tokenCharged: false });
  }
};
