import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';

/** Aviso honesto cuando una fuente no está conectada o aún no hay datos: dice por qué y qué hacer. */
@Component({
  selector: 'app-sin-conectar',
  imports: [IonIcon],
  template: `
    <section class="sc" [style.--c]="'var(' + color() + ')'" [style.--s]="'var(' + soft() + ')'">
      <span class="ico" aria-hidden="true"><ion-icon [name]="tipo() === 'sin_conectar' ? 'cloud-offline-outline' : 'time-outline'" /></span>
      <div class="txt">
        <p class="estado">{{ tipo() === 'sin_conectar' ? 'Sin conectar' : 'Sin datos todavía' }}</p>
        <h3>{{ titulo() }}</h3>
        <p class="motivo">{{ motivo() }}</p>
        @if (pasos().length) {
          <p class="lbl">Qué hace falta</p>
          <ol>
            @for (p of pasos(); track $index) { <li>{{ p }}</li> }
          </ol>
        }
      </div>
    </section>
  `,
  styles: `
    .sc { display: flex; gap: 14px; padding: 18px; border-radius: var(--radius-card); background: var(--s); border: 1px dashed var(--c); }
    .ico { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--card); color: var(--c); font-size: 20px; }
    .txt { min-width: 0; }
    .estado { margin: 0; font-size: 13px; font-weight: 600; color: var(--muted); }
    h3 { margin: 2px 0 6px; font-size: 16px; }
    .motivo { margin: 0; line-height: 1.5; }
    .lbl { margin: 12px 0 4px; font-size: 13px; font-weight: 700; }
    ol { margin: 0; padding-left: 20px; line-height: 1.55; }
  `,
})
export class SinConectar {
  readonly titulo = input.required<string>();
  readonly motivo = input.required<string>();
  readonly pasos = input<string[]>([]);
  readonly tipo = input<'sin_conectar' | 'sin_datos'>('sin_conectar');
  readonly color = input('--muted');
  readonly soft = input('--track');
}
