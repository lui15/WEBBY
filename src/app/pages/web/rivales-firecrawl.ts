import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { Recomendacion } from '../../core/recomendaciones';
import { WebExtraService } from '../../core/web-extra.service';
import { RecomendacionCard } from '../../shared/recomendacion';
import { SinConectar } from '../../shared/sin-conectar';

const dominio = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

/** Tu portada frente a las de tus rivales, leídas con Firecrawl (sin IA). */
@Component({
  selector: 'app-rivales-firecrawl',
  imports: [RecomendacionCard, SinConectar],
  template: `
    @let c = extra.comparar()[site()];
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">Tu web frente a las suyas</h2>
        @if (c) { <span class="small muted">Comparado {{ ago(c.actualizado) }}</span> }
      </div>
      <p class="small muted intro">Webby lee tu portada y la de hasta 4 rivales y mira qué tiene cada una: precios, opiniones, WhatsApp, zonas… Cada web leída gasta 1 crédito gratis de Firecrawl.</p>
      <label class="small" for="riv">Webs de tus rivales, una por línea</label>
      <textarea id="riv" rows="3" [value]="texto()" (input)="texto.set($any($event.target).value)" placeholder="rival1.es&#10;rival2.com"></textarea>
      <div class="acc">
        <button type="button" class="btn" (click)="comparar()" [disabled]="!!extra.comparando()">
          {{ extra.comparando() === site() ? 'Leyendo las webs… (30-60 s)' : 'Comparar ahora' }}
        </button>
        @if (msg()) { <p class="small err" role="status">{{ msg() }}</p> }
      </div>
    </section>

    @if (!c) {
      <app-sin-conectar tipo="sin_datos" color="--sec-competencia" soft="--sec-competencia-soft" titulo="Aún no has comparado tu web"
        motivo="Escribe las webs de tus rivales y pulsa «Comparar ahora». Necesita la clave gratis de Firecrawl en Supabase (secreto FIRECRAWL_API_KEY)." />
    } @else {
      <section class="card">
        <div class="tabla" role="table" aria-label="Tu portada frente a las de tus rivales">
          <div class="fila head" role="row">
            <span role="columnheader">Qué tiene</span><span role="columnheader">Tú</span>
            @for (r of c.datos.rivales; track r.url) { <span role="columnheader" [title]="r.url">{{ dom(r.url) }}</span> }
          </div>
          @for (f of c.datos.tabla; track f.aspecto) {
            <div class="fila" role="row">
              <span role="cell">{{ f.aspecto }}</span>
              <span role="cell" [class]="'v ' + clase(f.yo, f.rivales, f.tipo)">{{ valor(f.yo, f.tipo) }}</span>
              @for (v of f.rivales; track $index) { <span role="cell" class="v">{{ v === null ? 'No se pudo leer' : valor(v, f.tipo) }}</span> }
            </div>
          }
        </div>
        @for (r of c.datos.rivales; track r.url) {
          @if (!r.ok) { <p class="small muted">{{ dom(r.url) }}: {{ r.error }}</p> }
        }
      </section>

      <div class="bh"><h2>Qué copiarles</h2><span class="small muted">Copia el prompt y pégalo en Claude.</span></div>
      @for (r of recs(); track r.id) { <app-recomendacion [r]="r" /> }
      @empty { <p class="muted">Tu portada tiene todo lo que tienen ellos. Bien.</p> }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .intro { margin: 0 0 12px; line-height: 1.5; max-width: 70ch; }
    textarea { width: 100%; box-sizing: border-box; margin-top: 6px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border);
      background: var(--bg); color: var(--text); font: inherit; font-size: 15px; resize: vertical; }
    .acc { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 12px; }
    .err { margin: 0; }
    .tabla { overflow-x: auto; }
    .fila { display: grid; grid-auto-flow: column; grid-template-columns: minmax(170px, 1.5fr); grid-auto-columns: minmax(110px, 1fr);
      gap: 8px; align-items: center; min-height: 44px; border-top: 1px solid var(--border); min-width: max-content; }
    .fila.head { border-top: 0; font-size: 12px; color: var(--muted); font-weight: 600; }
    .fila.head span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .v { font-variant-numeric: tabular-nums; }
    .v.gana { color: var(--up); font-weight: 700; }
    .v.pierde { color: var(--down); font-weight: 700; }
    .bh { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-top: 8px; }
    .bh h2 { margin: 0; font-family: var(--font-title); font-size: 21px; }
  `,
})
export class RivalesFirecrawl {
  readonly site = input.required<SiteId>();
  protected readonly extra = inject(WebExtraService);
  protected readonly ago = timeAgo;
  protected readonly dom = dominio;
  protected readonly msg = signal<string | null>(null);
  protected readonly texto = signal('');

  protected readonly recs = computed<Recomendacion[]>(() =>
    (this.extra.comparar()[this.site()]?.datos.mejoras ?? []).map((m, i) => ({ ...m, id: `riv-${i}`, site: this.site(), origen: 'rivales' as const })));

  constructor() {
    effect(() => {
      const s = this.site();
      const guardadas = this.extra.rivales()[s] ?? [];
      const ia = (this.extra.competencia()[s]?.datos.rivales ?? []).map((r) => r.url);
      this.texto.set((guardadas.length ? guardadas : ia).map(dominio).join('\n'));
    });
  }

  protected valor(v: number | boolean, tipo: 'si' | 'num'): string {
    return tipo === 'si' ? (v ? 'Sí' : 'No') : String(v);
  }
  protected clase(yo: number | boolean, riv: (number | boolean | null)[], tipo: 'si' | 'num'): string {
    const ok = riv.filter((x): x is number | boolean => x !== null);
    if (!ok.length) return '';
    if (tipo === 'si') {
      const tienen = ok.filter(Boolean).length;
      return yo ? (tienen < ok.length ? 'gana' : '') : tienen ? 'pierde' : '';
    }
    const max = Math.max(...ok.map(Number));
    return Number(yo) >= max && max > 0 ? 'gana' : Number(yo) < max / 2 ? 'pierde' : '';
  }
  protected async comparar(): Promise<void> {
    const urls = this.texto().split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
    this.msg.set(urls.length ? await this.extra.compararAhora(this.site(), urls) : 'Escribe al menos la web de un rival.');
  }
}
