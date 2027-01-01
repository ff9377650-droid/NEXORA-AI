const PACKAGES = {
  perdana: { amount: 10000, tokens: 23000000 },
  hemat: { amount: 25000, tokens: 72000000 },
  pro: { amount: 45000, tokens: 150000000 },
  bisnis: { amount: 129000, tokens: 520000000 },
  mega: { amount: 299000, tokens: 1300000000 },
  ultra: { amount: 699000, tokens: 3375000000 },
  sultan: { amount: 1590000, tokens: 8400000000 },
  korporat: { amount: 3890000, tokens: 21000000000 },
  raja: { amount: 5000000, tokens: 28000000000 }
};
const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

function cors(req,res) {
  const allowed=(process.env.NEXORA_ALLOWED_ORIGINS||"https://nexora-ai-nu-three.vercel.app,capacitor://localhost,http://localhost:3000").split(",").map(v=>v.trim());
  const origin=req.headers.origin;
  if(origin&&!allowed.includes(origin)) return false;
  if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  return true;
}
async function authUser(req){
  const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!URL||!ANON||!token)return null;
  const r=await fetch(URL.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:ANON,Authorization:"Bearer "+token},signal:AbortSignal.timeout(12000)});
  return r.ok?r.json():null;
}
async function db(path,options={}){
  if(!URL||!SERVICE)throw new Error("SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.");
  const r=await fetch(URL.replace(/\/$/,"")+"/rest/v1/"+path,{...options,headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json",...(options.headers||{})},signal:AbortSignal.timeout(15000)});
  const raw=await r.text();let data=null;try{data=raw?JSON.parse(raw):null;}catch{data={message:raw};}
  if(!r.ok)throw new Error(data?.message||data?.hint||"Database request failed");
  return data;
}
async function isAdmin(id){
  const rows=await db("nexora_profiles?select=role&user_id=eq."+encodeURIComponent(id)+"&limit=1");
  return rows?.[0]?.role==="admin";
}
const fail=(res,status,error)=>res.status(status).json({success:false,error});
module.exports=async function handler(req,res){
  if(!cors(req,res))return fail(res,403,"Origin not allowed");
  if(req.method==="OPTIONS")return res.status(204).end();
  if(!["GET","POST"].includes(req.method))return fail(res,405,"Method not allowed");
  try{
    const user=await authUser(req);if(!user?.id)return fail(res,401,"Silakan login kembali.");
    const action=String(req.query.action||req.body?.action||"");
    if(req.method==="POST"&&action==="track-device"){
      const userAgent=String(req.headers["user-agent"]||"").slice(0,1000);
      const platform=String(req.body?.platform||"").slice(0,120);
      await db("nexora_profiles?user_id=eq."+encodeURIComponent(user.id),{method:"PATCH",body:JSON.stringify({device_user_agent:userAgent,device_platform:platform,device_last_seen_at:new Date().toISOString()})});
      return res.status(200).json({success:true});
    }
    if(req.method==="POST"&&action==="create-order"){
      const p=PACKAGES[String(req.body?.packageId||"")];if(!p)return fail(res,400,"Paket token tidak valid.");
      const code="NX-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,7).toUpperCase();
      const serviceFee=Math.round(p.amount*0.12);
      const totalAmount=p.amount+serviceFee;
      const rows=await db("nexora_topup_orders",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify([{order_code:code,user_id:user.id,package_id:String(req.body.packageId),package_price_idr:p.amount,service_fee_idr:serviceFee,amount_idr:totalAmount,package_tokens:p.tokens,expires_at:new Date(Date.now()+3600000).toISOString()}])});
      return res.status(201).json({success:true,order:rows[0]});
    }
    if(req.method==="POST"&&action==="submit-proof"){
      const orderId=String(req.body?.orderId||""),path=String(req.body?.storagePath||"");
      if(!/^[0-9a-f-]{36}$/i.test(orderId)||!path.startsWith(user.id+"/"+orderId+"/"))return fail(res,400,"Bukti pembayaran tidak valid.");
      const rows=await db("nexora_topup_orders?select=id,status,expires_at& id=eq.".replace(" ","")+encodeURIComponent(orderId)+"&user_id=eq."+encodeURIComponent(user.id)+"&limit=1");
      const order=rows?.[0];if(!order||order.status!=="pending")return fail(res,409,"Pesanan tidak ditemukan atau sudah dikirim.");
      if(Date.now()>Date.parse(order.expires_at)){
        await db("nexora_topup_orders?id=eq."+encodeURIComponent(orderId)+"&user_id=eq."+encodeURIComponent(user.id),{method:"PATCH",body:JSON.stringify({status:"expired"})});
        return fail(res,410,"Waktu pembayaran 1 jam telah habis. Buat pesanan baru.");
      }
      const updated=await db("nexora_topup_orders?id=eq."+encodeURIComponent(orderId)+"&user_id=eq."+encodeURIComponent(user.id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status:"under_review",proof_path:path,submitted_at:new Date().toISOString()})});
      return res.status(200).json({success:true,order:updated?.[0]});
    }
    if(req.method==="GET"&&action==="wallet"){
      const [wallets,orders]=await Promise.all([
        db("nexora_wallets?select=token_balance&user_id=eq."+encodeURIComponent(user.id)+"&limit=1"),
        db("nexora_topup_orders?select=id,order_code,amount_idr,package_price_idr,service_fee_idr,package_tokens,credited_tokens,status,created_at,expires_at,submitted_at,reviewed_at,admin_note&user_id=eq."+encodeURIComponent(user.id)+"&order=created_at.desc&limit=30")
      ]);
      const premiumRows=await db("nexora_topup_orders?select=id&user_id=eq."+encodeURIComponent(user.id)+"&status=eq.approved&amount_idr=gte.25000&limit=1");
      const premiumAccess=Array.isArray(premiumRows)&&premiumRows.length>0;
      return res.status(200).json({success:true,tokenBalance:wallets?.[0]?.token_balance||0,orders:orders||[],premiumAccess,premiumMinimumIdr:25000,accessTier:premiumAccess?"premium":"free"});
    }
    if(req.method==="GET"&&action==="admin"){
      if(!await isAdmin(user.id))return fail(res,403,"Akses admin diperlukan.");
      const [orders,profiles,wallets,authRes]=await Promise.all([
        db("nexora_topup_orders?select=*&order=created_at.desc&limit=200"),
        db("nexora_profiles?select=user_id,role,created_at,device_user_agent,device_platform,device_last_seen_at&order=created_at.desc&limit=500"),
        db("nexora_wallets?select=user_id,token_balance&limit=500"),
        fetch(URL.replace(/\/$/,"")+"/auth/v1/admin/users?page=1&per_page=500",{headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE},signal:AbortSignal.timeout(15000)})
      ]);
      const authData=authRes.ok?await authRes.json():{users:[]};
      const users=(authData.users||[]).map(a=>({id:a.id,email:a.email,created_at:a.created_at,last_sign_in_at:a.last_sign_in_at,banned_until:a.banned_until||null,role:profiles.find(p=>p.user_id===a.id)?.role||"user",token_balance:wallets.find(w=>w.user_id===a.id)?.token_balance||0,user_agent:profiles.find(p=>p.user_id===a.id)?.device_user_agent||null,device_platform:profiles.find(p=>p.user_id===a.id)?.device_platform||null,device_last_seen_at:profiles.find(p=>p.user_id===a.id)?.device_last_seen_at||null}));
      const proofEntries=await Promise.all((orders||[]).filter(o=>o.proof_path).map(async o=>{
        const r=await fetch(URL.replace(/\/$/,"")+"/storage/v1/object/sign/nexora-payment-proofs/"+o.proof_path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});
        const d=r.ok?await r.json():{};return [o.id,d.signedURL?URL.replace(/\/$/,"")+"/storage/v1"+d.signedURL:null];
      }));
      return res.status(200).json({success:true,orders:orders||[],users,proofUrls:Object.fromEntries(proofEntries)});
    }
    if(req.method==="POST"&&action==="review"){
      if(!await isAdmin(user.id))return fail(res,403,"Akses admin diperlukan.");
      const orderId=String(req.body?.orderId||""),status=String(req.body?.status||"");
      const tokens=req.body?.tokens==null||req.body.tokens===""?null:Number(req.body.tokens);
      const note=String(req.body?.note||"").slice(0,500);
      if(!/^[0-9a-f-]{36}$/i.test(orderId)||!["approved","rejected"].includes(status)||(tokens!==null&&(!Number.isSafeInteger(tokens)||tokens<=0)))return fail(res,400,"Data verifikasi tidak valid.");
      const result=await db("rpc/nexora_admin_review_topup",{method:"POST",body:JSON.stringify({p_order_id:orderId,p_status:status,p_tokens:tokens,p_note:note,p_admin_id:user.id})});
      return res.status(200).json({success:true,result});
    }
    return fail(res,400,"Action tidak dikenal.");
  }catch(error){console.error("NEXORA wallet error:",error?.message||error);return fail(res,500,error?.message||"Terjadi kesalahan server.");}
};
