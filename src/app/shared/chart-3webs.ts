import { Component, computed, input } from '@angular/core';
import { Semana } from '../core/web-data.service';

export interface Serie { id: string; nombre: string; semanas: Semana[] }

/** Líneas de las 3 webs, 12 semanas, para una métrica. Cada web con su color. Semanas sin datos: sin punto. */
@Component({
  selector: 'app-chart-3webs',
  template: `
    <div class="leg small">
      @for (s of series(); track s.id) {
        <span [style.--c]="'var(--' + s.id + ')'"><i></i>{{ s.nombre }} <strong>{{ total(s) }}</strong></span>
      }
    </div>
    <div class="scroll" tabindex="0" role="img" [attr.aria-label]="aria()">
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" aria-hidden="true">
        @for (t of [0.25, 0.5, 0.75, 1]; track t) {
          <line class="grid" x1="0" [attr.x2]="W" [attr.y1]="y(t * max())" [attr.y2]="y(t * max())" />
        }
        @for (s of series(); track s.id) {
          <polyline class="ln" [style.stroke]="'var(--' + s.id + ')'" [attr.points]="puntos(s)" />
          @for (p of s.semanas; track p.inicio; let i = $index) {
            @if (valor(p) !== null) {
              <circle [attr.cx]="x(i)" [attr.cy]="y(valor(p)!)" r="4.5" [style.fill]="'var(--' + s.id + ')'" />
            }
          }
        }
      </svg>
      <div class="xl small">
        @for (p of series()[0]?.semanas ?? []; track p.inicio) { <span>{{ etiqueta(p.inicio) }}</span> }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .leg { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-bottom: 10px; color: var(--muted); }
    .leg span { display: inline-flex; align-items: center; gap: 6px; }
    .leg i { width: 14px; height: 4px; border-radius: 2px; background: var(--c); }
    .leg strong { color: var(--text); font-family: var(--font-title); }
    .scroll { overflow-x: auto; }
    svg, .xl { min-width: 560px; width: 100%; }
    svg { display: block; height: 220px; }
    .grid { stroke: var(--border); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .ln { fill: none; stroke-width: 3; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
    .xl { display: grid; grid-template-columns: repeat(12, 1fr); text-align: center; color: var(--muted); margin-top: 4px; }
  `,
})
export class Chart3Webs {
  readonly series = input.required<Serie[]>();
  readonly metrica = input<'clics' | 'presupuestos'>('presupuestos');
  protected readonly W = 720;
  protected readonly H = 220;

  protected valor(s: Semana): number | null { return this.metrica() === 'clics' ? s.clics : s.presupuestos; }
  protected readonly max = computed(() => Math.max(1, ...this.series().flatMap((s) => s.semanas.map((p) => this.valor(p) ?? 0))));
  protected x(i: number): number { return (this.W / 12) * (i + 0.5); }
  protected y(v: number): number { return this.H - 10 - (v / this.max()) * (this.H - 26); }
  protected puntos(s: Serie): string {
    return s.semanas.map((p, i) => (this.valor(p) === null ? null : `${this.x(i)},${this.y(this.valor(p)!)}`)).filter(Boolean).join(' ');
  }
  protected total(s: Serie): number { return s.semanas.reduce((n, p) => n + (this.valor(p) ?? 0), 0); }
  protected readonly aria = computed(() =>
    `${this.metrica() === 'clics' ? 'Clics desde Google' : 'Presupuestos'} por semana, 12 semanas: ` +
    this.series().map((s) => `${s.nombre} ${this.total(s)}`).join(', '));
  protected etiqueta(i: string): string {
    return new Date(i).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  }
}
