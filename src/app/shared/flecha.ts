import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';

/** Cambio frente al periodo anterior: flecha + texto + color (nunca solo color). */
@Component({
  selector: 'app-flecha',
  imports: [IonIcon],
  template: `
    @if (d(); as x) {
      <span class="f" [class]="'f ' + x.dir"><ion-icon [name]="x.icon" aria-hidden="true" />{{ x.text }}<span class="sr-only">{{ x.aria }}</span></span>
    }
  `,
  styles: `
    .f { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700; white-space: nowrap; }
    .f ion-icon { font-size: 14px; }
    .up { color: var(--up); } .down { color: var(--down); } .flat { color: var(--muted); }
  `,
})
export class Flecha {
  readonly ahora = input<number | null>(null);
  readonly antes = input<number | null>(null);
  readonly menosEsMejor = input(false);
  /** 'pct' = porcentaje; 'abs' = diferencia absoluta (para puestos). */
  readonly modo = input<'pct' | 'abs'>('pct');

  protected readonly d = computed(() => {
    const a = this.ahora(), b = this.antes();
    if (a == null || b == null) return null;
    if (this.modo() === 'abs') {
      const diff = Math.round((a - b) * 10) / 10;
      if (diff === 0) return { dir: 'flat', icon: 'remove-outline', text: 'igual', aria: 'sin cambio' };
      const mejor = this.menosEsMejor() ? diff < 0 : diff > 0;
      return { dir: mejor ? 'up' : 'down', icon: diff < 0 ? 'trending-down-outline' : 'trending-up-outline', text: `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`, aria: `${mejor ? 'mejora' : 'empeora'} ${Math.abs(diff)}` };
    }
    if (b === 0 && a === 0) return { dir: 'flat', icon: 'remove-outline', text: 'igual', aria: 'sin cambio' };
    if (b === 0) return { dir: 'up', icon: 'trending-up-outline', text: 'nuevo', aria: 'antes no había' };
    const p = Math.round(((a - b) / b) * 100);
    if (p === 0) return { dir: 'flat', icon: 'remove-outline', text: 'igual', aria: 'sin cambio' };
    const sube = p > 0, bueno = this.menosEsMejor() ? !sube : sube;
    return { dir: bueno ? 'up' : 'down', icon: sube ? 'trending-up-outline' : 'trending-down-outline', text: `${sube ? '+' : '−'}${Math.abs(p)} %`, aria: `${sube ? 'sube' : 'baja'} un ${Math.abs(p)} %` };
  });
}
