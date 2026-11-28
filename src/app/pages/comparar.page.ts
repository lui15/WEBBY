import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { CuentaService } from '../core/cuenta.service';
import { fmt } from '../core/format';
import { SiteId } from '../core/models';
import { recomendaciones } from '../core/recomendaciones';
import { SITIOS } from '../core/sitios';
import { WebDatos, WebDataService } from '../core/web-data.service';
import { WebExtraService } from '../core/web-extra.service';
import { Chart3Webs, Serie } from '../shared/chart-3webs';
import { Flecha } from '../shared/flecha';
import { PageHeader } from '../shared/page-header';
import { RecomendacionCard } from '../shared/recomendacion';

interface Fila {
  etiqueta: string;
  ayuda: string;
  valor: (d: WebDatos, s: SiteId) => string;
  ahora?: (d: WebDatos, s: SiteId) => number | null;
  antes?: (d: WebDatos, s: SiteId) => number | null;
  menosEsMejor?: boolean;
  total?: (ds: WebDatos[]) => string;
  totalAhora?: (ds: WebDatos[]) => number | null;
  totalAntes?: (ds: WebDatos[]) => number | null;
}

const sum = (ds: WebDatos[], f: (d: WebDatos) => number | null) => ds.reduce((n, d) => n + (f(d) ?? 0), 0);
const hayPrev = (ds: WebDatos[]) => ds.some((d) => d.anterior.impresiones != null);
const pct1 = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1).replace('.', ',') + ' %' : '—');

/** Presupuestos de este mes hasta hoy frente a los mismos días del mes pasado. */
function mes(d: WebDatos): { ahora: number; antes: number } {
  const hoy = new Date(), dia = hoy.getDate();
  const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;
  const actual = ym(hoy.getFullYear(), hoy.getMonth());
  const prev = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const anterior = ym(prev.getFullYear(), prev.getMonth());
  const suma = (p: string) => d.dias.filter((x) => x.fecha.startsWith(p) && Number(x.fecha.slice(8)) <= dia).reduce((n, x) => n + (x.presupuestos ?? 0), 0);
  return { ahora: suma(actual), antes: suma(anterior) };
}

@Component({
  selector: 'app-comparar',
  host: { class: 'ion-page' },
  imports: [IonContent, IonIcon, RouterLink, PageHeader, Flecha, Chart3Webs, RecomendacionCard],
  template: `
    <ion-content>
      <app-page-header kicker="Últimos 28 días, frente a los 28 anteriores" title="Las 3 webs" [logo]="true" />
      <div class="page">
        @if (!listo()) {
          <p class="muted">Cargando tus tres webs…</p>
        } @else {
          <!-- Marcador: las tres webs lado a lado -->
          <section class="marcador" aria-label="Comparación de las tres webs">
            <div class="cab vacia" aria-hidden="true"></div>
            <div class="cab total"><span class="nom">Las 3 juntas</span><span class="dom">Total</span></div>
            @for (s of sitios; track s.id) {
              <a class="cab web" [routerLink]="['/web', s.id, 'resumen']" [style.--w]="'var(--' + s.id + ')'" [style.--wt]="'var(--' + s.id + '-text)'">
                <span class="nom">{{ s.nombre }}</span><span class="dom">{{ s.dominio }} <ion-icon name="chevron-forward-outline" aria-hidden="true" /></span>
              </a>
            }

            @for (f of filas; track f.etiqueta) {
              <div class="et"><strong>{{ f.etiqueta }}</strong><span>{{ f.ayuda }}</span></div>
              <div class="c total">
                <span class="mw small">Las 3 juntas</span>
                <span class="v num">{{ f.total ? f.total(todos()) : '—' }}</span>
                @if (f.totalAhora && f.totalAntes && hayPrev(todos())) {
                  <app-flecha [ahora]="f.totalAhora(todos())" [antes]="f.totalAntes(todos())" [menosEsMejor]="!!f.menosEsMejor" />
                }
              </div>
              @for (s of sitios; track s.id) {
                @let d = datos(s.id);
                <div class="c" [attr.data-web]="s.nombre">
                  <span class="mw small">{{ s.nombre }}</span>
                  <span class="v num">{{ d ? f.valor(d, s.id) : '—' }}</span>
                  @if (d && f.ahora && f.antes) {
                    <app-flecha [ahora]="f.ahora(d, s.id)" [antes]="f.antes(d, s.id)" [menosEsMejor]="!!f.menosEsMejor" />
                  }
                </div>
              }
            }
          </section>
          <p class="small muted nota">Google llega con 2-3 días de retraso. Presupuestos = formularios enviados + pulsaciones en llamar + en WhatsApp. Pulsa el nombre de una web para ver su detalle.</p>

          <section class="bloque">
            <div class="bh">
              <h2>Cómo han crecido, semana a semana</h2>
              <div class="seg" role="radiogroup" aria-label="Métrica de la gráfica">
                <button type="button" role="radio" [attr.aria-checked]="metrica() === 'presupuestos'" (click)="metrica.set('presupuestos')">Presupuestos</button>
                <button type="button" role="radio" [attr.aria-checked]="metrica() === 'clics'" (click)="metrica.set('clics')">Clics de Google</button>
              </div>
            </div>
            <app-chart-3webs [series]="series()" [metrica]="metrica()" />
            <p class="small muted">Las semanas sin punto aún no tenían datos: tus webs empezaron a medirse el 3 de noviembre.</p>
          </section>

          <section class="bloque">
            <div class="bh">
              <h2>Qué hacer ahora</h2>
              <span class="small muted">Copia el prompt, pégalo en Claude y él hace el cambio en tu web y lo sube a GitHub.</span>
            </div>
            @for (r of recs(); track r.id) {
              <app-recomendacion [r]="r" [conWeb]="true" />
            } @empty {
              <p class="muted">Ahora mismo no hay nada urgente. Las recomendaciones se actualizan cada mañana.</p>
            }
          </section>

          <section class="bloque inf">
            <div>
              <h2>Informe</h2>
              <p class="muted">Te llega cada día a las 7:00 en PDF a tu correo. Puedes pedirlo cuando quieras.</p>
            </div>
            <a class="btn btn-solid" routerLink="/informe">Ver o pedir el informe</a>
          </section>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .marcador {
      display: grid; grid-template-columns: minmax(170px, 1.1fr) repeat(4, minmax(0, 1fr));
      background: var(--card); border-radius: 24px; overflow: hidden; border: 1px solid var(--border);
    }
    .cab { display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; padding: 18px 16px 14px; min-height: 84px; text-decoration: none; color: var(--text); }
    .cab.web { border-top: 8px solid var(--w); background: color-mix(in srgb, var(--w) 7%, var(--card)); }
    .cab.web:hover { background: color-mix(in srgb, var(--w) 13%, var(--card)); }
    .cab.total { border-top: 8px solid var(--text); background: var(--track); }
    .cab.vacia { border-top: 8px solid transparent; }
    .nom { font-family: var(--font-title); font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
    .dom { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; color: var(--muted); }
    .cab.web .dom { color: var(--wt); }
    .et, .c { padding: 14px 16px; border-top: 1px solid var(--border); }
    .et { display: flex; flex-direction: column; gap: 2px; }
    .et strong { font-size: 14px; }
    .et span { font-size: 12px; color: var(--muted); line-height: 1.4; }
    .c { display: flex; flex-direction: column; justify-content: center; gap: 4px; }
    .c.total { background: var(--track); }
    .v { font-size: 22px; line-height: 1.1; }
    .mw { display: none; }
    .nota { margin: 8px 0 0; }

    @media (max-width: 900px) {
      .cab.web, .cab.total { border-top-width: 4px; }
      .marcador { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .cab.vacia { display: none; }
      .cab { min-height: 64px; padding: 12px 14px; border-top-width: 6px; }
      .nom { font-size: 15px; }
      .et { grid-column: 1 / -1; padding: 14px 14px 6px; background: var(--bg); }
      .c { border-top: 0; padding: 8px 14px 14px; }
      .mw { display: block; color: var(--muted); }
      .v { font-size: 19px; }
    }

    .bloque { padding: 22px 0 6px; }
    .bh { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 16px; margin-bottom: 14px; }
    h2 { margin: 0; font-family: var(--font-title); font-size: 21px; letter-spacing: -0.01em; }
    .seg { display: inline-flex; padding: 3px; border-radius: 999px; background: var(--track); }
    .seg button { min-height: 40px; padding: 0 14px; border: 0; border-radius: 999px; background: none; color: var(--muted); font-weight: 600; cursor: pointer; }
    .seg button[aria-checked='true'] { background: var(--card); color: var(--text); box-shadow: 0 1px 3px rgb(0 0 0 / .12); }
    .inf { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border-top: 1px solid var(--border); margin-top: 10px; }
    .inf p { margin: 4px 0 0; }
    .inf .btn { text-decoration: none; }
  `,
})
export class CompararPage {
  private readonly web = inject(WebDataService);
  private readonly extra = inject(WebExtraService);
  private readonly cuenta = inject(CuentaService);
  protected readonly sitios = SITIOS;
  protected readonly metrica = signal<'clics' | 'presupuestos'>('presupuestos');
  protected readonly fmt = fmt;
  protected readonly hayPrev = hayPrev;

  protected datos(s: SiteId): WebDatos | null { return this.web.datos(s); }
  protected readonly todos = computed(() => SITIOS.map((s) => this.web.datos(s.id)).filter((d): d is WebDatos => !!d));
  protected readonly listo = computed(() => this.todos().length === SITIOS.length);

  protected readonly filas: Fila[] = [
    { etiqueta: 'Te vieron en Google', ayuda: 'Veces que tu web salió en los resultados',
      valor: (d) => fmt(d.actual.impresiones), ahora: (d) => d.actual.impresiones, antes: (d) => d.anterior.impresiones,
      total: (ds) => fmt(sum(ds, (d) => d.actual.impresiones)), totalAhora: (ds) => sum(ds, (d) => d.actual.impresiones), totalAntes: (ds) => sum(ds, (d) => d.anterior.impresiones) },
    { etiqueta: 'Entraron en la web', ayuda: 'Visitas, vengan de donde vengan',
      valor: (d) => fmt(d.actual.sesiones), ahora: (d) => d.actual.sesiones, antes: (d) => d.anterior.sesiones,
      total: (ds) => fmt(sum(ds, (d) => d.actual.sesiones)), totalAhora: (ds) => sum(ds, (d) => d.actual.sesiones), totalAntes: (ds) => sum(ds, (d) => d.anterior.sesiones) },
    { etiqueta: 'Pidieron presupuesto', ayuda: 'Formulario, llamada o WhatsApp',
      valor: (d) => fmt(d.actual.presupuestos), ahora: (d) => d.actual.presupuestos, antes: (d) => d.anterior.presupuestos,
      total: (ds) => fmt(sum(ds, (d) => d.actual.presupuestos)), totalAhora: (ds) => sum(ds, (d) => d.actual.presupuestos), totalAntes: (ds) => sum(ds, (d) => d.anterior.presupuestos) },
    { etiqueta: 'De cada 100 visitas, piden', ayuda: 'Cuántas visitas acaban en presupuesto',
      valor: (d) => pct1(d.actual.presupuestos, d.actual.sesiones),
      total: (ds) => pct1(sum(ds, (d) => d.actual.presupuestos), sum(ds, (d) => d.actual.sesiones)) },
    { etiqueta: 'Clics desde Google', ayuda: 'Personas que pulsaron tu web en Google',
      valor: (d) => fmt(d.actual.clics), ahora: (d) => d.actual.clics, antes: (d) => d.anterior.clics,
      total: (ds) => fmt(sum(ds, (d) => d.actual.clics)), totalAhora: (ds) => sum(ds, (d) => d.actual.clics), totalAntes: (ds) => sum(ds, (d) => d.anterior.clics) },
    { etiqueta: 'Posición media en Google', ayuda: 'Cuanto más bajo, mejor (1 = el primero)', menosEsMejor: true,
      valor: (d) => (d.actual.posicion ? d.actual.posicion.toFixed(1).replace('.', ',') : '—'), ahora: (d) => d.actual.posicion, antes: (d) => d.anterior.posicion },
    { etiqueta: 'Presupuestos este mes', ayuda: 'Hasta hoy, frente a los mismos días del mes pasado',
      valor: (d) => String(mes(d).ahora), ahora: (d) => mes(d).ahora, antes: (d) => (d.dias.some((x) => x.fecha < new Date().toISOString().slice(0, 8) + '01') ? mes(d).antes : null),
      total: (ds) => String(ds.reduce((n, d) => n + mes(d).ahora, 0)) },
    { etiqueta: 'Central de Solicitudes', ayuda: 'Solicitudes que te llegaron a la app de trabajos',
      valor: (_d, s) => (this.extra.central()?.conectado ? String(this.extra.central()!.porWeb[s]?.ult28 ?? 0) : 'Sin conectar'),
      total: () => (this.extra.central()?.conectado ? String(Object.values(this.extra.central()!.porWeb).reduce((n, w) => n + w.ult28, 0)) : 'Sin conectar') },
    { etiqueta: 'Anuncios', ayuda: 'Tope diario que has fijado (Google Ads aún sin conectar)',
      valor: (_d, s) => (this.extra.ads()[s]?.tope_diario != null ? `${this.extra.ads()[s]!.tope_diario} €/día` : 'Sin tope'),
      total: () => 'Sin conectar' },
  ];

  protected readonly series = computed<Serie[]>(() =>
    SITIOS.map((s) => ({ id: s.id, nombre: s.nombre, semanas: this.web.datos(s.id)?.semanas ?? [] })));

  protected readonly recs = computed(() => {
    const out = SITIOS.flatMap((s) =>
      recomendaciones(s.id, this.web.datos(s.id), this.extra.detalle()[s.id]?.datos ?? null, this.extra.tendencias()[s.id] ?? [],
        this.extra.titulos()[s.id]?.datos ?? null, this.extra.preguntas()[s.id]?.datos ?? null, this.extra.informe() ?? null,
        { rivales: this.extra.comparar()[s.id]?.datos.mejoras, posthog: this.extra.posthog()?.datos.porWeb[s.id]?.mejoras }).slice(0, 2));
    return out.sort((a, b) => b.prioridad - a.prioridad);
  });

  constructor() {
    effect(() => {
      const recargar = this.cuenta.version() > 0;
      for (const s of SITIOS) {
        void this.web.cargar(s.id, recargar);
        void this.extra.cargarWeb(s.id, recargar);
      }
      void this.extra.cargarComun(recargar);
    });
  }
}
