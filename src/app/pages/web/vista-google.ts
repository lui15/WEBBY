import { Component, computed, inject, input, signal } from '@angular/core';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { WebExtraService } from '../../core/web-extra.service';
import { PERIODO, WebDataService } from '../../core/web-data.service';
import { Flecha } from '../../shared/flecha';
import { MetricCard } from '../../shared/metric-card';
import { SinConectar } from '../../shared/sin-conectar';

const DISPOSITIVO: Record<string, string> = { MOBILE: 'Móvil', DESKTOP: 'Ordenador', TABLET: 'Tableta' };

@Component({
  selector: 'app-vista-google',
  imports: [MetricCard, SinConectar, Flecha],
  template: `
    @let d = web.datos(site());
    @if (!d) {
      <p class="muted">Cargando Search Console…</p>
    } @else if (!d.gscHasta) {
      <app-sin-conectar tipo="sin_datos" color="--sec-google" soft="--sec-google-soft" titulo="Search Console no ha dado datos"
        motivo="Google todavía no tiene datos de búsquedas de esta web o no se han podido leer. Pulsa Actualizar arriba." />
    } @else {
      <p class="small muted note">Últimos {{ periodo }} días hasta el {{ fecha(d.gscHasta) }}, comparados con los {{ periodo }} anteriores. Search Console publica con 2-3 días de retraso.</p>
      <div class="cards">
        <app-metric-card label="Clics" icon="search-outline" color="--sec-google" soft="--sec-google-soft"
          [value]="fmt(d.actual.clics)" [ahora]="d.actual.clics" [antes]="d.anterior.clics"
          [frase]="fmt(d.actual.clics) + ' personas pulsaron tu web en Google.'" />
        <app-metric-card label="Impresiones" icon="eye-outline" color="--sec-google" soft="--sec-google-soft"
          [value]="fmt(d.actual.impresiones)" [ahora]="d.actual.impresiones" [antes]="d.anterior.impresiones"
          [frase]="'Tu web salió ' + fmt(d.actual.impresiones) + ' veces en los resultados.'" />
        <app-metric-card label="% de clic" icon="trending-up-outline" color="--sec-google" soft="--sec-google-soft"
          [estado]="d.actual.ctr === null ? 'sin_datos' : 'ok'" [value]="pct(d.actual.ctr)" [ahora]="d.actual.ctr" [antes]="d.anterior.ctr"
          [frase]="d.actual.ctr === null ? 'Sin impresiones.' : 'De cada 100 que te ven, ' + coma(d.actual.ctr) + ' entran.'" />
        <app-metric-card label="Posición media" icon="podium-outline" color="--sec-google" soft="--sec-google-soft" [menosEsMejor]="true"
          [estado]="d.actual.posicion ? 'ok' : 'sin_datos'" [value]="d.actual.posicion ? coma(d.actual.posicion) : ''"
          [ahora]="d.actual.posicion" [antes]="d.anterior.posicion"
          [frase]="d.actual.posicion ? 'Sales de media en la página ' + pagina(d.actual.posicion) + ' de Google.' : 'Sin búsquedas.'" />
      </div>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Las 10 búsquedas principales</h2></div>
        @if (!top().length) {
          <p class="muted">Aún no hay búsquedas guardadas.</p>
        } @else {
          <div class="tabla">
            <div class="th small muted" aria-hidden="true"><span>Búsqueda</span><span>Te vieron</span><span>Entraron</span><span>Puesto</span></div>
            @for (q of top(); track q.consulta) {
              <div class="tr">
                <strong class="q">{{ q.consulta }}</strong>
                <span><span class="k">Te vieron</span>{{ fmt(q.vieron) }} <app-flecha [ahora]="q.vieron" [antes]="hayPrev() ? q.vieron_prev : null" /></span>
                <span><span class="k">Entraron</span>{{ q.entraron }} <app-flecha [ahora]="q.entraron" [antes]="hayPrev() ? q.entraron_prev : null" /></span>
                <span><span class="k">Puesto</span>{{ q.puesto != null ? coma(q.puesto) : '—' }} <app-flecha [ahora]="q.puesto" [antes]="q.puesto_prev" [menosEsMejor]="true" modo="abs" /></span>
              </div>
            }
          </div>
          <p class="small muted">{{ hayPrev() ? 'Las flechas comparan con los ' + periodo + ' días anteriores. En el puesto, bajar es bueno (más cerca del primero).' : 'Aún no hay un periodo anterior con datos para comparar: tus webs empezaron a medirse el 3 de noviembre.' }}</p>
        }
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Oportunidades: estás cerca de la primera página</h2></div>
        <p class="small muted intro">Búsquedas en las que sales entre el puesto 5 y el 20. Son las que más rápido pueden traerte clics con un pequeño cambio en la página.</p>
        @for (q of oportunidades(); track q.consulta) {
          <div class="op">
            <span class="pos num">{{ q.puesto != null ? coma(q.puesto) : '—' }}</span>
            <span class="txt"><strong>{{ q.consulta }}</strong><span class="small muted">Te vieron {{ fmt(q.vieron) }} veces · {{ q.entraron }} clics</span></span>
          </div>
        } @empty {
          <p class="muted">Ninguna búsqueda entre los puestos 5 y 20 todavía.</p>
        }
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Páginas que se ven mucho y se pulsan poco</h2></div>
        @let det = extra.detalle()[site()];
        @if (!det) {
          <p class="muted">El detalle por página se prepara cada mañana. Si acabas de empezar, pulsa Actualizar arriba.</p>
        } @else {
          @for (p of paginasFlojas(); track p.url) {
            <article class="pg">
              <a [href]="p.url" target="_blank" rel="noopener" class="url">{{ ruta(p.url) }}</a>
              <span class="small muted">{{ fmt(p.impresiones) }} impresiones · {{ p.clics }} clics ({{ coma(p.impresiones ? (p.clics / p.impresiones) * 100 : 0) }} % de clic) · puesto {{ coma(p.posicion) }}</span>
              @if (titulo(p.url); as t) {
                <p class="tit"><span class="small muted">Título propuesto</span><strong>{{ t.titulo_propuesto }}</strong><span class="small">{{ t.motivo }}</span></p>
              } @else {
                <p class="small muted">Título propuesto: se prepara en el análisis semanal (los lunes) o al pulsar «Analizar ahora».</p>
              }
            </article>
          } @empty {
            <p class="muted">Ninguna página tiene todavía muchas impresiones con pocos clics.</p>
          }
          @if (paginasFlojas().length) {
            <button type="button" class="btn" (click)="analizar()" [disabled]="!!extra.analizando()">
              {{ extra.analizando() === site() ? 'Analizando… (1-2 minutos)' : 'Analizar ahora (proponer títulos)' }}
            </button>
            @if (msg()) { <p class="small err" role="status">{{ msg() }}</p> }
          }
        }
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Móvil frente a ordenador</h2></div>
        @let disp = det?.datos?.dispositivos ?? [];
        @if (!disp.length) {
          <p class="muted">Sin datos por dispositivo todavía.</p>
        } @else {
          <div class="dev">
            @for (x of disp; track x.dispositivo) {
              <div class="dv">
                <strong>{{ nombreDisp(x.dispositivo) }}</strong>
                <span class="num big">{{ fmt(x.clics) }}</span>
                <span class="small muted">clics de {{ fmt(x.impresiones) }} impresiones</span>
                <app-flecha [ahora]="x.clics" [antes]="hayPrev() ? x.clicsPrev : null" />
                <span class="small muted">Puesto medio {{ coma(x.posicion) }}</span>
              </div>
            }
          </div>
        }
      </section>
      @if (det) { <p class="small muted">Detalle actualizado {{ ago(det.actualizado) }}.</p> }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .note, .intro { margin: 0 0 8px; line-height: 1.5; }
    .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); }
    @media (min-width: 1024px) { .cards { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
    .th, .tr { display: grid; grid-template-columns: minmax(0, 1fr) 140px 120px 110px; gap: 10px; align-items: center; }
    .th span:not(:first-child), .tr > span { text-align: right; font-variant-numeric: tabular-nums; }
    .tr { padding: 12px 0; border-top: 1px solid var(--border); }
    .tr > span { display: flex; justify-content: flex-end; align-items: center; gap: 6px; }
    .q { overflow-wrap: anywhere; }
    .k { display: none; }
    @media (max-width: 720px) {
      .th { display: none; }
      .tr { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .tr .q { grid-column: 1 / -1; }
      .tr > span { flex-direction: column; align-items: flex-start; text-align: left; font-weight: 700; gap: 2px; }
      .k { display: block; font-size: 11px; font-weight: 500; color: var(--muted); }
    }
    .op { display: flex; gap: 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--border); }
    .pos { flex: none; width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; background: var(--sec-google-soft); color: var(--sec-google); font-size: 17px; }
    .txt { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
    .pg { display: flex; flex-direction: column; gap: 4px; padding: 12px 0; border-top: 1px solid var(--border); }
    .url { color: var(--text); font-weight: 700; overflow-wrap: anywhere; min-height: 24px; }
    .tit { display: flex; flex-direction: column; gap: 2px; margin: 6px 0 0; padding: 10px 12px; border-radius: 14px; background: var(--sec-google-soft); }
    .dev { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .dv { display: flex; flex-direction: column; gap: 2px; padding: 14px; border-radius: 16px; background: var(--bg); }
    .big { font-size: 24px; }
    .err { margin: 8px 0 0; }
    .btn { margin-top: 10px; }
  `,
})
export class VistaGoogle {
  readonly site = input.required<SiteId>();
  protected readonly web = inject(WebDataService);
  protected readonly extra = inject(WebExtraService);
  protected readonly periodo = PERIODO;
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly msg = signal<string | null>(null);

  /** ¿Hay datos del periodo anterior para comparar? */
  protected readonly hayPrev = computed(() => this.web.datos(this.site())?.anterior.impresiones != null);
  protected readonly top = computed(() => (this.extra.tendencias()[this.site()] ?? []).slice(0, 10));
  protected readonly oportunidades = computed(() =>
    (this.extra.tendencias()[this.site()] ?? []).filter((q) => q.puesto != null && q.puesto >= 5 && q.puesto <= 20).slice(0, 15));
  protected readonly paginasFlojas = computed(() =>
    (this.extra.detalle()[this.site()]?.datos.paginas ?? []).filter((p) => p.impresiones >= 30 && p.clics / p.impresiones < 0.02).slice(0, 8));

  protected titulo(url: string) {
    return this.extra.titulos()[this.site()]?.datos.titulos.find((t) => t.url === url) ?? null;
  }
  protected async analizar(): Promise<void> {
    this.msg.set(await this.extra.analizar(this.site()));
  }
  protected ruta(u: string): string { try { return new URL(u).pathname; } catch { return u; } }
  protected nombreDisp(d: string): string { return DISPOSITIVO[d.toUpperCase()] ?? d; }
  protected coma(n: number): string { return n.toFixed(1).replace('.', ','); }
  protected pct(v: number | null): string { return v === null ? '' : this.coma(v) + ' %'; }
  protected pagina(pos: number): number { return Math.ceil(pos / 10); }
  protected fecha(iso: string | null): string {
    return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '—';
  }
}
