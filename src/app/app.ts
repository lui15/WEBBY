import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonApp, IonIcon, IonRouterOutlet } from '@ionic/angular';
import { filter, map } from 'rxjs';
import { CuentaService } from './core/cuenta.service';
import { HuellaService } from './core/huella.service';
import { SiteId } from './core/models';
import { SITIOS } from './core/sitios';
import { SupabaseService } from './core/supabase.service';
import { SITE_IDS, VISTAS, colorDe, softDe, ultimaWeb } from './core/vistas';
import { AppLogo } from './shared/app-logo';

/**
 * Armazón de Webby.
 * Ordenador: menú lateral fijo (Las 3 webs, Informe, cada web con sus vistas, Ajustes).
 * Móvil: barra inferior (3 webs, Informe, Resumen, Google, Más); el selector de web va arriba en cada vista.
 */
@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet, IonIcon, RouterLink, RouterLinkActive, AppLogo],
  template: `
    <ion-app>
      @if (sb.session() && !huella.bloqueada()) {
        <nav class="side" aria-label="Menú">
          <a class="brand" routerLink="/"><app-logo [size]="34" /><span>Webby</span></a>

          <a class="item" routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">
            <ion-icon name="layers-outline" aria-hidden="true" /><span>Las 3 webs</span>
          </a>
          <a class="item" routerLink="/informe" routerLinkActive="on">
            <ion-icon name="today-outline" aria-hidden="true" /><span>Informe</span>
          </a>

          <p class="grp">Webs</p>
          @for (s of sitios; track s.id) {
            <a class="item web" [routerLink]="['/web', s.id, 'resumen']" [class.on]="web() === s.id" [style.--w]="'var(--' + s.id + ')'">
              <span class="wdot"></span><span>{{ s.nombre }}</span>
            </a>
            @if (web() === s.id) {
              <div class="sub">
                @for (v of vistas; track v.id) {
                  <a class="subitem" [routerLink]="['/web', s.id, v.id]" [class.on]="vista() === v.id"
                     [attr.aria-current]="vista() === v.id ? 'page' : null" [style.--c]="'var(' + color(v.id, s.id) + ')'">
                    <ion-icon [name]="v.icon" aria-hidden="true" />{{ v.nombre }}
                  </a>
                }
              </div>
            }
          }
          <span class="flex"></span>
          <a class="item" routerLink="/ajustes" routerLinkActive="on">
            <ion-icon name="settings-outline" aria-hidden="true" /><span>Ajustes</span>
          </a>
        </nav>

        <nav class="bottom" aria-label="Secciones">
          <a class="tab" routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">
            <ion-icon name="layers-outline" aria-hidden="true" /><span>3 webs</span>
          </a>
          <a class="tab" routerLink="/informe" routerLinkActive="on">
            <ion-icon name="today-outline" aria-hidden="true" /><span>Informe</span>
          </a>
          <a class="tab" [routerLink]="['/web', webActual(), 'resumen']" [class.on]="vista() === 'resumen'" [style.--c]="'var(--' + webActual() + ')'">
            <ion-icon name="grid-outline" aria-hidden="true" /><span>Resumen</span>
          </a>
          <a class="tab" [routerLink]="['/web', webActual(), 'google']" [class.on]="vista() === 'google'" style="--c: var(--sec-google)">
            <ion-icon name="search-outline" aria-hidden="true" /><span>Google</span>
          </a>
          <button type="button" class="tab" [class.on]="mas() || esMas()" (click)="mas.set(!mas())" [attr.aria-expanded]="mas()">
            <ion-icon name="ellipsis-horizontal-outline" aria-hidden="true" /><span>Más</span>
          </button>
        </nav>

        @if (mas()) {
          <div class="veil" (click)="mas.set(false)" aria-hidden="true"></div>
          <section class="sheet" role="dialog" aria-label="Más secciones">
            <p class="grp">{{ nombre(webActual()) }}</p>
            @for (v of resto; track v.id) {
              <a class="row" [routerLink]="['/web', webActual(), v.id]" (click)="mas.set(false)" [style.--c]="'var(' + color(v.id, webActual()) + ')'">
                <ion-icon [name]="v.icon" aria-hidden="true" />{{ v.nombre }}
              </a>
            }
            <a class="row" routerLink="/ajustes" (click)="mas.set(false)" style="--c: var(--muted)">
              <ion-icon name="settings-outline" aria-hidden="true" />Ajustes
            </a>
          </section>
        }
      }
      <div class="main"><ion-router-outlet /></div>
    </ion-app>
  `,
  styles: `
    ion-app { flex-direction: column; }
    .main { position: relative; flex: 1; min-height: 0; }
    .side { display: none; }
    .grp { margin: 22px 12px 6px; font-size: 13px; font-weight: 600; color: var(--muted); }

    .bottom { order: 2; display: flex; background: var(--nav); border-top: 1px solid var(--border); padding: 4px 4px calc(4px + var(--sab, 0px)); position: relative; z-index: 20; }
    .tab { flex: 1; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      color: var(--muted); text-decoration: none; font-size: 11px; font-weight: 600; border: 0; background: none; cursor: pointer; }
    .tab ion-icon { font-size: 22px; }
    .tab.on { color: var(--c, var(--text)); }
    .veil { position: fixed; inset: 0; z-index: 18; background: rgb(0 0 0 / .35); }
    .sheet { position: fixed; left: 0; right: 0; bottom: calc(64px + var(--sab, 0px)); z-index: 19; background: var(--card);
      border-radius: 22px 22px 0 0; padding: 4px 12px 14px; box-shadow: 0 -12px 40px rgb(0 0 0 / .2); }
    .row { display: flex; align-items: center; gap: 14px; min-height: 52px; padding: 0 10px; border-radius: 12px; color: var(--text); text-decoration: none; font-weight: 600; }
    .row ion-icon { font-size: 20px; color: var(--c); }

    @media (min-width: 960px) {
      ion-app { flex-direction: row; }
      .bottom, .sheet, .veil { display: none; }
      .side { display: flex; flex-direction: column; gap: 2px; width: 248px; flex: none; padding: 18px 12px; overflow-y: auto; background: var(--nav); border-right: 1px solid var(--border); }
      .brand { display: flex; align-items: center; gap: 10px; margin: 0 8px 16px; color: var(--text); text-decoration: none; font-family: var(--font-title); font-weight: 700; font-size: 20px; }
      .item { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; border-radius: 12px; color: var(--text); text-decoration: none; font-weight: 600; }
      .item ion-icon { font-size: 20px; color: var(--muted); }
      .item:hover, .item.on { background: var(--track); }
      .wdot { width: 10px; height: 10px; border-radius: 50%; background: var(--w); flex: none; margin: 0 5px; }
      .sub { display: flex; flex-direction: column; margin: 2px 0 8px 22px; }
      .subitem { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 10px; border-radius: 10px; color: var(--muted); text-decoration: none; font-size: 14px; font-weight: 500; }
      .subitem ion-icon { font-size: 17px; color: var(--c); }
      .subitem:hover { background: var(--track); color: var(--text); }
      .subitem.on { color: var(--text); font-weight: 700; background: var(--track); }
      .flex { flex: 1; }
    }
  `,
})
export class App {
  protected readonly sb = inject(SupabaseService);
  protected readonly huella = inject(HuellaService);
  private readonly cuenta = inject(CuentaService);
  private readonly router = inject(Router);

  protected readonly sitios = SITIOS;
  protected readonly vistas = VISTAS;
  protected readonly resto = VISTAS.filter((v) => v.id !== 'resumen' && v.id !== 'google');
  protected readonly mas = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => (e as NavigationEnd).urlAfterRedirects)),
    { initialValue: this.router.url },
  );
  protected readonly web = computed<SiteId | null>(() => {
    const m = /^\/web\/([^/]+)/.exec(this.url());
    return m && SITE_IDS.includes(m[1] as SiteId) ? (m[1] as SiteId) : null;
  });
  protected readonly webActual = computed<SiteId>(() => this.web() ?? ultimaWeb());
  protected readonly vista = computed(() => /^\/web\/[^/]+\/([^/?]+)/.exec(this.url())?.[1] ?? null);
  protected readonly esMas = computed(() => this.resto.some((v) => v.id === this.vista()) || this.url().startsWith('/ajustes'));

  constructor() {
    effect(() => { if (this.sb.session()) void this.cuenta.cargarEstado(); });
  }

  protected nombre(s: SiteId): string { return SITIOS.find((x) => x.id === s)!.nombre; }
  protected color(v: string, s: SiteId): string { return colorDe(VISTAS.find((x) => x.id === v)!, s); }
  protected soft(v: string, s: SiteId): string { return softDe(VISTAS.find((x) => x.id === v)!, s); }
}
