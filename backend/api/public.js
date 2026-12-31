const handlers={weather:require("../lib/public/weather"),news:require("../lib/public/news"),youtube:require("../lib/public/youtube")};
module.exports=async function handler(req,res){
 const service=String(req.query.service||"").toLowerCase();
 const selected=handlers[service];
 if(!selected)return res.status(404).json({error:"Public API route not found"});
 return selected(req,res);
};
