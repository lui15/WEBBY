import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonApp, IonIcon, IonRouterOutlet } from '@ionic/angular';
import { filter, map } from 'rxjs';
import { DataService } from './core/data.service';
import { HuellaService } from './core/huella.service';
import { SiteId } from './core/models';
import { SupabaseService } from './core/supabase.service';
import { SITE_IDS, VISTAS, colorDe, softDe, ultimaWeb } from './core/vistas';
import { AppLogo } from './shared/app-logo';

interface Enlace { path: string; label: string; icon: string }

/**
 * Armazón de la app.
 * Ordenador: menú lateral fijo con «General» y la sección «Webs» (cada web despliega sus 9 vistas).
 * Móvil: barra inferior con Resumen, Google, Anuncios, Historial y «Más»; el selector de web va arriba (en cada vista).
 */
@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet, IonIcon, RouterLink, RouterLinkActive, AppLogo],
  template: `
    <ion-app>
      @if (sb.session() && !huella.bloqueada()) {
        <!-- Menú lateral (ordenador) -->
        <nav class="side" aria-label="Menú">
          <p class="brand"><app-logo [size]="36" /><span class="num">Webby</span></p>

          <p class="grp">General</p>
          @for (e of general; track e.path) {
            <a class="item" [routerLink]="e.path" routerLinkActive="on" #r="routerLinkActive" [attr.aria-current]="r.isActive ? 'page' : null">
              <ion-icon [name]="e.icon" aria-hidden="true" /><span>{{ e.label }}</span>
              @if (e.path === '/agentes' && data.unreadAvisos() > 0) { <span class="count">{{ data.unreadAvisos() }}</span> }
            </a>
          }

          <p class="grp">Webs</p>
          @for (s of sites; track s) {
            @let info = data.site(s);
            <a class="item web" [routerLink]="['/web', s, 'resumen']" [class.on]="web() === s"
               [style.--w]="'var(--' + s + ')'" [attr.aria-expanded]="web() === s">
              <span class="wdot"></span><span>{{ info.nombre }}</span>
              @if (pendientes(s) > 0) { <span class="count" [attr.aria-label]="pendientes(s) + ' propuestas pendientes'">{{ pendientes(s) }}</span> }
            </a>
            @if (web() === s) {
              <div class="sub">
                @for (v of vistas; track v.id) {
                  <a class="subitem" [routerLink]="['/web', s, v.id]" [class.on]="vista() === v.id"
                     [attr.aria-current]="vista() === v.id ? 'page' : null"
                     [style.--c]="'var(' + color(v.id, s) + ')'" [style.--sft]="'var(' + soft(v.id, s) + ')'">
                    <span class="sico"><ion-icon [name]="v.icon" aria-hidden="true" /></span>{{ v.nombre }}
                  </a>
                }
              </div>
            }
          }
        </nav>

        <!-- Barra inferior (móvil) -->
        <nav class="bottom" aria-label="Secciones de la web">
          @for (v of barra; track v.id) {
            <a class="tab" [routerLink]="['/web', webActual(), v.id]" [class.on]="vista() === v.id"
               [attr.aria-current]="vista() === v.id ? 'page' : null" [style.--c]="'var(' + color(v.id, webActual()) + ')'">
              <ion-icon [name]="v.icon" aria-hidden="true" /><span>{{ v.nombre }}</span>
            </a>
          }
          <button type="button" class="tab" [class.on]="mas() || esMas()" (click)="mas.set(!mas())" [attr.aria-expanded]="mas()">
            <ion-icon name="ellipsis-horizontal-outline" aria-hidden="true" /><span>Más</span>
            @if (data.notifications() > 0) { <span class="dotr" aria-hidden="true"></span> }
          </button>
        </nav>

        @if (mas()) {
          <div class="veil" (click)="mas.set(false)" aria-hidden="true"></div>
          <section class="sheet" role="dialog" aria-label="Más secciones">
            <p class="grp">{{ data.site(webActual()).nombre }}</p>
            <div class="sgrid">
              @for (v of resto; track v.id) {
                <a class="tile" [routerLink]="['/web', webActual(), v.id]" (click)="mas.set(false)"
                   [style.--c]="'var(' + color(v.id, webActual()) + ')'" [style.--sft]="'var(' + soft(v.id, webActual()) + ')'">
                  <span class="sico"><ion-icon [name]="v.icon" aria-hidden="true" /></span>
                  <span><strong>{{ v.nombre }}</strong><span class="small muted">{{ v.ayuda }}</span></span>
                </a>
              }
            </div>
            <p class="grp">General</p>
            <div class="sgrid">
              @for (e of general; track e.path) {
                <a class="tile" [routerLink]="e.path" (click)="mas.set(false)" style="--c: var(--text); --sft: var(--track)">
                  <span class="sico"><ion-icon [name]="e.icon" aria-hidden="true" /></span><strong>{{ e.label }}</strong>
                </a>
              }
            </div>
          </section>
        }
      }
      <div class="main">
        <ion-router-outlet />
      </div>
    </ion-app>
  `,
  styles: `
    ion-app { flex-direction: column; }
    .main { position: relative; flex: 1; min-height: 0; }
    .side { display: none; }
    .grp { margin: 18px 12px 6px; font-size: 13px; font-weight: 700; color: var(--muted); }
    .count { margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--badge); color: #fff; font-size: 11px; font-weight: 700; line-height: 20px; text-align: center; }

    /* Móvil: barra inferior */
    .bottom {
      order: 2; display: flex; background: var(--nav); border-top: 1px solid var(--border);
      padding: 4px 4px calc(4px + var(--sab, 0px)); position: relative; z-index: 20;
    }
    .tab {
      flex: 1; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      color: var(--muted); text-decoration: none; font-size: 11px; font-weight: 600; border: 0; background: none; border-radius: 12px; position: relative; cursor: pointer;
    }
    .tab ion-icon { font-size: 22px; }
    .tab.on { color: var(--c, var(--text)); }
    .tab.on::before { content: ''; position: absolute; top: 2px; width: 28px; height: 3px; border-radius: 2px; background: var(--c, var(--text)); }
    .dotr { position: absolute; top: 8px; right: calc(50% - 16px); width: 9px; height: 9px; border-radius: 50%; background: var(--badge); border: 2px solid var(--nav); }
    .veil { position: fixed; inset: 0; z-index: 18; background: rgb(0 0 0 / .35); }
    .sheet {
      position: fixed; left: 0; right: 0; bottom: calc(64px + var(--sab, 0px)); z-index: 19; max-height: 70vh; overflow-y: auto;
      background: var(--card); border-radius: 22px 22px 0 0; padding: 6px 16px 16px; box-shadow: 0 -12px 40px rgb(0 0 0 / .2);
    }
    .sgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .tile {
      display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 10px; border-radius: 16px;
      background: var(--bg); color: var(--text); text-decoration: none; font-size: 13px;
    }
    .tile span:last-child { display: flex; flex-direction: column; min-width: 0; }
    .sico { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--sft); color: var(--c); font-size: 18px; }

    /* Ordenador: menú lateral fijo */
    @media (min-width: 960px) {
      ion-app { flex-direction: row; }
      .bottom, .sheet, .veil { display: none; }
      .side {
        display: flex; flex-direction: column; gap: 2px; width: 260px; flex: none; padding: 20px 12px; overflow-y: auto;
        background: var(--nav); border-right: 1px solid var(--border);
      }
      .brand { display: flex; align-items: center; gap: 10px; margin: 0 12px 6px; font-size: 22px; }
      .item {
        display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; border-radius: 12px;
        color: var(--text); text-decoration: none; font-weight: 600;
      }
      .item ion-icon { font-size: 20px; color: var(--muted); }
      .item:hover { background: var(--track); }
      .item.on { background: var(--track); }
      .wdot { width: 12px; height: 12px; border-radius: 4px; background: var(--w); flex: none; }
      .web.on { box-shadow: inset 3px 0 0 var(--w); }
      .sub { display: flex; flex-direction: column; gap: 2px; margin: 2px 0 8px 14px; padding-left: 10px; border-left: 1px solid var(--border); }
      .subitem {
        display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 8px; border-radius: 10px;
        color: var(--text); text-decoration: none; font-size: 13px; font-weight: 500;
      }
      .subitem .sico { width: 28px; height: 28px; font-size: 16px; border-radius: 8px; }
      .subitem:hover { background: var(--track); }
      .subitem.on { background: var(--sft); font-weight: 700; }
    }
  `,
})
export class App {
  protected readonly data = inject(DataService);
  protected readonly sb = inject(SupabaseService);
  protected readonly huella = inject(HuellaService);
  private readonly router = inject(Router);

  protected readonly sites: SiteId[] = SITE_IDS;
  protected readonly vistas = VISTAS;
  protected readonly barra = VISTAS.filter((v) => v.enBarra);
  protected readonly resto = VISTAS.filter((v) => !v.enBarra);
  protected readonly general: Enlace[] = [
    { path: '/inicio', label: 'Las 3 webs', icon: 'home-outline' },
    { path: '/agentes', label: 'Agentes', icon: 'people-outline' },
    { path: '/webs', label: 'Comparar y Google', icon: 'bar-chart-outline' },
    { path: '/informes', label: 'Informes semanales', icon: 'document-text-outline' },
  ];
  protected readonly mas = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => (e as NavigationEnd).urlAfterRedirects)),
    { initialValue: this.router.url },
  );
  /** Web abierta ahora (si estás dentro de /web/...). */
  protected readonly web = computed<SiteId | null>(() => {
    const m = /^\/web\/([^/]+)/.exec(this.url());
    return m && SITE_IDS.includes(m[1] as SiteId) ? (m[1] as SiteId) : null;
  });
  protected readonly webActual = computed<SiteId>(() => this.web() ?? ultimaWeb());
  protected readonly vista = computed(() => /^\/web\/[^/]+\/([^/?]+)/.exec(this.url())?.[1] ?? null);
  protected readonly esMas = computed(() => !this.web() || this.resto.some((v) => v.id === this.vista()));

  protected color(v: string, s: SiteId): string { return colorDe(this.vistas.find((x) => x.id === v)!, s); }
  protected soft(v: string, s: SiteId): string { return softDe(this.vistas.find((x) => x.id === v)!, s); }
  protected pendientes(s: SiteId): number {
    return this.data.proposals().filter((p) => p.siteId === s && p.estado === 'pendiente').length;
  }
}
