"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check, CloudSun, Droplets, LoaderCircle, MapPin,
  Newspaper, RefreshCw, Search, Wind, X, ChevronDown, BrainCircuit
} from "lucide-react";

const API = (
  process.env.NEXT_PUBLIC_NEXORA_API_URL ||
  "https://nexora-backend-mocha.vercel.app"
).replace(/\/$/, "");

export type NexoraModel = {
  id: string;
  name?: string;
  description?: string;
  contextLength?: number | null;
  created?: number | null;
  providerName?: string;
};

export function ModelPanel({
  models,
  loading,
  selectedModel,
  onSelect,
  reasoningEffort,
  onReasoningChange
}: {
  models: NexoraModel[];
  loading: boolean;
  selectedModel: string;
  onSelect: (id: string) => void;
  reasoningEffort: string;
  onReasoningChange: (value: string) => void;
}) {
  const [sort, setSort] = useState("recommended");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const visible = useMemo(() => {
    const list = models.filter(model =>
      `${model.name || ""} ${model.id} ${model.description || ""}`
        .toLowerCase().includes(query.toLowerCase())
    );

    return [...list].sort((a, b) => {
      if (sort === "newest") return (b.created || 0) - (a.created || 0);
      if (sort === "oldest") return (a.created || 0) - (b.created || 0);
      return (b.contextLength || 0) - (a.contextLength || 0);
    });
  }, [models, query, sort]);

  const selected = models.find(model => model.id === selectedModel);

  return (
    <section className="nx-feature nx-model-panel">
      <div className="nx-heading">
        <div>
          <span className="nx-eyebrow">INTELLIGENCE CENTER</span>
          <h1>AI Models</h1>
          <p>Pilih model AI untuk menjalankan percakapan.</p>
        </div>
        <span className="nx-total">{models.length} MODELS</span>
      </div>

      <button type="button" className="nx-model-trigger" onClick={() => setOpen(true)}>
        <span className="nx-model-trigger-info">
          <span className="nx-model-dot" />
          <span>
            <strong>{selected?.name || selected?.id || "Pilih Model AI"}</strong>
            <small>{selected ? `Model aktif · Reasoning ${reasoningEffort.toUpperCase()}` : "Belum ada model dipilih"}</small>
          </span>
        </span>
        <span className="nx-model-trigger-action">
          Ganti Model <ChevronDown size={17} />
        </span>
      </button>

      {open && (
        <div className="nx-modal-backdrop" onMouseDown={event => {
          if (event.target === event.currentTarget) setOpen(false);
        }}>
          <section className="nx-model-modal" role="dialog" aria-modal="true" aria-labelledby="nx-model-modal-title">
            <header className="nx-modal-header">
              <div>
                <span className="nx-eyebrow">INTELLIGENCE CENTER</span>
                <h2 id="nx-model-modal-title">Pilih Model AI</h2>
                <p>{models.length} model tersedia untuk digunakan.</p>
              </div>
              <button type="button" className="nx-modal-close" onClick={() => setOpen(false)} aria-label="Tutup popup">
                <X size={20} />
              </button>
            </header>

            <div className="nx-model-tools">
              <div className="nx-search">
                <Search size={17} />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama atau provider model..." />
              </div>
              <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="recommended">Rekomendasi</option>
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
              </select>
            </div>

            {loading && <div className="nx-loading"><LoaderCircle className="nx-spin" /> Memuat model AI...</div>}

            {!loading && (
              <div className="nx-model-list">
                {visible.map((model, index) => {
                  const active = selectedModel === model.id;
                  return (
                    <button
                      type="button"
                      key={model.id}
                      className={`nx-model-card ${active ? "nx-model-active" : ""}`}
                      style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
                      onClick={() => {
                        onSelect(model.id);
                        setOpen(false);
                      }}
                    >
                      <span className="nx-model-dot" />
                      <span className="nx-model-info">
                        <strong>{model.name || model.id}</strong>
                        <small>{model.id.replace(/^[^:]+:/, "")}</small>
                        {model.description && <span className="nx-model-description">{model.description}</span>}
                        {model.contextLength && <small>Context {model.contextLength.toLocaleString("id-ID")} tokens</small>}
                      </span>
                      {active ? <span className="nx-active-label"><Check size={13} /> ACTIVE</span> : <span className="nx-select-label">PILIH</span>}
                    </button>
                  );
                })}
                {visible.length === 0 && <div className="nx-empty">Model tidak ditemukan.</div>}
              </div>
            )}
            <section className="nx-reasoning-panel" aria-label="Pengaturan reasoning">
              <div className="nx-reasoning-heading">
                <span className="nx-reasoning-icon"><BrainCircuit size={18} /></span>
                <div><strong>Reasoning Level</strong><small>Atur kedalaman penalaran untuk permintaan berikutnya.</small></div>
              </div>
              <div className="nx-reasoning-options">
                {[
                  ["minimal", "Terendah", "Respons lebih cepat"],
                  ["low", "Rendah", "Tugas sederhana"],
                  ["medium", "Sedang", "Seimbang"],
                  ["high", "Tinggi", "Analisis mendalam"],
                  ["xhigh", "Maksimum", "Penalaran intensif"]
                ].map(([value, label, description]) => (
                  <button type="button" key={value} className={reasoningEffort === value ? "nx-reasoning-option active" : "nx-reasoning-option"} onClick={() => onReasoningChange(value)}>
                    <span className="nx-reasoning-option-copy"><strong>{label}</strong><small>{description}</small></span>
                    <span className="nx-reasoning-radio" />
                  </button>
                ))}
              </div>
              <p className="nx-footnote">Efek reasoning mengikuti dukungan model dan provider. Model yang tidak mendukung parameter ini dapat mengabaikannya.</p>
            </section>
            <p className="nx-footnote">Pilih model untuk mengaktifkannya. Popup akan tertutup otomatis.</p>
          </section>
        </div>
      )}
    </section>
  );
}
type NewsItem = {
  title: string;
  link: string;
  description?: string;
  publishedAt?: string;
  image?: string | null;
  source?: string;
};

const categories = [
  ["terkini", "Terkini"],
  ["nasional", "Nasional"],
  ["ekonomi", "Ekonomi"],
  ["teknologi", "Teknologi"],
  ["olahraga", "Olahraga"],
  ["dunia", "Dunia"]
];

export function NewsPanel() {
  const [category, setCategory] = useState("terkini");
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(next = category) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/news?category=${encodeURIComponent(next)}`,
        { cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Berita gagal dimuat.");
      }

      setItems(result.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat berita.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load("terkini");
  }, []);

  return (
    <section className="nx-feature">
      <div className="nx-heading">
        <div>
          <span className="nx-eyebrow">INFORMATION CENTER</span>
          <h1>News</h1>
          <p>Berita terbaru dan informasi aktual.</p>
        </div>
        <button className="nx-refresh" onClick={() => void load()}>
          <RefreshCw size={18} />
        </button>
      </div>

      <div className="nx-categories" role="tablist" aria-label="Kategori berita">
        {categories.map(([value, label]) => (
          <button
            key={value}
            className={category === value ? "selected" : ""}
            role="tab"
            aria-selected={category === value}
            onClick={() => {
              setCategory(value);
              void load(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="nx-loading">
          <LoaderCircle className="nx-spin" /> Memuat berita...
        </div>
      )}

      {error && <div className="nx-error">{error}</div>}

      {!loading && !error && (
        <div className="nx-news-list" key={category}>
          {items.map((item, index) => (
            <article className="nx-news-card" key={`${item.link}-${index}`}>
              {item.image && (
                <img src={item.image} alt="" loading="lazy" />
              )}
              <div className="nx-news-body">
                <span className="nx-news-source">
                  <Newspaper size={13} /> {item.source || "ANTARA News"}
                </span>
                <h2>{item.title}</h2>
                {item.description && <p>{item.description}</p>}
                <div className="nx-news-footer">
                  <small>
                    {item.publishedAt
                      ? new Date(item.publishedAt).toLocaleString("id-ID")
                      : "Berita terbaru"}
                  </small>
                  <a href={item.link} target="_blank" rel="noreferrer">
                    Baca berita
                  </a>
                </div>
              </div>
            </article>
          ))}
          {items.length === 0 && (
            <div className="nx-empty">Belum ada berita.</div>
          )}
        </div>
      )}
      <p className="nx-footnote">Sumber berita: ANTARA News.</p>
    </section>
  );
}

type WeatherResult = {
  location?: {
    village?: string;
    district?: string;
    city?: string;
    province?: string;
  };
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    weather_code?: number[];
  };
};

function describeWeather(code = 0) {
  if (code === 0) return "Cerah";
  if ([1, 2].includes(code)) return "Cerah berawan";
  if (code === 3) return "Berawan";
  if ([45, 48].includes(code)) return "Berkabut";
  if ([51, 53, 55, 56, 57].includes(code)) return "Gerimis";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Hujan";
  if ([95, 96, 99].includes(code)) return "Hujan petir";
  return "Kondisi cuaca";
}

export function WeatherPanel() {
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [city, setCity] = useState("");
  const [place, setPlace] = useState("Lokasi belum dipilih");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadWeather(lat: number, lon: number, label?: string) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
        { cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Cuaca gagal dimuat.");
      }

      setWeather(result);
      setPlace(
        label ||
        [
          result.location?.village,
          result.location?.district,
          result.location?.city,
          result.location?.province
        ].filter(Boolean).join(", ") ||
        "Lokasi terdeteksi"
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengambil cuaca.");
    } finally {
      setLoading(false);
    }
  }

  function useGPS() {
    if (!navigator.geolocation) {
      setError("GPS tidak didukung perangkat ini.");
      return;
    }

    setLoading(true);
    setError("");

    navigator.geolocation.getCurrentPosition(
      p => void loadWeather(p.coords.latitude, p.coords.longitude),
      () => {
        setLoading(false);
        setError("Izin lokasi ditolak atau lokasi tidak ditemukan.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }
    );
  }

  async function searchCity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!city.trim()) return;

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        name: city.trim(),
        count: "1",
        language: "id",
        format: "json"
      });

      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params}`
      );
      const result = await response.json();
      const found = result.results?.[0];

      if (!found) throw new Error("Wilayah tidak ditemukan.");

      await loadWeather(
        found.latitude,
        found.longitude,
        [found.name, found.admin1, found.country].filter(Boolean).join(", ")
      );
    } catch (e) {
      setLoading(false);
      setError(e instanceof Error ? e.message : "Pencarian gagal.");
    }
  }

  useEffect(() => {
    useGPS();
  }, []);

  const current = weather?.current;
  const daily = weather?.daily;

  return (
    <section className="nx-feature nx-weather-panel">
      <div className="nx-heading">
        <div>
          <span className="nx-eyebrow">LOCAL WEATHER</span>
          <h1>Cuaca</h1>
          <p>Informasi cuaca berdasarkan GPS atau pencarian wilayah.</p>
        </div>
        <button className="nx-refresh" onClick={useGPS}>
          <MapPin size={18} />
        </button>
      </div>

      <form className="nx-weather-search" onSubmit={searchCity}>
        <Search size={17} />
        <input
          value={city}
          onChange={e => setCity(e.target.value)}
          placeholder="Cari kota atau kabupaten..."
        />
        <button type="submit">Cari</button>
      </form>

      <div className="nx-weather-place">
        <MapPin size={14} /> {place}
      </div>

      {loading && (
        <div className="nx-loading">
          <LoaderCircle className="nx-spin" /> Mengambil data cuaca...
        </div>
      )}

      {error && <div className="nx-error">{error}</div>}

      {!loading && current && (
        <>
          <div className="nx-weather-main">
            <CloudSun size={48} />
            <div>
              <strong>{Math.round(current.temperature_2m ?? 0)}°C</strong>
              <span>{describeWeather(current.weather_code)}</span>
              <small>
                Terasa seperti {Math.round(current.apparent_temperature ?? 0)}°C
              </small>
            </div>
          </div>

          <div className="nx-weather-metrics">
            <div>
              <Droplets />
              <span>Kelembapan</span>
              <strong>{current.relative_humidity_2m ?? "—"}%</strong>
            </div>
            <div>
              <Wind />
              <span>Kecepatan angin</span>
              <strong>{current.wind_speed_10m ?? "—"} km/j</strong>
            </div>
          </div>

          <h2 className="nx-forecast-title">Prakiraan 7 hari</h2>
          <div className="nx-forecast">
            {(daily?.time || []).map((date, index) => (
              <div className="nx-forecast-row" key={date}>
                <span>
                  {new Date(`${date}T12:00:00`).toLocaleDateString("id-ID", {
                    weekday: "short",
                    day: "numeric"
                  })}
                </span>
                <span>{describeWeather(daily?.weather_code?.[index])}</span>
                <strong>
                  {Math.round(daily?.temperature_2m_max?.[index] ?? 0)}° /
                  {Math.round(daily?.temperature_2m_min?.[index] ?? 0)}°
                </strong>
              </div>
            ))}
          </div>
          <p className="nx-footnote">Data cuaca: Open-Meteo.</p>
        </>
      )}
    </section>
  );
}
