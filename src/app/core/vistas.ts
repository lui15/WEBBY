import { SiteId } from './models';

/** Las vistas de cada web (sin repetir nada de la pantalla de las 3 webs ni del informe). */
export type VistaId = 'resumen' | 'google' | 'visitas' | 'anuncios' | 'competencia' | 'historial';

export interface Vista {
  id: VistaId;
  nombre: string;
  icon: string;
  /** Color de la sección. 'web' = el color de marca de la web. */
  color: string;
  soft: string;
}

export const VISTAS: Vista[] = [
  { id: 'resumen', nombre: 'Resumen', icon: 'grid-outline', color: 'web', soft: 'web' },
  { id: 'google', nombre: 'Google', icon: 'search-outline', color: '--sec-google', soft: '--sec-google-soft' },
  { id: 'visitas', nombre: 'Visitas', icon: 'analytics-outline', color: '--sec-visitas', soft: '--sec-visitas-soft' },
  { id: 'anuncios', nombre: 'Anuncios', icon: 'megaphone-outline', color: '--sec-anuncios', soft: '--sec-anuncios-soft' },
  { id: 'competencia', nombre: 'Competencia', icon: 'podium-outline', color: '--sec-competencia', soft: '--sec-competencia-soft' },
  { id: 'historial', nombre: 'Historial', icon: 'time-outline', color: '--sec-historial', soft: '--sec-historial-soft' },
];

export const SITE_IDS: SiteId[] = ['armamuebles', 'mudanzas', 'obralocal'];

export function vista(id: string): Vista {
  return VISTAS.find((v) => v.id === id) ?? VISTAS[0];
}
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
