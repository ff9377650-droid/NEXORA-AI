const FEEDS = {
  terkini: "https://www.antaranews.com/rss/terkini.xml",
  nasional: "https://www.antaranews.com/rss/nasional.xml",
  ekonomi: "https://www.antaranews.com/rss/ekonomi.xml",
  teknologi: "https://www.antaranews.com/rss/tekno.xml",
  olahraga: "https://www.antaranews.com/rss/olahraga.xml",
  dunia: "https://www.antaranews.com/rss/internasional.xml"
};

function cors(req, res) {
  const allowed = (process.env.NEXORA_ALLOWED_ORIGINS ||
    "https://localhost,capacitor://localhost,http://localhost:3000")
    .split(",").map(value => value.trim());

  const origin = req.headers.origin;
  if (origin && !allowed.includes(origin)) return false;

  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return true;
}

function decodeXml(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)))
    .trim();
}

function tag(xml, name) {
  const match = xml.match(new RegExp(
    `<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"
  ));
  return match ? decodeXml(match[1]) : "";
}

module.exports = async function handler(req, res) {
  if (!cors(req, res)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const category = String(req.query.category || "terkini").toLowerCase();
  const feed = FEEDS[category];

  if (!feed) {
    return res.status(400).json({ error: "Kategori berita tidak tersedia" });
  }

  try {
    const response = await fetch(feed, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
        "User-Agent": "NEXORA-ONE-AI/1.0"
      },
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error(`RSS returned ${response.status}`);
    }

    const xml = await response.text();
    const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)]
      .slice(0, 30)
      .map(match => {
        const item = match[1];
        const description = tag(item, "description");
        const imageMatch = item.match(
          /<media:content[^>]*url=["']([^"']+)["']|<enclosure[^>]*url=["']([^"']+)["']/i
        );

        return {
          title: tag(item, "title"),
          link: tag(item, "link"),
          description: description.slice(0, 500),
          publishedAt: tag(item, "pubDate"),
          image: imageMatch ? (imageMatch[1] || imageMatch[2]) : null,
          source: "ANTARA News"
        };
      })
      .filter(item => item.title && /^https:\/\/www\.antaranews\.com\//.test(item.link));

    res.setHeader("Cache-Control", "public, s-maxage=180, stale-while-revalidate=300");

    return res.status(200).json({
      success: true,
      source: "ANTARA News",
      category,
      count: items.length,
      items
    });
  } catch (error) {
    console.error("News API:", error.message);
    return res.status(502).json({
      error: "Berita sementara tidak dapat dimuat"
    });
  }
};
