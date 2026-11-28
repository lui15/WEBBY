import { Component, computed, input, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { Recomendacion, nombreCategoria, promptPara } from '../core/recomendaciones';
import { sitio } from '../core/sitios';

/** Una recomendación: qué hacer, el dato que lo justifica y el prompt listo para pegar en Claude. */
const ORIGEN: Record<Recomendacion['origen'], string> = {
  datos: 'Según tus datos', informe: 'Del informe de hoy', analisis: 'Del análisis semanal',
  rivales: 'Comparando con tus rivales', posthog: 'Lo que falla en tu web',
};

@Component({
  selector: 'app-recomendacion',
  imports: [IonIcon],
  template: `
    <article class="rec" [style.--w]="'var(--' + r().site + ')'" [style.--wt]="'var(--' + r().site + '-text)'">
      <div class="meta">
        @if (conWeb()) { <span class="web"><span class="d"></span>{{ nombre() }}</span> }
        <span class="cat">{{ categoria() }}</span>
        <span class="org">{{ origen() }}</span>
      </div>
      <h3>{{ r().titulo }}</h3>
      <p class="pq">{{ r().porque }}</p>
      <div class="acc">
        <button type="button" class="btn copiar" (click)="copiar()">
          <ion-icon [name]="copiado() ? 'checkmark-outline' : 'copy-outline'" aria-hidden="true" />
          {{ copiado() ? 'Copiado: pégalo en Claude' : 'Copiar prompt para Claude' }}
        </button>
        <button type="button" class="btn-link small ver" (click)="abierto.set(!abierto())" [attr.aria-expanded]="abierto()">
          {{ abierto() ? 'Ocultar prompt' : 'Ver prompt' }}
        </button>
      </div>
      @if (abierto()) { <pre class="prompt">{{ prompt() }}</pre> }
    </article>
  `,
  styles: `
    .rec { display: flex; flex-direction: column; gap: 6px; padding: 18px 0; border-top: 1px solid var(--border); }
    :host(:first-child) .rec { border-top: 0; padding-top: 4px; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 12px; color: var(--muted); }
    .web { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; color: var(--wt); }
    .d { width: 8px; height: 8px; border-radius: 50%; background: var(--w); }
    .cat { font-weight: 700; color: var(--text); }
    h3 { margin: 2px 0 0; font-size: 16px; line-height: 1.35; }
    .pq { margin: 0; color: var(--muted); line-height: 1.5; max-width: 70ch; }
    .acc { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-top: 6px; }
    .copiar { min-height: 44px; }
    .prompt {
      margin: 6px 0 0; padding: 14px; border-radius: 14px; background: var(--bg); color: var(--text);
      font-family: var(--font-mono); font-size: 12px; line-height: 1.55; white-space: pre-wrap; max-height: 320px; overflow: auto;
    }
  `,
})
export class RecomendacionCard {
  readonly r = input.required<Recomendacion>();
  /** Enseñar el nombre de la web (en la pantalla de las 3 webs). */
  readonly conWeb = input(false);
  protected readonly abierto = signal(false);
  protected readonly copiado = signal(false);
  protected readonly prompt = computed(() => promptPara(this.r()));
  protected readonly nombre = computed(() => sitio(this.r().site).nombre);
  protected readonly origen = computed(() => ORIGEN[this.r().origen]);
  protected readonly categoria = computed(() => nombreCategoria(this.r().categoria));

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.prompt());
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 4000);
    } catch {
      this.abierto.set(true);
    }
  }
}
