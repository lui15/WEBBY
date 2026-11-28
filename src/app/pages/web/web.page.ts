import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { DataService } from '../../core/data.service';
import { SiteId } from '../../core/models';
import { SITE_IDS, VistaId, colorDe, guardarUltimaWeb, softDe, vista } from '../../core/vistas';
import { WebDataService } from '../../core/web-data.service';
import { WebExtraService } from '../../core/web-extra.service';
import { PageHeader } from '../../shared/page-header';
import { VistaAnuncios } from './vista-anuncios';
import { VistaCompetencia } from './vista-competencia';
import { VistaGoogle } from './vista-google';
import { VistaHistorial } from './vista-historial';
import { VistaInforme } from './vista-informe';
import { VistaPreguntas } from './vista-preguntas';
import { VistaPropuestas } from './vista-propuestas';
import { VistaResumen } from './vista-resumen';
import { VistaVisitas } from './vista-visitas';

/** Pantalla de una web: /web/:site/:vista. Cada vista es amplia y solo usa datos de esa web. */
@Component({
  selector: 'app-web-page',
  host: { class: 'ion-page' },
  imports: [
    IonContent, IonIcon, RouterLink, PageHeader, VistaResumen, VistaInforme, VistaGoogle, VistaVisitas,
    VistaAnuncios, VistaCompetencia, VistaPreguntas, VistaPropuestas, VistaHistorial,
  ],
  template: `
    <ion-content>
      <div class="wrap" [style.--web]="'var(--' + s() + ')'" [style.--web-text]="'var(--' + s() + '-text)'"
           [style.--web-soft]="'var(--' + s() + '-soft)'" [style.--sec]="'var(' + color() + ')'" [style.--sec-soft]="'var(' + soft() + ')'">
        <nav class="selector" aria-label="Elegir web">
          @for (id of sites; track id) {
            <a [routerLink]="['/web', id, v().id]" [class.on]="id === s()" [attr.aria-current]="id === s() ? 'page' : null"
               [style.--w]="'var(--' + id + ')'">
              <span class="d"></span>{{ data.site(id).nombre }}
            </a>
          }
        </nav>

        <app-page-header [kicker]="data.site(s()).dominio" [title]="v().nombre" />

        <div class="page">
          @if (v().id !== 'resumen') {
            <a class="back" [routerLink]="['/web', s(), 'resumen']">
              <ion-icon name="arrow-back-outline" aria-hidden="true" /> Resumen
            </a>
          }
          <p class="ayuda"><span class="sico" aria-hidden="true"><ion-icon [name]="v().icon" /></span>{{ v().ayuda }}</p>

          @switch (v().id) {
            @case ('resumen') { <app-vista-resumen [site]="s()" /> }
            @case ('informe') { <app-vista-informe [site]="s()" /> }
            @case ('google') { <app-vista-google [site]="s()" /> }
            @case ('visitas') { <app-vista-visitas [site]="s()" /> }
            @case ('anuncios') { <app-vista-anuncios [site]="s()" /> }
            @case ('competencia') { <app-vista-competencia [site]="s()" /> }
            @case ('preguntas') { <app-vista-preguntas [site]="s()" /> }
            @case ('propuestas') { <app-vista-propuestas [site]="s()" /> }
            @case ('historial') { <app-vista-historial [site]="s()" /> }
          }
        </div>
      </div>
    </ion-content>
  `,
  styles: `
    .wrap { min-height: 100%; }
    /* En las vistas de cada web los datos se ven al momento: sin entradas animadas tarjeta a tarjeta. */
    .page > *, .page .grid-2 > *, .page .stack > * { animation: none !important; }
    .selector {
      display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 12px var(--gutter) 0;
      max-width: 1200px; margin: 0 auto;
    }
    .selector a {
      flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--card); color: var(--text); text-decoration: none; font-weight: 600; font-size: 13px;
    }
    .selector a.on { border-color: var(--w); box-shadow: inset 0 0 0 1px var(--w); }
    .d { width: 10px; height: 10px; border-radius: 50%; background: var(--w); }
    @media (min-width: 960px) { .selector { display: none; } }
    .back {
      align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px 0 10px;
      border-radius: 999px; background: var(--card); border: 1px solid var(--border); color: var(--text); text-decoration: none; font-weight: 600;
    }
    .ayuda { display: flex; align-items: center; gap: 10px; margin: 0; color: var(--muted); }
    .sico { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--sec-soft); color: var(--sec); font-size: 18px; }
  `,
})
export class WebPage {
  protected readonly data = inject(DataService);
  private readonly web = inject(WebDataService);
  readonly site = input<string>('armamuebles');
  readonly vistaId = input<string>('resumen', { alias: 'vista' });

  protected readonly sites = SITE_IDS;
  protected readonly s = computed<SiteId>(() => (SITE_IDS.includes(this.site() as SiteId) ? (this.site() as SiteId) : 'armamuebles'));
  protected readonly v = computed(() => vista(this.vistaId() as VistaId));
  protected readonly color = computed(() => colorDe(this.v(), this.s()));
  protected readonly soft = computed(() => softDe(this.v(), this.s()));

  private readonly extra = inject(WebExtraService);

  constructor() {
    effect(() => {
      const s = this.s();
      const v = this.data.webVersion();
      const recargar = v > 0;
      guardarUltimaWeb(s);
      void this.web.cargar(s, recargar);
      void this.extra.cargarWeb(s, recargar);
      void this.extra.cargarComun(recargar);
    });
  }
}
