import { Component, computed, inject, input, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { DataService } from '../../core/data.service';
import { timeAgo } from '../../core/format';
import { Proposal, SiteId } from '../../core/models';

const ESTADO: Record<Proposal['estado'], string> = {
  pendiente: 'Esperando tu respuesta',
  aprobada: 'Aprobada · preparando el cambio',
  en_progreso: 'Desarrollo está haciendo el cambio en GitHub',
  pr_abierto: 'Cambio listo para revisar en GitHub',
  fusionada: 'Ya está en tu web',
  rechazada: 'La rechazaste',
};

/** Tipo según el agente que la propone. */
const TIPO: Record<string, string> = {
  seo: 'SEO', marketing: 'Contenido y confianza', anuncios: 'Anuncios', competencia: 'Competencia', desarrollo: 'Técnico y conversión',
};

@Component({
  selector: 'app-vista-propuestas',
  imports: [IonIcon],
  template: `
    @if (msg()) { <p class="msg" role="status">{{ msg() }}</p> }

    <h2 class="h">Esperan tu respuesta ({{ pendientes().length }})</h2>
    @for (p of pendientes(); track p.id) {
      <article class="card prop">
        <div class="top">
          <span class="pill tipo">{{ tipo(p.agentId) }}</span>
          <span class="small muted">{{ data.agent(p.agentId).nombre }} · {{ ago(p.createdAt) }}</span>
        </div>
        <h3>{{ p.titulo }}</h3>
        <p class="lbl">Qué cambiar</p><p>{{ p.que }}</p>
        <p class="lbl">Por qué (el dato)</p><p>{{ p.porque }}</p>
        <p class="small muted">Nada se publica sin tu sí. Si dices que sí, Desarrollo prepara el cambio en GitHub y tú lo revisas antes de que salga.</p>
        <div class="btns">
          <button type="button" class="btn" (click)="no(p)">No</button>
          <button type="button" class="btn yes" (click)="si(p)" [disabled]="busy() === p.id">
            <ion-icon name="checkmark-outline" aria-hidden="true" /> {{ busy() === p.id ? 'Enviando…' : 'Sí, aplícalo' }}
          </button>
        </div>
      </article>
    } @empty {
      <p class="muted">No hay propuestas pendientes para esta web.</p>
    }

    @if (resto().length) {
      <h2 class="h">Ya decididas</h2>
      <ul class="done">
        @for (p of resto(); track p.id) {
          <li class="card">
            <strong>{{ p.titulo }}</strong>
            <span class="small" [class.ok]="p.estado === 'fusionada'">{{ estado(p) }}</span>
            @if (p.prUrl) { <a class="small" [href]="p.prUrl" target="_blank" rel="noopener">Ver el cambio en GitHub</a> }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .h { margin: 8px 0 0; font-size: 17px; }
    .msg { margin: 0; padding: 10px 14px; border-radius: 12px; background: var(--web-soft); }
    .prop { border-top: 4px solid var(--web); display: flex; flex-direction: column; gap: 4px; }
    .top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .tipo { background: var(--web-soft); color: var(--web-text); }
    h3 { margin: 6px 0; font-size: 17px; }
    .lbl { margin: 8px 0 0; font-size: 13px; font-weight: 700; color: var(--muted); }
    .prop p { margin: 0; line-height: 1.5; }
    .btns { display: grid; grid-template-columns: 1fr 2fr; gap: 8px; margin-top: 12px; }
    .yes { background: var(--web); border-color: var(--web); color: #fff; }
    .done { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .done li { display: flex; flex-direction: column; gap: 4px; }
    .done a { color: var(--text); min-height: 44px; display: inline-flex; align-items: center; }
    .ok { color: var(--up); font-weight: 700; }
  `,
})
export class VistaPropuestas {
  readonly site = input.required<SiteId>();
  protected readonly data = inject(DataService);
  protected readonly ago = timeAgo;
  protected readonly busy = signal<string | null>(null);
  protected readonly msg = signal<string | null>(null);

  protected readonly pendientes = computed(() =>
    this.data.proposals().filter((p) => p.siteId === this.site() && p.estado === 'pendiente'));
  protected readonly resto = computed(() =>
    this.data.proposals().filter((p) => p.siteId === this.site() && p.estado !== 'pendiente'));

  protected tipo(agent: string): string { return TIPO[agent] ?? 'Mejora'; }
  protected estado(p: Proposal): string { return ESTADO[p.estado]; }

  protected no(p: Proposal): void {
    this.data.setProposalState(p.id, 'rechazada');
    this.msg.set('Propuesta rechazada.');
  }

  protected async si(p: Proposal): Promise<void> {
    this.busy.set(p.id);
    this.data.setProposalState(p.id, 'aprobada');
    const err = await this.data.launchPr(p.id);
    this.busy.set(null);
    this.msg.set(err ? 'Aprobada, pero no se pudo enviar a GitHub: ' + err : 'Aprobada. Desarrollo está preparando el cambio en GitHub; te avisará cuando esté listo para revisar.');
  }
}
