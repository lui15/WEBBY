import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { CuentaService } from '../../core/cuenta.service';
import { SiteId } from '../../core/models';
import { SITIOS, sitio } from '../../core/sitios';
import { SITE_IDS, VistaId, colorDe, guardarUltimaWeb, softDe, vista } from '../../core/vistas';
import { WebDataService } from '../../core/web-data.service';
import { WebExtraService } from '../../core/web-extra.service';
import { PageHeader } from '../../shared/page-header';
import { VistaAnuncios } from './vista-anuncios';
import { VistaCompetencia } from './vista-competencia';
import { VistaGoogle } from './vista-google';
import { VistaHistorial } from './vista-historial';
import { VistaResumen } from './vista-resumen';
import { VistaVisitas } from './vista-visitas';

/** Una web: /web/:site/:vista. Solo datos de esa web. */
@Component({
  selector: 'app-web-page',
  host: { class: 'ion-page' },
  imports: [IonContent, IonIcon, RouterLink, PageHeader, VistaResumen, VistaGoogle, VistaVisitas, VistaAnuncios, VistaCompetencia, VistaHistorial],
  template: `
    <ion-content>
      <div class="wrap" [style.--web]="'var(--' + s() + ')'" [style.--web-text]="'var(--' + s() + '-text)'"
           [style.--web-soft]="'var(--' + s() + '-soft)'" [style.--sec]="'var(' + color() + ')'" [style.--sec-soft]="'var(' + soft() + ')'">
        <nav class="selector" aria-label="Elegir web">
          @for (x of sitios; track x.id) {
            <a [routerLink]="['/web', x.id, v().id]" [class.on]="x.id === s()" [attr.aria-current]="x.id === s() ? 'page' : null" [style.--w]="'var(--' + x.id + ')'">
              <span class="d"></span>{{ x.nombre }}
            </a>
          }
        </nav>
        <app-page-header [kicker]="nombre()" [title]="v().nombre" />
        <div class="page">
          @if (v().id !== 'resumen') {
            <a class="back" [routerLink]="['/web', s(), 'resumen']"><ion-icon name="arrow-back-outline" aria-hidden="true" /> Resumen</a>
          }
          @switch (v().id) {
            @case ('resumen') { <app-vista-resumen [site]="s()" /> }
            @case ('google') { <app-vista-google [site]="s()" /> }
            @case ('visitas') { <app-vista-visitas [site]="s()" /> }
            @case ('anuncios') { <app-vista-anuncios [site]="s()" /> }
            @case ('competencia') { <app-vista-competencia [site]="s()" /> }
            @case ('historial') { <app-vista-historial [site]="s()" /> }
          }
        </div>
      </div>
    </ion-content>
  `,
  styles: `
    .wrap { min-height: 100%; }
    .page > *, .page .grid-2 > *, .page .stack > * { animation: none !important; }
    .selector { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 12px var(--gutter) 0; max-width: 1200px; margin: 0 auto; }
    .selector a { flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--card); color: var(--text); text-decoration: none; font-weight: 600; font-size: 13px; }
    .selector a.on { border-color: var(--w); box-shadow: inset 0 0 0 1px var(--w); }
    .d { width: 10px; height: 10px; border-radius: 50%; background: var(--w); }
    @media (min-width: 960px) { .selector { display: none; } }
    .back { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px 0 10px;
      border-radius: 999px; background: var(--card); border: 1px solid var(--border); color: var(--text); text-decoration: none; font-weight: 600; }
  `,
})
export class WebPage {
  private readonly web = inject(WebDataService);
  private readonly extra = inject(WebExtraService);
  private readonly cuenta = inject(CuentaService);
  readonly site = input<string>('armamuebles');
  readonly vistaId = input<string>('resumen', { alias: 'vista' });

  protected readonly sitios = SITIOS;
  protected readonly s = computed<SiteId>(() => (SITE_IDS.includes(this.site() as SiteId) ? (this.site() as SiteId) : 'armamuebles'));
  protected readonly v = computed(() => vista(this.vistaId() as VistaId));
  protected readonly nombre = computed(() => `${sitio(this.s()).nombre} · ${sitio(this.s()).dominio}`);
  protected readonly color = computed(() => colorDe(this.v(), this.s()));
  protected readonly soft = computed(() => softDe(this.v(), this.s()));

  constructor() {
    effect(() => {
      const s = this.s();
      const recargar = this.cuenta.version() > 0;
      guardarUltimaWeb(s);
      void this.web.cargar(s, recargar);
      void this.extra.cargarWeb(s, recargar);
      void this.extra.cargarComun(recargar);
    });
  }
}
