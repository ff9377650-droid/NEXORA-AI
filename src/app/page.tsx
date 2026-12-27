"use client";

import { useEffect, useState, type FormEvent, type ChangeEvent } from "react";
import {
  Activity, ArrowUpRight, Clock3, Cpu, Disc3, Home, Library,
  MessageSquare, Plus, Search, Settings, ShieldCheck, User,
  Info, LogOut, Menu, X
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { NoxaMusicPanel } from "@/components/noxa-music";
import { ModelPanel, NewsPanel, WeatherPanel, type NexoraModel } from "@/components/nexora-features";

type Section = "Noxa Music" | "Dashboard" | "AI Workspace" | "Riwayat Chat" | "Library" | "Profil" | "Pengaturan" | "Developer";
type AIModel = { id: string; model: string; provider: string; providerName: string; name: string; contextLength?: number | null; pricing?: unknown };
type ChatMessage = { role: "user" | "assistant"; content: string };

const navigation = [
  { name: "Dashboard", icon: Home },
  { name: "Noxa Music", icon: Disc3 },
  { name: "AI Workspace", icon: MessageSquare },
  { name: "Riwayat Chat", icon: Clock3 },
  { name: "Library", icon: Library },
  { name: "Profil", icon: User },
  { name: "Pengaturan", icon: Settings },
  { name: "Developer", icon: Info }
] as const;

export default function HomePage() {
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [section, setSection] = useState<Section>("Dashboard");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("NEXORA User");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [selectedModel, setSelectedModel] = useState("bangunweb:");
  const [models, setModels] = useState<AIModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [chats, setChats] = useState<string[]>([]);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [libraryTab, setLibraryTab] = useState<"news" | "weather">("news");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [profileImage, setProfileImage] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("id");

  const handleProfileImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setNotice("Pilih file gambar yang valid.");
      return;
    }

    if (file.size > 1024 * 1024) {
      setNotice("Ukuran foto maksimal 1 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      try {
        localStorage.setItem("nexora-profile-image", result);
        setProfileImage(result);
        setNotice("Foto profil berhasil diperbarui.");
      } catch {
        setNotice("Penyimpanan penuh. Gunakan foto yang lebih kecil.");
      }
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleLanguageChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    setPreferredLanguage(value);
    try {
      localStorage.setItem("nexora-language", value);
      setNotice("Preferensi bahasa berhasil disimpan.");
    } catch {
      setNotice("Preferensi bahasa tidak dapat disimpan.");
    }
  };


  useEffect(() => {
    try {
      setProfileImage(localStorage.getItem("nexora-profile-image") || "");
      setPreferredLanguage(localStorage.getItem("nexora-language") || "id");
    } catch {
      setProfileImage("");
      setPreferredLanguage("id");
    }

    const timer = setTimeout(() => setLoading(false), 1800);

    const savedModel = localStorage.getItem("nexora-model");
    if (savedModel) setSelectedModel(savedModel);

    const apiBase = (process.env.NEXT_PUBLIC_NEXORA_API_URL || "https://nexora-backend-mocha.vercel.app").replace(/\/$/, "");
    if (apiBase) {
      setModelsLoading(true);
      fetch(`${apiBase}/api/models`)
        .then(response => response.json())
        .then(payload => {
          const available: AIModel[] = Array.isArray(payload.models) ? payload.models : [];
          setModels(available);
          if (available.length > 0) {
            const exists = available.some(model => model.id === (savedModel || selectedModel));
            if (!exists) {
              setSelectedModel(available[0].id);
              localStorage.setItem("nexora-model", available[0].id);
            }
          }
          if (available.length === 0) setNotice("Belum ada provider AI yang tersedia. Periksa API Key di backend Vercel.");
        })
        .catch(() => setNotice("Katalog model tidak dapat dimuat. Periksa koneksi backend NEXORA."))
        .finally(() => setModelsLoading(false));
    } else {
      setNotice("Backend API belum dikonfigurasi. Tambahkan NEXT_PUBLIC_NEXORA_API_URL di Vercel.");
    }

    try {
      setChats(JSON.parse(localStorage.getItem("nexora-chats") || "[]"));
    } catch {
      setChats([]);
    }

    async function restoreSession() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        setNotice("Gagal memulihkan sesi. Silakan login kembali.");
        return;
      }

      const user = data.session?.user;
      if (user) {
        setLoggedIn(true);
        setEmail(user.email || "");
        setName(
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "NEXORA User"
        );
      }
    }

    restoreSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          setLoggedIn(true);
          setEmail(session.user.email || "");
          setName(
            session.user.user_metadata?.full_name ||
            session.user.email?.split("@")[0] ||
            "NEXORA User"
          );
        } else {
          setLoggedIn(false);
        }
      }
    );

    return () => {
      clearTimeout(timer);
      authListener.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const enteredEmail = String(data.get("email") || "").trim();
    const enteredPassword = String(data.get("password") || "");

    if (!enteredEmail || enteredPassword.length < 6) {
      setNotice("Masukkan email dan password minimal 6 karakter.");
      return;
    }

    if (authSubmitting) return;
    setAuthSubmitting(true);
    setNotice("Memproses autentikasi...");

    try {
      if (mode === "register") {
        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            emailRedirectTo: "https://nexora-ai-nu-three.vercel.app/",
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });

        if (error) throw error;

        if (!result.session) {
          setNotice("Pendaftaran berhasil. Periksa email untuk konfirmasi akun sebelum login.");
          return;
        }

        setNotice("Akun berhasil dibuat.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: enteredEmail,
          password: enteredPassword
        });

        if (error) throw error;
        setNotice("");
      }

      setSection("Dashboard");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Terjadi kesalahan autentikasi.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setNotice("Gagal keluar: " + error.message);
      return;
    }

    setLoggedIn(false);
    setSection("Dashboard");
    setNotice("");
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = message.trim();
    if (!prompt || sending) return;
    if (!selectedModel || !selectedModel.includes(":")) {
      setNotice("Pilih model AI terlebih dahulu.");
      return;
    }

    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", content: prompt }];
    setChatMessages(nextMessages);
    setMessage("");
    setSending(true);
    setNotice("");

    try {
      const apiBase = (process.env.NEXT_PUBLIC_NEXORA_API_URL || "").replace(/\/$/, "");
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
      }
      const response = await fetch(`${apiBase}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`
        },
        body: JSON.stringify({ model: selectedModel, messages: nextMessages.slice(-40), max_tokens: 2048 })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Permintaan AI gagal.");
      const answer = payload.choices?.[0]?.message?.content;
      if (typeof answer !== "string" || !answer.trim()) throw new Error("Provider tidak mengembalikan jawaban.");
      const completed: ChatMessage[] = [...nextMessages, { role: "assistant", content: answer }];
      setChatMessages(completed);
      const updated = [prompt, ...chats];
      setChats(updated);
      localStorage.setItem("nexora-chats", JSON.stringify(updated));
      localStorage.setItem("nexora-chat-messages", JSON.stringify(completed));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "AI service sementara tidak tersedia.");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <main className="splash-screen">
        <div className="splash-glow" />
        <div className="splash-content">
          <div className="brand-symbol">N</div>
          <h1>NEXORA<span>ONE</span></h1>
          <p>YOUR INTELLIGENCE SPACE</p>
          <div className="loading-track">
            <div className="loading-progress" />
          </div>
          <small>INITIALIZING EXPERIENCE</small>
        </div>
        <div className="liquid-fill">
          <div className="liquid-wave wave-one" />
          <div className="liquid-wave wave-two" />
        </div>
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main className="login-screen">
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />

        <section className="login-layout">
          <div className="welcome-panel">
            <div className="mini-brand">
              <div className="mini-symbol">N</div>
              NEXORA-ONE AI
            </div>

            <div className="welcome-copy">
              <span className="eyebrow">WELCOME TO THE FUTURE</span>
              <h1>One space.<br /><span>Infinite possibilities.</span></h1>
              <p>A digital workspace designed to bring your ideas, creativity, and productivity together.</p>
            </div>

            <div className="orb-scene">
              <div className="orbit orbit-one" />
              <div className="orbit orbit-two" />
              <div className="core-orb">N</div>
            </div>

            <div className="welcome-footer">NEXORA-ONE AI · VERSION 1.0</div>
          </div>

          <div className="login-panel">
            <div className="login-card" key={mode}>
              <div className="mobile-brand">
                <div className="mini-symbol">N</div>
                NEXORA-ONE AI
              </div>

              <div className="form-heading">
                <span className="eyebrow">YOUR JOURNEY STARTS HERE</span>
                <h2>{mode === "login" ? "Welcome back" : "Create account"}</h2>
                <p>{mode === "login" ? "Sign in to enter your workspace." : "Create your NEXORA account securely."}</p>
              </div>

              <form onSubmit={handleSubmit}>
                <label htmlFor="email">Email address</label>
                <input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />

                <label htmlFor="password">Password</label>
                <div className="password-wrap">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Minimum 6 characters"
                    autoComplete="current-password"
                    minLength={6}
                    required
                  />
                  <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>

                <button type="submit" className={`primary-button ${authSubmitting ? "auth-loading" : ""}`} disabled={authSubmitting}>
                                                                       <span>{authSubmitting ? "Please wait..." : mode === "login" ? "Enter Workspace" : "Create Account"}</span>
                                                                       {authSubmitting ? <span className="auth-spinner" /> : <ArrowUpRight size={18} />}
                                                                     </button>
              </form>

              {notice && <p className="notice">{notice}</p>}

              <div className="switch-mode">
                {mode === "login" ? "New to NEXORA?" : "Already have an account?"}
                <button type="button" onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setNotice("");
                }}>
                  {mode === "login" ? "Create account" : "Sign in"}
                </button>
              </div>

              <div className="secure-note">
                <ShieldCheck size={15} />
                SECURED BY SUPABASE AUTHENTICATION
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const currentIcon = navigation.find(item => item.name === section)?.icon || Home;
  const CurrentIcon = currentIcon;

  return (
    <main className="app-shell">
      <aside className={`app-sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="mini-symbol">N</div>
          <div><strong>NEXORA</strong><small>ONE AI WORKSPACE</small></div>
          <button className="mobile-close" onClick={() => setMobileMenu(false)}><X size={19} /></button>
        </div>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navigation.map(item => {
            const Icon = item.icon;
            return (
              <button key={item.name}
                className={`nav-item ${section === item.name ? "active" : ""}`}
                onClick={() => { setSection(item.name as Section); setMobileMenu(false); }}>
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.name}</span>
                {section === item.name && <span className="nav-indicator" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="account-mini">
            <div className="avatar">{name.charAt(0).toUpperCase()}</div>
            <div className="account-info"><strong>{name}</strong><small>Authenticated account</small></div>
          </div>
          <button className="logout-button" onClick={logout}><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      {mobileMenu && <button className="sidebar-overlay" onClick={() => setMobileMenu(false)} aria-label="Close menu" />}

      <section className="app-main">
        <header className="app-topbar">
          <button className="mobile-menu-button" onClick={() => setMobileMenu(true)}><Menu size={21} /></button>
          <div className="breadcrumb">NEXORA <span>/</span> {section}</div>
          <div className="topbar-right">
            <span className="system-status"><span /> SECURE SESSION</span>
            <div className="avatar top-avatar">{name.charAt(0).toUpperCase()}</div>
          </div>
        </header>

        <div className="page-content">
          {section === "Dashboard" && (
            <>
              <div className="page-heading">
                <div><span className="eyebrow">PERSONAL WORKSPACE</span><h1>Welcome, {name}</h1>
                  <p>Your workspace is ready. What would you like to work on today?</p></div>
                <div className="date-label">NEXORA-ONE · VERSION 1.0</div>
              </div>

              <div className="welcome-banner">
                <div><span className="banner-label">YOUR DIGITAL SPACE</span>
                  <h2>Think clearly.<br />Create without limits.</h2>
                  <p>One unified space for your ideas and daily productivity.</p>
                  <button onClick={() => setSection("AI Workspace")}>Open workspace <ArrowUpRight size={17} /></button>
                </div>
                <div className="banner-art"><div className="banner-ring ring-a" /><div className="banner-ring ring-b" /><div className="banner-core">N</div></div>
              </div>

              <div className="section-title"><div><h2>Workspace overview</h2><p>Your activity at a glance</p></div></div>
              <div className="overview-grid">
                <div className="overview-card"><div className="overview-icon"><MessageSquare /></div><span>CHAT HISTORY</span><strong>{chats.length}</strong><small>Saved locally on this device</small></div>
                <div className="overview-card"><div className="overview-icon"><Library /></div><span>LIBRARY</span><strong>Ready</strong><small>Local file workspace</small></div>
                <div className="overview-card"><div className="overview-icon"><Activity /></div><span>SYSTEM STATUS</span><strong>Online</strong><small>App interface available</small></div>
                <div className="overview-card"><div className="overview-icon"><Cpu /></div><span>AI ENGINE</span><strong>Preview</strong><small>AI integration not enabled</small></div>
              </div>

              <div className="section-title"><div><h2>Quick access</h2><p>Continue to a workspace section</p></div></div>
              <div className="quick-grid">
                <button onClick={() => setSection("Noxa Music")}><Disc3 /><span><strong>Noxa Music</strong><small>Ad-free music player</small></span><ArrowUpRight /></button>
                <button onClick={() => setSection("AI Workspace")}><MessageSquare /><span><strong>AI Workspace</strong><small>Open chat interface</small></span><ArrowUpRight /></button>
                <button onClick={() => setSection("Riwayat Chat")}><Clock3 /><span><strong>Chat history</strong><small>View saved conversations</small></span><ArrowUpRight /></button>
                <button onClick={() => setSection("Library")}><Library /><span><strong>My Library</strong><small>Manage local files</small></span><ArrowUpRight /></button>
                                 <button onClick={() => { setSection("Library"); setLibraryTab("news"); }}><MessageSquare /><span><strong>News</strong><small>Latest information</small></span><ArrowUpRight /></button>
                                 <button onClick={() => { setSection("Library"); setLibraryTab("weather"); }}><Activity /><span><strong>Weather</strong><small>Weather forecast</small></span><ArrowUpRight /></button>
              </div>
            </>
          )}

          {section === "AI Workspace" && (
            <div className="content-card">
              <div className="page-heading"><div><span className="eyebrow">WORKSPACE</span><h1>AI Workspace</h1><p>Chat interface preview.</p></div></div>
              <div className="chat-preview">
                <ModelPanel
                               models={models as NexoraModel[]}
                               loading={modelsLoading}
                               selectedModel={selectedModel}
                               onSelect={(modelId: string) => {
                                 setSelectedModel(modelId);
                                 localStorage.setItem("nexora-model", modelId);
                               }}
                             />
                {chatMessages.length === 0 && <div className="chat-welcome"><div className="chat-mark">N</div><h2>Your workspace starts here.</h2><p>Pilih model AI dan mulai percakapan dengan NEXORA.</p></div>}
                {chatMessages.map((item, i) => <div className={`local-message ${item.role === "assistant" ? "assistant-message" : "user-message"}`} key={i}><strong>{item.role === "assistant" ? "NEXORA AI" : "YOU"}</strong><p>{item.content}</p></div>)}
                {notice && <p className="notice">{notice}</p>}
                <form className="chat-input" onSubmit={sendMessage}>
                  <input value={message} onChange={e => setMessage(e.target.value)} placeholder="Write a message..." disabled={sending} />
                  <button type="submit" disabled={sending || !message.trim()}><ArrowUpRight size={19} /></button>
                </form>
                <small className="preview-caption">{sending ? "NEXORA SEDANG MENYIAPKAN JAWABAN..." : "AI GATEWAY · BANGUNWEB / OPENROUTER / GROQ"}</small>
              </div>
            </div>
          )}

          {section === "Riwayat Chat" && (
            <div className="content-card">
              <div className="page-heading"><div><span className="eyebrow">YOUR ACTIVITY</span><h1>Chat History</h1><p>Messages saved on this device.</p></div></div>
              {chats.length === 0 ? <div className="empty-state"><Clock3 size={30} /><h3>No conversations yet</h3><p>Your local chat history will appear here.</p><button onClick={() => setSection("AI Workspace")}>Start a conversation</button></div> :
                chats.map((chat, i) => <div className="history-row" key={i}><MessageSquare size={18} /><span>{chat}</span><small>Local</small></div>)}
              {chats.length > 0 && <button className="text-action" onClick={() => { setChats([]); localStorage.removeItem("nexora-chats"); }}>Clear history</button>}
            </div>
          )}

          {section === "Noxa Music" && (
            <div className="content-card noxa-content-shell">
              <NoxaMusicPanel />
            </div>
          )}

          {section === "Library" && (
                             <div className="content-card">
                               <div className="page-heading">
                                 <div>
                                   <span className="eyebrow">PERSONAL INFORMATION</span>
                                   <h1>Library</h1>
                                   <p>News and weather information in one place.</p>
                                 </div>
                               </div>

                               <div className="library-tabs">
                                 <button
                                   className={libraryTab === "news" ? "library-tab active" : "library-tab"}
                                   onClick={() => setLibraryTab("news")}
                                 >News</button>
                                 <button
                                   className={libraryTab === "weather" ? "library-tab active" : "library-tab"}
                                   onClick={() => setLibraryTab("weather")}
                                 >Weather</button>
                               </div>

                               {libraryTab === "news" ? <NewsPanel /> : <WeatherPanel />}
                             </div>
                           )}

          {section === "Profil" && (
            <div className="content-card">
              <div className="page-heading"><div><span className="eyebrow">ACCOUNT</span><h1>Profile</h1><p>Your local preview account information.</p></div></div>
              <div className="profile-panel">
                <div className="profile-avatar">
                  {profileImage ? <img src={profileImage} alt="Foto profil" /> : name.charAt(0).toUpperCase()}
                </div>
                <h2>{name}</h2>
                <p>{email}</p>
                <label className="profile-upload">
                  Unggah / Ganti Foto Profil
                  <input type="file" accept="image/*" onChange={handleProfileImageChange} />
                </label>
                <span className="profile-tag">NEXORA ACCOUNT</span>
              </div>
            </div>
          )}

          {section === "Pengaturan" && (
            <div className="content-card">
              <div className="page-heading"><div><span className="eyebrow">PREFERENCES</span><h1>Settings</h1><p>Application information and preferences.</p></div></div>
              <div className="settings-row"><div><strong>Application theme</strong><small>Light neumorphism interface</small></div><span>LIGHT</span></div>
              <div className="settings-row"><div><strong>Local session</strong><small>Login preview stored on this device</small></div><span>ACTIVE</span></div>
              <div className="settings-row">
                  <div><strong>Application language</strong><small>Choose your preferred language</small></div>
                  <select className="language-select" value={preferredLanguage} onChange={handleLanguageChange}>
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                    <option value="ms">Bahasa Melayu</option>
                    <option value="ar">العربية</option>
                    <option value="zh">中文</option>
                    <option value="ja">日本語</option>
                    <option value="ko">한국어</option>
                    <option value="hi">हिन्दी</option>
                    <option value="fr">Français</option>
                    <option value="de">Deutsch</option>
                    <option value="es">Español</option>
                    <option value="pt">Português</option>
                    <option value="ru">Русский</option>
                    <option value="th">ไทย</option>
                    <option value="vi">Tiếng Việt</option>
                    <option value="tr">Türkçe</option>
                  </select>
                </div>
                <div className="settings-row"><div><strong>AI integration</strong><small>Connected through NEXORA API</small></div><span>ACTIVE</span></div>
            </div>
          )}

          {section === "Developer" && (
            <div className="content-card">
              <div className="page-heading"><div><span className="eyebrow">APPLICATION INFORMATION</span><h1>Developer</h1><p>About this application.</p></div></div>
              <div className="developer-panel">
                <img className="developer-photo" src="/images/developer-angx.jpeg" alt="AngX Code - Developer" />
                <h2>AngX Code</h2>
                <p>Creator &amp; Developer of NEXORA-ONE AI</p>
                <div className="developer-divider"></div>
                <div className="settings-row"><strong>Version</strong><span>1.0.0</span></div>
                <div className="settings-row"><strong>Package ID</strong><span>com.nexora.oneai</span></div>
                <div className="settings-row"><strong>Platform</strong><span>Android</span></div>
                <div className="settings-row"><strong>Build</strong><span>Preview</span></div>
              </div>
            </div>
          )}
        </div>

        <footer className="app-footer">NEXORA-ONE AI <span>·</span> PERSONAL DIGITAL WORKSPACE</footer>
      </section>

      <nav className="mobile-dock">
        {[
          { name: "Dashboard", icon: Home },
  { name: "Noxa Music", icon: Disc3 },
          { name: "AI Workspace", icon: MessageSquare },
          { name: "Riwayat Chat", icon: Clock3 },
          { name: "Library", icon: Library }
        ].map(item => {
          const Icon = item.icon;
          return <button key={item.name} className={section === item.name ? "dock-active" : ""} onClick={() => setSection(item.name as Section)}><Icon size={20} /><span>{item.name === "Riwayat Chat" ? "History" : item.name === "AI Workspace" ? "Workspace" : item.name}</span></button>;
        })}
      </nav>
    </main>
  );
}
