import type {
  ChannelInfo,
  DashboardData,
  KeywordResult,
  VideoInfo,
} from "./types";

// Datos simulados deterministas: la misma búsqueda siempre devuelve
// los mismos resultados, para que la app se sienta real sin API key.

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYWORD_TEMPLATES = [
  "{q}",
  "cómo {q}",
  "{q} tutorial",
  "{q} para principiantes",
  "{q} paso a paso",
  "mejores {q}",
  "{q} 2026",
  "{q} en español",
  "trucos de {q}",
  "{q} rápido",
  "errores al {q}",
  "{q} desde cero",
];

export function mockKeywords(query: string): KeywordResult[] {
  const q = query.trim().toLowerCase();
  return KEYWORD_TEMPLATES.map((tpl) => {
    const keyword = tpl.replace("{q}", q);
    const rand = rng(hash(keyword));
    const searchVolume = Math.round(15 + rand() * 80);
    const competition = Math.round(10 + rand() * 85);
    const overall = Math.round(
      Math.max(5, Math.min(98, searchVolume * 0.7 + (100 - competition) * 0.3))
    );
    const trend = Array.from({ length: 12 }, () =>
      Math.round(searchVolume * (0.6 + rand() * 0.8))
    );
    return { keyword, searchVolume, competition, overall, trend };
  }).sort((a, b) => b.overall - a.overall);
}

const VIDEO_TITLES = [
  "Cómo empecé con {q} (y lo que nadie te cuenta)",
  "{q}: guía completa 2026",
  "7 errores de {q} que debes evitar",
  "Probé {q} durante 30 días y esto pasó",
  "{q} para principiantes en 10 minutos",
  "La verdad sobre {q}",
  "Mi flujo de trabajo con {q}",
  "{q} vs la competencia: ¿cuál gana?",
  "Trucos de {q} que parecen ilegales",
  "Cómo dominar {q} este año",
];

const MOCK_TAGS = [
  "tutorial",
  "guía",
  "español",
  "2026",
  "principiantes",
  "consejos",
  "trucos",
  "paso a paso",
  "review",
  "cómo hacer",
];

export function mockVideos(seedStr: string, count: number): VideoInfo[] {
  const q = seedStr.trim().toLowerCase();
  const rand = rng(hash("videos:" + q));
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => {
    const views = Math.round(500 + rand() * 250000);
    const daysAgo = Math.round(2 + i * (5 + rand() * 10));
    return {
      id: `mock-${hash(q + i).toString(36)}`,
      title: VIDEO_TITLES[i % VIDEO_TITLES.length].replace("{q}", q),
      thumbnail: "",
      views,
      likes: Math.round(views * (0.02 + rand() * 0.05)),
      comments: Math.round(views * (0.002 + rand() * 0.006)),
      publishedAt: new Date(now - daysAgo * 86400000).toISOString(),
      tags: [q, ...MOCK_TAGS.slice(0, 4 + Math.floor(rand() * 5))],
    };
  });
}

export function mockChannel(query: string): ChannelInfo {
  const q = query.trim();
  const rand = rng(hash("channel:" + q.toLowerCase()));
  const subscribers = Math.round(1000 + rand() * 900000);
  const videoCount = Math.round(40 + rand() * 400);
  return {
    id: `mock-channel-${hash(q).toString(36)}`,
    title: q,
    description: `Canal sobre ${q.toLowerCase()}: tutoriales, consejos y contenido semanal.`,
    thumbnail: "",
    subscribers,
    totalViews: Math.round(subscribers * (30 + rand() * 120)),
    videoCount,
    recentVideos: mockVideos(q, 8),
  };
}

export function mockDashboard(): DashboardData {
  const channelName = "Mi Canal";
  const rand = rng(hash("dashboard:" + channelName));
  const channel = mockChannel(channelName);
  const today = Date.now();
  const viewsSeries = Array.from({ length: 30 }, (_, i) => {
    const weekendBoost = [5, 6].includes(new Date(today - (29 - i) * 86400000).getDay()) ? 1.35 : 1;
    return {
      date: new Date(today - (29 - i) * 86400000).toISOString().slice(0, 10),
      value: Math.round((800 + rand() * 2500) * weekendBoost * (1 + i / 60)),
    };
  });
  const subsSeries = viewsSeries.map((d) => ({
    date: d.date,
    value: Math.round(d.value * (0.004 + rand() * 0.004)),
  }));
  return {
    channel,
    viewsSeries,
    subsSeries,
    topVideos: mockVideos(channelName, 5).sort((a, b) => b.views - a.views),
  };
}
