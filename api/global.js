const FALLBACK_COUNTRIES = [
  { cca3: "USA", cca2: "US", name: "United States", region: "Americas", subregion: "North America", capital: "Washington, D.C.", population: 334914895, area: 9372610, latlng: [38.9, -77.04], flag: "https://flagcdn.com/w80/us.png" },
  { cca3: "RUS", cca2: "RU", name: "Russia", region: "Europe", subregion: "Eastern Europe", capital: "Moscow", population: 144200000, area: 17098242, latlng: [55.75, 37.61], flag: "https://flagcdn.com/w80/ru.png" },
  { cca3: "CHN", cca2: "CN", name: "China", region: "Asia", subregion: "Eastern Asia", capital: "Beijing", population: 1410710000, area: 9706961, latlng: [39.9, 116.4], flag: "https://flagcdn.com/w80/cn.png" },
  { cca3: "PRK", cca2: "KP", name: "North Korea", region: "Asia", subregion: "Eastern Asia", capital: "Pyongyang", population: 26160821, area: 120538, latlng: [39.03, 125.75], flag: "https://flagcdn.com/w80/kp.png" },
  { cca3: "KOR", cca2: "KR", name: "South Korea", region: "Asia", subregion: "Eastern Asia", capital: "Seoul", population: 51712619, area: 100210, latlng: [37.56, 126.97], flag: "https://flagcdn.com/w80/kr.png" },
  { cca3: "IDN", cca2: "ID", name: "Indonesia", region: "Asia", subregion: "South-Eastern Asia", capital: "Jakarta", population: 277534122, area: 1904569, latlng: [-6.2, 106.84], flag: "https://flagcdn.com/w80/id.png" }
];

const STOCK_SYMBOLS = [
  { symbol: "^GSPC", name: "S&P 500", country: "Amerika Serikat", flag: "US" },
  { symbol: "^IXIC", name: "NASDAQ Composite", country: "Amerika Serikat", flag: "US" },
  { symbol: "000001.SS", name: "Shanghai Composite", country: "Cina", flag: "CN" },
  { symbol: "^KS11", name: "KOSPI Index", country: "Korea Selatan", flag: "KR" },
  { symbol: "^N225", name: "Nikkei 225", country: "Jepang", flag: "JP" },
  { symbol: "^JKSE", name: "IHSG (IDX)", country: "Indonesia", flag: "ID" },
  { symbol: "IMOEX.ME", name: "MOEX Russia", country: "Rusia", flag: "RU" }
];

const ACADEMIC_CATALOG = [
  { org: "IMF (WEO)", title: "World Economic Outlook — Pertumbuhan PDB Riil & Inflasi", coverage: "196 Negara", format: "JSON API", url: "https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/USA/RUS/CHN/KOR/IDN", portal: "https://www.imf.org/external/datamapper/datasets/WEO" },
  { org: "UN (UNSD)", title: "UNdata & SDG Global Indicators", coverage: "200+ Negara & PRK", format: "JSON / SDMX", url: "https://unstats.un.org/sdgapi/v1/sdg/Goal/List", portal: "https://data.un.org/" },
  { org: "World Bank", title: "World Development Indicators (1.400+ Indikator)", coverage: "217 Ekonomi", format: "REST JSON", url: "https://api.worldbank.org/v2/country/USA;RUS;CHN;PRK;KOR;IDN/indicator/NY.GDP.MKTP.CD?format=json&per_page=100", portal: "https://databank.worldbank.org/source/world-development-indicators" },
  { org: "UN Comtrade", title: "Bilateral Trade Flow (Ekspor-Impor Dunia)", coverage: "170+ Negara", format: "CSV / API", url: "https://comtradeplus.un.org/", portal: "https://comtradeapi.un.org/" },
  { org: "UN DESA", title: "World Population Prospects (1950–2100)", coverage: "237 Negara & PRK", format: "JSON / CSV", url: "https://population.un.org/dataportalapi/api/v1/locations", portal: "https://population.un.org/wpp/" },
  { org: "GDELT 2.0", title: "Global News & Geopolitical OSINT Stream", coverage: "Seluruh Dunia", format: "JSON / CSV", url: "https://api.gdeltproject.org/api/v2/doc/doc?query=China&mode=ArtList&maxrecords=10&format=json", portal: "https://www.gdeltproject.org/data.html" }
];

async function fetchJson(url, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GhaniGlobalIntel/5.0" },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally { clearTimeout(id); }
}

async function getWb(iso3, ind) {
  try {
    const data = await fetchJson("https://api.worldbank.org/v2/country/" + iso3 + "/indicator/" + ind + "?format=json&per_page=12", 5000);
    if (!Array.isArray(data) || !Array.isArray(data[1])) return { latest: null, year: null, series: [] };
    const valid = data[1].filter(r => r && r.value !== null).map(r => ({ year: r.date, value: Number(r.value) }));
    return { latest: valid.length ? valid[0].value : null, year: valid.length ? valid[0].year : null, series: valid.slice(0, 8).reverse() };
  } catch { return { latest: null, year: null, series: [] }; }
}

async function getForex() {
  try {
    const data = await fetchJson("https://open.er-api.com/v6/latest/USD", 5000);
    const r = data.rates || {};
    const idr = Number(r.IDR || 0);
    const rates = {};
    for (const c of ["USD","RUB","CNY","KRW","IDR","EUR","JPY","SGD"]) {
      if (r[c] !== undefined) rates[c] = { per_usd: Number(r[c]), to_idr: r[c] > 0 && idr > 0 ? Number((idr / r[c]).toFixed(2)) : null };
    }
    return { source: "ExchangeRate-API", updated_utc: data.time_last_update_utc, rates };
  } catch { return { source: "Unavailable", updated_utc: new Date().toUTCString(), rates: {} }; }
}

async function getStocks() {
  const res = await Promise.allSettled(STOCK_SYMBOLS.map(async (item) => {
    const data = await fetchJson("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(item.symbol) + "?interval=1d&range=5d", 5000);
    const meta = data && data.chart && data.chart.result && data.chart.result[0] && data.chart.result[0].meta;
    if (!meta || meta.regularMarketPrice === undefined) throw new Error("No data");
    const price = Number(meta.regularMarketPrice);
    const prev = Number(meta.chartPreviousClose || meta.previousClose || price);
    const chg = price - prev;
    return Object.assign({}, item, {
      price: Number(price.toFixed(2)),
      change: Number(chg.toFixed(2)),
      change_pct: Number((prev > 0 ? (chg / prev) * 100 : 0).toFixed(2)),
      currency: meta.currency || "USD",
      live: true
    });
  }));
  return res.map((x, i) => x.status === "fulfilled"
    ? x.value
    : Object.assign({}, STOCK_SYMBOLS[i], { price: null, change: null, change_pct: null, currency: "-", live: false })
  );
}

async function getImf() {
  try {
    const data = await fetchJson("https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/USA/RUS/CHN/KOR/IDN", 5000);
    const map = (data && data.values && data.values.NGDP_RPCH) ? data.values.NGDP_RPCH : {};
    const rows = ["USA","RUS","CHN","KOR","IDN"].map(iso => {
      const s = map[iso] || {};
      const y = Object.keys(s).filter(k => Number(k) <= 2026).sort((a, b) => Number(b) - Number(a))[0] || null;
      return { iso3: iso, year: y, gdp_growth_pct: y ? Number(s[y]) : null };
    });
    return { indicator: "Real GDP Growth (% — IMF WEO)", rows };
  } catch { return { indicator: "Real GDP Growth (% — IMF WEO)", rows: [] }; }
}

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");
  const action = (req.query && req.query.action) ? req.query.action : "markets";
  const region = process.env.VERCEL_REGION || "VERCEL-EDGE";

  try {
    if (action === "countries") {
      try {
        const raw = await fetchJson("https://restcountries.com/v3.1/all?fields=name,cca2,cca3,region,subregion,population,capital,flags,latlng,area", 5500);
        const countries = raw.filter(c => c && c.cca3 && c.name && c.name.common).map(c => ({
          cca3: c.cca3, cca2: c.cca2 || "", name: c.name.common, region: c.region || "-",
          capital: Array.isArray(c.capital) && c.capital[0] ? c.capital[0] : "-",
          population: c.population || 0, area: c.area || 0, latlng: c.latlng || [],
          flag: (c.flags && c.flags.png) ? c.flags.png : ""
        })).sort((a, b) => a.name.localeCompare(b.name));
        return res.status(200).json({ status: "success", relay: region, total: countries.length, countries });
      } catch { return res.status(200).json({ status: "fallback", relay: region, total: FALLBACK_COUNTRIES.length, countries: FALLBACK_COUNTRIES }); }
    }

    if (action === "markets") {
      const [forex, stocks] = await Promise.all([getForex(), getStocks()]);
      return res.status(200).json({ status: "success", relay: region, fetched_at: new Date().toISOString(), forex, stocks });
    }

    if (action === "datasets") {
      const imf_live = await getImf();
      return res.status(200).json({ status: "success", relay: region, fetched_at: new Date().toISOString(), imf_live, catalog: ACADEMIC_CATALOG });
    }

    if (action === "intel") {
      const code = String((req.query && req.query.code) || "USA").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
      let rc = null;
      try { const a = await fetchJson("https://restcountries.com/v3.1/alpha/" + code, 5000); rc = Array.isArray(a) ? a[0] : a; } catch {}
      const fb = FALLBACK_COUNTRIES.find(x => x.cca3 === code);
      const name = (rc && rc.name && rc.name.common) ? rc.name.common : (fb ? fb.name : code);
      const latlng = (rc && rc.capitalInfo && rc.capitalInfo.latlng) || (rc && rc.latlng) || (fb ? fb.latlng : []);

      const [gdp, net, inf, newsRes, wikiRes, weatherRes] = await Promise.allSettled([
        getWb(code, "NY.GDP.MKTP.CD"), getWb(code, "IT.NET.USER.ZS"), getWb(code, "FP.CPI.TOTL.ZG"),
        fetchJson("https://api.gdeltproject.org/api/v2/doc/doc?query=" + encodeURIComponent('"' + name + '"') + "&mode=ArtList&maxrecords=6&format=json&sort=DateDesc", 5000),
        fetchJson("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(name.replace(/ /g, "_")), 4500),
        latlng.length >= 2 ? fetchJson("https://api.open-meteo.com/v1/forecast?latitude=" + latlng[0] + "&longitude=" + latlng[1] + "&current_weather=true", 4500) : Promise.resolve(null)
      ]);

      return res.status(200).json({
        status: "success", relay: region, fetched_at: new Date().toISOString(),
        profile: {
          cca3: code, name, official: (rc && rc.name && rc.name.official) ? rc.name.official : name,
          flag: (rc && rc.flags && rc.flags.png) ? rc.flags.png : (fb ? fb.flag : ""),
          capital: (rc && Array.isArray(rc.capital) && rc.capital[0]) ? rc.capital[0] : (fb ? fb.capital : "-"),
          region: (rc && rc.region) ? rc.region : (fb ? fb.region : "-"),
          population: (rc && rc.population) ? rc.population : (fb ? fb.population : 0),
          area_km2: (rc && rc.area) ? rc.area : (fb ? fb.area : 0)
        },
        macro: {
          gdp: gdp.status === "fulfilled" ? gdp.value : { latest: null, series: [] },
          internet_pct: net.status === "fulfilled" ? net.value : { latest: null },
          inflation_pct: inf.status === "fulfilled" ? inf.value : { latest: null }
        },
        weather: weatherRes.status === "fulfilled" && weatherRes.value ? weatherRes.value.current_weather || null : null,
        wiki: wikiRes.status === "fulfilled" && wikiRes.value
          ? { extract: wikiRes.value.extract || "-", url: (wikiRes.value.content_urls && wikiRes.value.content_urls.desktop && wikiRes.value.content_urls.desktop.page) || "#" }
          : { extract: "-", url: "#" },
        news: newsRes.status === "fulfilled" && newsRes.value && Array.isArray(newsRes.value.articles)
          ? newsRes.value.articles.map(a => ({ title: a.title, url: a.url, domain: a.domain }))
          : []
      });
    }

    return res.status(400).json({ status: "error", message: "Action tidak valid." });
  } catch (err) {
    return res.status(500).json({ status: "error", message: err.message });
  }
};