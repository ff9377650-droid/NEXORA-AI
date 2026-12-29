const BASE = "https://router.bangunweb.com";
const CATALOG = new Set(["models", "embedding-models", "video-models", "tool-models", "audio-voices"]);
const ROUTES = {
  messages: { method: "POST", path: "/v1/messages" },
  responses: { method: "POST", path: "/v1/responses" },
  embeddings: { method: "POST", path: "/v1/embeddings" },
  image: { method: "POST", path: "/v1/images/generations" },
  speech: { method: "POST", path: "/v1/audio/speech" },
  music: { method: "POST", path: "/v1/music/generations" },
  video: { method: "POST", path: "/v1/videos/generations" },
  web_search: { method: "POST", path: "/v1/web/search" },
  web_fetch: { method: "POST", path: "/v1/web/fetch" },
  x_search: { method: "POST", path: "/v1/x/search" },
  ocr: { method: "POST", path: "/v1/ocr" },
  rerank: { method: "POST", path: "/v1/rerank" },
  transcribe: { method: "POST", path: "/v1/audio/transcriptions" },
  gemini: { method: "POST", path: null },
  video_status: { method: "GET", path: null },
  video_content: { method: "GET", path: null },
  account: { method: "GET", path: "/v1/account", admin: true },
  usage: { method: "GET", path: "/v1/usage", admin: true }
};
function cors(req,res) {
  const allowed = ["https://nexora-ai-nu-three.vercel.app","https://localhost","capacitor://localhost","http://localhost:3000",...(process.env.NEXORA_ALLOWED_ORIGINS||"").split(",").map(v=>v.trim()).filter(Boolean)];
  const origin=req.headers.origin;
  if(origin&&!allowed.includes(origin))return false;
  if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  return true;
}
const adminHeaders=()=>{const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new Error("SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.");return{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"};};
async function authenticate(req) {
  const base=process.env.SUPABASE_URL?.replace(/\/$/,""),anon=process.env.SUPABASE_ANON_KEY,auth=req.headers.authorization||"";
  if(!base||!anon||!auth.startsWith("Bearer "))return null;
  const r=await fetch(base+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth},signal:AbortSignal.timeout(12000)});
  if(!r.ok)return null;
  return await r.json();
}
async function premiumAndBalance(userId) {
  const base=process.env.SUPABASE_URL?.replace(/\/$/,"");
  const [p,w]=await Promise.all([
    fetch(base+"/rest/v1/nexora_topup_orders?user_id=eq."+encodeURIComponent(userId)+"&status=eq.approved&amount_idr=gte.25000&select=id&limit=1",{headers:adminHeaders(),signal:AbortSignal.timeout(12000)}),
    fetch(base+"/rest/v1/nexora_wallets?user_id=eq."+encodeURIComponent(userId)+"&select=token_balance&limit=1",{headers:adminHeaders(),signal:AbortSignal.timeout(12000)})
  ]);
  if(!p.ok||!w.ok)throw new Error("Status Premium atau saldo token gagal diperiksa.");
  const [orders,wallet]=await Promise.all([p.json(),w.json()]);
  return {premium:Array.isArray(orders)&&orders.length>0,balance:Number(wallet?.[0]?.token_balance||0)};
}
async function isAdmin(userId) {
  const base=process.env.SUPABASE_URL?.replace(/\/$/,"");
  const r=await fetch(base+"/rest/v1/nexora_profiles?user_id=eq."+encodeURIComponent(userId)+"&select=role&limit=1",{headers:adminHeaders(),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw new Error("Peran akun gagal diperiksa.");
  return (await r.json())?.[0]?.role==="admin";
}
async function charge(userId, billed, action, model, usage={}) {
  const rate=Math.max(0,Number(process.env.NEXORA_BANGUNWEB_TOKEN_RATE)||0.1);
  const tokens=Math.max(1,Math.ceil(billed*rate));
  const base=process.env.SUPABASE_URL?.replace(/\/$/,"");
  const r=await fetch(base+"/rest/v1/rpc/nexora_charge_chat_usage",{method:"POST",headers:{...adminHeaders(),Prefer:"return=representation"},body:JSON.stringify({
    p_user_id:userId,p_tokens:tokens,p_model:"bangunweb:"+String(model||action),
    p_prompt_tokens:Number(usage.prompt_tokens||0),p_completion_tokens:Number(usage.completion_tokens||0),p_cost_usd:0
  }),signal:AbortSignal.timeout(20000)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error("Jawaban berhasil dibuat, tetapi pencatatan saldo NEXORA gagal. Hubungi admin sebelum mengulangi permintaan.");
  return {tokens,data:Array.isArray(data)?data[0]:data};
}
function safeJson(value){return value&&typeof value==="object"?value:{};}
module.exports=async function handler(req,res) {
  if(!cors(req,res))return res.status(403).json({error:"Origin not allowed"});
  if(req.method==="OPTIONS")return res.status(204).end();
  if(!["GET","POST"].includes(req.method))return res.status(405).json({error:"Method not allowed"});
  try {
    const user=await authenticate(req);
    if(!user?.id)return res.status(401).json({error:"Silakan login kembali."});
    const action=String(req.method==="GET"?(req.query?.action||""):(req.body?.action||""));
    if(CATALOG.has(action)) {
      const access=await premiumAndBalance(user.id);
      if(!access.premium)return res.status(403).json({error:"Fitur BangunWeb Suite hanya tersedia untuk Premium.",code:"PREMIUM_REQUIRED"});
      const paths={models:"/v1/models", "embedding-models":"/v1/embeddings/models","video-models":"/v1/videos/models","tool-models":"/v1/tools/models","audio-voices":"/v1/audio/voices"};
      const r=await fetch(BASE+paths[action],{headers:{...(action==="audio-voices"?{Authorization:"Bearer "+process.env.BANGUNWEB_API_KEY}:{})},signal:AbortSignal.timeout(25000)});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)return res.status(r.status).json({error:data?.error?.message||data?.message||"Katalog BangunWeb gagal dimuat."});
      return res.status(200).json(data);
    }
    const route=ROUTES[action];
    if(!route)return res.status(400).json({error:"Fitur BangunWeb tidak dikenal."});
    const access=await premiumAndBalance(user.id);
    if(!access.premium)return res.status(403).json({error:"Fitur BangunWeb Suite hanya tersedia untuk Premium. Top up minimal Rp25.000.",code:"PREMIUM_REQUIRED"});
    if(route.admin&&!await isAdmin(user.id))return res.status(403).json({error:"Data akun dan penggunaan API BangunWeb bersama hanya dapat diakses admin."});
    if(access.balance<=0)return res.status(402).json({error:"Saldo token NEXORA habis.",code:"INSUFFICIENT_TOKENS",tokenBalance:access.balance});
    const key=process.env.BANGUNWEB_API_KEY;
    if(!key)return res.status(503).json({error:"BANGUNWEB_API_KEY belum dikonfigurasi di backend."});
    let path=route.path,method=route.method,headers={Authorization:"Bearer "+key},body;
    const input=safeJson(req.body);
    if(action==="account"||action==="usage") {
      const qs=action==="usage"?"?days="+Math.min(90,Math.max(1,Number(req.query?.days)||7))+"&group="+encodeURIComponent(String(req.query?.group||"day"))+"&scope=key":"";
      const r=await fetch(BASE+path+qs,{headers,signal:AbortSignal.timeout(20000)});
      const data=await r.json().catch(()=>({}));
      return res.status(r.status).json(data);
    }
    if(action==="video_status"||action==="video_content") {
      const id=String(req.query?.id||"");
      if(!/^[A-Za-z0-9_-]{4,120}$/.test(id))return res.status(400).json({error:"ID video tidak valid."});
      path="/v1/videos/"+encodeURIComponent(id)+(action==="video_content"?"/content":"");
      const r=await fetch(BASE+path,{headers,signal:AbortSignal.timeout(action==="video_content"?120000:30000)});
      if(!r.ok){const d=await r.json().catch(()=>({}));return res.status(r.status).json({error:d?.error?.message||d?.message||"Status video gagal dimuat."});}
      if(action==="video_content"){const b=Buffer.from(await r.arrayBuffer());return res.status(200).json({success:true,mimeType:"video/mp4",base64:b.toString("base64")});}
      return res.status(200).json(await r.json());
    }
    if(action==="gemini") {
      const model=String(input.model||"").replace(/^models\//,"");
      if(!/^[A-Za-z0-9._-]{1,120}$/.test(model))return res.status(400).json({error:"Model Gemini tidak valid."});
      path="/v1beta/models/"+encodeURIComponent(model)+":generateContent";
      body={...input};delete body.action;delete body.model;
      path+="?key="+encodeURIComponent(key);
      headers={"Content-Type":"application/json"};
    } else if(action==="transcribe") {
      const file=String(input.fileBase64||"");
      const filename=String(input.filename||"audio.bin").replace(/[^A-Za-z0-9._-]/g,"_").slice(0,120);
      const mime=String(input.mimeType||"application/octet-stream").slice(0,100);
      if(!file.startsWith("data:")||file.length>4_300_000)return res.status(413).json({error:"Untuk transkripsi dari Workspace, ukuran file maksimal sekitar 3 MB. Batas API BangunWeb sendiri 25 MB."});
      const match=file.match(/^data:([^;,]+);base64,(.+)$/);
      if(!match)return res.status(400).json({error:"Format audio tidak valid."});
      const form=new FormData();form.append("model",String(input.model||"whisper-large-v3-turbo"));if(input.language)form.append("language",String(input.language));form.append("file",new Blob([Buffer.from(match[2],"base64")],{type:match[1]||mime}),filename);
      headers.Authorization="Bearer "+key;
      const r=await fetch(BASE+route.path,{method:"POST",headers,body:form,signal:AbortSignal.timeout(240000)});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)return res.status(r.status).json({error:data?.error?.message||data?.message||"Transkripsi gagal."});
      const billed=Number(r.headers.get("x-bwr-billed-tokens")||r.headers.get("x-bwr-tokens-billed")||data?.usage?.billed_tokens||0);
      let charged=null;if(billed>0)charged=await charge(user.id,billed,action,input.model,data.usage||{});
      return res.status(200).json({success:true,result:data,usage:data.usage||null,nexoraTokensCharged:charged?.tokens||0});
    } else {
      const payload={...input};delete payload.action;delete payload.fileBase64;delete payload.filename;delete payload.mimeType;
      body=JSON.stringify(payload);headers["Content-Type"]="application/json";
    }
    const timeout=action==="music"?900000:action==="image"?180000:action==="speech"?120000:action==="video"?90000:90000;
    const r=await fetch(BASE+path,{method,headers,body,signal:AbortSignal.timeout(timeout)});
    const contentType=r.headers.get("content-type")||"";
    let data;
    if(contentType.includes("application/json"))data=await r.json().catch(()=>({}));
    else if(action==="speech"){const b=Buffer.from(await r.arrayBuffer());data={success:true,mimeType:contentType||"audio/mpeg",base64:b.toString("base64")};}
    else data={text:await r.text()};
    if(!r.ok||data?.error)return res.status(r.status>=400?r.status:502).json({error:data?.error?.message||data?.error||data?.message||"Permintaan BangunWeb gagal.",providerError:true,tokenCharged:false});
    const billed=Number(r.headers.get("x-bwr-billed-tokens")||r.headers.get("x-bwr-tokens-billed")||data?.usage?.billed_tokens||0);
    let charged=null;
    if(billed>0)charged=await charge(user.id,billed,action,input.model,data?.usage||{});
    return res.status(200).json({success:true,result:data,usage:data?.usage||null,requestId:r.headers.get("x-bwr-request-id"),billedTokens:billed,nexoraTokensCharged:charged?.tokens||0});
  } catch(error) {
    console.error("NEXORA BangunWeb Suite:",error?.message||error);
    return res.status(502).json({error:error?.name==="TimeoutError"?"BangunWeb terlalu lama merespons. Coba lagi beberapa saat.":error?.message||"Layanan BangunWeb sementara tidak tersedia.",tokenCharged:false});
  }
};