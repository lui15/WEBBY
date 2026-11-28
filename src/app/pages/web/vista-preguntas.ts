import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { SupabaseService } from '../../core/supabase.service';
import { WebExtraService } from '../../core/web-extra.service';
import { SinConectar } from '../../shared/sin-conectar';

interface Pregunta { consulta: string; vieron: number; entraron: number }
const INICIOS = ['como', 'cómo', 'cuanto', 'cuánto', 'cuanta', 'cuánta', 'que', 'qué', 'donde', 'dónde', 'cual', 'cuál', 'por que', 'por qué', 'precio', 'cuesta', 'se puede'];
const EN_WEB: Record<string, string> = { si: 'Ya está en tu web', no: 'No está en tu web', parcial: 'Está a medias', no_se: 'Sin comprobar' };

@Component({
  selector: 'app-vista-preguntas',
  imports: [SinConectar],
  template: `
    @let p = extra.preguntas()[site()];
    <section class="card top">
      <div>
        <h2 class="card-title">Respuestas listas para tu web</h2>
        <p class="small muted">Preguntas reales que la gente hace en Google sobre tu servicio, con una respuesta natural y precios orientativos de Madrid.
          @if (p) { Preparadas {{ ago(p.actualizado) }}. }</p>
      </div>
      <button type="button" class="btn" (click)="analizar()" [disabled]="!!extra.analizando()">
        {{ extra.analizando() === site() ? 'Preparando… (1-2 minutos)' : 'Preparar ahora' }}
      </button>
      @if (msg()) { <p class="small err" role="status">{{ msg() }}</p> }
    </section>

    @if (!p) {
      <app-sin-conectar tipo="sin_datos" color="--sec-preguntas" soft="--sec-preguntas-soft" titulo="Aún no hay respuestas preparadas"
        motivo="Se preparan cada lunes o al pulsar «Preparar ahora»." />
    } @else {
      @for (q of p.datos.preguntas; track $index) {
        <article class="card qa">
          <div class="meta">
            <span class="pill" [class]="'pill e-' + q.en_mi_web">{{ enWeb(q.en_mi_web) }}</span>
            <span class="small muted">{{ q.fuente === 'search_console' ? 'Te encuentran por ella' + (q.impresiones != null ? ' · ' + q.impresiones + ' impresiones' : '') : 'Se pregunta en Google' }}</span>
          </div>
          <h3>{{ q.pregunta }}</h3>
          <p class="resp">{{ q.respuesta }}</p>
          <button type="button" class="btn-link small" (click)="copiar(q.pregunta + '\n\n' + q.respuesta)">Copiar respuesta</button>
        </article>
      }
      <section class="card">
        <div class="card-head"><h2 class="card-title">Código FAQPage para Google</h2>
          <button type="button" class="btn-link small" (click)="copiar(faq())">Copiar código</button></div>
        <p class="small muted">Pégalo en la página donde publiques estas preguntas (o pide a Desarrollo que lo haga con una propuesta). Ayuda a que Google muestre tus respuestas.</p>
        <pre class="code">{{ faq() }}</pre>
      </section>
    }

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">Preguntas por las que ya te encuentran</h2>
        <span class="small muted">3 meses · Search Console</span>
      </div>
      @if (cargando()) {
        <p class="muted">Buscando…</p>
      } @else {
        @for (q of reales(); track q.consulta) {
          <div class="row"><strong>{{ q.consulta }}</strong><span class="small muted">Te vieron {{ fmt(q.vieron) }} veces · entraron {{ q.entraron }}</span></div>
        } @empty { <p class="muted">Todavía nadie ha llegado buscando una pregunta. Es normal en webs nuevas.</p> }
      }
    </section>

    <app-sin-conectar color="--sec-preguntas" soft="--sec-preguntas-soft" titulo="Cuánto se busca cada pregunta"
      motivo="El volumen de búsqueda solo lo da gratis el Planificador de palabras clave de Google Ads: se añadirá cuando conectes Google Ads." />
    @if (copiado()) { <p class="small" role="status">{{ copiado() }}</p> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border-top: 4px solid var(--sec-preguntas); }
    .top > div { flex: 1 1 280px; }
    .top p { margin: 4px 0 0; line-height: 1.5; }
    .err { flex-basis: 100%; margin: 0; }
    .qa { display: flex; flex-direction: column; gap: 6px; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .e-si { background: var(--soft-green); color: var(--up); }
    .e-no { background: var(--sec-preguntas-soft); color: var(--sec-preguntas); }
    h3 { margin: 2px 0 0; font-size: 17px; line-height: 1.35; }
    .resp { margin: 0; line-height: 1.6; max-width: 72ch; }
    .code { margin: 0; padding: 12px; border-radius: 14px; background: var(--bg); font-family: var(--font-mono); font-size: 12px; overflow: auto; max-height: 280px; white-space: pre; }
    .row { display: flex; flex-direction: column; gap: 2px; padding: 12px 0; border-top: 1px solid var(--border); }
  `,
})
export class VistaPreguntas {
  readonly site = input.required<SiteId>();
  private readonly sb = inject(SupabaseService);
  protected readonly extra = inject(WebExtraService);
  protected readonly reales = signal<Pregunta[]>([]);
  protected readonly cargando = signal(true);
  protected readonly msg = signal<string | null>(null);
  protected readonly copiado = signal<string | null>(null);
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly faq = computed(() => {
    const f = this.extra.preguntas()[this.site()]?.datos.faq_jsonld;
    return f ? `<script type="application/ld+json">\n${JSON.stringify(f, null, 2)}\n</script>` : '';
  });

  constructor() {
    effect(() => void this.cargar(this.site()));
  }

  private async cargar(site: SiteId): Promise<void> {
    this.cargando.set(true);
    const desde = new Date(Date.now() - 92 * 86_400_000).toISOString().slice(0, 10);
    const filtro = [...INICIOS.map((w) => `consulta.ilike.${w} %`), 'consulta.ilike.%?%'].join(',');
    const { data } = await this.sb.client.from('search_queries')
      .select('consulta, impresiones, clics').eq('site_id', site).gte('fecha', desde).or(filtro).limit(5000);
    const map = new Map<string, Pregunta>();
    for (const r of data ?? []) {
      const p = map.get(r.consulta) ?? { consulta: r.consulta, vieron: 0, entraron: 0 };
      p.vieron += r.impresiones; p.entraron += r.clics;
      map.set(r.consulta, p);
    }
    if (this.site() !== site) return;
    this.reales.set([...map.values()].sort((a, b) => b.vieron - a.vieron).slice(0, 30));
    this.cargando.set(false);
  }

  protected enWeb(v: string): string { return EN_WEB[v] ?? v; }
  protected async analizar(): Promise<void> { this.msg.set(await this.extra.analizar(this.site())); }
  protected async copiar(t: string): Promise<void> {
    try { await navigator.clipboard.writeText(t); this.copiado.set('Copiado.'); } catch { this.copiado.set('No se pudo copiar.'); }
  }
}
