import { Component, computed, inject, input, signal } from '@angular/core';
import { timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { WebExtraService } from '../../core/web-extra.service';
import { SinConectar } from '../../shared/sin-conectar';
import { RivalesFirecrawl } from './rivales-firecrawl';
import { VistaPreguntas } from './vista-preguntas';

const CONOCIDOS: Record<SiteId, string[]> = { armamuebles: [], mudanzas: ['Mudanza 24'], obralocal: ['Habitissimo'] };
const TIENE: Record<string, string> = { si: 'Sí', no: 'No', parcial: 'A medias', no_se: '¿?' };

@Component({
  selector: 'app-vista-competencia',
  imports: [SinConectar, VistaPreguntas, RivalesFirecrawl],
  template: `
    @let c = extra.competencia()[site()];
    <section class="card top">
      <div>
        <h2 class="card-title">Quién sale por delante de ti</h2>
        <p class="small muted">Se revisa cada lunes buscando en Google tus búsquedas principales desde Madrid, y a la vez se preparan las respuestas a las preguntas de la gente.
          @if (c) { Última revisión {{ ago(c.actualizado) }}. }
          Rivales que ya conoces: {{ conocidos().length ? conocidos().join(', ') : 'ninguno apuntado' }}.</p>
      </div>
      <button type="button" class="btn" (click)="analizar()" [disabled]="!!extra.analizando()">
        {{ extra.analizando() === site() ? 'Analizando… (1-2 minutos)' : 'Analizar ahora' }}
      </button>
      @if (msg()) { <p class="small err" role="status">{{ msg() }}</p> }
    </section>

    @if (!c) {
      <app-sin-conectar tipo="sin_datos" color="--sec-competencia" soft="--sec-competencia-soft" titulo="Aún no hay análisis de competencia"
        motivo="El primero se hace el lunes a las 7:15 o cuando pulses «Analizar ahora». Usa la IA de Webby con búsquedas en Google (unos céntimos cada vez)." />
    } @else {
      <section class="card">
        <div class="card-head"><h2 class="card-title">Posición en Google: ellos frente a ti</h2></div>
        <div class="th small muted" aria-hidden="true"><span>Rival</span><span>Búsqueda</span><span>Su puesto</span><span>Tu puesto</span></div>
        @for (r of c.datos.rivales; track $index) {
          <div class="tr">
            <span class="q"><a [href]="r.url" target="_blank" rel="noopener"><strong>{{ r.nombre }}</strong></a><span class="small muted">{{ r.notas }}</span></span>
            <span><span class="k">Búsqueda</span>«{{ r.busqueda }}»</span>
            <span><span class="k">Su puesto</span><strong class="num">{{ r.posicion_rival ?? '—' }}</strong></span>
            <span><span class="k">Tu puesto</span><strong class="num">{{ miPuesto(r.busqueda) }}</strong></span>
          </div>
        } @empty { <p class="muted">No se encontraron rivales claros en tus búsquedas.</p> }
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Qué tienen ellos y qué tienes tú</h2></div>
        <div class="cmp" role="table" aria-label="Comparativa con la competencia">
          <div class="crow head" role="row">
            <span role="columnheader">Aspecto</span><span role="columnheader">Tú</span>
            @for (n of nombres(); track n) { <span role="columnheader">{{ n }}</span> }
          </div>
          @for (f of c.datos.comparativa; track f.aspecto) {
            <div class="crow" role="row">
              <span role="cell">{{ f.aspecto }}</span>
              <span role="cell" [class]="'t ' + f.yo">{{ tiene(f.yo) }}</span>
              @for (n of nombres(); track n) {
                @let v = valor(f.rivales, n);
                <span role="cell" [class]="'t ' + v">{{ tiene(v) }}</span>
              }
            </div>
          }
        </div>
        <p class="small muted">«¿?» significa que no se pudo comprobar en su web.</p>
      </section>
    }
    <app-rivales-firecrawl [site]="site()" />
    <app-vista-preguntas [site]="site()" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .top > div { flex: 1 1 280px; }
    .top p { margin: 4px 0 0; line-height: 1.5; }
    .err { flex-basis: 100%; margin: 0; }
    .th, .tr { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 90px 90px; gap: 10px; align-items: center; }
    .th span:nth-child(n+3), .tr > span:nth-child(n+3) { text-align: right; }
    .tr { padding: 12px 0; border-top: 1px solid var(--border); }
    .q { display: flex; flex-direction: column; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .q a { color: var(--text); }
    .k { display: none; }
    @media (max-width: 720px) {
      .th { display: none; }
      .tr { grid-template-columns: 1fr 1fr; }
      .tr .q, .tr > span:nth-child(2) { grid-column: 1 / -1; }
      .tr > span:nth-child(n+3) { text-align: left; display: flex; flex-direction: column; }
      .k { display: block; font-size: 11px; color: var(--muted); }
    }
    .cmp { overflow-x: auto; }
    .crow { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(90px, 1fr); grid-template-columns: minmax(170px, 1.6fr); gap: 8px; align-items: center; min-height: 44px; border-top: 1px solid var(--border); min-width: max-content; }
    .crow.head { font-size: 12px; color: var(--muted); font-weight: 600; border-top: 0; }
    .t { justify-self: start; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: var(--track); }
    .t.si { background: var(--soft-green); color: var(--up); }
    .t.no { background: color-mix(in srgb, var(--down) 14%, var(--card)); color: var(--down); }
    .t.parcial { background: var(--sec-competencia-soft); color: var(--sec-competencia); }
  `,
})
export class VistaCompetencia {
  readonly site = input.required<SiteId>();
  protected readonly extra = inject(WebExtraService);
  protected readonly ago = timeAgo;
  protected readonly msg = signal<string | null>(null);
  protected readonly conocidos = computed(() => CONOCIDOS[this.site()]);
  protected readonly nombres = computed(() => {
    const c = this.extra.competencia()[this.site()]?.datos.comparativa ?? [];
    return [...new Set(c.flatMap((f) => f.rivales.map((r) => r.nombre)))].slice(0, 4);
  });

  protected miPuesto(busqueda: string): string {
    const t = (this.extra.tendencias()[this.site()] ?? []).find((q) => q.consulta.toLowerCase() === busqueda.toLowerCase());
    return t?.puesto != null ? String(t.puesto).replace('.', ',') : '—';
  }
  protected valor(l: { nombre: string; tiene: string }[], n: string): string { return l.find((x) => x.nombre === n)?.tiene ?? 'no_se'; }
  protected tiene(v: string): string { return TIENE[v] ?? v; }
  protected async analizar(): Promise<void> { this.msg.set(await this.extra.analizar(this.site())); }
}
