"use client";

import { startAmbient } from "@/lib/noxa-ambient";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { saveAudioTrack, getAudioTracks, deleteAudioTrack } from "@/lib/noxa-storage";
import { useEffect, useRef, useState } from "react";
import { NoxaMusicStudio } from "@/components/noxa-music-studio";
import type { PluginListenerHandle } from "@capacitor/core";
import {
  AudioLines, Music2, Play, Pause, SkipBack, SkipForward,
  ListMusic, Search, Download, Heart, Upload, Volume2,
  Headphones, Waves, ChevronDown, Trash2, Square, House, UserRound
} from "lucide-react";

type NoxaPlaybackBridge = { play(options: { url: string; title: string; artist: string }): Promise<void>; pause(): Promise<void>; stop(): Promise<void> };
const NoxaPlayback = registerPlugin<NoxaPlaybackBridge>("NoxaPlayback");

type SpotifyAuthBridge = {
  openAuthorization(options: { url: string }): Promise<void>;
  getPendingCallback(): Promise<{ url?: string } | void>;
  clearPendingCallback(): Promise<void>;
  addListener(eventName: "callback", listenerFunc: (event: { url: string }) => void): Promise<PluginListenerHandle>;
};
const SpotifyAuth = registerPlugin<SpotifyAuthBridge>("SpotifyAuth");
const SPOTIFY_CLIENT_ID = "0b986f96f7f1444b8c1655ca8a36e39c";
const SPOTIFY_REDIRECT_URI = "com.nexora.oneai://spotify-callback";
const SPOTIFY_SCOPES = ["playlist-read-private", "playlist-read-collaborative", "user-read-private"];
type SpotifyToken = { access_token: string; expires_in: number; token_type: string };
type SpotifyPlaylist = { id: string; name: string; images?: { url: string }[]; tracks?: { total: number } };
function base64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function randomUrlSafe(length: number) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64Url(bytes).slice(0, length);
}
async function createSpotifyChallenge(verifier: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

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
  const youtubeFrameRef = useRef<HTMLDivElement>(null);
  const youtubePlayerRef = useRef<any>(null);
  const activeLyricElementRef = useRef<HTMLParagraphElement | null>(null);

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
  const [tab, setTab] = useState<"home" | "search" | "library" | "profile">("home");
  const [lyrics, setLyrics] = useState("");
  const [chords, setChords] = useState("");
  const [volume, setVolume] = useState(80);
  const [islandOpen, setIslandOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [trackDuration, setTrackDuration] = useState(0);
  const [showPlayerLyrics, setShowPlayerLyrics] = useState(false);
  const [playerLyrics, setPlayerLyrics] = useState("");
  const [syncedLyricLines, setSyncedLyricLines] = useState<{time:number;text:string}[]>([]);
  const [lyricsStatus, setLyricsStatus] = useState("Menunggu lagu diputar");
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [spotifyToken, setSpotifyToken] = useState<SpotifyToken | null>(null);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [spotifyStatus, setSpotifyStatus] = useState("");
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const spotifyListenerRef = useRef<PluginListenerHandle | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let mounted = true;
    const handleCallback = (url: string) => {
      if (mounted && url.startsWith(SPOTIFY_REDIRECT_URI)) void finishSpotifyAuthorization(url);
    };
    SpotifyAuth.addListener("callback", event => handleCallback(event.url))
      .then(listener => { spotifyListenerRef.current = listener; })
      .catch(() => setSpotifyStatus("Tidak dapat menyiapkan callback Spotify."));
    SpotifyAuth.getPendingCallback()
      .then(result => { if (result?.url) handleCallback(result.url); })
      .catch(() => {});
    return () => {
      mounted = false;
      void spotifyListenerRef.current?.remove();
      spotifyListenerRef.current = null;
    };
  }, []);

  const active = tracks[current];
  const lyricTrack = selectedYoutube ? { title: selectedYoutube.title, artist: selectedYoutube.artist } : active;
  const playerTitle = selectedYoutube?.title || active?.title || "";
  const playerArtist = selectedYoutube?.artist || active?.artist || "";
  const playerImage = selectedYoutube?.image || active?.image || "";
  const playerIsYoutube = Boolean(selectedYoutube);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setSyncedLyricLines([]);
    setPlayerLyrics("");
    setLyricsStatus(lyricTrack ? "Mencari lirik dari beberapa sumber…" : "Pilih lagu untuk menampilkan lirik");
    if (!lyricTrack) return () => controller.abort();

    const cleanTitle = (value: string) => value
      .replace(/\s*[-|–—]\s*(official|music video|lyrics?|audio|visualizer|4k|hd).*$/i, "")
      .replace(/\s*\((official|music video|lyrics?|audio|visualizer|4k|hd)[^)]*\)/ig, "")
      .replace(/\s*\[(official|music video|lyrics?|audio|visualizer|4k|hd)[^\]]*\]/ig, "")
      .replace(/\s+/g, " ").trim();
    const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    const title = cleanTitle(lyricTrack.title.trim());
    const rawArtist = lyricTrack.artist && !["Musik perangkat", "Sumber audio eksternal"].includes(lyricTrack.artist)
      ? lyricTrack.artist.trim() : "";
    const titleArtist = lyricTrack.title.match(/^\s*(.+?)\s*[-|–—]\s*(.+)$/)?.[1]?.trim() || "";
    const artists = Array.from(new Set([titleArtist, rawArtist].filter(Boolean)));
    const artist = titleArtist || rawArtist;

    const parseLrc = (value: unknown) => {
      if (typeof value !== "string" || !value.trim()) return [];
      const parsed: {time:number;text:string}[] = [];
      const pattern = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]([^\r\n]*)/g;
      for (const line of value.split(/\r?\n/)) {
        let token: RegExpExecArray | null;
        while ((token = pattern.exec(line)) !== null) {
          const fraction = token[3] ? Number("0." + token[3]) : 0;
          const text = token[4].replace(/<\d{1,2}:\d{2}(?:\.\d{1,3})?>/g, "").trim();
          if (text) parsed.push({ time: Number(token[1]) * 60 + Number(token[2]) + fraction, text });
        }
        pattern.lastIndex = 0;
      }
      return parsed.sort((a,b) => a.time-b.time);
    };

    const lookup = async () => {
      let plainFallback = "";
      const sources = [
        { name: "LRCLIB", base: "https://lrclib.net/api/search" },
        { name: "Karalyr", base: "https://karalyr.com/api/search" }
      ];
      for (const source of sources) {
        const queries = Array.from(new Set([
          [title, artist].filter(Boolean).join(" "),
          title
        ].filter(Boolean)));
        for (const q of queries) {
          try {
            const response = await fetch(source.base + "?" + new URLSearchParams({ q }), {
              headers: { Accept: "application/json" }, signal: controller.signal
            });
            if (!response.ok) continue;
            const data = await response.json();
            const list = Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : []);
            const exact = list.filter((item: any) => {
              const itemTitle = normalize(item.trackName || item.name || item.title || "");
              const itemArtist = normalize(item.artistName || item.artist || "");
              return itemTitle === normalize(title) &&
                (!artist || !itemArtist || itemArtist === normalize(artist) || artists.some(name => itemArtist === normalize(name)));
            });
            const synced = exact.find((item: any) => typeof item.syncedLyrics === "string" && item.syncedLyrics.trim())
              || list.find((item: any) => normalize(item.trackName || item.name || item.title || "") === normalize(title) && typeof item.syncedLyrics === "string" && item.syncedLyrics.trim());
            if (synced) {
              const parsed = parseLrc(synced.syncedLyrics);
              if (parsed.length) {
                if (!cancelled) {
                  setSyncedLyricLines(parsed);
                  setPlayerLyrics(parsed.map(line => line.text).join("\n"));
                  setLyricsStatus("Lirik tersinkronisasi ditemukan · " + source.name);
                }
                return;
              }
            }
            const plain = exact.find((item: any) => typeof item.plainLyrics === "string" && item.plainLyrics.trim());
            if (!plainFallback && plain) plainFallback = plain.plainLyrics;
          } catch (error) {
            if (controller.signal.aborted) return;
          }
        }
      }

      // Karalyr also supports an exact metadata lookup; it can return enhanced/word-timed LRC.
      if (artist) {
        try {
          const params = new URLSearchParams({ artist_name: artist, track_name: title });
          const response = await fetch("https://karalyr.com/api/get?" + params.toString(), {
            headers: { Accept: "application/json" }, signal: controller.signal
          });
          if (response.ok) {
            const item = await response.json();
            const parsed = parseLrc(item.syncedLyrics);
            if (parsed.length) {
              if (!cancelled) {
                setSyncedLyricLines(parsed);
                setPlayerLyrics(parsed.map(line => line.text).join("\n"));
                setLyricsStatus("Lirik tersinkronisasi ditemukan · Karalyr");
              }
              return;
            }
            if (!plainFallback && typeof item.plainLyrics === "string") plainFallback = item.plainLyrics;
          }
        } catch (error) {
          if (controller.signal.aborted) return;
        }
      }

      if (!cancelled) {
        if (plainFallback) {
          setPlayerLyrics(plainFallback);
          setLyricsStatus("Lirik ditemukan, tetapi timestamp sinkron belum tersedia.");
        } else {
          setLyricsStatus("Lirik belum ditemukan di sumber yang tersedia. Coba lagi nanti.");
        }
      }
    };
    void lookup();
    return () => { cancelled = true; controller.abort(); };
  }, [selectedYoutube?.videoId, selectedYoutube?.title, selectedYoutube?.artist, active?.id, active?.title, active?.artist]);
  const activeLyricIndex = syncedLyricLines.reduce((index, line, i) => line.time <= playhead ? i : index, -1);
  useEffect(() => {
    // YouTube replaces its target element with an iframe. Keep that target
    // outside React's managed children so React never tries to remove a node
    // that the YouTube API has already replaced.
    const container = youtubeFrameRef.current;
    if (!selectedYoutube || !container) return;
    let cancelled = false;
    let started = false;
    let waitId: number | undefined;
    let timeoutId: number | undefined;
    let playerInstance: any = null;
    const startPlayer = () => {
      if (cancelled || started || !container || !(window as any).YT?.Player) return;
      started = true;
      if (waitId) window.clearInterval(waitId);
      if (timeoutId) window.clearTimeout(timeoutId);
      try {
        const target = document.createElement("div");
        target.style.width = "100%";
        target.style.height = "100%";
        target.style.minHeight = "220px";
        container.replaceChildren(target);
        const instance = new (window as any).YT.Player(target, {
          videoId: selectedYoutube.videoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            playsinline: 1,
            rel: 0,
            enablejsapi: 1,
            origin: window.location.origin
          },
          events: {
            onReady: (event: any) => {
              if (cancelled || youtubePlayerRef.current !== instance) return;
              setTrackDuration(event.target.getDuration?.() || 0);
              setPlayhead(event.target.getCurrentTime?.() || 0);
              event.target.playVideo?.();
            },
            onError: (event: any) => {
              if (cancelled || youtubePlayerRef.current !== instance) return;
              setYoutubePlaying(false);
              const messages: Record<number,string> = {
                2: "ID video YouTube tidak valid.",
                5: "Video tidak dapat diputar di pemutar HTML5.",
                100: "Video YouTube tidak ditemukan atau sudah dihapus.",
                101: "Pemilik video tidak mengizinkan pemutaran tertanam.",
                150: "Pemilik video tidak mengizinkan pemutaran tertanam."
              };
              setYoutubeError(messages[event.data] || "YouTube gagal memuat video. Coba buka video melalui YouTube.");
            },
            onStateChange: (event: any) => {
              if (cancelled || youtubePlayerRef.current !== instance) return;
              setYoutubePlaying(event.data === 1);
              if (event.data === 0) { setYoutubePlaying(false); setPlayhead(0); }
            }
          }
        });
        playerInstance = instance;
        youtubePlayerRef.current = instance;
      } catch {
        if (!cancelled) setYoutubeError("Pemutar YouTube gagal dimulai. Muat ulang halaman dan coba lagi.");
      }
    };
    const w = window as any;
    if (w.YT?.Player) startPlayer();
    else {
      let script = document.querySelector<HTMLScriptElement>('script[data-noxa-youtube-api="true"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.dataset.noxaYoutubeApi = "true";
        document.head.appendChild(script);
      }
      const previous = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => { previous?.(); startPlayer(); };
      waitId = window.setInterval(() => {
        if (w.YT?.Player) startPlayer();
      }, 150);
      timeoutId = window.setTimeout(() => {
        if (waitId) window.clearInterval(waitId);
        if (!started && !cancelled) setYoutubeError("YouTube terlalu lama memuat pemutar. Coba pilih video lagi.");
      }, 15000);
    }
    return () => {
      cancelled = true;
      if (waitId) window.clearInterval(waitId);
      if (timeoutId) window.clearTimeout(timeoutId);
      try { playerInstance?.destroy?.(); } catch { /* Ignore teardown errors from the previous player. */ }
      if (youtubePlayerRef.current === playerInstance) youtubePlayerRef.current = null;
      // Clear only the container captured by this effect, never a newer player.
      try { container.replaceChildren(); } catch { /* The container may already be detached. */ }
    };
  }, [selectedYoutube?.videoId]);
  useEffect(() => {
    if (!selectedYoutube || !youtubePlaying) return;
    const timer = window.setInterval(() => {
      const player = youtubePlayerRef.current;
      if (!player) return;
      const time = Number(player.getCurrentTime?.());
      const duration = Number(player.getDuration?.());
      if (Number.isFinite(time)) setPlayhead(previous => Math.abs(previous - time) >= 0.08 ? time : previous);
      if (Number.isFinite(duration) && duration > 0) setTrackDuration(previous => Math.abs(previous - duration) > 0.5 ? duration : previous);
    }, 100);
    return () => window.clearInterval(timer);
  }, [selectedYoutube?.videoId, youtubePlaying]);

  useEffect(() => {
    if (!showPlayerLyrics || activeLyricIndex < 0) return;
    try {
      activeLyricElementRef.current?.scrollIntoView?.({ behavior: "auto", block: "center" });
    } catch {
      // Keep playback working if the embedded WebView cannot scroll lyric nodes.
    }
  }, [activeLyricIndex, showPlayerLyrics]);


  useEffect(() => { if (!nowPlayingOpen || selectedYoutube || syncedLyricLines.length || playerLyrics.trim()) return; try { const data = JSON.parse(localStorage.getItem("noxa-studio-notes-v1") || "{}"); if (typeof data.lyrics === "string") setPlayerLyrics(data.lyrics); } catch { /* Ignore invalid local notes. */ } }, [nowPlayingOpen, selectedYoutube, syncedLyricLines.length]);
  function savePlayerLyrics(value: string) { setPlayerLyrics(value); try { const data = JSON.parse(localStorage.getItem("noxa-studio-notes-v1") || "{}"); localStorage.setItem("noxa-studio-notes-v1", JSON.stringify({ ...data, lyrics: value })); } catch { localStorage.setItem("noxa-studio-notes-v1", JSON.stringify({ lyrics: value, chords: "" })); } }
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    if (active && typeof window !== "undefined" && "MediaMetadata" in window) {
      session.metadata = new MediaMetadata({
        title: active.title,
        artist: active.artist,
        album: "Noxa Music",
        artwork: active.image ? [{ src: active.image, sizes: "512x512", type: "image/jpeg" }] : []
      });
    }
    session.playbackState = playing ? "playing" : "paused";
    const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try { session.setActionHandler(action, handler); } catch { /* Browser does not support this action. */ }
    };
    setHandler("play", () => { void audioRef.current?.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); });
    setHandler("pause", () => { audioRef.current?.pause(); setPlaying(false); });
    setHandler("previoustrack", () => previousTrack());
    setHandler("nexttrack", () => nextTrack());
    setHandler("stop", () => { audioRef.current?.pause(); if (audioRef.current) audioRef.current.currentTime = 0; setPlaying(false); });
    return () => {
      setHandler("play", null);
      setHandler("pause", null);
      setHandler("previoustrack", null);
      setHandler("nexttrack", null);
      setHandler("stop", null);
    };
  }, [active, current, playing, tracks]);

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
    const player = youtubePlayerRef.current;
    if (player?.[func]) { player[func](); return; }
    // The YouTube IFrame API owns the iframe inside this container.
    // Avoid postMessage fallback here because the ref is a DIV, not an iframe.
    if (func === "playVideo") setYoutubeError("Pemutar YouTube belum siap. Tunggu sebentar lalu tekan Play lagi.");
  }

  // Open YouTube through its official app/site. Background playback and ad
  // handling remain controlled by YouTube and the user's account entitlements.
  function openYouTubeOfficial(video: YouTubeVideo) {
    const url = `https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  // Spotify playback is delegated to the official Spotify app/site. NEXORA
  // does not proxy streams, remove ads, or bypass Spotify subscription rules.
  async function connectSpotify() {
    if (!Capacitor.isNativePlatform()) {
      setSpotifyStatus("Hubungkan Spotify tersedia melalui aplikasi Android NEXORA.");
      return;
    }
    setSpotifyBusy(true);
    setSpotifyStatus("");
    try {
      const verifier = randomUrlSafe(64);
      const state = randomUrlSafe(32);
      const challenge = await createSpotifyChallenge(verifier);
      sessionStorage.setItem("noxa_spotify_verifier", verifier);
      sessionStorage.setItem("noxa_spotify_state", state);
      const params = new URLSearchParams({
        client_id: SPOTIFY_CLIENT_ID, response_type: "code",
        redirect_uri: SPOTIFY_REDIRECT_URI, code_challenge_method: "S256",
        code_challenge: challenge, state, scope: SPOTIFY_SCOPES.join(" ")
      });
      await SpotifyAuth.openAuthorization({ url: "https://accounts.spotify.com/authorize?" + params.toString() });
    } catch (error) {
      setSpotifyStatus(error instanceof Error ? error.message : "Gagal membuka Spotify.");
    } finally { setSpotifyBusy(false); }
  }

  async function finishSpotifyAuthorization(callbackUrl: string) {
    setSpotifyBusy(true);
    try {
      const callback = new URL(callbackUrl);
      const expectedState = sessionStorage.getItem("noxa_spotify_state");
      const verifier = sessionStorage.getItem("noxa_spotify_verifier");
      sessionStorage.removeItem("noxa_spotify_state");
      sessionStorage.removeItem("noxa_spotify_verifier");
      await SpotifyAuth.clearPendingCallback().catch(() => {});
      if (callback.searchParams.get("error")) throw new Error("Izin Spotify ditolak atau tidak diberikan.");
      const code = callback.searchParams.get("code");
      if (!code || !expectedState || callback.searchParams.get("state") !== expectedState || !verifier)
        throw new Error("Callback Spotify tidak valid. Silakan hubungkan ulang.");
      const body = new URLSearchParams({
        client_id: SPOTIFY_CLIENT_ID, grant_type: "authorization_code", code,
        redirect_uri: SPOTIFY_REDIRECT_URI, code_verifier: verifier
      });
      const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body
      });
      const token = await response.json();
      if (!response.ok || !token.access_token) throw new Error(token.error_description || "Spotify gagal memberikan token akses.");
      setSpotifyToken(token as SpotifyToken);
      setSpotifyStatus("Spotify berhasil terhubung.");
      await loadSpotifyPlaylists(token.access_token);
    } catch (error) {
      setSpotifyStatus(error instanceof Error ? error.message : "Autentikasi Spotify gagal.");
    } finally { setSpotifyBusy(false); }
  }

  async function loadSpotifyPlaylists(accessToken = spotifyToken?.access_token) {
    if (!accessToken) return;
    setSpotifyBusy(true);
    try {
      const response = await fetch("https://api.spotify.com/v1/me/playlists?limit=50", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Tidak dapat memuat playlist Spotify.");
      setSpotifyPlaylists(data.items || []);
    } catch (error) {
      setSpotifyStatus(error instanceof Error ? error.message : "Gagal memuat playlist Spotify.");
    } finally { setSpotifyBusy(false); }
  }

  function disconnectSpotify() {
    setSpotifyToken(null);
    setSpotifyPlaylists([]);
    setSpotifyStatus("Sesi Spotify di aplikasi ini telah diputus.");
  }

  function openSpotifySearch() {
    const search = query.trim();
    const url = search
      ? `https://open.spotify.com/search/${encodeURIComponent(search)}`
      : "https://open.spotify.com/";
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function playYouTubeVideo(video: YouTubeVideo) {
    try { youtubePlayerRef.current?.stopVideo?.(); } catch { /* Ignore a player already being replaced. */ }
    audioRef.current?.pause();
    setPlaying(false);
    setSelectedYoutube(video);
    setPlayhead(0);
    setTrackDuration(0);
    setNowPlayingOpen(false);
    setShowPlayerLyrics(false);
    setYoutubePlaying(false);
    setYoutubeError("");
  }

  function toggleYouTubePlayback() {
    if (!selectedYoutube) return;
    sendYouTubeCommand(youtubePlaying ? "pauseVideo" : "playVideo");
    setYoutubePlaying(!youtubePlaying);
  }
  function toggleCurrentPlayback() {
    if (selectedYoutube) toggleYouTubePlayback();
    else void togglePlayback();
  }
  function seekCurrentPlayback(value: number) {
    setPlayhead(value);
    if (selectedYoutube) youtubePlayerRef.current?.seekTo?.(value, true);
    else if (audioRef.current) audioRef.current.currentTime = value;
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

  async function playJamendoTrack(track: JamendoTrack) {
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

    const nextIndex = tracks.length;
    setTracks(previous => [...previous, newTrack]);
    setCurrent(nextIndex);
    setPlaying(false);
    if (Capacitor.isNativePlatform()) {
      try {
        await NoxaPlayback.play({ url: newTrack.url, title: newTrack.title, artist: newTrack.artist });
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      window.setTimeout(() => {
        void audioRef.current?.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }, 150);
    }
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !active) return;

    if (Capacitor.isNativePlatform()) {
      try {
        if (playing) {
          await NoxaPlayback.pause();
          setPlaying(false);
        } else {
          await NoxaPlayback.play({ url: active.url, title: active.title, artist: active.artist });
          setPlaying(true);
        }
      } catch {
        setPlaying(false);
      }
      return;
    }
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
    try { youtubePlayerRef.current?.stopVideo?.(); } catch { /* Ignore a player already being replaced. */ }
    setSelectedYoutube(null);
    setYoutubePlaying(false);
    setPlayhead(0);
    setTrackDuration(0);
    setCurrent(index);
    setPlaying(false);
    const track = tracks[index];
    if (Capacitor.isNativePlatform() && track) {
      void NoxaPlayback.play({ url: track.url, title: track.title, artist: track.artist })
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
      return;
    }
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
        playsInline
        onEnded={nextTrack}
        onTimeUpdate={event => setPlayhead(event.currentTarget.currentTime || 0)}
        onLoadedMetadata={event => setTrackDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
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
            <div
              ref={youtubeFrameRef}
              key={selectedYoutube.videoId}
              data-video-title={selectedYoutube.title}
              aria-label={`Pemutar YouTube: ${selectedYoutube.title}`}
              style={{width:"100%",height:"100%",minHeight:220,background:"#000"}}
            />
          </div>
          <div className="noxa-youtube-now-playing">
            <div className="noxa-youtube-now-copy">
              <span className="noxa-label"><Music2 size={13} /> NOW PLAYING · YOUTUBE</span>
              <strong>{selectedYoutube.title}</strong>
              <small>{selectedYoutube.artist}</small>
            </div>
            <div className="noxa-youtube-controls">
              <button type="button" onClick={toggleYouTubePlayback} aria-label={youtubePlaying ? "Pause YouTube" : "Play YouTube"}>
                {youtubePlaying ? <Pause size={19} /> : <Play size={19} />}
              </button>
              <button type="button" onClick={() => { setNowPlayingOpen(true); setShowPlayerLyrics(true); }} aria-label="Tampilkan lirik YouTube"><AudioLines size={18}/><span style={{fontSize:12}}>Lirik</span></button>
              <button type="button" onClick={stopYouTubePlayback} aria-label="Stop YouTube">
                <Square size={17} />
              </button>
              <button type="button" onClick={() => openYouTubeOfficial(selectedYoutube)} aria-label="Buka di YouTube">
                <span style={{fontSize:12,fontWeight:600}}>Buka YouTube</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="noxa-app-nav" aria-label="Noxa Music navigation">
        <button className={tab === "home" ? "active" : ""} onClick={() => setTab("home")}><House size={18}/><span>Home</span></button>
        <button className={tab === "search" ? "active" : ""} onClick={() => setTab("search")}><Search size={18}/><span>Search</span></button>
        <button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><ListMusic size={18}/><span>Library</span></button>
        <button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}><UserRound size={18}/><span>Profile</span></button>
      </nav>

      {tab === "home" && (
        <div className="noxa-home-layout">
          <section className="noxa-home-hero">
            <span className="noxa-label">YOUR SOUND. YOUR SPACE.</span>
            <h2>Find your<br/><span>next favorite.</span></h2>
            <p>Temukan musik dan putar langsung dari YouTube.</p>
            <div className="noxa-hero-visual" aria-hidden="true">
              {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ animationDelay: (index * 90) + "ms" }} />)}
            </div>
            <button onClick={() => setTab("search")}><Search size={17}/> Cari musik di YouTube</button>
          </section>
          <form className="noxa-home-search" onSubmit={event => { event.preventDefault(); setTab("search"); void searchYouTube(); }}>
            <Search size={19}/>
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari judul lagu atau artis di YouTube..." aria-label="Cari lagu di YouTube"/>
            <button type="submit" disabled={youtubeLoading}>{youtubeLoading ? "Mencari..." : "Cari"}</button>
          </form>
          {youtubeError && tab === "home" && <p className="noxa-helper">{youtubeError}</p>}
          {youtubeResults.length > 0 && tab === "home" && <div className="noxa-track-list noxa-youtube-results">
            <div className="noxa-section-heading"><div><h2>Hasil YouTube</h2><p>{youtubeResults.length} video ditemukan</p></div><button onClick={() => setTab("search")}>Lihat semua</button></div>
            {youtubeResults.slice(0,5).map(video => <div className="noxa-track-row" key={video.videoId}>
              <button className="noxa-track-select" onClick={() => playYouTubeVideo(video)}>
                {video.image ? <img src={video.image} alt="" width="88" height="58" style={{objectFit:"cover",borderRadius:9}}/> : <span className="noxa-track-icon"><Music2 size={19}/></span>}
                <span className="noxa-track-name"><strong>{video.title}</strong><small>{video.artist} · YouTube</small></span>
              </button>
              <button className="noxa-track-delete" onClick={() => playYouTubeVideo(video)} aria-label={`Putar ${video.title}`}><Play size={17}/></button>
            </div>)}
          </div>}
          <section className="noxa-home-section">
            <div className="noxa-home-section-head"><div><span className="noxa-label">DISCOVER</span><h2>Made for your mood</h2></div><button onClick={() => setTab("search")}>Explore <span>→</span></button></div>
            <div className="noxa-mood-grid">
              {[
                {name:"Chill moments",desc:"Easy listening",tone:"sand"},
                {name:"Focus mode",desc:"Stay in the zone",tone:"stone"},
                {name:"Good energy",desc:"Feel the rhythm",tone:"mist"}
              ].map(item => <button key={item.name} className={`noxa-mood-card ${item.tone}`} onClick={() => {setQuery(item.name);setTab("search");}}><span>{item.desc}</span><strong>{item.name}</strong><i><Play size={17}/></i></button>)}
            </div>
          </section>
          <section className="noxa-home-section">
            <div className="noxa-home-section-head"><div><span className="noxa-label">YOUR COLLECTION</span><h2>Recently added</h2></div><button onClick={() => setTab("library")}>View all <span>→</span></button></div>
            {tracks.length ? tracks.slice(-4).reverse().map(track => <div className="noxa-track-row" key={track.id}><button className="noxa-track-select" onClick={() => selectTrack(tracks.findIndex(item => item.id === track.id))}><span className="noxa-track-icon"><Music2 size={19}/></span><span className="noxa-track-name"><strong>{track.title}</strong><small>{track.artist}</small></span></button></div>) : <p className="noxa-home-muted">Musik yang kamu tambahkan akan muncul di sini.</p>}
          </section>
        </div>
      )}

      {tab === "search" && (
        <div className="noxa-content-card noxa-search-page">
          <div className="noxa-search-intro"><span className="noxa-label">SEARCH MUSIC</span><h2>What do you want to hear?</h2><p>Cari musik dari YouTube, Spotify, atau katalog audio berlisensi yang dapat diputar di latar belakang.</p></div>
          <div className="noxa-search">
            <Search size={18}/>
            <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {if(event.key === "Enter") void searchYouTube();}} placeholder="Lagu atau nama artis..."/>
            <button type="button" className="noxa-outline-button" onClick={searchYouTube} disabled={youtubeLoading}>{youtubeLoading ? "Searching..." : "Search YouTube"}</button>
            <button type="button" className="noxa-outline-button" onClick={searchJamendo} disabled={jamendoLoading}>{jamendoLoading ? "Searching..." : "Search background music"}</button>
            <button type="button" className="noxa-outline-button" onClick={openSpotifySearch}>Open Spotify</button>
          </div>
          {youtubeError && <p className="noxa-helper">{youtubeError}</p>}
          {jamendoError && <p className="noxa-helper">{jamendoError}</p>}
          {jamendoLoading && <p className="noxa-helper">Mencari audio streaming yang dapat diputar langsung...</p>}
          {youtubeLoading && <p className="noxa-helper">Mencari video musik di YouTube...</p>}
          {youtubeResults.length > 0 && <div className="noxa-track-list noxa-youtube-results">
            <div className="noxa-section-heading"><div><h2>Search results</h2><p>{youtubeResults.length} hasil dari YouTube</p></div></div>
            {youtubeResults.map(video => <div className="noxa-track-row" key={video.videoId}>
              <button className="noxa-track-select" onClick={() => playYouTubeVideo(video)}>
                {video.image ? <img src={video.image} alt="" width="88" height="58" style={{objectFit:"cover",borderRadius:9}}/> : <span className="noxa-track-icon"><Music2 size={19}/></span>}
                <span className="noxa-track-name"><strong>{video.title}</strong><small>{video.artist} · YouTube</small></span>
              </button>
              <button className="noxa-track-delete" onClick={() => playYouTubeVideo(video)} aria-label={`Play ${video.title}`}><Play size={17}/></button>
            </div>)}
          </div>}
          {!youtubeResults.length && !youtubeLoading && <div className="noxa-search-empty"><Search size={30}/><strong>Search your music</strong><span>Hasil pencarian YouTube akan tampil di sini.</span></div>}
          {jamendoResults.length > 0 && <div className="noxa-track-list"><div className="noxa-section-heading"><div><h2>Jamendo · Alternative source</h2></div></div>{jamendoResults.map(track => <div className="noxa-track-row" key={track.id}><button className="noxa-track-select" onClick={() => playJamendoTrack(track)}><span className="noxa-track-icon"><Music2 size={19}/></span><span className="noxa-track-name"><strong>{track.title}</strong><small>{track.artist} · Jamendo</small></span></button></div>)}</div>}
        </div>
      )}

      {tab === "library" && (
        <div className="noxa-content-card">
          <div className="noxa-section-heading"><div><span className="noxa-label">YOUR COLLECTION</span><h2>My Library</h2><p>Musik yang kamu simpan dan impor.</p></div><button className="noxa-outline-button" onClick={() => fileRef.current?.click()}><Upload size={16}/> Import Music</button><input ref={fileRef} type="file" accept="audio/*" multiple hidden onChange={event => addFiles(event.target.files)}/></div>
          <div className="noxa-track-list">
            {tracks.length === 0 ? <div className="noxa-empty"><Music2 size={32}/><strong>Library masih kosong</strong><span>Impor file audio dari perangkat untuk mulai mendengarkan.</span></div> : tracks.map((track,index) => <div className={`noxa-track-row ${current===index?"selected":""}`} key={track.id}><button className="noxa-track-select" onClick={() => selectTrack(index)}><span className="noxa-track-icon"><Music2 size={19}/></span><span className="noxa-track-name"><strong>{track.title}</strong><small>{track.artist} · {track.source}</small></span></button>{current===index && playing && <AudioLines size={18}/ >}{track.source==="local" && <button className="noxa-track-delete" onClick={() => deleteTrack(index)} aria-label="Hapus lagu"><Trash2 size={16}/></button>}</div>)}
          </div>
        </div>
      )}

      {tab === "profile" && (
        <div className="noxa-content-card noxa-profile-page">
          <div className="noxa-profile-heading"><div className="noxa-profile-avatar"><Headphones size={28}/></div><div><span className="noxa-label">NOXA MUSIC</span><h2>Your listening space</h2><p>Pengaturan dan fitur tambahan.</p></div></div>
          <div className="noxa-profile-actions"><button onClick={() => setTab("library")}><ListMusic/><span><strong>My Library</strong><small>{tracks.length} audio tersimpan</small></span><ChevronDown/></button><button onClick={() => setTab("search")}><Search/><span><strong>Discover music</strong><small>Cari musik melalui YouTube</small></span><ChevronDown/></button></div>
          <div className="noxa-section-heading"><div><h2>Spotify Connect</h2><p>Hubungkan akun untuk melihat playlist Spotify kamu.</p></div></div>
          <div className="noxa-profile-actions">
            {spotifyToken ? <>
              <button type="button" onClick={() => void loadSpotifyPlaylists()} disabled={spotifyBusy}><span><strong>Perbarui playlist</strong><small>{spotifyPlaylists.length} playlist dimuat</small></span><span>{spotifyBusy ? "Memuat..." : "Refresh"}</span></button>
              <button type="button" onClick={disconnectSpotify}><span><strong>Putuskan Spotify</strong><small>Hapus token dari sesi aplikasi</small></span><span>Disconnect</span></button>
            </> : <button type="button" onClick={() => void connectSpotify()} disabled={spotifyBusy}><span><strong>Hubungkan Spotify</strong><small>Login resmi menggunakan OAuth PKCE</small></span><span>{spotifyBusy ? "Menghubungkan..." : "Connect"}</span></button>}
          </div>
          {spotifyStatus && <p className="noxa-helper" role="status">{spotifyStatus}</p>}
          {spotifyPlaylists.length > 0 && <div className="noxa-track-list">{spotifyPlaylists.map(playlist => <div className="noxa-track-row" key={playlist.id}>
            {playlist.images?.[0]?.url ? <img src={playlist.images[0].url} alt="" width="54" height="54" style={{objectFit:"cover",borderRadius:8}} /> : <span className="noxa-track-icon"><Music2 size={19}/></span>}
            <span className="noxa-track-name"><strong>{playlist.name}</strong><small>{playlist.tracks?.total ?? 0} lagu · Playlist Spotify</small></span>
            <button type="button" className="noxa-outline-button" onClick={() => window.open("https://open.spotify.com/playlist/" + encodeURIComponent(playlist.id), "_blank", "noopener,noreferrer")}>Buka</button>
          </div>)}</div>}
          <div className="noxa-section-heading"><div><h2>Ambient Studio</h2><p>Soundscape untuk fokus dan relaksasi.</p></div></div>
          <div className="noxa-ambient-grid">{["Rain","Ocean","Forest","Night","Wind","Fireplace"].map(name => <button type="button" className={`noxa-ambient-item ${activeAmbient===name?"active":""}`} key={name} onClick={() => toggleAmbient(name)}><Waves size={22}/><strong>{name}</strong><small>{activeAmbient===name?"Playing · Tap to stop":"Tap to play"}</small>{activeAmbient===name?<Pause size={18}/>:<Play size={18}/>}</button>)}</div>
        </div>
      )}

      {active && (
        <button className="noxa-island" onClick={() => setIslandOpen(!islandOpen)}>
          <span className="noxa-island-art"><AudioLines size={18} /></span>
          <span className="noxa-island-title" onClick={event=>{event.stopPropagation();setNowPlayingOpen(true);}}>{active.title}</span>
          <span className="noxa-island-action">{playing ? <Pause size={17} /> : <Play size={17} />}</span>
          <ChevronDown size={15} />
        </button>
      )}

      {islandOpen && active && (
        <div className="noxa-island-expanded">
          <strong>{active.title}</strong>
          <span>{active.artist}</span>
          <div>
            <button onClick={()=>setNowPlayingOpen(true)} aria-label="Buka pemutar lengkap"><AudioLines /></button>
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


      {nowPlayingOpen && (active || selectedYoutube) && (
        <div role="dialog" aria-modal="true" aria-label="Now Playing" style={{position:"fixed",inset:0,zIndex:120,background:"#08090bf5",color:"#fff",display:"flex",flexDirection:"column",padding:"max(22px, env(safe-area-inset-top)) 22px max(24px, env(safe-area-inset-bottom))",overflowY:"auto",isolation:"isolate"}}>
          {playerImage && <div aria-hidden="true" style={{position:"absolute",inset:"-35px",zIndex:-1,backgroundImage:"linear-gradient(180deg,rgba(5,6,8,.72),rgba(5,6,8,.94)),url("+playerImage+")",backgroundSize:"cover",backgroundPosition:"center",filter:"blur(34px)",opacity:.72,transform:"scale(1.12)"}}/>}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",minHeight:44}}>
            <button type="button" onClick={()=>setNowPlayingOpen(false)} aria-label="Tutup pemutar" style={{border:0,background:"#ffffff18",color:"#fff",borderRadius:14,width:42,height:42,fontSize:23}}>⌄</button>
            <span style={{fontSize:11,letterSpacing:2,color:"#c3c4c9"}}>{showPlayerLyrics?"LYRICS":"NOW PLAYING"}</span>
            <button type="button" onClick={()=>setShowPlayerLyrics(v=>!v)} style={{border:"1px solid #ffffff30",background:"#ffffff18",color:"#fff",borderRadius:14,padding:"10px 13px",fontSize:12}}>{showPlayerLyrics?"Artwork":"Lirik"}</button>
          </div>
          {!showPlayerLyrics ? (
            <div style={{flex:1,display:"flex",flexDirection:"column",justifyContent:"center",width:"100%",maxWidth:520,margin:"0 auto"}}>
              <div style={{width:"min(78vw,390px)",aspectRatio:"1",margin:"28px auto 34px",borderRadius:26,overflow:"hidden",background:playerImage ? ("linear-gradient(180deg,#0000,#0005),url("+playerImage+") center/cover") : "radial-gradient(circle at 30% 20%,#66616a,#24262b 55%,#111214)",boxShadow:"0 24px 80px #0009",display:"grid",placeItems:"center"}}>{!playerImage && <AudioLines size={76} strokeWidth={1.1} color="#d5d5d8"/>}</div>
              <h2 style={{fontSize:25,lineHeight:1.2,margin:"0 0 7px",fontWeight:750,overflowWrap:"anywhere"}}>{playerTitle}</h2><p style={{margin:0,color:"#c0c1c7",fontSize:15}}>{playerArtist}</p>
              <div style={{marginTop:30}}><input aria-label="Posisi lagu" type="range" min="0" max={Math.max(trackDuration,1)} step="0.1" value={Math.min(playhead,trackDuration||0)} disabled={!trackDuration || (!playerIsYoutube && Capacitor.isNativePlatform())} onChange={e=>seekCurrentPlayback(Number(e.target.value))} style={{width:"100%",accentColor:"#f5f5f5"}}/><div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"#c0c1c7",marginTop:5}}><span>{Math.floor(playhead/60).toString().padStart(2,"0")}:{Math.floor(playhead%60).toString().padStart(2,"0")}</span><span>{trackDuration?Math.floor(trackDuration/60).toString().padStart(2,"0")+":"+Math.floor(trackDuration%60).toString().padStart(2,"0"):"--:--"}</span></div></div>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:26}}><button type="button" onClick={previousTrack} aria-label="Lagu sebelumnya" style={{border:0,background:"transparent",color:"#ddd"}}><SkipBack size={25}/></button><button type="button" onClick={toggleCurrentPlayback} aria-label={(playerIsYoutube?youtubePlaying:playing)?"Jeda":"Putar"} style={{width:68,height:68,border:0,borderRadius:50,background:"#f5f5f5",color:"#101114",display:"grid",placeItems:"center"}}>{(playerIsYoutube?youtubePlaying:playing)?<Pause size={28} fill="currentColor"/>:<Play size={28} fill="currentColor"/>}</button><button type="button" onClick={nextTrack} aria-label="Lagu berikutnya" style={{border:0,background:"transparent",color:"#ddd"}}><SkipForward size={25}/></button></div>
              <div style={{display:"flex",alignItems:"center",gap:12,marginTop:30,color:"#d0d1d5"}}><Volume2 size={17}/><input aria-label="Volume" type="range" min="0" max="100" value={volume} onChange={e=>{const value=Number(e.target.value);setVolume(value);if(selectedYoutube) youtubePlayerRef.current?.setVolume?.(value); else if(audioRef.current)audioRef.current.volume=value/100;}} style={{flex:1,accentColor:"#ddd"}}/><span style={{fontSize:11,width:30,textAlign:"right"}}>{Math.round(volume)}%</span></div>
              <button type="button" onClick={()=>setShowPlayerLyrics(true)} style={{alignSelf:"center",marginTop:25,border:"1px solid #ffffff35",background:"#ffffff12",color:"#fff",padding:"11px 18px",borderRadius:14,fontSize:12}}>Buka lirik</button>
            </div>
          ) : (
            <div style={{width:"100%",maxWidth:520,margin:"auto",padding:"24px 0",display:"flex",flexDirection:"column",gap:18}}>
              <div style={{display:"flex",alignItems:"center",gap:12}}>{playerImage && <img src={playerImage} alt="" style={{width:54,height:54,objectFit:"cover",borderRadius:12}}/>}<div><strong style={{display:"block",fontSize:17}}>{playerTitle}</strong><span style={{fontSize:12,color:"#b5b7bd"}}>{playerArtist}</span></div></div>
              <p style={{fontSize:11,color:"#c4c6cd",textAlign:"center"}}>{lyricsStatus}</p>
              <div style={{textAlign:"center",padding:"8px 8px",borderTop:"1px solid #ffffff20",borderBottom:"1px solid #ffffff20",maxHeight:"58vh",minHeight:0,overflowY:"auto",scrollBehavior:"auto"}}>
                {syncedLyricLines.length ? syncedLyricLines.slice(Math.max(0, (activeLyricIndex < 0 ? 0 : activeLyricIndex) - 3), Math.min(syncedLyricLines.length, (activeLyricIndex < 0 ? 0 : activeLyricIndex) + 4)).map((line,visibleIndex)=>{const index=Math.max(0,(activeLyricIndex < 0 ? 0 : activeLyricIndex)-3)+visibleIndex; return <p key={index} ref={index===activeLyricIndex?activeLyricElementRef:null} style={{fontSize:index===activeLyricIndex?25:16,lineHeight:1.3,fontWeight:index===activeLyricIndex?800:500,color:index===activeLyricIndex?"#fff":"#858993",opacity:index===activeLyricIndex?1:.55,transition:"color .08s linear, opacity .08s linear",margin:"5px 0",textShadow:index===activeLyricIndex?"0 0 16px #ffffff40":"none"}}>{line.text}</p>}) : playerLyrics.trim()?playerLyrics.split("\n").filter(line=>line.trim()).map((line,index)=><p key={index} style={{fontSize:17,lineHeight:1.35,color:"#c5c7cd",margin:"6px 0"}}>{line}</p>):<p style={{fontSize:16,color:"#c2c4ca",lineHeight:1.5}}>Lirik belum tersedia untuk lagu ini.</p>}
              </div>
              {!syncedLyricLines.length && <textarea value={playerLyrics} onChange={e=>savePlayerLyrics(e.target.value)} placeholder="Tambahkan lirik manual jika diperlukan." style={{width:"100%",minHeight:64,maxHeight:110,background:"#111318cc",color:"#fff",border:"1px solid #ffffff30",borderRadius:12,padding:10,fontSize:13,lineHeight:1.45,resize:"vertical"}}/>}
              <div style={{display:"flex",justifyContent:"center",gap:12}}><button type="button" onClick={()=>setShowPlayerLyrics(false)} style={{border:"1px solid #ffffff35",background:"#ffffff12",color:"#fff",padding:"12px 17px",borderRadius:13}}>Kembali ke pemutar</button><button type="button" onClick={toggleCurrentPlayback} style={{border:0,background:"#f5f5f5",color:"#111",padding:"12px 17px",borderRadius:13}}>{(playerIsYoutube?youtubePlaying:playing)?"Jeda":"Putar"}</button></div>
            </div>
          )}
          {playerIsYoutube && <p style={{fontSize:10,color:"#9b9da4",textAlign:"center",margin:"10px 0 0"}}>Sinkronisasi menggunakan waktu pemutar YouTube resmi yang tertanam.</p>}
        </div>
      )}

      <NoxaMusicStudio
        visible={tab === "profile"}
        activeTrackId={active?.id || ""}
        activeTrackTitle={active?.title || ""}
        activeArtist={active?.artist || ""}
        playing={playing || youtubePlaying}
        onPause={() => {
          audioRef.current?.pause();
          if (Capacitor.isNativePlatform()) void NoxaPlayback.pause();
          if (youtubePlaying) stopYouTubePlayback();
          setPlaying(false);
        }}
      />
    </section>
  );
}
