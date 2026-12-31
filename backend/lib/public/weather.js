function cors(req, res) {
  const defaults = ["https://nexora-ai-nu-three.vercel.app","https://localhost","capacitor://localhost","http://localhost:3000"];
  const configured = (process.env.NEXORA_ALLOWED_ORIGINS || "").split(",").map(v=>v.trim()).filter(Boolean);
  const origin=req.headers.origin;
  const preview=typeof origin==="string" && /^https:\/\/nexora-ai-[a-z0-9-]+\.vercel\.app$/i.test(origin);
  if(origin&&!defaults.includes(origin)&&!configured.includes(origin)&&!preview)return false;
  if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age","86400");
  return true;
}
module.exports=async function handler(req,res){
 if(!cors(req,res))return res.status(403).json({error:"Origin not allowed"});
 if(req.method==="OPTIONS")return res.status(204).end();
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 const lat=Number(req.query.lat),lon=Number(req.query.lon);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -11||lat>6||lon<94||lon>142)return res.status(400).json({error:"Koordinat Indonesia tidak valid"});
 try{
  const weatherUrl=new URL("https://api.open-meteo.com/v1/forecast");
  weatherUrl.search=new URLSearchParams({latitude:String(lat),longitude:String(lon),current:["temperature_2m","relative_humidity_2m","apparent_temperature","is_day","precipitation","weather_code","wind_speed_10m","wind_direction_10m"].join(","),hourly:["temperature_2m","precipitation_probability","weather_code"].join(","),daily:["weather_code","temperature_2m_max","temperature_2m_min","precipitation_probability_max","sunrise","sunset"].join(","),timezone:"auto",forecast_days:"7"}).toString();
  const reverseUrl=new URL("https://nominatim.openstreetmap.org/reverse");
  reverseUrl.search=new URLSearchParams({format:"jsonv2",lat:String(lat),lon:String(lon),zoom:"16",addressdetails:"1"}).toString();
  const [wr,lr]=await Promise.all([fetch(weatherUrl,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)}),fetch(reverseUrl,{headers:{Accept:"application/json","User-Agent":"NEXORA-ONE-AI/1.0 (weather location lookup)"},signal:AbortSignal.timeout(15000)})]);
  if(!wr.ok)throw new Error("Weather provider unavailable");
  const data=await wr.json();let location=null;
  if(lr.ok){const geo=await lr.json(),a=geo.address||{};location={label:geo.display_name||null,village:a.village||a.suburb||a.neighbourhood||a.hamlet||null,district:a.city_district||a.county||a.municipality||null,city:a.city||a.town||a.regency||a.state_district||null,province:a.state||null,country:a.country||"Indonesia"};}
  res.setHeader("Cache-Control","public, s-maxage=300, stale-while-revalidate=600");
  return res.status(200).json({success:true,provider:"Open-Meteo",attribution:"Weather data: Open-Meteo. Location data: OpenStreetMap contributors.",coordinates:{latitude:lat,longitude:lon},location,current:data.current,hourly:data.hourly,daily:data.daily,timezone:data.timezone,updatedAt:new Date().toISOString()});
 }catch(error){console.error("Weather API:",error.message);return res.status(502).json({error:"Cuaca atau informasi lokasi sementara tidak dapat dimuat"});}
};