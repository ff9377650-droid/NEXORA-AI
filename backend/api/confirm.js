function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function renderPage(success, message) {
  const title = success ? "Email berhasil dikonfirmasi" : "Konfirmasi gagal";

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#e9eef6">
<title>${title} - NEXORA-ONE AI</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
font-family:Arial,sans-serif;background:#e9eef6;color:#405b7c}
.card{width:min(100%,440px);padding:40px 30px;text-align:center;
border:1px solid #dce4ef;border-radius:25px;background:#edf2f8;
box-shadow:14px 14px 35px #d4dce8,-14px -14px 35px #fff;
animation:enter .55s ease both}
.brand{font-size:13px;font-weight:800;letter-spacing:1.5px;margin-bottom:35px}
.symbol{display:grid;place-items:center;width:92px;height:92px;margin:0 auto 25px;
border-radius:50%;background:#e8eef7;box-shadow:inset 4px 4px 10px #d8e0eb,inset -4px -4px 10px #fff}
svg{width:45px;height:45px;fill:none;stroke:currentColor;stroke-width:3;
stroke-linecap:round;stroke-linejoin:round}
.success .symbol{color:#3d9a70;animation:pop .55s .1s both}
.success path{stroke-dasharray:65;stroke-dashoffset:65;animation:draw .65s .3s forwards}
.error .symbol{color:#b45e5e}
.eyebrow{font-size:10px;font-weight:bold;letter-spacing:1.7px;color:#8298b3}
h1{font-size:25px;margin:14px 0;color:#405b7c}
p{font-size:13px;line-height:1.8;color:#8290a3}
.note{margin-top:30px;font-size:9px;letter-spacing:1.2px;color:#a0aaba}
@keyframes enter{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
@keyframes pop{from{transform:scale(.5);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes draw{to{stroke-dashoffset:0}}
</style>
</head>
<body>
<main class="card ${success ? "success" : "error"}">
<div class="brand">NEXORA-ONE AI</div>
<div class="symbol">
${success
? '<svg viewBox="0 0 48 48"><path d="M10 25l9 9L38 14"/></svg>'
: '<svg viewBox="0 0 48 48"><path d="M24 10v16M24 35h.01"/><circle cx="24" cy="24" r="19"/></svg>'}
</div>
<span class="eyebrow">ACCOUNT VERIFICATION</span>
<h1>${title}</h1>
<p>${escapeHtml(message)}</p>
${success
? '<p>Akun kamu sudah aktif. Silakan kembali ke aplikasi NEXORA-ONE AI dan masuk.</p>'
: '<p>Silakan kembali ke aplikasi dan minta tautan konfirmasi baru jika diperlukan.</p>'}
<div class="note">NEXORA-ONE AI · SECURE ACCOUNT</div>
</main>
</body>
</html>`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send(renderPage(false, "Metode permintaan tidak didukung."));
  }

  const tokenHash = String(req.query.token_hash || "");
  const type = String(req.query.type || "");

  if (!tokenHash || tokenHash.length > 512 || type !== "signup") {
    return res.status(400).send(
      renderPage(false, "Tautan konfirmasi tidak valid atau sudah kedaluwarsa.")
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).send(
      renderPage(false, "Layanan konfirmasi sedang mengalami gangguan konfigurasi.")
    );
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/verify`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          token_hash: tokenHash,
          type: "signup"
        }),
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!response.ok) {
      return res.status(400).send(
        renderPage(false, "Tautan tidak valid, sudah digunakan, atau sudah kedaluwarsa.")
      );
    }

    return res.status(200).send(
      renderPage(true, "Alamat email berhasil dikonfirmasi. Akun NEXORA kamu sudah aktif.")
    );
  } catch (error) {
    console.error("Email confirmation error:", error.message);
    return res.status(502).send(
      renderPage(false, "Tidak dapat menghubungi layanan verifikasi. Silakan coba kembali.")
    );
  }
};
