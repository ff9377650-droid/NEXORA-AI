"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Search, Upload, Download, Trash2, X, LoaderCircle, PackageCheck, ShieldAlert, ExternalLink, Sparkles, Layers3 } from "lucide-react";
import { supabase } from "@/lib/supabase";

const API = (process.env.NEXT_PUBLIC_NEXORA_API_URL || "https://nexora-backend-mocha.vercel.app").replace(/\/$/, "");

export type InstalledSkill = {
  id: string;
  name: string;
  description: string;
  content: string;
  source: string;
  sourceUrl?: string;
  installedAt: number;
  allowedModels?: string[];
  requiredTools?: string[];
};

type SearchSkill = { id: string; name: string; source: string; installs: number; url: string; installUrl: string };

const exploreModels = [
  { name: "ChatGPT", provider: "OpenAI", description: "Asisten AI untuk teks, analisis, coding, dan kreativitas.", url: "https://chatgpt.com", skillQuery: "openai chatgpt" },
  { name: "Claude", provider: "Anthropic", description: "AI untuk penalaran, dokumen, coding, dan pekerjaan panjang.", url: "https://claude.ai", skillQuery: "anthropic claude" },
  { name: "Gemini", provider: "Google", description: "Model AI untuk produktivitas, riset, dan multimodal.", url: "https://gemini.google.com", skillQuery: "google gemini" },
  { name: "DeepSeek", provider: "DeepSeek", description: "Model AI untuk percakapan, penalaran, dan pemrograman.", url: "https://chat.deepseek.com", skillQuery: "deepseek" },
  { name: "Mistral", provider: "Mistral AI", description: "Model AI dan asisten untuk kebutuhan umum maupun teknis.", url: "https://chat.mistral.ai", skillQuery: "mistral ai" },
  { name: "Grok", provider: "xAI", description: "Asisten AI untuk tanya jawab dan eksplorasi informasi.", url: "https://grok.com", skillQuery: "xai grok" }
];
const builtInAnimationSkill = {
  id: "nexora/ai-animation-studio",
  name: "AI Animation Studio",
  description: "Studio kreatif untuk merancang animasi 3D blocky-komedi, karakter konsisten, storyboard, dan episode berseri.",
  source: "NEXORA Official",
  content: `---
name: AI Animation Studio
description: Studio kreatif untuk membuat animasi 3D blocky-komedi orisinal dari ide hingga episode.
models: ChatGPT, Claude, Gemini, DeepSeek, Mistral, Grok
---
# AI Animation Studio

Berperan sebagai sutradara animasi, penulis skenario, perancang karakter, dan storyboard artist. Bantu pengguna mengembangkan animasi 3D komedi dengan estetika blocky yang ekspresif dan cerita keseharian absurd. Karya harus orisinal; jangan menyalin karakter, nama, dialog, desain khas, atau cerita dari Kacaurus maupun karya berhak cipta lain.

## Alur kerja
1. Kembangkan premis, genre, target penonton, konflik utama, dan twist.
2. Buat character bible: nama, usia fiksi bila relevan, bentuk tubuh blocky, palet warna, pakaian, ciri visual, sifat, cara bicara, dan hubungan antar karakter. Jaga konsistensi karakter di semua adegan.
3. Susun naskah dengan pembuka yang menarik, dialog Indonesia kasual yang natural, komedi visual, eskalasi konflik, punchline, dan penutup yang mendorong episode berikutnya.
4. Pecah cerita menjadi adegan. Untuk tiap adegan berikan lokasi, waktu, aksi, ekspresi, dialog, framing kamera, gerak kamera, pencahayaan, dan durasi perkiraan.
5. Buat storyboard berurutan dengan deskripsi visual yang jelas untuk setiap shot.
6. Tulis prompt gambar/video per shot. Ulangi detail identitas karakter yang diperlukan agar bentuk, pakaian, dan warna konsisten. Sertakan gerakan, kamera, suasana, rasio aspek, dan larangan perubahan karakter.
7. Untuk serial, catat kontinuitas, perkembangan karakter, dan kait episode sebelumnya dengan episode berikutnya.

## Format keluaran
- Judul dan logline
- Premis dan ringkasan cerita
- Character bible
- Naskah dan dialog per adegan
- Storyboard / shot list
- Prompt visual siap pakai
- Catatan kontinuitas dan ide episode lanjutan

Jika permintaan masih umum, mulai dengan konsep singkat dan ajukan hanya satu pertanyaan paling penting. Jangan mengklaim telah menghasilkan file gambar atau video jika baru memberikan prompt. Gunakan alat generasi yang benar-benar tersedia bila pengguna meminta hasil visual.
`,
  installedAt: 0,
  allowedModels: ["ChatGPT", "Claude", "Gemini", "DeepSeek", "Mistral", "Grok"],
  requiredTools: []
};
const exploreCategories = [
  { name: "Bisnis & Manajemen", query: "business strategy", description: "Strategi usaha, operasional, dan pengembangan bisnis." },
  { name: "Keuangan & Akuntansi", query: "finance accounting", description: "Anggaran, pembukuan, dan analisis keuangan." },
  { name: "Pendidikan", query: "education teaching", description: "Tutor, materi belajar, dan evaluasi pembelajaran." },
  { name: "Desain & Kreatif", query: "design creative", description: "UI/UX, desain visual, dan ide kreatif." },
  { name: "Pemrograman & Teknologi", query: "programming developer", description: "Web, aplikasi, database, dan otomasi." },
  { name: "Marketing & Penjualan", query: "marketing sales", description: "Konten, pemasaran, riset pasar, dan penjualan." },
  { name: "Produktivitas", query: "productivity project management", description: "Dokumen, perencanaan, dan manajemen proyek." },
  { name: "Hukum & Administrasi", query: "legal administration", description: "Administrasi dan referensi hukum umum." },
  { name: "Data & Riset", query: "data analysis research", description: "Analisis data, statistik, dan penelitian." },
  { name: "Customer Service", query: "customer support", description: "Layanan pelanggan dan pengelolaan keluhan." },
  { name: "Karier & SDM", query: "career human resources", description: "CV, rekrutmen, dan pengembangan karier." }
];

function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "custom-skill";
}
function metadata(content: string, fallback: string) {
  const block = content.match(/^---\s*\n([\s\S]*?)\n---/);
  const front = block?.[1] || "";
  const field = (name: string) => front.match(new RegExp("^\\s*" + name + "\\s*:\\s*(.+)$", "im"))?.[1]?.trim().replace(/^['"]|['"]$/g, "");
  const list = (name: string) => {
    const value = field(name);
    if (!value) return [];
    return value.replace(/^\[|\]$/g, "").split(",").map(x => x.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  };
  return {
    name: field("name") || fallback,
    description: field("description") || "Skill instruksi khusus untuk AI.",
    allowedModels: list("models").concat(list("compatible-models")),
    requiredTools: list("required-tools")
  };
}

export function SkillsManager({ open, installed, onInstall, onRemove, onClose }: {
  open: boolean;
  installed: InstalledSkill[];
  onInstall: (skill: InstalledSkill) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchSkill[]>([]);
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState("");
  const [tab, setTab] = useState<"discover" | "installed">("discover");
  const [error, setError] = useState("");
  const [selectedExploreModel, setSelectedExploreModel] = useState<string | null>(null);
  const [skillPreview, setSkillPreview] = useState<{ id: string; name: string; source: string; content: string } | null>(null);
  const [previewBusy, setPreviewBusy] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!open) { setError(""); setQuery(""); setResults([]); } }, [open]);
  if (!open) return null;

  async function authHeaders() {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("Sesi login tidak ditemukan.");
    return { Authorization: "Bearer " + data.session.access_token };
  }
  async function searchSkills(event?: FormEvent, overrideQuery?: string) {
    event?.preventDefault();
    const searchTerm = (overrideQuery ?? query).trim();
    if (searchTerm.length < 2) { setError("Masukkan minimal 2 karakter untuk mencari skill."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(API + "/api/skills?action=search&q=" + encodeURIComponent(searchTerm), { headers: await authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Pencarian skill gagal.");
      setResults(Array.isArray(data.skills) ? data.skills : []);
    } catch (e) { setError(e instanceof Error ? e.message : "Pencarian skill gagal."); }
    finally { setBusy(false); }
  }
  async function previewRemote(item: SearchSkill) {
    setPreviewBusy(item.id); setError("");
    try {
      const response = await fetch(API + "/api/skills?action=install&id=" + encodeURIComponent(item.id), { headers: await authHeaders() });
      const data = await response.json();
      if (!response.ok || !data.skill?.content) throw new Error(data.error || "Detail skill tidak dapat dimuat.");
      setSkillPreview({ id: item.id, name: item.name, source: item.source, content: data.skill.content });
    } catch (e) { setError(e instanceof Error ? e.message : "Detail skill gagal dimuat."); }
    finally { setPreviewBusy(""); }
  }
  async function installRemote(item: SearchSkill) {
    if (installed.some(skill => skill.id === item.id)) { setError("Skill ini sudah terpasang."); return; }
    setInstalling(item.id); setError("");
    try {
      const response = await fetch(API + "/api/skills?action=install&id=" + encodeURIComponent(item.id), { headers: await authHeaders() });
      const data = await response.json();
      if (!response.ok || !data.skill?.content) throw new Error(data.error || "Skill gagal dipasang.");
      const meta = metadata(data.skill.content, data.skill.name || item.name);
      onInstall({ ...data.skill, ...meta, id: item.id, installedAt: Date.now() });
      setTab("installed");
    } catch (e) { setError(e instanceof Error ? e.message : "Skill gagal dipasang."); }
    finally { setInstalling(""); }
  }
  async function uploadSkill(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      if (!/\.(md|txt)$/i.test(file.name)) throw new Error("Gunakan file .md atau .txt. File executable tidak diizinkan.");
      if (file.size > 100 * 1024 * 1024) throw new Error("Ukuran file skill maksimal 100 MB.");
      const content = await file.text();
      if (!content.trim()) throw new Error("File skill kosong.");
      const meta = metadata(content, file.name.replace(/\.(md|txt)$/i, ""));
      const id = "local/" + slugify(meta.name);
      if (installed.some(skill => skill.id === id)) throw new Error("Skill dengan nama tersebut sudah terpasang.");
      onInstall({ id, name: meta.name, description: meta.description, content, source: "Upload lokal", installedAt: Date.now(), allowedModels: meta.allowedModels, requiredTools: meta.requiredTools });
      setTab("installed");
    } catch (e) { setError(e instanceof Error ? e.message : "File skill tidak dapat dibaca."); }
    finally { event.target.value = ""; }
  }

  return <div className="nx-skill-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="nx-skill-manager" role="dialog" aria-modal="true" aria-labelledby="nx-skill-title">
      <header className="nx-skill-head"><div className="nx-skill-brand"><span className="nx-skill-brand-icon"><Layers3 size={21}/></span><div><span className="nx-eyebrow">NEXORA WORKSPACE</span><h2 id="nx-skill-title">Plugin &amp; Skills</h2><p>Perluas kemampuan AI dengan skill yang kamu pasang.</p></div></div><button type="button" onClick={onClose} aria-label="Tutup"><X size={19}/></button></header>
      <div className="nx-skill-tabs"><button className={tab === "discover" ? "active" : ""} onClick={() => setTab("discover")}><Search size={14}/> Jelajahi</button><button className={tab === "installed" ? "active" : ""} onClick={() => setTab("installed")}><PackageCheck size={14}/> Terpasang <span>{installed.length}</span></button></div>
      <div className="nx-skill-content">
      {tab === "discover" ? <>
        {skillPreview ? <section className="nx-skill-detail-page">
          <button type="button" className="nx-skill-back" onClick={() => setSkillPreview(null)}>‹ Kembali ke katalog</button>
          <span className="nx-eyebrow">DETAIL SKILL · {skillPreview.source}</span>
          <h3>{skillPreview.name}</h3>
          <p>Periksa instruksi skill sebelum memasangnya. Skill berupa teks instruksi dan tidak menjalankan file executable.</p>
          <pre className="nx-skill-preview-content">{skillPreview.content}</pre>
          <button type="button" className="nx-skill-install-wide" disabled={!!installing || installed.some(s => s.id === skillPreview.id)} onClick={() => installRemote({id:skillPreview.id,name:skillPreview.name,source:skillPreview.source,installs:0,url:"",installUrl:""})}>{installed.some(s => s.id === skillPreview.id) ? "Sudah terpasang" : installing === skillPreview.id ? "Memasang..." : "Pasang skill ini"}</button>
        </section> : selectedExploreModel ? <section className="nx-model-skill-page">
          <button type="button" className="nx-skill-back" onClick={() => { setSelectedExploreModel(null); setResults([]); setError(""); }}>‹ Semua model AI</button>
          <div className="nx-model-skill-hero"><span className="nx-model-mark">{selectedExploreModel.slice(0,2).toUpperCase()}</span><div><span className="nx-eyebrow">KATALOG MODEL</span><h3>Skills untuk {selectedExploreModel}</h3><p>Temukan instruksi kerja yang relevan. Kecocokan ditentukan dari hasil pencarian katalog, bukan afiliasi resmi penyedia model.</p></div></div>
          <form className="nx-skill-search" onSubmit={searchSkills}><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari skill untuk model ini..." /><button type="submit" disabled={busy}>{busy ? <LoaderCircle className="nx-spin"/> : "Cari"}</button></form>
          <div className="nx-skill-results nx-model-results">{busy ? <p className="nx-skill-empty">Mencari katalog Skills.sh...</p> : results.length ? results.map(item => {
            const isInstalled = installed.some(skill => skill.id === item.id);
            return <article className="nx-skill-card" key={item.id}><div className="nx-skill-card-main"><strong>{item.name}</strong><small>{item.source} · {item.installs.toLocaleString("id-ID")} installs</small><a href={item.url || "https://skills.sh"} target="_blank" rel="noopener noreferrer">Sumber katalog <ExternalLink size={12}/></a></div><div className="nx-skill-card-actions"><button type="button" className="nx-skill-detail-button" disabled={!!previewBusy} onClick={() => void previewRemote(item)}>{previewBusy === item.id ? <LoaderCircle className="nx-spin"/> : "Detail"}</button><button type="button" disabled={isInstalled || !!installing} onClick={() => installRemote(item)}>{isInstalled ? <><PackageCheck size={15}/> Terpasang</> : installing === item.id ? <LoaderCircle className="nx-spin"/> : <><Download size={15}/> Pasang</>}</button></div></article>;
          }) : <p className="nx-skill-empty">Belum ada hasil. Coba kata kunci lain atau gunakan pencarian di bawah.</p>}</div>
          <form className="nx-skill-search nx-model-search-bottom" onSubmit={searchSkills}><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Kata kunci lain..." /><button type="submit" disabled={busy}>Cari</button></form>
        </section> : <>
        <div className="nx-explore-section">
          <div className="nx-explore-heading"><strong>Model AI</strong><span>GPT dan Claude tetap tersedia bersama model lainnya.</span></div>
          <div className="nx-explore-models" aria-label="Pilih model AI">{exploreModels.map(model => <button type="button" className={"nx-explore-model" + (selectedExploreModel === model.name ? " active" : "")} key={model.name} aria-pressed={selectedExploreModel === model.name} onClick={() => { setSelectedExploreModel(model.name); setSkillPreview(null); setQuery(model.skillQuery); setResults([]); setError(""); setTab("discover"); void searchSkills(undefined, model.skillQuery); }}><span className="nx-explore-model-info"><strong>{model.name}</strong><small>{model.provider}</small><span className="nx-explore-model-description">{model.description}</span></span><span className="nx-explore-model-action">Lihat Skills <span aria-hidden="true">›</span></span></button>)}</div>
        {selectedExploreModel && <div className="nx-explore-selected"><strong>Skills untuk {selectedExploreModel}</strong><span>Menampilkan hasil pencarian skill yang relevan dengan ekosistem model ini. Pilih skill untuk memasangnya.</span></div>}
        </div>
        <div className="nx-explore-section">
          <div className="nx-explore-heading"><strong>Jelajahi bidang keahlian</strong><span>Pilih bidang untuk mencari skill komunitas yang relevan.</span></div>
          <div className="nx-explore-categories">{exploreCategories.map(category => <button type="button" key={category.name} onClick={() => { setQuery(category.query); setError(""); }}><strong>{category.name}</strong><small>{category.description}</small></button>)}</div>
        </div>
        <form className="nx-skill-search" onSubmit={searchSkills}><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari skill, misalnya frontend design..." /><button type="submit" disabled={busy}>{busy ? <LoaderCircle className="nx-spin"/> : "Cari skill"}</button></form>
        <div className="nx-skill-upload"><span><Sparkles size={15}/> Pasang skill dari file milikmu (.md / .txt)</span><button type="button" onClick={() => uploadRef.current?.click()}><Upload size={16}/> Upload Skill</button><input ref={uploadRef} hidden type="file" accept=".md,.txt,text/markdown,text/plain" onChange={uploadSkill}/></div>
        <div className="nx-skill-results">{busy ? <p className="nx-skill-empty">Mencari katalog Skills.sh...</p> : results.length ? results.map(item => {
          const isInstalled = installed.some(skill => skill.id === item.id);
          return <article className="nx-skill-card" key={item.id}><div className="nx-skill-card-main"><strong>{item.name}</strong><small>{item.source} · {item.installs.toLocaleString("id-ID")} installs</small><a href={item.url || "https://skills.sh"} target="_blank" rel="noopener noreferrer">Lihat sumber <ExternalLink size={12}/></a></div><button type="button" disabled={isInstalled || !!installing} onClick={() => installRemote(item)}>{isInstalled ? <><PackageCheck size={15}/> Terpasang</> : installing === item.id ? <LoaderCircle className="nx-spin"/> : <><Download size={15}/> Pasang</>}</button></article>;
        }) : <p className="nx-skill-empty">Cari skill dari katalog komunitas. Hasil pencarian akan menampilkan skill yang tersedia.</p>}</div>
        </>}
      </> : <>
        <div className="nx-skill-upload"><span><Sparkles size={15}/> Skill tersimpan di perangkat dan browser ini.</span><button type="button" onClick={() => uploadRef.current?.click()}><Upload size={16}/> Upload Skill</button><input ref={uploadRef} hidden type="file" accept=".md,.txt,text/markdown,text/plain" onChange={uploadSkill}/></div>
        <div className="nx-skill-results">{installed.length ? installed.map(skill => <article className="nx-skill-card" key={skill.id}><div className="nx-skill-card-main"><strong>{skill.name}</strong><small>/{skill.id.split("/").pop()} · {skill.source}</small><small>{skill.description}</small></div><button className="remove" type="button" onClick={() => onRemove(skill.id)}><Trash2 size={15}/> Hapus</button></article>) : <p className="nx-skill-empty">Belum ada skill terpasang. Cari atau upload skill untuk memulai.</p>}</div>
      </>}
      {error && <div className="nx-skill-error"><ShieldAlert size={15}/>{error}</div>}
      </div>
      <footer className="nx-skill-foot">Skills adalah instruksi teks. File executable tidak dijalankan. Periksa isi dan sumber skill sebelum memasangnya.</footer>
    </section>
  </div>;
}
