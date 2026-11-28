import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SiteId } from '../../core/models';
import { WebExtraService } from '../../core/web-extra.service';
import { MetricCard } from '../../shared/metric-card';
import { SinConectar } from '../../shared/sin-conectar';

@Component({
  selector: 'app-vista-anuncios',
  imports: [SinConectar, MetricCard, FormsModule],
  template: `
    <section class="card cfg">
      <div class="card-head"><h2 class="card-title">Tu dinero para anuncios en esta web</h2></div>
      <p class="small muted">Lo fijas tú. Webby comprueba estos topes en el servidor antes de cualquier gasto, y también se pondrán en tu cuenta de Google Ads al conectarla.</p>
      <div class="campos">
        <label>Presupuesto del mes (€)
          <input type="number" min="0" step="1" inputmode="decimal" [ngModel]="mes()" (ngModelChange)="mes.set($event)" placeholder="Sin fijar" />
        </label>
        <label>Tope diario (€)
          <input type="number" min="0" step="1" inputmode="decimal" [ngModel]="dia()" (ngModelChange)="dia.set($event)" placeholder="Sin fijar" />
        </label>
      </div>
      <label class="auto">
        <input type="checkbox" role="switch" [ngModel]="auto()" (ngModelChange)="auto.set($event)" />
        <span><strong>Modo automático</strong><span class="small muted">Si lo activas, Webby podrá crear, subir o pausar campañas él solo, siempre dentro de tus topes, y te avisará al momento de cada cambio. Apagado, cualquier cambio de gasto necesita tu aprobación.</span></span>
      </label>
      @if (auto() && (mes() === null || mes() === '' || dia() === null || dia() === '')) {
        <p class="small warn">Para el modo automático tienes que fijar antes el presupuesto del mes y el tope diario.</p>
      }
      <button type="button" class="btn btn-solid" (click)="guardar()" [disabled]="guardando() || (auto() && (mes() === null || mes() === '' || dia() === null || dia() === ''))">
        {{ guardando() ? 'Guardando…' : 'Guardar' }}
      </button>
      @if (msg()) { <p class="small" role="status">{{ msg() }}</p> }
      @if (cfg(); as c) { <p class="small muted">Último cambio: {{ fecha(c.updated_at) }}. Cada cambio queda en el Historial.</p> }
    </section>

    <app-sin-conectar color="--sec-anuncios" soft="--sec-anuncios-soft" titulo="Google Ads no está conectado"
      motivo="Webby todavía no puede leer ni tocar tus campañas, así que ahora mismo no se gasta nada desde aquí."
      [pasos]="[
        'Crear (o usar) tu cuenta de Google Ads y, si quieres llevar las tres webs, una cuenta de administrador (MCC).',
        'En la cuenta de administrador: Herramientas → Centro de API → solicitar el developer token (gratis; Google lo revisa).',
        'Activar la «Google Ads API» en tu proyecto de Google Cloud seo-webs y volver a conectar Google en Webby aceptando el permiso de Ads.',
        'Decirme el ID de cliente de cada web (formato 123-456-7890) para unir cada campaña con su web.'
      ]" />

    <div class="cards">
      <app-metric-card label="Gastado este mes" icon="trending-up-outline" color="--sec-anuncios" soft="--sec-anuncios-soft" estado="sin_conectar"
        [frase]="cfg()?.presupuesto_mes != null ? 'De un presupuesto de ' + cfg()!.presupuesto_mes + ' €.' : 'Fija arriba el presupuesto del mes.'" />
      <app-metric-card label="Lo que queda" icon="cash-outline" color="--sec-anuncios" soft="--sec-anuncios-soft" estado="sin_conectar"
        frase="Presupuesto del mes menos lo gastado." />
      <app-metric-card label="Coste por presupuesto" icon="checkmark-circle-outline" color="--sec-anuncios" soft="--sec-anuncios-soft" estado="sin_conectar"
        frase="Cuánto te cuesta cada cliente que pide precio." />
      <app-metric-card label="Tope diario" icon="cash-outline" color="--sec-anuncios" soft="--sec-anuncios-soft"
        [estado]="cfg()?.tope_diario != null ? 'ok' : 'sin_datos'" [value]="cfg()?.tope_diario != null ? cfg()!.tope_diario + ' €' : ''"
        frase="Nunca se gastará más que esto en un día." />
    </div>

    <div class="grid-2">
      <app-sin-conectar tipo="sin_datos" color="--sec-anuncios" soft="--sec-anuncios-soft" titulo="Gasto de los últimos 14 días contra tu tope"
        motivo="Una barra por día con lo gastado y una línea con tu tope diario. Aparece al conectar Google Ads." />
      <app-sin-conectar tipo="sin_datos" color="--sec-anuncios" soft="--sec-anuncios-soft" titulo="Campañas y prueba A/B de 14 días"
        motivo="Estado, gasto, impresiones, clics, % de clic, presupuestos y coste por presupuesto de cada campaña. En la prueba A/B gana la versión que trae más presupuestos, no la que tiene más clics." />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .cfg { display: flex; flex-direction: column; gap: 10px; border-top: 4px solid var(--sec-anuncios); }
    .cfg p { margin: 0; line-height: 1.5; }
    .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
    label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; }
    input[type=number] { height: 48px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; font-size: 18px; }
    .auto { flex-direction: row; align-items: flex-start; gap: 12px; padding: 12px; border-radius: 14px; background: var(--sec-anuncios-soft); }
    .auto input { width: 24px; height: 24px; flex: none; margin-top: 2px; }
    .auto > span { display: flex; flex-direction: column; gap: 4px; font-weight: 400; }
    .warn { color: var(--sec-anuncios-text); }
    .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); }
    @media (min-width: 1024px) { .cards { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  `,
})
export class VistaAnuncios {
  readonly site = input.required<SiteId>();
  private readonly extra = inject(WebExtraService);
  protected readonly cfg = computed(() => this.extra.ads()[this.site()] ?? null);
  protected readonly mes = signal<number | string | null>(null);
  protected readonly dia = signal<number | string | null>(null);
  protected readonly auto = signal(false);
  protected readonly guardando = signal(false);
  protected readonly msg = signal<string | null>(null);

  constructor() {
    effect(() => {
      const c = this.cfg();
      this.mes.set(c?.presupuesto_mes ?? null);
      this.dia.set(c?.tope_diario ?? null);
      this.auto.set(c?.modo_auto ?? false);
    });
  }

  protected async guardar(): Promise<void> {
    this.guardando.set(true);
    const n = (v: number | string | null) => (v === null || v === '' ? null : Number(v));
    const err = await this.extra.guardarAds(this.site(), { presupuesto_mes: n(this.mes()), tope_diario: n(this.dia()), modo_auto: this.auto() });
    this.guardando.set(false);
    this.msg.set(err ?? 'Guardado. Queda apuntado en el Historial.');
  }
  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }
}
