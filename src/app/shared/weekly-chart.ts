import { Component, computed, input } from '@angular/core';
import { Semana } from '../core/web-data.service';

/**
 * Gráfica de 12 semanas: barras de clics en Google (color Google) y línea de presupuestos
 * (color de la web), cada una con su escala. Las semanas sin datos se marcan, no se inventan.
 * En el móvil se desliza en horizontal.
 */
@Component({
  selector: 'app-weekly-chart',
  host: { '[style.--ln]': "'var(' + colorLinea() + ')'" },
  template: `
    <div class="legend small">
      <span><i class="sw bar"></i>Clics desde Google</span>
      <span><i class="sw line"></i>Presupuestos (formulario, llamada y WhatsApp)</span>
    </div>
    <div class="scroll" tabindex="0" role="img" [attr.aria-label]="resumen()">
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" class="svg" aria-hidden="true">
        @for (t of ticks(); track t) {
          <line class="grid" x1="0" [attr.x2]="W" [attr.y1]="y(t, maxC())" [attr.y2]="y(t, maxC())" />
        }
        @for (s of semanas(); track s.inicio; let i = $index) {
          @if (s.clics === null) {
            <rect class="nodata" [attr.x]="x(i) - bw / 2" [attr.y]="H - B - 6" [attr.width]="bw" height="6" rx="3" />
          } @else {
            <rect class="bar" [attr.x]="x(i) - bw / 2" [attr.y]="y(s.clics, maxC())" [attr.width]="bw"
                  [attr.height]="H - B - y(s.clics, maxC())" rx="6" />
          }
        }
        <polyline class="line" [attr.points]="puntos()" />
        @for (s of semanas(); track s.inicio; let i = $index) {
          @if (s.presupuestos !== null) {
            <circle class="pt" [attr.cx]="x(i)" [attr.cy]="y(s.presupuestos, maxP())" r="5" />
          }
        }
      </svg>
      <div class="xlab small">
        @for (s of semanas(); track s.inicio) { <span>{{ etiqueta(s.inicio) }}</span> }
      </div>
    </div>
    @if (sinDatos() > 0) {
      <p class="small muted note">Las {{ sinDatos() }} semanas grises aún no tenían datos: tus webs empezaron a medirse el 3 de noviembre.</p>
    }
  `,
  styles: `
    :host { display: block; --bar: var(--sec-google); --ln: var(--text); }
    .legend { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--muted); margin-bottom: 8px; }
    .sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -2px; }
    .sw.bar { background: var(--bar); }
    .sw.line { background: var(--ln); border-radius: 50%; }
    .scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
    .svg, .xlab { min-width: 560px; width: 100%; }
    .svg { display: block; height: 200px; }
    .grid { stroke: var(--border); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .bar { fill: var(--bar); opacity: .9; }
    .nodata { fill: var(--track); }
    .line { fill: none; stroke: var(--ln); stroke-width: 2.5; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
    .pt { fill: var(--card); stroke: var(--ln); stroke-width: 2.5; vector-effect: non-scaling-stroke; }
    .xlab { display: grid; grid-template-columns: repeat(12, 1fr); text-align: center; color: var(--muted); margin-top: 4px; }
    .note { margin: 8px 0 0; }
  `,
})
export class WeeklyChart {
  readonly semanas = input.required<Semana[]>();
  /** Color de la línea de presupuestos (normalmente, el de la web). */
  readonly colorLinea = input('--text');

  protected readonly W = 720;
  protected readonly H = 200;
  protected readonly B = 8;
  protected readonly bw = 34;

  protected readonly maxC = computed(() => Math.max(1, ...this.semanas().map((s) => s.clics ?? 0)));
  protected readonly maxP = computed(() => Math.max(1, ...this.semanas().map((s) => s.presupuestos ?? 0)));
  protected readonly ticks = computed(() => [0.25, 0.5, 0.75, 1].map((f) => f * this.maxC()));
  protected readonly sinDatos = computed(() => this.semanas().filter((s) => s.clics === null && s.presupuestos === null).length);

  protected x(i: number): number { return (this.W / 12) * (i + 0.5); }
  protected y(v: number, max: number): number { return this.H - this.B - (v / max) * (this.H - this.B - 16); }

  protected readonly puntos = computed(() =>
    this.semanas().map((s, i) => (s.presupuestos === null ? null : `${this.x(i)},${this.y(s.presupuestos, this.maxP())}`))
      .filter(Boolean).join(' '));

  protected readonly resumen = computed(() => {
    const con = this.semanas().filter((s) => s.clics !== null);
    const c = con.reduce((n, s) => n + (s.clics ?? 0), 0);
    const p = this.semanas().reduce((n, s) => n + (s.presupuestos ?? 0), 0);
    return `Últimas 12 semanas: ${c} clics desde Google y ${p} presupuestos en total. ${this.sinDatos()} semanas sin datos.`;
  });

  protected etiqueta(isoLunes: string): string {
    return new Date(isoLunes).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  }
}
