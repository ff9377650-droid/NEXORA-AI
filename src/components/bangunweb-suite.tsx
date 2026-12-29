"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity, AudioLines, Check, ChevronDown, Clock3, Code2, Database, FileAudio,
  FileImage, FileSearch, Globe, ImagePlus, LoaderCircle, Music2, Play, RefreshCw,
  Search, ShieldCheck, Sparkles, Video, WandSparkles, X
} from "lucide-react";

const API=(process.env.NEXT_PUBLIC_NEXORA_API_URL||"https://nexora-backend-mocha.vercel.app").replace(/\/$/,"");
type Tool={id:string;title:string;description:string;group:string;icon:any;method:"POST"|"GET";admin?:boolean;fields:{name:string;label:string;placeholder?:string;type?:"textarea"|"select"|"file"|"number";value?:string;options?:string[]}[]};
const TOOLS:Tool[]=[
 {id:"messages",title:"Messages API",description:"Format percakapan bergaya Anthropic.",group:"AI & Model",icon:Code2,method:"POST",fields:[{name:"model",label:"Model",placeholder:"contoh: claude-sonnet"},{name:"max_tokens",label:"Max tokens",type:"number",value:"2048"},{name:"messages",label:"Messages JSON",type:"textarea",value:'[{"role":"user","content":"Jelaskan kemampuan model ini."}]'}]},
 {id:"responses",title:"Responses API",description:"API respons generatif dengan input terstruktur.",group:"AI & Model",icon:Sparkles,method:"POST",fields:[{name:"model",label:"Model",placeholder:"Nama model"},{name:"input",label:"Input",type:"textarea",value:'"Halo, perkenalkan dirimu."'}]},
 {id:"embeddings",title:"Embeddings",description:"Ubah teks menjadi vektor untuk pencarian semantik.",group:"AI & Model",icon:Database,method:"POST",fields:[{name:"model",label:"Model embedding",placeholder:"Model embeddings"},{name:"input",label:"Teks input",type:"textarea",value:'["NEXORA AI","BangunWeb API"]'}]},
 {id:"image",title:"Image Generation",description:"Buat gambar dari prompt teks.",group:"Kreatif",icon:FileImage,method:"POST",fields:[{name:"model",label:"Model gambar",placeholder:"Model image"},{name:"prompt",label:"Deskripsi gambar",type:"textarea",value:"A premium, photorealistic futuristic workspace, clean composition"},{name:"size",label:"Ukuran",type:"select",value:"1024x1024",options:["1024x1024","1536x1024","1024x1536"]}]},
 {id:"speech",title:"Text to Speech",description:"Ubah teks menjadi audio suara.",group:"Audio & Musik",icon:AudioLines,method:"POST",fields:[{name:"model",label:"Model TTS",placeholder:"Model audio"},{name:"voice",label:"Voice",placeholder:"alloy"},{name:"input",label:"Teks",type:"textarea",value:"Selamat datang di NEXORA AI."},{name:"response_format",label:"Format audio",type:"select",value:"mp3",options:["mp3","wav","opus","aac"]}]},
 {id:"music",title:"Music Generation",description:"Buat musik menggunakan model yang didukung.",group:"Audio & Musik",icon:Music2,method:"POST",fields:[{name:"model",label:"Model musik",placeholder:"Model music"},{name:"prompt",label:"Prompt musik",type:"textarea",value:"Instrumental cinematic ambient, warm piano and strings, no vocals"},{name:"duration",label:"Durasi (detik)",type:"number",value:"30"}]},
 {id:"video",title:"Video Generation",description:"Mulai pembuatan video dan ambil ID prosesnya.",group:"Video",icon:Video,method:"POST",fields:[{name:"model",label:"Model video",placeholder:"Model video"},{name:"prompt",label:"Prompt video",type:"textarea",value:"Cinematic aerial shot of a futuristic city at sunrise"},{name:"duration",label:"Durasi",type:"number",value:"5"},{name:"aspect_ratio",label:"Rasio",type:"select",value:"16:9",options:["16:9","9:16","1:1","4:3"]}]},
 {id:"web_search",title:"Web Search",description:"Cari informasi web dari model atau layanan pencarian.",group:"Riset",icon:Globe,method:"POST",fields:[{name:"query",label:"Kata kunci",type:"textarea",value:"Perkembangan AI terbaru"},{name:"max_results",label:"Jumlah hasil",type:"number",value:"5"}]},
 {id:"web_fetch",title:"Web Fetch",description:"Ambil konten dari halaman web.",group:"Riset",icon:FileSearch,method:"POST",fields:[{name:"url",label:"URL halaman",placeholder:"https://example.com"},{name:"format",label:"Format hasil",type:"select",value:"markdown",options:["markdown","text","html"]}]},
 {id:"x_search",title:"X Search",description:"Cari posting publik melalui endpoint X Search.",group:"Riset",icon:Search,method:"POST",fields:[{name:"query",label:"Kata kunci",type:"textarea",value:"AI models"},{name:"max_results",label:"Jumlah hasil",type:"number",value:"10"}]},
 {id:"ocr",title:"OCR",description:"Ekstrak teks dari gambar atau dokumen yang didukung API.",group:"Dokumen",icon:FileImage,method:"POST",fields:[{name:"model",label:"Model OCR",placeholder:"Model OCR"},{name:"image_url",label:"URL gambar",placeholder:"https://..."},{name:"language",label:"Bahasa",value:"id"}]},
 {id:"rerank",title:"Rerank",description:"Urutkan ulang dokumen berdasarkan relevansi query.",group:"AI & Model",icon:Activity,method:"POST",fields:[{name:"model",label:"Model rerank",placeholder:"Model rerank"},{name:"query",label:"Query",type:"textarea",value:"Apa itu NEXORA AI?"},{name:"documents",label:"Documents JSON",type:"textarea",value:'["NEXORA adalah platform AI.","Cuaca hari ini cerah.","NEXORA mengintegrasikan model AI."]'}]},
 {id:"transcribe",title:"Audio Transcription",description:"Transkripsikan file audio ke teks.",group:"Audio & Musik",icon:FileAudio,method:"POST",fields:[{name:"model",label:"Model transkripsi",placeholder:"whisper-1"},{name:"language",label:"Bahasa",value:"id"},{name:"fileBase64",label:"File audio",type:"file"}]},
 {id:"gemini",title:"Gemini Generate Content",description:"Endpoint kompatibilitas Gemini generateContent.",group:"AI & Model",icon:Sparkles,method:"POST",fields:[{name:"model",label:"Model Gemini",placeholder:"gemini-2.5-flash"},{name:"contents",label:"Contents JSON",type:"textarea",value:'[{"role":"user","parts":[{"text":"Halo, apa yang bisa kamu lakukan?"}]}]'}]},
 {id:"video_status",title:"Video Status",description:"Periksa status pekerjaan video.",group:"Video",icon:Clock3,method:"GET",fields:[{name:"id",label:"Video job ID",placeholder:"Masukkan ID video"}]},
 {id:"video_content",title:"Video Content",description:"Ambil hasil video yang sudah selesai.",group:"Video",icon:Play,method:"GET",fields:[{name:"id",label:"Video job ID",placeholder:"Masukkan ID video"}]},
 {id:"account",title:"Account API",description:"Informasi akun API BangunWeb bersama. Khusus admin.",group:"Admin",icon:ShieldCheck,method:"GET",admin:true,fields:[]},
 {id:"usage",title:"Usage API",description:"Ringkasan penggunaan key API BangunWeb bersama. Khusus admin.",group:"Admin",icon:Activity,method:"GET",admin:true,fields:[]}
];
const CATALOGS=[["models","Model Chat"],["embedding-models","Model Embedding"],["video-models","Model Video"],["tool-models","Model Tools"],["audio-voices","Voice Audio"]];
export function BangunWebSuite({premium,tokenBalance,onTopUp}:{premium:boolean;tokenBalance:number;onTopUp:()=>void}) {
 const [active,setActive]=useState("messages");
 const [values,setValues]=useState<Record<string,string>>({});
 const [result,setResult]=useState<any>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [catalog,setCatalog]=useState<any>(null);
 const [catalogBusy,setCatalogBusy]=useState(false);
 const [catalogType,setCatalogType]=useState("models");
 const [file,setFile]=useState<File|null>(null);
 const [showJson,setShowJson]=useState(false);
 const tool=TOOLS.find(x=>x.id===active)||TOOLS[0];
 const groups=useMemo(()=>[...new Set(TOOLS.filter(x=>!x.admin).map(x=>x.group))],[]);
 function value(field:{name:string;value?:string}){return values[tool.id+":"+field.name]??field.value??"";}
 function setValue(name:string,v:string){setValues(s=>({...s,[tool.id+":"+name]:v}));}
 async function auth(){const {data,error}=await supabase.auth.getSession();if(error||!data.session?.access_token)throw new Error("Sesi login berakhir. Silakan login kembali.");return data.session.access_token;}
 async function loadCatalog(type=catalogType){setCatalogBusy(true);setError("");try{const token=await auth();const r=await fetch(API+"/api/bangunweb?action="+encodeURIComponent(type),{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Katalog tidak dapat dimuat.");setCatalog(d);}catch(e){setError(e instanceof Error?e.message:"Gagal memuat katalog.");}finally{setCatalogBusy(false);}}
 async function run(){setBusy(true);setError("");setResult(null);try{
  const token=await auth();const payload:any={action:tool.id};
  for(const f of tool.fields){if(f.type==="file")continue;const raw=value(f);if(raw!==""){if(["messages","input","contents","documents"].includes(f.name)&&f.type==="textarea"){try{payload[f.name]=JSON.parse(raw);}catch{throw new Error("Format JSON pada "+f.label+" tidak valid.");}}else if(f.type==="number")payload[f.name]=Number(raw);else payload[f.name]=raw;}}
  if(tool.id==="transcribe"){if(!file)throw new Error("Pilih file audio terlebih dahulu.");if(file.size>3*1024*1024)throw new Error("Batas unggahan transkripsi dari Workspace 3 MB; API provider mendukung sampai 25 MB.");const b64=await new Promise<string>((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(String(rd.result||""));rd.onerror=()=>reject(new Error("File gagal dibaca."));rd.readAsDataURL(file);});payload.fileBase64=b64;payload.filename=file.name;payload.mimeType=file.type;}
  const query=tool.method==="GET"&&tool.id!=="account"&&tool.id!=="usage"?"?action="+tool.id+"&id="+encodeURIComponent(payload.id||""):"";
  const url=tool.method==="GET"?API+"/api/bangunweb"+(query||"?action="+tool.id):API+"/api/bangunweb";
  const r=await fetch(url,{method:tool.method,headers:{Authorization:"Bearer "+token,...(tool.method==="POST"?{"Content-Type":"application/json"}:{})},...(tool.method==="POST"?{body:JSON.stringify(payload)}:{}),cache:"no-store"});
  const type=r.headers.get("content-type")||"";const d=type.includes("application/json")?await r.json():{text:await r.text()};
  if(!r.ok)throw new Error(d.error||d.message||"Permintaan BangunWeb gagal.");
  setResult(d);
 }catch(e){setError(e instanceof Error?e.message:"Permintaan gagal.");}finally{setBusy(false);}}
 return <section className="bw-suite">
  <div className="bw-suite-head"><div><span className="bw-eyebrow">NEXORA PREMIUM · BANGUNWEB</span><h2>AI Suite</h2><p>Akses alat AI, media, riset, dan developer dalam satu workspace.</p></div><div className="bw-balance"><span>SALDO</span><strong>{tokenBalance.toLocaleString("id-ID")}</strong><small>NEXORA tokens</small></div></div>
  {!premium?<div className="bw-locked"><ShieldCheck size={27}/><h3>BangunWeb Suite terkunci</h3><p>Aktifkan Premium melalui top up minimal Rp25.000 untuk membuka seluruh alat.</p><button onClick={onTopUp}>Aktifkan Premium</button></div>:<>
   <div className="bw-catalog"><div><strong>Katalog API & model</strong><small>Ambil daftar model dan kemampuan terbaru dari BangunWeb.</small></div><div className="bw-catalog-controls"><select value={catalogType} onChange={e=>setCatalogType(e.target.value)}>{CATALOGS.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select><button onClick={()=>void loadCatalog()} disabled={catalogBusy}>{catalogBusy?<LoaderCircle className="bw-spin" size={15}/>:<RefreshCw size={15}/>} Muat</button></div></div>
   {catalog&&<div className="bw-catalog-result"><pre>{JSON.stringify(catalog,null,2)}</pre></div>}
   <div className="bw-suite-body"><nav className="bw-tool-nav">{groups.map(group=><div key={group}><span>{group}</span>{TOOLS.filter(t=>t.group===group).map(t=><button key={t.id} className={active===t.id?"active":""} onClick={()=>{setActive(t.id);setResult(null);setError("");}}><t.icon size={16}/>{t.title}</button>)}</div>)}<div><span>ADMINISTRATOR</span>{TOOLS.filter(t=>t.admin).map(t=><button key={t.id} className={active===t.id?"active":""} onClick={()=>{setActive(t.id);setResult(null);setError("");}}><t.icon size={16}/>{t.title}</button>)}</div></nav>
    <div className="bw-tool-panel"><div className="bw-tool-title"><div className="bw-tool-icon"><tool.icon size={20}/></div><div><h3>{tool.title}</h3><p>{tool.description}</p></div><span className="bw-method">{tool.method}</span></div>
     {tool.admin&&<div className="bw-admin-note">Data ini berasal dari akun API bersama dan hanya bisa dibuka oleh admin NEXORA.</div>}
     <div className="bw-fields">{tool.fields.map(f=><label key={f.name}><span>{f.label}</span>{f.type==="textarea"?<textarea rows={5} value={value(f)} onChange={e=>setValue(f.name,e.target.value)}/>:f.type==="select"?<select value={value(f)} onChange={e=>setValue(f.name,e.target.value)}>{(f.options||[]).map(x=><option key={x}>{x}</option>)}</select>:f.type==="file"?<input type="file" accept="audio/*" onChange={e=>setFile(e.target.files?.[0]||null)}/>:<input type={f.type==="number"?"number":"text"} placeholder={f.placeholder} value={value(f)} onChange={e=>setValue(f.name,e.target.value)}/>}</label>)}</div>
     <div className="bw-run-row"><button className="bw-run" onClick={()=>void run()} disabled={busy||tokenBalance<=0}><span>{busy?<LoaderCircle className="bw-spin" size={17}/>:<WandSparkles size={17}/>}</span>{busy?"Memproses...":"Jalankan "+tool.title}</button><small>Premium aktif · {tokenBalance.toLocaleString("id-ID")} token tersedia</small></div>
     {error&&<div className="bw-error">{error}</div>}
     {result&&<div className="bw-output"><div className="bw-output-head"><strong>Hasil API</strong><button onClick={()=>setShowJson(v=>!v)}>{showJson?"Sembunyikan":"Lihat JSON" } <ChevronDown size={14}/></button></div>{result.result?.data?.[0]?.url&&<img src={result.result.data[0].url} alt="Hasil generasi" loading="lazy"/>}{result.result?.url&&tool.id==="speech"&&<audio controls src={result.result.url}/>}{result.base64&&tool.id==="speech"&&<audio controls src={"data:"+result.mimeType+";base64,"+result.base64}/>}{result.result?.text&&<p>{result.result.text}</p>}{result.result?.choices?.[0]?.message?.content&&<p>{result.result.choices[0].message.content}</p>}{result.result?.id&&<p>Job ID: <code>{result.result.id}</code></p>}{showJson&&<pre>{JSON.stringify(result,null,2)}</pre>}</div>}
    </div>
   </div>
  </>}
 </section>;
}