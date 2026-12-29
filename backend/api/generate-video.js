const cors=(req,res)=>{const allowed=["https://nexora-ai-nu-three.vercel.app","https://localhost","capacitor://localhost","http://localhost:3000",...(process.env.NEXORA_ALLOWED_ORIGINS||"").split(",").map(v=>v.trim()).filter(Boolean)];const origin=req.headers.origin;if(origin&&!allowed.includes(origin))return false;if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");return true;};
async function requirePremium(req){
  const base=process.env.SUPABASE_URL?.replace(/\\/$/,""),anon=process.env.SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!anon||!service)throw new Error("Konfigurasi Supabase belum lengkap.");
  const auth=req.headers.authorization||"";if(!auth.startsWith("Bearer "))return {error:"Sesi login tidak valid.",status:401};
  const userResponse=await fetch(base+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth},signal:AbortSignal.timeout(12000)});
  if(!userResponse.ok)return {error:"Sesi login tidak valid.",status:401};
  const user=await userResponse.json();
  const check=await fetch(base+"/rest/v1/nexora_topup_orders?user_id=eq."+encodeURIComponent(user.id)+"&status=eq.approved&amount_idr=gte.25000&select=id&limit=1",{headers:{apikey:service,Authorization:"Bearer "+service},signal:AbortSignal.timeout(12000)});
  if(!check.ok)throw new Error("Status premium gagal diperiksa.");
  if(!(await check.json()).length)return {error:"Pembuatan video hanya tersedia untuk akun Premium. Top up minimal Rp25.000.",status:403,code:"PREMIUM_REQUIRED"};
  return null;
}
function message(data,fallback){return data?.error?.message||data?.message||fallback;}
module.exports=async function handler(req,res){
  if(!cors(req,res))return res.status(403).json({error:"Origin not allowed"});
  if(req.method==="OPTIONS")return res.status(204).end();
  if(!["GET","POST"].includes(req.method))return res.status(405).json({error:"Method not allowed"});
  try{
    const denied=await requirePremium(req);if(denied)return res.status(denied.status).json(denied);
    const key=process.env.BANGUNWEB_API_KEY;if(!key)return res.status(503).json({error:"BANGUNWEB_API_KEY belum dikonfigurasi."});
    if(req.method==="POST"){
      const body=req.body||{},prompt=String(body.prompt||"").trim();
      const duration=Math.max(2,Math.min(45,Number(body.duration||10)));
      const aspect=["16:9","9:16","1:1","4:3","3:4","21:9","adaptive"].includes(body.aspect_ratio)?body.aspect_ratio:"9:16";
      if(prompt.length<3||prompt.length>5000||!Number.isFinite(duration))return res.status(400).json({error:"Prompt video harus 3–5000 karakter dan durasi 2–45 detik."});
      const upstream=await fetch("https://router.bangunweb.com/v1/studio/videos",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({type:"video_ai",prompt,duration:Math.min(60,Math.max(10,Math.ceil(duration/10)*10)),aspect_ratio:aspect,language:"id"}),signal:AbortSignal.timeout(60000)});
      const data=await upstream.json().catch(()=>({}));if(!upstream.ok)return res.status(502).json({error:message(data,"BangunWeb Studio gagal memulai video."),tokenCharged:false});
      const video=data.video||data;const id=video.id||video.job_id;if(!id)return res.status(502).json({error:"BangunWeb tidak mengembalikan ID proses video.",tokenCharged:false});
      return res.status(202).json({success:true,provider:"BangunWeb",video:{...video,id,provider:"bangunweb"}});
    }
    const id=String(req.query?.id||"").trim();if(!/^[a-zA-Z0-9_-]{4,120}$/.test(id))return res.status(400).json({error:"ID video tidak valid."});
    const upstream=await fetch("https://router.bangunweb.com/v1/studio/videos/"+encodeURIComponent(id),{headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(30000)});
    const data=await upstream.json().catch(()=>({}));if(!upstream.ok)return res.status(502).json({error:message(data,"Status video BangunWeb gagal dimuat.")});
    return res.status(200).json({success:true,provider:"BangunWeb",video:data.video||data});
  }catch(error){console.error("BangunWeb Studio:",error?.message||error);return res.status(502).json({error:error?.name==="TimeoutError"?"BangunWeb Studio terlalu lama merespons.":error?.message||"Layanan video sementara tidak tersedia.",tokenCharged:false});}
}
