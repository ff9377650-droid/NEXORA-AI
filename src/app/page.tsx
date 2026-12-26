"use client";

import { useEffect, useState } from "react";

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 3800);
    return () => clearTimeout(timer);
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("Autentikasi belum diaktifkan. Ini masih versi UI preview.");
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
            <p>
              A new digital experience designed to bring
              your ideas, creativity, and productivity together.
            </p>
          </div>

          <div className="orb-scene">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="core-orb">N</div>
          </div>

          <div className="welcome-footer">
            NEXORA-ONE AI · VERSION 1.0
          </div>
        </div>

        <div className="login-panel">
          <div className="login-card">
            <div className="mobile-brand">
              <div className="mini-symbol">N</div>
              NEXORA-ONE AI
            </div>

            <div className="form-heading">
              <span className="eyebrow">YOUR JOURNEY STARTS HERE</span>
              <h2>{mode === "login" ? "Welcome back" : "Create account"}</h2>
              <p>
                {mode === "login"
                  ? "Sign in to continue your experience."
                  : "Create your account to get started."}
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
              />

              <label htmlFor="password">Password</label>
              <div className="password-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>

              {mode === "login" && (
                <div className="form-options">
                  <label className="remember">
                    <input type="checkbox" />
                    Remember me
                  </label>
                  <span className="muted-link">Forgot password?</span>
                </div>
              )}

              <button type="submit" className="primary-button">
                <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
                <span className="button-arrow">↗</span>
              </button>
            </form>

            {notice && <p className="notice">{notice}</p>}

            <div className="switch-mode">
              {mode === "login" ? "New to NEXORA?" : "Already have an account?"}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setNotice("");
                }}
              >
                {mode === "login" ? "Create account" : "Sign in"}
              </button>
            </div>

            <div className="secure-note">
              <span className="secure-dot" />
              PRIVATE DIGITAL EXPERIENCE
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
