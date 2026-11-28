import { Component, computed, inject, input, signal } from '@angular/core';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { Recomendacion } from '../../core/recomendaciones';
import { WebExtraService } from '../../core/web-extra.service';
import { RecomendacionCard } from '../../shared/recomendacion';
import { SinConectar } from '../../shared/sin-conectar';

/** Qué falla en la web según PostHog: embudo del formulario, clics de rabia, errores y grabaciones. */
@Component({
  selector: 'app-posthog-panel',
  imports: [RecomendacionCard, SinConectar],
  template: `
    @let snap = extra.posthog();
    @let w = snap?.datos?.porWeb?.[site()];
    <div class="bh">
      <h2>Qué falla en tu web</h2>
      <span class="small muted">PostHog · últimos 7 días @if (snap) { · leído {{ ago(snap.actualizado) }} }</span>
    </div>

    @if (!snap) {
      <app-sin-conectar color="--sec-visitas" soft="--sec-visitas-soft" titulo="PostHog sin conectar"
        motivo="PostHog graba cómo usa la gente tu web (solo a quien acepta cookies) y detecta botones que no responden, errores y dónde abandonan el formulario. El plan gratis llega de sobra."
        [pasos]="pasos" />
    } @else if (!w || !w.embudo.vistas) {
      <p class="muted">PostHog está conectado pero esta web aún no ha mandado visitas. Llegan cuando alguien entra y acepta las cookies.</p>
    } @else {
      <section class="embudo" aria-label="Embudo del formulario">
        @for (p of pasosEmbudo(); track p.l) {
          <div class="paso">
            <span class="num n">{{ fmt(p.n) }}</span>
            <span class="small muted">{{ p.l }}</span>
            <span class="barra" [style.width.%]="p.pct"></span>
          </div>
        }
      </section>
      <ul class="alertas">
        <li><strong class="num">{{ w.embudo.rabia }}</strong><span class="small muted">clics de rabia (pulsar varias veces seguidas)</span></li>
        <li><strong class="num">{{ w.embudo.muertos }}</strong><span class="small muted">clics que no hacen nada</span></li>
        <li><strong class="num">{{ w.embudo.errores }}</strong><span class="small muted">errores en la página</span></li>
      </ul>

      @if (recs().length) {
        <div class="sub">Qué arreglar</div>
        @for (r of recs(); track r.id) { <app-recomendacion [r]="r" /> }
      }

      @if (w.grabaciones.length) {
        <section class="card">
          <div class="card-head"><h3 class="card-title">Grabaciones para ver qué pasó</h3></div>
          @for (g of w.grabaciones; track g.url) {
            <a class="fila" [href]="g.url" target="_blank" rel="noopener"><span>{{ g.motivo }}</span><span class="small muted">{{ ago(g.fecha) }}</span></a>
          }
          <p class="small muted">Se abren en PostHog. Todo lo que la gente escribe en los formularios sale tapado.</p>
        </section>
      }

      @if (w.paginas.length) {
        <section class="card">
          <div class="card-head"><h3 class="card-title">Hasta dónde bajan en cada página</h3></div>
          @for (p of w.paginas; track p.pagina) {
            <div class="pag"><span class="ruta">{{ p.pagina }}</span><span class="small muted">{{ p.vistas }} vistas</span>
              <span class="small">{{ p.scroll == null ? '—' : p.scroll + ' %' }}</span></div>
          }
        </section>
      }
    }
    @if (snap !== undefined) {
      <div class="acc">
        <button type="button" class="btn" (click)="leer()" [disabled]="extra.posthogCargando()">{{ extra.posthogCargando() ? 'Leyendo PostHog…' : 'Leer PostHog ahora' }}</button>
        @if (msg()) { <p class="small" role="status">{{ msg() }}</p> }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .bh { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-top: 18px; }
    .bh h2 { margin: 0; font-family: var(--font-title); font-size: 21px; }
    .embudo { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 20px; border-radius: 20px; background: var(--sec-visitas-soft); }
    @media (max-width: 560px) { .embudo { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .paso { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .paso .n { font-size: 30px; line-height: 1; }
    .barra { display: block; height: 6px; border-radius: 3px; background: var(--sec-visitas); min-width: 4px; margin-top: 4px; }
    .alertas { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .alertas li { display: flex; flex-direction: column; gap: 2px; padding: 12px 4px; }
    .alertas strong { font-size: 20px; }
    .sub { font-weight: 700; margin-top: 6px; }
    .fila { display: flex; justify-content: space-between; gap: 12px; align-items: center; min-height: 44px; border-top: 1px solid var(--border); color: var(--text); }
    .pag { display: grid; grid-template-columns: 1fr auto 56px; gap: 10px; align-items: center; min-height: 40px; border-top: 1px solid var(--border); }
    .pag span:last-child { text-align: right; }
    .ruta { overflow-wrap: anywhere; }
    .acc { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  `,
})
export class PostHogPanel {
  readonly site = input.required<SiteId>();
  protected readonly extra = inject(WebExtraService);
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly msg = signal<string | null>(null);
  protected readonly pasos = [
    'Crea una cuenta gratis en posthog.com eligiendo servidores de la UE (EU Cloud).',
    'Copia la «Project API key» (empieza por phc_, es pública) y pásamela: la pongo en las 3 webs.',
    'En PostHog → Settings → Personal API keys crea una clave con permiso de lectura (Query read) y guárdala tú en Supabase como secreto POSTHOG_PERSONAL_KEY.',
    'Guarda también el número de proyecto (sale en la dirección: /project/12345) como secreto POSTHOG_PROJECT_ID.',
  ];

  protected readonly pasosEmbudo = computed(() => {
    const e = this.extra.posthog()?.datos.porWeb[this.site()]?.embudo;
    if (!e) return [];
    const base = Math.max(1, e.sesiones);
    return [
      { l: 'visitas', n: e.sesiones },
      { l: 'abrieron el formulario', n: e.form_open },
      { l: 'pasaron de paso', n: e.form_step },
      { l: 'lo enviaron', n: e.enviados },
    ].map((p) => ({ ...p, pct: Math.round((p.n / base) * 100) }));
  });

  protected readonly recs = computed<Recomendacion[]>(() =>
    (this.extra.posthog()?.datos.porWeb[this.site()]?.mejoras ?? []).map((m, i) => ({ ...m, id: `ph-${i}`, site: this.site(), origen: 'posthog' as const })));

  protected async leer(): Promise<void> { this.msg.set(await this.extra.posthogAhora()); }
}
