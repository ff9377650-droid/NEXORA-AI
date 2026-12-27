"use client";

import { startAmbient } from "@/lib/noxa-ambient";
import { saveAudioTrack, getAudioTracks, deleteAudioTrack } from "@/lib/noxa-storage";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines, Music2, Play, Pause, SkipBack, SkipForward,
  ListMusic, Search, Download, Heart, Upload, Volume2,
  Headphones, Waves, ChevronDown, Trash2, Square, Youtube
} from "lucide-react";

type Track = {
  id: string;
  title: string;
  artist: string;
  url: string;
  source: "local" | "online" | "jamendo";
  image?: string | null;
  license?: string | null;
  downloadAllowed?: boolean;
  downloadUrl?: string | null;
};

type YouTubeVideo = {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  description: string;
  image: string | null;
  url: string;
  source: "YouTube";
};

type JamendoTrack = {
  id: string;
  title: string;
  artist: string;
  album: string;
  image: string | null;
  audio: string;
  duration: number;
  license: string | null;
  downloadAllowed: boolean;
  downloadUrl: string | null;
  source: string;
};

export function NoxaMusicPanel() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const youtubeFrameRef = useRef<HTMLIFrameElement>(null);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [query, setQuery] = useState("");
  const [jamendoResults, setJamendoResults] = useState<JamendoTrack[]>([]);
  const [jamendoLoading, setJamendoLoading] = useState(false);
  const [jamendoError, setJamendoError] = useState("");
  const [youtubeResults, setYoutubeResults] = useState<YouTubeVideo[]>([]);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [youtubeError, setYoutubeError] = useState("");
  const [selectedYoutube, setSelectedYoutube] = useState<YouTubeVideo | null>(null);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [onlineUrl, setOnlineUrl] = useState("");
  const [tab, setTab] = useState<"library" | "lyrics" | "ambient">("library");
  const [lyrics, setLyrics] = useState("");
  const [chords, setChords] = useState("");
  const [volume, setVolume] = useState(80);
  const [islandOpen, setIslandOpen] = useState(false);
  const [notesLoaded, setNotesLoaded] = useState(false);

  const active = tracks[current];
  useEffect(() => {
    try {
      setLyrics(localStorage.getItem("noxa-lyrics") || "");
      setChords(localStorage.getItem("noxa-chords") || "");
    } catch (error) {
      console.error("Gagal memuat catatan:", error);
    }
    setNotesLoaded(true);
  }, []);

  useEffect(() => {
    if (!notesLoaded) return;
    localStorage.setItem("noxa-lyrics", lyrics);
    localStorage.setItem("noxa-chords", chords);
  }, [lyrics, chords, notesLoaded]);
  const [activeAmbient, setActiveAmbient] = useState<string | null>(null);
  const ambientStopRef = useRef<(() => void) | null>(null);

  function toggleAmbient(name: string) {
    if (activeAmbient === name) {
      ambientStopRef.current?.();
      ambientStopRef.current = null;
      setActiveAmbient(null);
      return;
    }
    ambientStopRef.current?.();
    ambientStopRef.current = startAmbient(name);
    setActiveAmbient(name);
  }

  useEffect(() => () => {
    ambientStopRef.current?.();
  }, []);

  useEffect(() => {
    let cancelled = false;
    getAudioTracks().then(saved => {
      if (cancelled) return;
      const restored = saved.map(track => ({
        id: track.id,
        title: track.title,
        artist: track.artist,
        url: URL.createObjectURL(track.blob),
        source: "local" as const
      }));
      setTracks(restored);
    }).catch(error => console.error("Gagal memuat musik:", error));
    return () => { cancelled = true; };
  }, []);

  async function addFiles(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files).filter(file => file.type.startsWith("audio/"));
    const added: Track[] = [];
    for (const file of selected) {
      const id = `${file.name}-${file.lastModified}-${file.size}`;
      const stored = {
        id,
        title: file.name.replace(/\.[^/.]+$/, ""),
        artist: "Musik perangkat",
        blob: file,
        lastModified: file.lastModified
      };
      try {
        await saveAudioTrack(stored);
        added.push({
          id,
          title: stored.title,
          artist: stored.artist,
          url: URL.createObjectURL(file),
          source: "local"
        });
      } catch (error) {
        console.error("Gagal menyimpan musik:", error);
      }
    }
    if (added.length > 0) {
      setTracks(previous => [...previous, ...added]);
      if (tracks.length === 0) setCurrent(0);
    }
  }

  async function deleteTrack(index: number) {
    const track = tracks[index];
    if (!track || track.source !== "local") return;
    try {
      await deleteAudioTrack(track.id);
      URL.revokeObjectURL(track.url);
      if (current === index) {
        audioRef.current?.pause();
        setPlaying(false);
      }
      setTracks(previous => previous.filter(item => item.id !== track.id));
      setCurrent(previous => {
        if (index < previous) return previous - 1;
        if (index === previous) return Math.max(0, previous - 1);
        return previous;
      });
    } catch (error) {
      console.error("Gagal menghapus musik:", error);
    }
  }

  function addOnline() {
    const url = onlineUrl.trim();
    if (!url) return;

    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) return;

      setTracks(previous => [...previous, {
        id: `online-${Date.now()}`,
        title: "Online Audio",
        artist: "Sumber audio eksternal",
        url,
        source: "online"
      }]);
      setOnlineUrl("");
    } catch {
      return;
    }
  }

  async function searchYouTube() {
    const search = query.trim();

    if (search.length < 2) {
      setYoutubeError("Masukkan minimal 2 karakter untuk mencari video.");
      setYoutubeResults([]);
      return;
    }

    setYoutubeLoading(true);
    setYoutubeError("");
    setYoutubeResults([]);

    try {
      const response = await fetch(
        `https://nexora-backend-mocha.vercel.app/api/youtube?q=${encodeURIComponent(search)}&limit=15`
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Pencarian YouTube gagal.");
      }

      setYoutubeResults(data.videos || []);
      if (!data.videos?.length) setYoutubeError("Tidak ada video yang ditemukan.");
    } catch (error) {
      setYoutubeError(
        error instanceof Error ? error.message : "Layanan YouTube tidak tersedia."
      );
    } finally {
      setYoutubeLoading(false);
    }
  }

  function sendYouTubeCommand(func: "playVideo" | "pauseVideo" | "stopVideo") {
    youtubeFrameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args: [] }),
      "https://www.youtube-nocookie.com"
    );
  }

  function playYouTubeVideo(video: YouTubeVideo) {
    audioRef.current?.pause();
    setPlaying(false);
    setSelectedYoutube(video);
    setYoutubePlaying(true);
  }

  function toggleYouTubePlayback() {
    if (!selectedYoutube) return;
    sendYouTubeCommand(youtubePlaying ? "pauseVideo" : "playVideo");
    setYoutubePlaying(!youtubePlaying);
  }

  function stopYouTubePlayback() {
    sendYouTubeCommand("stopVideo");
    setYoutubePlaying(false);
  }

  async function searchJamendo() {
    const search = query.trim();

    if (search.length < 2) {
      setJamendoError("Masukkan minimal 2 karakter untuk mencari lagu.");
      setJamendoResults([]);
      return;
    }

    setJamendoLoading(true);
    setJamendoError("");
    setJamendoResults([]);

    try {
      const response = await fetch(
        `https://nexora-backend-mocha.vercel.app/api/music?q=${encodeURIComponent(search)}`
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Pencarian musik gagal.");
      }

      setJamendoResults(data.tracks || []);

      if (!data.tracks?.length) {
        setJamendoError("Tidak ada lagu yang ditemukan.");
      }
    } catch (error) {
      setJamendoError(
        error instanceof Error ? error.message : "Layanan musik tidak tersedia."
      );
    } finally {
      setJamendoLoading(false);
    }
  }

  function playJamendoTrack(track: JamendoTrack) {
    if (selectedYoutube) stopYouTubePlayback();
    setSelectedYoutube(null);
    const id = `jamendo-${track.id}`;
    const existingIndex = tracks.findIndex(item => item.id === id);

    if (existingIndex >= 0) {
      selectTrack(existingIndex);
      return;
    }

    const newTrack: Track = {
      id,
      title: track.title,
      artist: track.artist,
      url: track.audio,
      source: "jamendo",
      image: track.image,
      license: track.license,
      downloadAllowed: track.downloadAllowed,
      downloadUrl: track.downloadUrl
    };

    setTracks(previous => [...previous, newTrack]);
    selectTrack(tracks.length);
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !active) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  }

  function selectTrack(index: number) {
    setCurrent(index);
    setPlaying(false);
    setTimeout(() => {
      void audioRef.current?.play().then(() => setPlaying(true)).catch(() => {});
    }, 100);
  }

  function nextTrack() {
    if (tracks.length < 2) return;
    selectTrack((current + 1) % tracks.length);
  }

  function previousTrack() {
    if (tracks.length < 2) return;
    selectTrack((current - 1 + tracks.length) % tracks.length);
  }

  function downloadCurrent() {
    if (!active) return;

    if (active.source === "jamendo") {
      if (!active.downloadAllowed || !active.downloadUrl) return;
      const link = document.createElement("a");
      link.href = active.downloadUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
      return;
    }

    if (active.source !== "local") return;
    const link = document.createElement("a");
    link.href = active.url;
    link.download = `${active.title}.audio`;
    link.click();
  }

  return (
    <section className="noxa-page">
      <audio
        ref={audioRef}
        src={active?.url}
        preload="metadata"
        onEnded={nextTrack}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onVolumeChange={event => setVolume(event.currentTarget.volume * 100)}
      />

      <header className="noxa-header">
        <div>
          <span className="noxa-eyebrow">NEXORA AUDIO EXPERIENCE</span>
          <h1>Noxa Music</h1>
          <p>Music for every moment. Without interruptions.</p>
        </div>
        <div className="noxa-brand-mark"><AudioLines size={27} /></div>
      </header>

      {selectedYoutube && (
        <div className="noxa-youtube-player-card">
          <div className="noxa-youtube-frame">
            <iframe
              ref={youtubeFrameRef}
              key={selectedYoutube.videoId}
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(selectedYoutube.videoId)}?autoplay=1&controls=1&playsinline=1&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}`}
              title={selectedYoutube.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="noxa-youtube-now-playing">
            <div className="noxa-youtube-now-copy">
              <span className="noxa-label"><Youtube size={13} /> NOW PLAYING · YOUTUBE</span>
              <strong>{selectedYoutube.title}</strong>
              <small>{selectedYoutube.artist}</small>
            </div>
            <div className="noxa-youtube-controls">
              <button type="button" onClick={toggleYouTubePlayback} aria-label={youtubePlaying ? "Pause YouTube" : "Play YouTube"}>
                {youtubePlaying ? <Pause size={19} /> : <Play size={19} />}
              </button>
              <button type="button" onClick={stopYouTubePlayback} aria-label="Stop YouTube">
                <Square size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="noxa-player-card">
        <div className="noxa-artwork">
          <AudioLines size={58} strokeWidth={1.2} />
          <span>NOXA MUSIC</span>
        </div>
        <div className="noxa-track-info">
          <span className="noxa-label">NOW PLAYING</span>
          <h2>{active?.title || "Belum ada musik diputar"}</h2>
          <p>{active?.artist || "Tambahkan musik dari perangkat atau sumber online"}</p>
        </div>
        <div className="noxa-controls">
          <button onClick={previousTrack} disabled={tracks.length < 2} aria-label="Previous">
            <SkipBack />
          </button>
          <button className="noxa-play-button" onClick={togglePlayback} disabled={!active} aria-label="Play or pause">
            {playing ? <Pause /> : <Play />}
          </button>
          <button onClick={nextTrack} disabled={tracks.length < 2} aria-label="Next">
            <SkipForward />
          </button>
        </div>
        <div className="noxa-volume">
          <Volume2 size={17} />
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={event => {
              const value = Number(event.target.value);
              if (audioRef.current) audioRef.current.volume = value / 100;
              setVolume(value);
            }}
            aria-label="Volume"
          />
          <span>{Math.round(volume)}%</span>
        </div>
      </div>

      <div className="noxa-tabs">
        <button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}>
          <ListMusic size={17} /> Library
        </button>
        <button className={tab === "lyrics" ? "active" : ""} onClick={() => setTab("lyrics")}>
          Lyrics & Chords
        </button>
        <button className={tab === "ambient" ? "active" : ""} onClick={() => setTab("ambient")}>
          <Waves size={17} /> Ambient
        </button>
      </div>

      {tab === "library" && (
        <div className="noxa-content-card">
          <div className="noxa-section-heading">
            <div><h2>Your Music</h2><p>Personal audio library</p></div>
            <button className="noxa-outline-button" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Import Music
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              multiple
              hidden
              onChange={event => addFiles(event.target.files)}
            />
          </div>

          <div className="noxa-online-input">
            <input
              value={onlineUrl}
              onChange={event => setOnlineUrl(event.target.value)}
              placeholder="URL audio langsung dari sumber resmi..."
            />
            <button onClick={addOnline}>Tambah</button>
          </div>
          <p className="noxa-helper">
            Gunakan URL audio langsung yang diizinkan penyedia. URL halaman streaming biasa belum tentu dapat diputar.
          </p>

          <div className="noxa-search">
            <Search size={17} />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter") void searchYouTube();
              }}
              placeholder="Cari lagu, artis, atau playlist..."
            />
            <button
              type="button"
              className="noxa-outline-button"
              onClick={searchYouTube}
              disabled={youtubeLoading}
            >
              <Youtube size={15} /> {youtubeLoading ? "Mencari..." : "Cari YouTube"}
            </button>
          </div>

          {youtubeError && <p className="noxa-helper">{youtubeError}</p>}
          {youtubeLoading && <p className="noxa-helper">Sedang mencari lagu di YouTube...</p>}

          {youtubeResults.length > 0 && (
            <div className="noxa-track-list noxa-youtube-results">
              <div className="noxa-section-heading">
                <div>
                  <h2>Hasil Pencarian</h2>
                  <p>{youtubeResults.length} video ditemukan</p>
                </div>
              </div>
              {youtubeResults.map(video => (
                <div className="noxa-track-row" key={video.videoId}>
                  <button className="noxa-track-select" onClick={() => playYouTubeVideo(video)}>
                    {video.image ? (
                      <img src={video.image} alt="" width="64" height="48" style={{ objectFit: "cover", borderRadius: 8 }} />
                    ) : (
                      <span className="noxa-track-icon"><Youtube size={19} /></span>
                    )}
                    <span className="noxa-track-name">
                      <strong>{video.title}</strong>
                      <small>{video.artist} · YouTube</small>
                    </span>
                  </button>
                  <button className="noxa-track-delete" onClick={() => playYouTubeVideo(video)} title="Putar di YouTube" aria-label={`Putar ${video.title}`}>
                    <Play size={17} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {jamendoError && (
            <p className="noxa-helper">{jamendoError}</p>
          )}

          {jamendoResults.length > 0 && (
            <div className="noxa-track-list">
              <div className="noxa-section-heading">
                <div>
                  <h2>Hasil Jamendo</h2>
                  <p>{jamendoResults.length} lagu ditemukan</p>
                </div>
              </div>

              {jamendoResults.map(track => (
                <div className="noxa-track-row" key={track.id}>
                  <button
                    className="noxa-track-select"
                    onClick={() => playJamendoTrack(track)}
                  >
                    {track.image ? (
                      <img
                        src={track.image}
                        alt=""
                        width="42"
                        height="42"
                        style={{ objectFit: "cover", borderRadius: 8 }}
                      />
                    ) : (
                      <span className="noxa-track-icon">
                        <Music2 size={19} />
                      </span>
                    )}
                    <span className="noxa-track-name">
                      <strong>{track.title}</strong>
                      <small>{track.artist} · Jamendo</small>
                    </span>
                  </button>
                  <button
                    className="noxa-track-delete"
                    onClick={() => playJamendoTrack(track)}
                    title="Putar lagu"
                    aria-label={`Putar ${track.title}`}
                  >
                    <Play size={17} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="noxa-track-list">
            {tracks.filter(track => track.title.toLowerCase().includes(query.toLowerCase())).length === 0 ? (
              <div className="noxa-empty">
                <Music2 size={32} />
                <strong>Library masih kosong</strong>
                <span>Impor file audio untuk mulai mendengarkan musik.</span>
              </div>
            ) : tracks.filter(track => track.title.toLowerCase().includes(query.toLowerCase())).map(track => {
              const index = tracks.findIndex(item => item.id === track.id);
              return (
                <div className={`noxa-track-row ${current === index ? "selected" : ""}`} key={track.id}>
                  <button className="noxa-track-select" onClick={() => selectTrack(index)}>
                    <span className="noxa-track-icon"><Music2 size={19} /></span>
                    <span className="noxa-track-name"><strong>{track.title}</strong><small>{track.artist} · {track.source === "local" ? "Local" : "Online"}</small></span>
                  </button>
                  {current === index && playing && <AudioLines size={18} />}
                  {track.source === "local" && (
                    <button className="noxa-track-delete" onClick={() => deleteTrack(index)} title="Hapus lagu" aria-label="Hapus lagu">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "lyrics" && (
        <div className="noxa-content-card">
          <div className="noxa-section-heading">
            <div><h2>Lyrics & Chords</h2><p>Catatan lirik dan chord untuk musik pilihanmu.</p></div>
          </div>
          <label className="noxa-field-label">Lyrics</label>
          <textarea value={lyrics} onChange={event => setLyrics(event.target.value)} placeholder="Tambahkan lirik yang kamu miliki atau berhak gunakan..." />
          <label className="noxa-field-label">Chords</label>
          <textarea value={chords} onChange={event => setChords(event.target.value)} placeholder="Contoh: C - G - Am - F" />
        </div>
      )}

      {tab === "ambient" && (
        <div className="noxa-content-card">
          <div className="noxa-section-heading">
            <div><h2>Ambient Studio</h2><p>Soundscape untuk fokus dan relaksasi.</p></div>
          </div>
          <div className="noxa-ambient-grid">
            {["Rain", "Ocean", "Forest", "Night", "Wind", "Fireplace"].map(name => (
              <button type="button" className={`noxa-ambient-item ${activeAmbient === name ? "active" : ""}`} key={name} onClick={() => toggleAmbient(name)}>
                <Waves size={22} />
                <strong>{name}</strong>
                <small>{activeAmbient === name ? "Playing · Tap to stop" : "Tap to play"}</small>
                {activeAmbient === name ? <Pause size={18} /> : <Play size={18} />}
              </button>
            ))}
          </div>
        </div>
      )}
      {active && (
        <button className="noxa-island" onClick={() => setIslandOpen(!islandOpen)}>
          <span className="noxa-island-art"><AudioLines size={18} /></span>
          <span className="noxa-island-title">{active.title}</span>
          <span className="noxa-island-action">{playing ? <Pause size={17} /> : <Play size={17} />}</span>
          <ChevronDown size={15} />
        </button>
      )}

      {islandOpen && active && (
        <div className="noxa-island-expanded">
          <strong>{active.title}</strong>
          <span>{active.artist}</span>
          <div>
            <button onClick={previousTrack}><SkipBack /></button>
            <button onClick={togglePlayback}>{playing ? <Pause /> : <Play />}</button>
            <button onClick={nextTrack}><SkipForward /></button>
            <button onClick={downloadCurrent} disabled={active.source === "online" || (active.source === "jamendo" && (!active.downloadAllowed || !active.downloadUrl))} title="Download audio yang diizinkan">
              <Download />
            </button>
            <Heart />
          </div>
        </div>
      )}
    </section>
  );
}
