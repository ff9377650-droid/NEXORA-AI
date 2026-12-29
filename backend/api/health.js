function cors(req,res){
  const defaults=["https://nexora-ai-nu-three.vercel.app","https://localhost","capacitor://localhost","http://localhost:3000"];
  const allowed=new Set([...defaults,...(process.env.NEXORA_ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean)]);
  const origin=req.headers.origin;
  if(origin&&!allowed.has(origin))return false;
  if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  return true;
}
module.exports=async function handler(req,res){
  if(!cors(req,res))return res.status(403).json({ok:false,error:"Origin not allowed"});
  if(req.method==="OPTIONS")return res.status(204).end();
  if(req.method!=="GET")return res.status(405).json({ok:false,error:"Method not allowed"});
  const env={
    supabaseUrl:Boolean(process.env.SUPABASE_URL),
    supabaseAnonKey:Boolean(process.env.SUPABASE_ANON_KEY),
    supabaseServiceRoleKey:Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    bangunwebApiKey:Boolean(process.env.BANGUNWEB_API_KEY),
    groqApiKey:Boolean(process.env.GROQ_API_KEY),
    cloudflareAccountId:Boolean(process.env.CLOUDFLARE_ACCOUNT_ID),
    cloudflareApiToken:Boolean(process.env.CLOUDFLARE_API_TOKEN||process.env.CLOUDFLARE_API_KEY)
  };
  const required=["supabaseUrl","supabaseAnonKey","supabaseServiceRoleKey"];
  const missing=required.filter(key=>!env[key]);
  let supabaseReachable=false;
  if(env.supabaseUrl&&env.supabaseAnonKey){
    try{
      const rawBase=process.env.SUPABASE_URL;
      const base=rawBase.endsWith("/")?rawBase.slice(0,-1):rawBase;
      const response=await fetch(base+"/auth/v1/health",{headers:{apikey:process.env.SUPABASE_ANON_KEY},signal:AbortSignal.timeout(8000)});
      supabaseReachable=response.ok;
    }catch(error){console.error("Health Supabase check:",error?.message||error);}
  }
  const ready=missing.length===0;
  res.setHeader("Cache-Control","no-store, max-age=0");
  return res.status(ready?200:503).json({ok:ready,supabaseReachable,environment:env,missing,service:"NEXORA Backend",timestamp:new Date().toISOString()});
}
