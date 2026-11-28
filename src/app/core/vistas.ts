import { SiteId } from './models';

/** Las vistas que tiene cada web. El orden es el del menú. */
export type VistaId =
  | 'resumen' | 'informe' | 'google' | 'visitas' | 'anuncios'
  | 'competencia' | 'preguntas' | 'propuestas' | 'historial';

export interface Vista {
  id: VistaId;
  nombre: string;
  /** Frase corta que explica para qué sirve. */
  ayuda: string;
  icon: string;
  /** Color de la sección. 'web' = el color de marca de la web. */
  color: string;
  soft: string;
  /** Aparece en la barra inferior del móvil (el resto, en «Más»). */
  enBarra: boolean;
}

export const VISTAS: Vista[] = [
  { id: 'resumen', nombre: 'Resumen', ayuda: 'Todo de un vistazo', icon: 'grid-outline', color: 'web', soft: 'web', enBarra: true },
  { id: 'informe', nombre: 'Informe diario', ayuda: 'Lo de hoy, de 7:00 a 7:00', icon: 'today-outline', color: 'web', soft: 'web', enBarra: false },
  { id: 'google', nombre: 'Google', ayuda: 'Search Console: cómo te encuentran', icon: 'search-outline', color: '--sec-google', soft: '--sec-google-soft', enBarra: true },
  { id: 'visitas', nombre: 'Visitas', ayuda: 'Analytics: quién entra y qué hace', icon: 'analytics-outline', color: '--sec-visitas', soft: '--sec-visitas-soft', enBarra: false },
  { id: 'anuncios', nombre: 'Anuncios', ayuda: 'Google Ads y lo que gastas', icon: 'megaphone-outline', color: '--sec-anuncios', soft: '--sec-anuncios-soft', enBarra: true },
  { id: 'competencia', nombre: 'Competencia', ayuda: 'Quién sale por delante', icon: 'podium-outline', color: '--sec-competencia', soft: '--sec-competencia-soft', enBarra: false },
  { id: 'preguntas', nombre: 'Preguntas', ayuda: 'Lo que la gente pregunta en Google', icon: 'help-circle-outline', color: '--sec-preguntas', soft: '--sec-preguntas-soft', enBarra: false },
  { id: 'propuestas', nombre: 'Propuestas', ayuda: 'Cambios que esperan tu sí', icon: 'git-branch-outline', color: 'web', soft: 'web', enBarra: false },
  { id: 'historial', nombre: 'Historial', ayuda: 'Todo lo que has cambiado y si funcionó', icon: 'time-outline', color: '--sec-historial', soft: '--sec-historial-soft', enBarra: true },
];

export const SITE_IDS: SiteId[] = ['armamuebles', 'mudanzas', 'obralocal'];

export function vista(id: string): Vista {
  return VISTAS.find((v) => v.id === id) ?? VISTAS[0];
}

/** Variable CSS del color de una vista dentro de una web. */
export function colorDe(v: Vista, site: SiteId): string {
  return v.color === 'web' ? `--${site}` : v.color;
}
export function softDe(v: Vista, site: SiteId): string {
  return v.soft === 'web' ? `--${site}-soft` : v.soft;
}

const KEY = 'webby-ultima-web';
export function ultimaWeb(): SiteId {
  try {
    const v = localStorage.getItem(KEY) as SiteId | null;
    return v && SITE_IDS.includes(v) ? v : 'armamuebles';
  } catch {
    return 'armamuebles';
  }
}
export function guardarUltimaWeb(id: SiteId): void {
  try { localStorage.setItem(KEY, id); } catch { /* sin almacenamiento */ }
}
