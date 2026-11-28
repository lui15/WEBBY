import { Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { CuentaService } from '../core/cuenta.service';
import { timeAgo } from '../core/format';
import { HuellaService } from '../core/huella.service';
import { SupabaseService } from '../core/supabase.service';
import { PageHeader } from '../shared/page-header';

/** Conexiones y cuenta: Google, huella y cerrar sesión. */
@Component({
  selector: 'app-ajustes',
  host: { class: 'ion-page' },
  imports: [IonContent, IonIcon, PageHeader],
  template: `
    <ion-content>
      <app-page-header title="Ajustes" [logo]="true" />
      <div class="page">
        <section class="bloque">
          <h2>Google</h2>
          @switch (cuenta.google().estado) {
            @case ('conectado') {
              <p class="ok"><ion-icon name="checkmark-circle-outline" aria-hidden="true" /> Conectado: Search Console y Analytics de las 3 webs.</p>
              @if (cuenta.google().ultimaSync) { <p class="small muted">Datos traídos {{ ago(cuenta.google().ultimaSync!) }}. Se actualizan solos cada mañana.</p> }
              @if (cuenta.google().error) { <p class="small bad">{{ cuenta.google().error }}</p> }
            }
            @case ('sin_conectar') { <p class="bad">Webby no está conectado con Google.</p> }
            @default { <p class="muted">Comprobando…</p> }
          }
          <p class="small muted">Para que el informe te llegue al correo, Google tiene que darle a Webby el permiso «Enviar correo en tu nombre». Si aún no lo diste, vuelve a conectar y marca todas las casillas.</p>
          <button type="button" class="btn" (click)="conectar()">{{ cuenta.google().estado === 'conectado' ? 'Volver a conectar con Google' : 'Conectar con Google' }}</button>
        </section>

        <section class="bloque">
          <h2>Entrar con huella</h2>
          @if (huella.activada()) {
            <p class="ok"><ion-icon name="finger-print-outline" aria-hidden="true" /> Activada en este dispositivo.</p>
            <button type="button" class="btn" (click)="huella.desactivar()">Desactivar</button>
          } @else {
            <p class="small muted">Entra sin escribir la contraseña. Tu huella no sale de este dispositivo.</p>
            <button type="button" class="btn" (click)="activarHuella()">Activar en este dispositivo</button>
          }
        </section>

        <section class="bloque">
          <h2>Sesión</h2>
          <button type="button" class="btn" (click)="salir()">Cerrar sesión</button>
        </section>
        @if (msg()) { <p class="small" role="status">{{ msg() }}</p> }
      </div>
    </ion-content>
  `,
  styles: `
    .bloque { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 20px 0; border-top: 1px solid var(--border); max-width: 640px; }
    .bloque:first-child { border-top: 0; }
    h2 { margin: 0; font-family: var(--font-title); font-size: 20px; }
    p { margin: 0; line-height: 1.5; }
    .ok { color: var(--up); display: flex; gap: 6px; align-items: center; }
    .bad { color: var(--down); }
  `,
})
export class AjustesPage {
  protected readonly cuenta = inject(CuentaService);
  protected readonly huella = inject(HuellaService);
  private readonly sb = inject(SupabaseService);
  private readonly router = inject(Router);
  protected readonly ago = timeAgo;
  protected readonly msg = signal<string | null>(null);
  /** ?google=ok|cancelado|error al volver de Google. */
  readonly google = input<string>();

  constructor() {
    effect(() => {
      const g = this.google();
      if (!g) return;
      if (g === 'ok') { this.msg.set('Google conectado. Trayendo tus datos…'); void this.cuenta.cargarEstado(); void this.cuenta.actualizar(); }
      else this.msg.set(g === 'cancelado' ? 'Cancelaste la conexión con Google.' : 'Google no dejó conectar. Vuelve a intentarlo.');
      this.router.navigate([], { queryParams: {}, replaceUrl: true });
    });
  }

  protected async conectar(): Promise<void> { this.msg.set(await this.cuenta.conectarGoogle('/ajustes')); }
  protected async activarHuella(): Promise<void> {
    const err = await this.huella.activar();
    this.msg.set(err ?? 'Huella activada.');
  }
  protected async salir(): Promise<void> {
    await this.sb.signOut();
    this.router.navigateByUrl('/entrar', { replaceUrl: true });
  }
}
