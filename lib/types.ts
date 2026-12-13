export interface KeywordResult {
  keyword: string;
  /** Índice estimado de volumen de búsqueda (0-100) */
  searchVolume: number;
  /** Nivel de competencia (0-100, más alto = más difícil) */
  competition: number;
  /** Puntuación global de oportunidad (0-100) */
  overall: number;
  /** Tendencia de los últimos 12 meses */
  trend: number[];
}

export interface VideoInfo {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  likes: number;
  comments: number;
  publishedAt: string;
  tags?: string[];
}

export interface ChannelInfo {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  recentVideos: VideoInfo[];
}

export interface DashboardData {
  channel: ChannelInfo;
  /** Vistas diarias de los últimos 30 días */
  viewsSeries: { date: string; value: number }[];
  /** Suscriptores ganados por día, últimos 30 días */
  subsSeries: { date: string; value: number }[];
  topVideos: VideoInfo[];
}

export type DataSource = "mock" | "api";

/**
 * De dónde salen las series diarias del dashboard:
 * - real: YouTube Analytics (sesión de Google iniciada)
 * - estimated: aproximación a partir de los totales públicos
 * - expired: la sesión de Google caducó o se revocó (se usa la estimación)
 * - error: Analytics falló por otro motivo (se usa la estimación)
 * - mock: datos de ejemplo
 */
export type AnalyticsStatus = "real" | "estimated" | "expired" | "error" | "mock";
