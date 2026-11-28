import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { recomendaciones } from '../../core/recomendaciones';
import { SupabaseService } from '../../core/supabase.service';
import { PERIODO, WebDataService } from '../../core/web-data.service';
import { WebExtraService } from '../../core/web-extra.service';
import { Flecha } from '../../shared/flecha';
import { RecomendacionCard } from '../../shared/recomendacion';
import { WeeklyChart } from '../../shared/weekly-chart';

interface CambioCorto { id: string; fecha: string; titulo: string; veredicto: string | null; enlace: string | null }
const VEREDICTO: Record<string, string> = { funciono: 'Funcionó', sin_efecto: 'Sin efecto', no_funciono: 'No funcionó', midiendo: 'Midiendo' };

@Component({
  selector: 'app-vista-resumen',
  imports: [RouterLink, IonIcon, Flecha, RecomendacionCard, WeeklyChart],
  template: `
    @let d = web.datos(site());
    @if (web.error()) { <p class="err" role="alert">{{ web.error() }}</p> }
    @if (!d) {
      <p class="muted">Cargando…</p>
    } @else {
      <section class="embudo" [attr.aria-label]="'Últimos ' + periodo + ' días'">
        <div class="paso">
          <span class="num n">{{ fmt(d.actual.impresiones) }}</span>
          <span class="l">te vieron en Google</span>
          <app-flecha [ahora]="d.actual.impresiones" [antes]="d.anterior.impresiones" />
        </div>
        <span class="sep" aria-hidden="true"><ion-icon name="chevron-forward-outline" /></span>
        <div class="paso">
          <span class="num n">{{ fmt(d.actual.sesiones) }}</span>
          <span class="l">entraron en tu web</span>
          <app-flecha [ahora]="d.actual.sesiones" [antes]="d.anterior.sesiones" />
        </div>
        <span class="sep" aria-hidden="true"><ion-icon name="chevron-forward-outline" /></span>
        <div class="paso fin">
          <span class="num n">{{ fmt(d.actual.presupuestos) }}</span>
          <span class="l">pidieron presupuesto</span>
          <app-flecha [ahora]="d.actual.presupuestos" [antes]="d.anterior.presupuestos" />
        </div>
        <p class="lectura">
          Últimos {{ periodo }} días. @if (d.actual.impresiones) { De cada 1.000 personas que te ven en Google, {{ porMil(d.actual.sesiones, d.actual.impresiones) }} entran y {{ porMil(d.actual.presupuestos, d.actual.impresiones) }} te piden presupuesto. }
          Google llega con 2-3 días de retraso.
        </p>
      </section>

      <ul class="estado">
        <li><a [routerLink]="['/web', site(), 'google']"><span class="small muted">Posición media</span><strong class="num">{{ d.actual.posicion ? coma(d.actual.posicion) : '—' }}</strong></a></li>
        <li><a [routerLink]="['/web', site(), 'google']"><span class="small muted">Clics desde Google</span><strong class="num">{{ fmt(d.actual.clics) }}</strong></a></li>
        <li><a [routerLink]="['/web', site(), 'anuncios']"><span class="small muted">Anuncios</span><strong>{{ extra.ads()[site()]?.tope_diario != null ? extra.ads()[site()]!.tope_diario + ' €/día' : 'Sin conectar' }}</strong></a></li>
        <li><span class="small muted">Central de Solicitudes</span><strong>{{ extra.central()?.conectado ? extra.central()!.porWeb[site()]?.ult28 + ' en 28 días' : 'Sin conectar' }}</strong></li>
      </ul>

      <section class="bloque">
        <div class="bh">
          <h2>Qué hacer ahora</h2>
          <span class="small muted">Copia el prompt y pégalo en Claude: hace el cambio en tu web y lo sube a GitHub.</span>
        </div>
        @for (r of recs(); track r.id) {
          <app-recomendacion [r]="r" />
        } @empty {
          <p class="muted">Nada urgente en esta web ahora mismo.</p>
        }
      </section>

      <section class="bloque">
        <div class="bh"><h2>12 semanas</h2></div>
        <app-weekly-chart [semanas]="d.semanas" [colorLinea]="'--' + site()" />
      </section>

      <section class="bloque">
        <div class="bh">
          <h2>Últimos cambios</h2>
          <a class="more" [routerLink]="['/web', site(), 'historial']">Ver el historial <ion-icon name="chevron-forward-outline" aria-hidden="true" /></a>
        </div>
        @for (c of cambios(); track c.id) {
          <div class="cambio">
            <span class="small muted f">{{ ago(c.fecha) }}</span>
            <span class="t">@if (c.enlace) { <a [href]="c.enlace" target="_blank" rel="noopener">{{ c.titulo }}</a> } @else { {{ c.titulo }} }</span>
            @if (c.veredicto) { <span class="pill" [class]="'pill v-' + c.veredicto">{{ veredicto(c.veredicto) }}</span> }
          </div>
        } @empty {
          <p class="muted small">Aún no hay cambios registrados. Cuando conectes GitHub (en Historial), cada cambio aparecerá aquí con su resultado a los 14 días.</p>
        }
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; }
    .err { margin: 0; color: var(--down); }
    .embudo { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: start; gap: 6px 12px; padding: 24px 22px 20px;
      border-radius: 24px; background: var(--web-soft); }
    .paso { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .paso .n { font-size: clamp(32px, 6vw, 52px); line-height: 1; letter-spacing: -0.03em; }
    .paso.fin .n { color: var(--web-text); }
    .paso .l { font-size: 14px; color: var(--muted); }
    .sep { color: var(--web-text); font-size: 22px; padding-top: 10px; }
    .lectura { grid-column: 1 / -1; margin: 12px 0 0; line-height: 1.5; color: var(--muted); max-width: 72ch; }
    @media (max-width: 560px) { .embudo { grid-template-columns: 1fr; } .sep { transform: rotate(90deg); padding: 0; margin-left: 6px; } }
    .estado { list-style: none; margin: 6px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .estado li > *, .estado li { display: flex; flex-direction: column; gap: 2px; padding: 12px 4px; color: var(--text); text-decoration: none; min-height: 44px; }
    .estado strong { font-size: 18px; }
    .bloque { padding: 18px 0 4px; }
    .bh { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-bottom: 10px; }
    h2 { margin: 0; font-family: var(--font-title); font-size: 21px; letter-spacing: -0.01em; }
    .more { display: inline-flex; align-items: center; gap: 2px; min-height: 44px; color: var(--text); font-weight: 600; text-decoration: none; font-size: 14px; }
    .cambio { display: grid; grid-template-columns: 90px 1fr auto; gap: 10px; align-items: center; padding: 10px 0; border-top: 1px solid var(--border); }
    .cambio a { color: var(--text); }
    .t { overflow-wrap: anywhere; }
    .v-funciono { background: var(--soft-green); color: var(--up); }
    .v-no_funciono { background: color-mix(in srgb, var(--down) 15%, var(--card)); color: var(--down); }
    @media (max-width: 560px) { .cambio { grid-template-columns: 1fr auto; } .f { grid-column: 1 / -1; } }
  `,
})
export class VistaResumen {
  readonly site = input.required<SiteId>();
  protected readonly web = inject(WebDataService);
  protected readonly extra = inject(WebExtraService);
  private readonly sb = inject(SupabaseService);
  protected readonly periodo = PERIODO;
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly cambios = signal<CambioCorto[]>([]);

  protected readonly recs = computed(() => {
    const s = this.site();
    return recomendaciones(s, this.web.datos(s), this.extra.detalle()[s]?.datos ?? null, this.extra.tendencias()[s] ?? [],
      this.extra.titulos()[s]?.datos ?? null, this.extra.preguntas()[s]?.datos ?? null, this.extra.informe() ?? null,
      { rivales: this.extra.comparar()[s]?.datos.mejoras, posthog: this.extra.posthog()?.datos.porWeb[s]?.mejoras }).slice(0, 5);
  });

  constructor() {
    effect(() => void this.cargarCambios(this.site()));
  }

  private async cargarCambios(site: SiteId): Promise<void> {
    const { data } = await this.sb.client.from('actions').select('id, fecha, titulo, veredicto, enlace')
      .eq('site_id', site).in('tipo', ['commit', 'pull_request', 'anuncios', 'revertido', 'cambio_web', 'cambio_manual'])
      .order('fecha', { ascending: false }).limit(5);
    if (this.site() === site) this.cambios.set((data ?? []) as CambioCorto[]);
  }

  protected coma(n: number): string { return n.toFixed(1).replace('.', ','); }
  protected porMil(a: number, b: number): string { return b ? String(Math.round((a / b) * 10000) / 10).replace('.', ',') : '0'; }
  protected veredicto(v: string): string { return VEREDICTO[v] ?? v; }
}
