"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Guitar, FileText, BarChart3, Play, Pause, RotateCcw } from "lucide-react";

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
  let suffix = match[2];
  suffix = suffix.replace(/\/([A-G](?:#|b)?)/g, (_all, bass: string) => "/" + shiftNote(bass));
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
  const pauseRef = useRef(onPause);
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
    } catch { /* Ignore invalid local cache and start clean. */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(NOTES_KEY, JSON.stringify({ lyrics, chords }));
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
        const nextStreak = old.lastDay === today ? (Number(old.streak) || 1) :
          old.lastDay === previousDay ? (Number(old.streak) || 0) + 1 : 1;
        const nextMinutes = (Number(old.totalMinutes) || 0) + 1;
        const nextTracks = { ...(old.tracks || {}) };
        nextTracks[activeTrackId] = (Number(nextTracks[activeTrackId]) || 0) + 1;
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ totalMinutes: nextMinutes, streak: nextStreak, lastDay: today, tracks: nextTracks }));
        setTotalMinutes(nextMinutes);
        setStreak(nextStreak);
      } catch { /* Statistics remain local to this device. */ }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [playing, activeTrackId]);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining(value => {
        if (value <= 1) {
          window.clearInterval(timer);
          pauseRef.current();
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining > 0]);

  const adjustedChords = useMemo(() => transposeProgression(chords, transpose + capo), [chords, transpose, capo]);
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

  return (
    <div style={{ display: visible ? "block" : "none", marginTop: 18, padding: 18, borderRadius: 18, background: "linear-gradient(145deg,#111827,#1d2940)", color: "#eef3fb", border: "1px solid #334155" }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
        <Guitar size={19} />
        <div><strong style={{display:"block",fontSize:15}}>NEX Music Studio</strong><small style={{color:"#9eacc1"}}>Lirik, chord, timer, dan recap mendengarkan</small></div>
      </div>

      <section style={{padding:"14px 0",borderTop:"1px solid #ffffff18"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}><FileText size={16}/><strong style={{fontSize:13}}>Lirik & catatan lagu</strong></div>
        <textarea value={lyrics} onChange={e=>setLyrics(e.target.value)} placeholder="Tempel lirik yang kamu miliki atau berhak gunakan. Satu baris per bagian." style={{width:"100%",minHeight:94,resize:"vertical",padding:12,borderRadius:10,border:"1px solid #3a4960",background:"#0d1524",color:"#eef3fb",font:"inherit",fontSize:13}} />
        <small style={{display:"block",marginTop:6,color:"#92a2b8"}}>Catatan tersimpan lokal di perangkat. Sinkronisasi lirik otomatis belum diaktifkan.</small>
      </section>

      <section style={{padding:"14px 0",borderTop:"1px solid #ffffff18"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}><Guitar size={16}/><strong style={{fontSize:13}}>Chord gitar dan transpose</strong></div>
        <textarea value={chords} onChange={e=>setChords(e.target.value)} placeholder="Contoh: C  G  Am  F" style={{width:"100%",minHeight:70,resize:"vertical",padding:12,borderRadius:10,border:"1px solid #3a4960",background:"#0d1524",color:"#eef3fb",font:"inherit",fontSize:13}} />
        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:10}}>
          <label style={{fontSize:12,color:"#aab8ca"}}>Transpose
            <select value={transpose} onChange={e=>setTranspose(Number(e.target.value))} style={{display:"block",marginTop:5,padding:8,borderRadius:8,background:"#25334a",color:"#fff",border:"1px solid #45546a"}}>
              {Array.from({length:25},(_,i)=>i-12).map(n=><option key={n} value={n}>{n>0?"+":""}{n} semitone</option>)}
            </select>
          </label>
          <label style={{fontSize:12,color:"#aab8ca"}}>Capo
            <select value={capo} onChange={e=>setCapo(Number(e.target.value))} style={{display:"block",marginTop:5,padding:8,borderRadius:8,background:"#25334a",color:"#fff",border:"1px solid #45546a"}}>
              {Array.from({length:13},(_,i)=><option key={i} value={i}>{i===0?"Tanpa capo":`Capo ${i}`}</option>)}
            </select>
          </label>
          <button type="button" onClick={()=>{setTranspose(0);setCapo(0);}} style={{alignSelf:"end",padding:"9px 11px",borderRadius:8,border:"1px solid #45546a",background:"#25334a",color:"#eaf0f8"}}><RotateCcw size={14}/></button>
        </div>
        <div style={{marginTop:10,padding:12,borderRadius:10,background:"#0d1524",color:"#c7d5e8",fontFamily:"monospace",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{adjustedChords || "Hasil chord akan tampil di sini."}</div>
        <small style={{display:"block",marginTop:6,color:"#92a2b8"}}>Transpose dan capo mengubah tampilan chord, bukan pitch audio yang sedang diputar.</small>
      </section>

      <section style={{padding:"14px 0",borderTop:"1px solid #ffffff18"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}><Clock3 size={16}/><strong style={{fontSize:13}}>Timer tidur</strong></div>
        <div style={{display:"flex",alignItems:"center",gap:9,flexWrap:"wrap"}}>
          <select value={timerMinutes} onChange={e=>setTimerMinutes(Number(e.target.value))} style={{padding:9,borderRadius:8,background:"#25334a",color:"#fff",border:"1px solid #45546a"}}>
            {[15,30,45,60,90].map(n=><option key={n} value={n}>{n} menit</option>)}
          </select>
          <button type="button" onClick={()=>setRemaining(timerMinutes*60)} style={{padding:"9px 13px",border:0,borderRadius:8,background:"#7188f4",color:"#fff",fontWeight:700}}>Mulai timer</button>
          {remaining>0 && <button type="button" onClick={()=>setRemaining(0)} style={{padding:"9px 13px",border:"1px solid #45546a",borderRadius:8,background:"#25334a",color:"#fff"}}>Batalkan</button>}
        </div>
        {remaining>0 && <p style={{margin:"9px 0 0",fontSize:13,color:"#c5d2e5"}}>Pemutar dijeda dalam <strong>{formatTime(remaining)}</strong>.</p>}
      </section>

      <section style={{padding:"14px 0 2px",borderTop:"1px solid #ffffff18"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}><BarChart3 size={16}/><strong style={{fontSize:13}}>Listening recap</strong></div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:9}}>
          <div style={{padding:12,borderRadius:10,background:"#25334a"}}><small style={{color:"#aab8ca"}}>Total mendengarkan</small><strong style={{display:"block",fontSize:21,marginTop:5}}>{totalMinutes} menit</strong></div>
          <div style={{padding:12,borderRadius:10,background:"#25334a"}}><small style={{color:"#aab8ca"}}>Streak harian</small><strong style={{display:"block",fontSize:21,marginTop:5}}>{streak} hari</strong></div>
        </div>
        <small style={{display:"block",marginTop:8,color:"#92a2b8"}}>{activeTrackTitle ? `Sekarang: ${activeTrackTitle} · ${activeArtist}` : "Putar musik untuk mulai mencatat statistik."} Statistik dihitung saat pemutar NEX Music aktif dan disimpan lokal.</small>
      </section>
    </div>
  );
}
