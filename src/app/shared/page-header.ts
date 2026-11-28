import { Component, inject, input, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { CuentaService } from '../core/cuenta.service';
import { AppLogo } from './app-logo';
import { ThemeToggle } from './theme-toggle';

/** Cabecera de cada pantalla: título, botón Actualizar y modo claro/oscuro. */
@Component({
  selector: 'app-page-header',
  imports: [IonIcon, ThemeToggle, AppLogo],
  template: `
    <header class="head">
      @if (logo()) { <app-logo class="logo" [size]="40" /> }
      <div class="titles">
        @if (kicker()) { <p class="kicker">{{ kicker() }}</p> }
        <h1>{{ title() }}</h1>
      </div>
      <div class="actions">
        <button type="button" class="round" (click)="actualizar()" [disabled]="cuenta.actualizando()"
                [attr.aria-label]="cuenta.actualizando() ? 'Actualizando datos' : 'Actualizar los datos ahora'" title="Actualizar ahora">
          <ion-icon name="refresh-outline" aria-hidden="true" [class.spin]="cuenta.actualizando()" />
        </button>
        <app-theme-toggle />
      </div>
      @if (msg()) { <p class="toast" role="status">{{ msg() }}</p> }
    </header>
  `,
  styles: `
    .head { position: relative; display: flex; align-items: center; gap: 12px; padding: 20px var(--gutter) 6px; max-width: 1200px; margin: 0 auto; }
    .logo { flex: none; }
    @media (min-width: 960px) { .logo { display: none; } }
    .titles { flex: 1; min-width: 0; }
    .kicker { margin: 0 0 2px; font-size: 13px; color: var(--muted); }
    h1 { margin: 0; font-family: var(--font-title); font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
    .actions { display: flex; gap: 8px; }
    .round { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border); background: var(--card); color: var(--text); display: grid; place-items: center; cursor: pointer; font-size: 20px; }
    .spin { animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .toast { position: absolute; right: var(--gutter); top: 70px; z-index: 30; margin: 0; max-width: min(360px, calc(100vw - 32px));
      padding: 10px 14px; border-radius: 12px; background: var(--sel-bg); color: var(--sel-text); font-size: 13px; box-shadow: 0 6px 24px rgb(0 0 0 / .18); }
  `,
})
export class PageHeader {
  readonly kicker = input('');
  readonly title = input.required<string>();
  readonly logo = input(false);
  protected readonly cuenta = inject(CuentaService);
  protected readonly msg = signal<string | null>(null);

  protected async actualizar(): Promise<void> {
    const err = await this.cuenta.actualizar();
    this.msg.set(err ?? 'Datos actualizados.');
    setTimeout(() => this.msg.set(null), 4000);
  }
}
