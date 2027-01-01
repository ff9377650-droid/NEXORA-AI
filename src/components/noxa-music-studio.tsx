"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Guitar, FileText, BarChart3, Play, Pause, RotateCcw, Image as ImageIcon, Share2, Download, Sparkles, ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  visible: boolean;
  activeTrackId: string;
  activeTrackTitle: string;
  activeArtist: string;
  playing: boolean;
  onPause: () => void;
};

const STORAGE_KEY = "noxa-studio-v1";
const NOTES_KEY = "noxa-studio-notes-v1";
const CHROMATIC = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_TO_SHARP: Record<string, string> = { Db:"C#", Eb:"D#", Gb:"F#", Ab:"G#", Bb:"A#" };

function shiftChordToken(token: string, semitones: number) {
  const match = token.match(/^([A-G](?:#|b)?)(.*)$/);
  if (!match) return token;
  const shiftNote = (note: string) => {
    const normalized = FLAT_TO_SHARP[note] || note;
    const index = CHROMATIC.indexOf(normalized);
    return index < 0 ? note : CHROMATIC[(index + semitones + 120) % 12];
  };
  const suffix = match[2].replace(/\/([A-G](?:#|b)?)/g, (_all, bass: string) => "/" + shiftNote(bass));
  return shiftNote(match[1]) + suffix;
}

function transposeProgression(value: string, semitones: number) {
  if (!semitones) return value;
  return value.split(/(\s+|[|,;]+)/).map(part => {
    if (!part || /^\s+$|^[|,;]+$/.test(part)) return part;
    return shiftChordToken(part, semitones);
  }).join("");
}

export function NoxaMusicStudio({ visible, activeTrackId, activeTrackTitle, activeArtist, playing, onPause }: Props) {
  const [lyrics, setLyrics] = useState("");
  const [chords, setChords] = useState("");
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [timerMinutes, setTimerMinutes] = useState(30);
  const [remaining, setRemaining] = useState(0);
  const [totalMinutes, setTotalMinutes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<"lyrics" | "chords" | "poster" | "recap">("lyrics");
  const [posterStyle, setPosterStyle] = useState<"glass" | "plain" | "blur" | "gradient">("glass");
  const [posterRatio, setPosterRatio] = useState<"9:16" | "1:1" | "4:5" | "16:9">("9:16");
  const [posterDark, setPosterDark] = useState(22);
  const [posterBlur, setPosterBlur] = useState(18);
  const [posterLight, setPosterLight] = useState(35);
  const [fontWeight, setFontWeight] = useState(700);
  const pauseRef = useRef(onPause);
  const posterRef = useRef<HTMLDivElement>(null);
  const secondsRef = useRef(0);

  useEffect(() => { pauseRef.current = onPause; }, [onPause]);
  useEffect(() => {
    try {
      const notes = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}");
      setLyrics(typeof notes.lyrics === "string" ? notes.lyrics : "");
      setChords(typeof notes.chords === "string" ? notes.chords : "");
      const stats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      setTotalMinutes(Number(stats.totalMinutes) || 0);
      setStreak(Number(stats.streak) || 0);
    } catch { /* Start with empty local data if cache is invalid. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(NOTES_KEY, JSON.stringify({ lyrics, chords }));
  }, [lyrics, chords, loaded]);
  useEffect(() => {
    if (!playing || !activeTrackId) return;
    const interval = window.setInterval(() => {
      secondsRef.current += 1;
      if (secondsRef.current % 60 !== 0) return;
      const today = new Date().toISOString().slice(0, 10);
      const previousDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      try {
        const old = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        const nextStreak = old.lastDay === today ? (Number(old.streak) || 1) : old.lastDay === previousDay ? (Number(old.streak) || 0) + 1 : 1;
        const nextMinutes = (Number(old.totalMinutes) || 0) + 1;
        const nextTracks = { ...(old.tracks || {}) };
        nextTracks[activeTrackId] = (Number(nextTracks[activeTrackId]) || 0) + 1;
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ totalMinutes: nextMinutes, streak: nextStreak, lastDay: today, tracks: nextTracks }));
        setTotalMinutes(nextMinutes); setStreak(nextStreak);
      } catch { /* Keep recap local. */ }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [playing, activeTrackId]);
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => setRemaining(value => {
      if (value <= 1) { window.clearInterval(timer); pauseRef.current(); return 0; }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [remaining > 0]);

  const adjustedChords = useMemo(() => transposeProgression(chords, transpose + capo), [chords, transpose, capo]);
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  const ratioStyle = posterRatio === "9:16" ? "9 / 16" : posterRatio === "1:1" ? "1 / 1" : posterRatio === "4:5" ? "4 / 5" : "16 / 9";
  const posterBackground = posterStyle === "plain" ? "#202124" : posterStyle === "gradient" ? "linear-gradient(145deg,#6b4a52,#16171b 78%)" : posterStyle === "blur" ? "radial-gradient(circle at 50% 20%,#80646e,#22252b 65%,#101114)" : "linear-gradient(145deg,rgba(255,255,255,.25),rgba(30,32,38,.88)),#34343a";

  async function sharePoster() {
    const text = [activeTrackTitle || "NEXORA Music", activeArtist].filter(Boolean).join(" — ");
    if (navigator.share) {
      try { await navigator.share({ title: "Poster lagu", text }); } catch { /* User cancelled share sheet. */ }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    }
  }

  return (
    <div className="noxa-studio-shell" style={{ display: visible ? "block" : "none" }}>
      <style>{`
        .noxa-studio-shell{margin-top:18px;color:#f7f7f8;background:#090a0c;border:1px solid #25272b;border-radius:25px;padding:18px;overflow:hidden}
        .noxa-studio-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:17px}
        .noxa-studio-brand{display:flex;align-items:center;gap:11px}.noxa-studio-brandmark{width:42px;height:42px;border-radius:14px;background:#202226;display:grid;place-items:center;color:#fff}
        .noxa-studio-brand strong{display:block;font-size:16px}.noxa-studio-brand small{display:block;color:#92949b;font-size:11px;margin-top:3px}
        .noxa-studio-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;background:#1c1e22;border-radius:15px;padding:5px;margin-bottom:17px}
        .noxa-studio-tabs button{border:0;border-radius:11px;background:transparent;color:#aeb0b6;padding:11px 3px;font-size:12px;font-weight:650}
        .noxa-studio-tabs button.active{background:#f4f4f5;color:#111}
        .noxa-studio-track{display:flex;align-items:center;gap:12px;padding:13px;border-radius:17px;background:#15171a;margin-bottom:16px}
        .noxa-studio-disc{width:46px;height:46px;border-radius:12px;background:linear-gradient(145deg,#6e5860,#24262a);display:grid;place-items:center}
        .noxa-studio-track strong,.noxa-studio-track small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.noxa-studio-track small{color:#9b9da4;margin-top:3px}
        .noxa-studio-section{border-top:1px solid #25272b;padding-top:15px;margin-top:14px}
        .noxa-studio-label{font-size:13px;font-weight:700;margin-bottom:10px;display:flex;align-items:center;gap:8px}
        .noxa-studio-shell textarea{width:100%;min-height:105px;resize:vertical;padding:13px;border-radius:13px;border:1px solid #33363b;background:#111316;color:#fff;font:inherit;font-size:14px;line-height:1.65;outline:none}
        .noxa-studio-shell textarea:focus{border-color:#8b8e95}
        .noxa-studio-muted{color:#92949b;font-size:12px;line-height:1.5}
        .noxa-studio-controls{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
        .noxa-studio-shell select,.noxa-studio-shell button.secondary{border:1px solid #34363b;background:#1b1d21;color:#f5f5f6;border-radius:12px;padding:10px 12px;font:inherit;font-size:13px}
        .noxa-studio-shell button.primary{border:0;background:#f5f5f5;color:#101114;border-radius:13px;padding:11px 15px;font:inherit;font-size:13px;font-weight:750}
        .noxa-studio-chord{padding:17px;border-radius:15px;background:#141619;font:600 18px/1.9 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;color:#9dd9e5}
        .noxa-studio-poster{margin:0 auto 16px;max-height:470px;width:min(100%,280px);aspect-ratio:var(--poster-ratio);border-radius:22px;overflow:hidden;position:relative;display:flex;flex-direction:column;justify-content:flex-end;padding:22px;background:${posterBackground};box-shadow:0 18px 50px #0008}
        .noxa-studio-poster:before{content:"";position:absolute;inset:0;background:rgba(0,0,0,${posterDark/100});backdrop-filter:blur(${posterBlur/5}px);pointer-events:none}
        .noxa-studio-poster>*{position:relative}.noxa-studio-poster .poster-kicker{font-size:10px;letter-spacing:2px;color:#ddd;margin-bottom:9px}.noxa-studio-poster h3{font-size:clamp(20px,6vw,29px);line-height:1.12;margin:0 0 7px;font-weight:${fontWeight};overflow-wrap:anywhere}.noxa-studio-poster p{font-size:14px;color:#d2d2d4;margin:0}.noxa-studio-poster .poster-brand{margin-top:22px;font-size:10px;letter-spacing:1.5px;color:#c5c5c8}
        .noxa-studio-range{width:100%;accent-color:#f4f4f5}.noxa-studio-range-row{display:flex;justify-content:space-between;font-size:12px;color:#c5c6ca;margin:12px 0 4px}
        .noxa-studio-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.noxa-studio-stat{background:#17191c;border:1px solid #292b30;border-radius:15px;padding:15px}.noxa-studio-stat small{display:block;color:#999ca3}.noxa-studio-stat strong{display:block;font-size:23px;margin-top:7px}
        @media(max-width:390px){.noxa-studio-shell{padding:13px}.noxa-studio-tabs button{font-size:11px;padding:10px 1px}.noxa-studio-poster{width:min(100%,240px)}}
      `}</style>

      <div className="noxa-studio-top">
        <div className="noxa-studio-brand"><span className="noxa-studio-brandmark"><Sparkles size={20}/></span><span><strong>NEXORA Music Studio</strong><small>Personal listening experience</small></span></div>
        {playing && <button className="secondary" onClick={onPause} aria-label="Jeda musik"><Pause size={17}/></button>}
      </div>

      <div className="noxa-studio-track">
        <span className="noxa-studio-disc">{playing ? <AudioWaveIcon/> : <Play size={18}/>}</span>
        <span style={{minWidth:0,flex:1}}><strong>{activeTrackTitle || "Belum ada lagu diputar"}</strong><small>{activeArtist || "Pilih musik untuk memulai"}</small></span>
        <span style={{color:playing?"#b9e3d1":"#777",fontSize:11}}>{playing?"PLAYING":"READY"}</span>
      </div>

      <div className="noxa-studio-tabs">
        <button className={view==="lyrics"?"active":""} onClick={()=>setView("lyrics")}>Lirik</button>
        <button className={view==="chords"?"active":""} onClick={()=>setView("chords")}>Chord</button>
        <button className={view==="poster"?"active":""} onClick={()=>setView("poster")}>Poster</button>
        <button className={view==="recap"?"active":""} onClick={()=>setView("recap")}>Recap</button>
      </div>

      {view==="lyrics" && <>
        <div className="noxa-studio-label"><FileText size={16}/> Lirik lagu</div>
        <textarea value={lyrics} onChange={e=>setLyrics(e.target.value)} placeholder="Tempel lirik yang kamu miliki atau berhak gunakan. Pisahkan setiap baris untuk tampilan lirik."/>
        <div style={{marginTop:13,padding:"20px 17px",borderRadius:17,background:"linear-gradient(145deg,#241a18,#111214)",minHeight:145}}>
          <div style={{fontSize:10,letterSpacing:2,color:"#a8a0a0",marginBottom:12}}>LYRICS VIEW</div>
          {lyrics.trim() ? lyrics.split("\n").filter(Boolean).slice(0,5).map((line,i)=><div key={i} style={{fontSize:i===0?20:17,fontWeight:i===0?750:550,color:i===0?"#fff":"#858080",lineHeight:1.55,marginBottom:5}}>{line}</div>) : <div style={{fontSize:18,fontWeight:700,color:"#a6a0a0"}}>Lirik akan tampil di sini</div>}
        </div>
        <p className="noxa-studio-muted">Lirik disimpan secara lokal. Sinkronisasi otomatis dengan audio belum tersedia.</p>
      </>}

      {view==="chords" && <>
        <div className="noxa-studio-label"><Guitar size={16}/> Chord gitar dan transpose</div>
        <textarea value={chords} onChange={e=>setChords(e.target.value)} placeholder="Contoh: C  G  Am  F"/>
        <div className="noxa-studio-controls" style={{marginTop:12}}>
          <label className="noxa-studio-muted">Transpose<br/><select value={transpose} onChange={e=>setTranspose(Number(e.target.value))}>{Array.from({length:25},(_,i)=>i-12).map(n=><option key={n} value={n}>{n>0?"+":""}{n} semitone</option>)}</select></label>
          <label className="noxa-studio-muted">Capo<br/><select value={capo} onChange={e=>setCapo(Number(e.target.value))}>{Array.from({length:13},(_,i)=><option key={i} value={i}>{i===0?"Tanpa capo":`Capo ${i}`}</option>)}</select></label>
          <button className="secondary" onClick={()=>{setTranspose(0);setCapo(0);}}><RotateCcw size={15}/></button>
        </div>
        <div className="noxa-studio-chord" style={{marginTop:13}}>{adjustedChords || "Hasil chord akan tampil di sini."}</div>
        <p className="noxa-studio-muted">Perubahan transpose dan capo hanya mengubah tampilan chord, bukan pitch audio.</p>
      </>}

      {view==="poster" && <>
        <div className="noxa-studio-label"><ImageIcon size={16}/> Poster lagu</div>
        <div ref={posterRef} className="noxa-studio-poster" style={{"--poster-ratio":ratioStyle} as React.CSSProperties}>
          <span className="poster-kicker">NEXORA · YOUR MUSIC MOMENT</span>
          <h3>{activeTrackTitle || "Your favorite song"}</h3>
          <p>{activeArtist || "Artist name"}</p>
          <span className="poster-brand">NEXORA MUSIC</span>
        </div>
        <div className="noxa-studio-range-row"><strong>Rasio poster</strong><span>{posterRatio}</span></div>
        <div className="noxa-studio-controls">{(["9:16","1:1","4:5","16:9"] as const).map(r=><button key={r} className={posterRatio===r?"primary":"secondary"} onClick={()=>setPosterRatio(r)}>{r}</button>)}</div>
        <div className="noxa-studio-range-row"><strong>Gaya latar</strong></div>
        <div className="noxa-studio-controls">{(["glass","plain","blur","gradient"] as const).map(s=><button key={s} className={posterStyle===s?"primary":"secondary"} onClick={()=>setPosterStyle(s)}>{s==="glass"?"Kaca":s==="plain"?"Polos":s==="blur"?"Buram":"Gradasi"}</button>)}</div>
        {[{label:"Gelap",value:posterDark,set:setPosterDark},{label:"Kabur",value:posterBlur,set:setPosterBlur},{label:"Cahaya kartu",value:posterLight,set:setPosterLight}].map(item=><div key={item.label}><div className="noxa-studio-range-row"><span>{item.label}</span><span>{item.value}%</span></div><input className="noxa-studio-range" type="range" min="0" max="100" value={item.value} onChange={e=>item.set(Number(e.target.value))}/></div>)}
        <div className="noxa-studio-range-row"><strong>Ketebalan huruf</strong></div>
        <div className="noxa-studio-controls">{[500,600,700,800].map(w=><button key={w} className={fontWeight===w?"primary":"secondary"} onClick={()=>setFontWeight(w)}>{w===500?"Biasa":w===600?"Sedang":w===700?"Tebal":"Ekstra"}</button>)}</div>
        <div className="noxa-studio-controls" style={{marginTop:16}}><button className="primary" onClick={()=>void sharePoster()}><Share2 size={15}/> Bagikan detail lagu</button><span className="noxa-studio-muted">Editor poster dan pratinjau siap; ekspor gambar langsung akan ditambahkan berikutnya.</span></div>
      </>}

      {view==="recap" && <>
        <div className="noxa-studio-label"><BarChart3 size={16}/> Listening recap</div>
        <div className="noxa-studio-stats">
          <div className="noxa-studio-stat"><small>Total mendengarkan</small><strong>{totalMinutes} menit</strong></div>
          <div className="noxa-studio-stat"><small>Streak harian</small><strong>{streak} hari</strong></div>
        </div>
        <div className="noxa-studio-section">
          <div className="noxa-studio-label"><Clock3 size={16}/> Timer tidur</div>
          <div className="noxa-studio-controls"><select value={timerMinutes} onChange={e=>setTimerMinutes(Number(e.target.value))}>{[15,30,45,60,90].map(n=><option key={n} value={n}>{n} menit</option>)}</select><button className="primary" onClick={()=>setRemaining(timerMinutes*60)}>Mulai timer</button>{remaining>0&&<button className="secondary" onClick={()=>setRemaining(0)}>Batalkan</button>}</div>
          {remaining>0&&<p className="noxa-studio-muted">Musik dijeda dalam {formatTime(remaining)}.</p>}
        </div>
        <p className="noxa-studio-muted">Statistik dihitung ketika pemutar NEXORA aktif dan disimpan di perangkat ini.</p>
      </>}
    </div>
  );
}

function AudioWaveIcon() {
  return <span style={{display:"flex",alignItems:"center",gap:3,height:20}}>{[8,15,11,19,9].map((h,i)=><i key={i} style={{display:"block",width:3,height:h,borderRadius:4,background:"#fff"}}/>)}</span>;
}
