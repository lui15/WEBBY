import { SiteId } from './models';

export interface Sitio {
  id: SiteId;
  nombre: string;
  dominio: string;
  servicio: string;
  /** Repositorio de GitHub y carpeta local del proyecto. */
  repo: string;
  carpeta: string;
}

const BASE = 'C:\\Users\\Luis\\Desktop\\APP DE TRABAJO\\WEBS DE TRABAJO';

/** Las tres webs, en el orden en que se enseñan. Cada una con sus colores (--armamuebles, etc.). */
export const SITIOS: Sitio[] = [
  { id: 'armamuebles', nombre: 'ArmaMuebles', dominio: 'armamuebles.es', servicio: 'montaje de muebles', repo: 'lui15/ARMAMUEBLES', carpeta: `${BASE}\\ARMAMUEBLES` },
  { id: 'mudanzas', nombre: 'Mudanzas360', dominio: 'mudanzas360.es', servicio: 'mudanzas y portes', repo: 'lui15/MUDANZAS360', carpeta: `${BASE}\\MUDANZAS360` },
  { id: 'obralocal', nombre: 'ObraLocal Madrid', dominio: 'obralocalmadrid.es', servicio: 'reformas', repo: 'lui15/OBRA-LOCAL-MADRID', carpeta: `${BASE}\\OBRA-LOCAL-MADRID` },
];

export const sitio = (id: SiteId): Sitio => SITIOS.find((s) => s.id === id)!;
