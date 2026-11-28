import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';

/**
 * Tarjeta de una métrica. Lleva el color de su sección, la cifra, el cambio con flecha
 * (nunca solo color) y una frase en lenguaje sencillo. Si `link` está, toda la tarjeta es pulsable.
 * Si `estado` es 'sin_conectar' o 'sin_datos', no enseña cifras: explica por qué.
 */
@Component({
  selector: 'app-metric-card',
  imports: [RouterLink, IonIcon],
  template: `
    @if (link()) {
      <a class="mc" [routerLink]="link()" [style.--c]="'var(' + color() + ')'" [style.--s]="'var(' + soft() + ')'">
        <span class="top">
          <span class="ico" aria-hidden="true"><ion-icon [name]="icon()" /></span>
          <span class="lbl">{{ label() }}</span>
          <ion-icon class="go" name="chevron-forward-outline" aria-hidden="true" />
        </span>
        @switch (estado()) {
          @case ('ok') {
            <span class="val num">{{ value() }}</span>
            @if (d(); as dd) {
              <span class="delta" [class]="'delta ' + dd.dir">
                <ion-icon [name]="dd.icon" aria-hidden="true" />{{ dd.text }}
                <span class="sr-only">{{ dd.aria }}</span>
              </span>
            }
            <span class="frase">{{ frase() }}</span>
          }
          @default {
            <span class="pill off"><ion-icon name="cloud-offline-outline" aria-hidden="true" />{{ estado() === 'sin_conectar' ? 'Sin conectar' : 'Sin datos' }}</span>
            <span class="frase">{{ frase() }}</span>
          }
        }
      </a>
    } @else {
      <div class="mc" [style.--c]="'var(' + color() + ')'" [style.--s]="'var(' + soft() + ')'">
        <span class="top">
          <span class="ico" aria-hidden="true"><ion-icon [name]="icon()" /></span>
          <span class="lbl">{{ label() }}</span>
        </span>
        @switch (estado()) {
          @case ('ok') {
            <span class="val num">{{ value() }}</span>
            @if (d(); as dd) {
              <span class="delta" [class]="'delta ' + dd.dir">
                <ion-icon [name]="dd.icon" aria-hidden="true" />{{ dd.text }}
                <span class="sr-only">{{ dd.aria }}</span>
              </span>
            }
            <span class="frase">{{ frase() }}</span>
          }
          @default {
            <span class="pill off"><ion-icon name="cloud-offline-outline" aria-hidden="true" />{{ estado() === 'sin_conectar' ? 'Sin conectar' : 'Sin datos' }}</span>
            <span class="frase">{{ frase() }}</span>
          }
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .mc {
      height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 16px; border-radius: var(--radius-card);
      background: var(--card); border: 1px solid var(--border); color: var(--text); text-decoration: none;
      border-top: 4px solid var(--c); min-height: 44px;
    }
    a.mc { cursor: pointer; transition: transform .15s ease, box-shadow .15s ease; }
    a.mc:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgb(0 0 0 / 0.08); }
    .top { display: flex; align-items: center; gap: 8px; }
    .ico { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--s); color: var(--c); font-size: 18px; flex: none; }
    .lbl { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; color: var(--muted); }
    .go { color: var(--muted); font-size: 16px; }
    .val { font-size: 28px; line-height: 1.1; margin-top: 4px; overflow-wrap: anywhere; }
    .delta { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; }
    .delta ion-icon { font-size: 16px; }
    .delta.up { color: var(--up); } .delta.down { color: var(--down); } .delta.flat { color: var(--muted); }
    .frase { font-size: 13px; line-height: 1.45; color: var(--muted); }
    .off { align-self: flex-start; margin-top: 4px; color: var(--muted); }
    .off ion-icon { font-size: 14px; }
  `,
})
export class MetricCard {
  readonly label = input.required<string>();
  readonly icon = input('stats-chart-outline');
  readonly color = input('--text');
  readonly soft = input('--track');
  readonly value = input('');
  readonly frase = input('');
  readonly estado = input<'ok' | 'sin_conectar' | 'sin_datos'>('ok');
  readonly ahora = input<number | null>(null);
  readonly antes = input<number | null>(null);
  /** true si bajar es bueno (p. ej. la posición en Google). */
  readonly menosEsMejor = input(false);
  readonly link = input<unknown[] | string | null>(null);

  protected readonly d = computed(() => {
    const a = this.ahora(), b = this.antes();
    if (a == null || b == null) return null;
    if (b === 0 && a === 0) return { dir: 'flat', icon: 'remove-outline', text: 'Igual', aria: 'igual que el periodo anterior' };
    if (b === 0) return { dir: 'up', icon: 'trending-up-outline', text: 'Nuevo', aria: 'antes no había ninguno' };
    const pct = Math.round(((a - b) / b) * 100);
    if (pct === 0) return { dir: 'flat', icon: 'remove-outline', text: 'Igual', aria: 'igual que el periodo anterior' };
    const sube = pct > 0;
    const bueno = this.menosEsMejor() ? !sube : sube;
    return {
      dir: bueno ? 'up' : 'down',
      icon: sube ? 'trending-up-outline' : 'trending-down-outline',
      text: `${sube ? '+' : '−'}${Math.abs(pct)} % vs. antes`,
      aria: `${sube ? 'sube' : 'baja'} un ${Math.abs(pct)} % frente al periodo anterior`,
    };
  });
}
