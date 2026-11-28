import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';
import { CuentaService } from '../core/cuenta.service';
import { fmt, timeAgo } from '../core/format';
import { WebExtraService } from '../core/web-extra.service';
import { Flecha } from '../shared/flecha';
import { PageHeader } from '../shared/page-header';

const VEREDICTO: Record<string, string> = { funciono: 'Funcionó', sin_efecto: 'Sin efecto', no_funciono: 'No funcionó' };

/** El informe diario de las 3 webs (de 7:00 a 7:00): el mismo que llega en PDF al correo. */
@Component({
  selector: 'app-informe',
  host: { class: 'ion-page' },
  imports: [IonContent, IonIcon, PageHeader, Flecha, FormsModule],
  template: `
    <ion-content>
      <app-page-header kicker="De las 7:00 de ayer a las 7:00 de hoy" title="Informe" [logo]="true" />
      <div class="page">
        <section class="pedir">
          <button type="button" class="btn btn-solid" (click)="pedir()" [disabled]="pidiendo()">
            <ion-icon name="refresh-outline" aria-hidden="true" [class.spin]="pidiendo()" />
            {{ pidiendo() ? 'Preparando el informe… (hasta 1 minuto)' : 'Pedir el informe ahora' }}
          </button>
          <span class="small muted">Lo prepara con los datos de este momento y te lo envía al correo.</span>
          @if (msg()) { <p class="small msg" role="status">{{ msg() }}</p> }
        </section>

        @let inf = extra.informe();
        @if (inf === undefined) {
          <p class="muted">Cargando…</p>
        } @else if (!inf) {
          <p class="muted">Aún no hay ningún informe. Pulsa «Pedir el informe ahora» o espera a las 7:00.</p>
        } @else {
          <header class="portada">
            <p class="cuando">{{ fechaLarga(inf.fecha) }}</p>
            <p class="res">{{ inf.contenido.resumen }}</p>
            @if (inf.enviado_at) {
              <p class="small ok"><ion-icon name="checkmark-circle-outline" aria-hidden="true" /> Enviado en PDF a {{ inf.enviado_a }} {{ ago(inf.enviado_at) }}.</p>
            } @else if (inf.error) {
              <p class="small bad"><ion-icon name="alert-circle-outline" aria-hidden="true" /> No se envió por correo: {{ inf.error }}</p>
            }
            <p class="small muted">{{ inf.contenido.notaGsc }}</p>
          </header>

          @for (w of inf.contenido.webs; track w.id) {
            <section class="web" [style.--w]="'var(--' + w.id + ')'" [style.--wt]="'var(--' + w.id + '-text)'" [style.--ws]="'var(--' + w.id + '-soft)'">
              <h2>{{ w.nombre }}</h2>
              <div class="datos">
                <div class="dato">
                  <span class="small muted">Visitas (7:00 a 7:00)</span>
                  @if (w.ga) {
                    <span class="num v">{{ w.ga.visitas }}</span>
                    <span class="cmp">frente a ayer ({{ w.ga.visitasAyer }}) <app-flecha [ahora]="w.ga.visitas" [antes]="w.ga.visitasAyer" /></span>
                    <span class="cmp">frente a la media de 7 días ({{ coma(w.ga.visitasMedia7) }}) <app-flecha [ahora]="w.ga.visitas" [antes]="w.ga.visitasMedia7" /></span>
                  } @else { <span class="muted">Sin datos</span> }
                </div>
                <div class="dato">
                  <span class="small muted">Presupuestos pedidos</span>
                  @if (w.ga) {
                    <span class="num v">{{ w.ga.presupuestos }}</span>
                    <span class="cmp">frente a ayer ({{ w.ga.presupuestosAyer }}) <app-flecha [ahora]="w.ga.presupuestos" [antes]="w.ga.presupuestosAyer" /></span>
                    <span class="cmp">frente a la media de 7 días ({{ coma(w.ga.presupuestosMedia7) }}) <app-flecha [ahora]="w.ga.presupuestos" [antes]="w.ga.presupuestosMedia7" /></span>
                  } @else { <span class="muted">Sin datos</span> }
                </div>
                <div class="dato">
                  <span class="small muted">Google, {{ w.gsc?.dia ?? 'sin datos' }}</span>
                  @if (w.gsc) {
                    <span class="num v">{{ fmt(w.gsc.impresiones) }} <small>te vieron</small></span>
                    <span class="cmp">{{ w.gsc.clics }} clics · media 7 días {{ coma(w.gsc.clicsMedia7) }} <app-flecha [ahora]="w.gsc.clics" [antes]="w.gsc.clicsMedia7" /></span>
                  } @else { <span class="muted">Sin datos</span> }
                </div>
              </div>

              <div class="listas">
                <div><h3>Lo que va bien</h3>@for (t of w.bien; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin datos suficientes hoy.</p> }</div>
                <div><h3>Lo que va mal</h3>@for (t of w.mal; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin datos suficientes hoy.</p> }</div>
                <div><h3>Lo que toca hoy</h3>@for (t of w.hoy; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Nada especial hoy.</p> }</div>
              </div>

              <div class="pie small">
                <span>Ficha de Google: sin conectar (desde el 18 de enero).</span>
                <span>Anuncios: Google Ads sin conectar{{ w.anuncios.topeDiario != null ? ' · tope ' + w.anuncios.topeDiario + ' €/día' : '' }}.</span>
                <span>Central: {{ w.central ? w.central.ult24h + ' solicitudes en 24 h' : 'sin conectar' }}.</span>
                <span>Cambios en GitHub: {{ w.cambios.length }}.</span>
                @for (v of w.veredictos; track $index) { <span>{{ veredicto(v.veredicto) }}: {{ v.titulo }}.</span> }
              </div>
            </section>
          }
        }

        <section class="ajustes">
          <h2>Envío por correo</h2>
          <p class="small muted">Cada día a las 7:00, hora de Madrid (también con el cambio de hora), en PDF que no se puede editar.</p>
          <label for="em">Correo</label>
          <input id="em" type="email" autocomplete="email" [ngModel]="email()" (ngModelChange)="email.set($event)" />
          <label class="chk"><input type="checkbox" [ngModel]="activo()" (ngModelChange)="activo.set($event)" /> Enviármelo cada mañana</label>
          <button type="button" class="btn" (click)="guardar()">Guardar</button>
          @if (extra.informes().length > 1) {
            <p class="small muted">Informes anteriores</p>
            <div class="dias">
              @for (d of extra.informes(); track d.fecha) {
                <button type="button" class="chip" [class.on]="d.fecha === extra.informe()?.fecha" (click)="extra.informeDe(d.fecha)">{{ d.fecha }}</button>
              }
            </div>
          }
        </section>
      </div>
    </ion-content>
  `,
  styles: `
    .pedir { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
    .pedir .btn { min-height: 52px; }
    .msg { flex-basis: 100%; margin: 0; }
    .spin { animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .portada { padding: 8px 0 4px; }
    .cuando { margin: 0; color: var(--muted); }
    .res { margin: 6px 0 10px; font-family: var(--font-title); font-size: clamp(20px, 3vw, 26px); line-height: 1.3; font-weight: 600; max-width: 34ch; }
    .ok { color: var(--up); display: flex; gap: 6px; align-items: center; margin: 0 0 4px; }
    .bad { color: var(--down); display: flex; gap: 6px; align-items: center; margin: 0 0 4px; }
    .web { margin-top: 18px; padding: 22px; border-radius: 24px; background: var(--card); border: 1px solid var(--border); box-shadow: inset 6px 0 0 var(--w); }
    h2 { margin: 0 0 14px; font-family: var(--font-title); font-size: 22px; letter-spacing: -0.01em; }
    .web h2 { color: var(--wt); }
    .datos { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
    .dato { display: flex; flex-direction: column; gap: 3px; }
    .v { font-size: 30px; line-height: 1.1; }
    .v small { font-family: var(--font-body); font-size: 13px; font-weight: 500; color: var(--muted); }
    .cmp { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
    .listas { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 18px; padding: 16px 0; }
    h3 { margin: 0 0 6px; font-size: 14px; }
    .listas p { margin: 0 0 6px; line-height: 1.5; }
    .pie { display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--muted); border-top: 1px solid var(--border); padding-top: 12px; }
    .ajustes { display: flex; flex-direction: column; gap: 8px; margin-top: 26px; padding-top: 22px; border-top: 1px solid var(--border); max-width: 520px; }
    .ajustes h2 { margin: 0; }
    .ajustes p { margin: 0; }
    label { font-size: 13px; font-weight: 600; }
    input[type=email] { height: 48px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; }
    .chk { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 500; }
    .chk input { width: 22px; height: 22px; }
    .ajustes .btn { align-self: flex-start; }
    .dias { display: flex; gap: 6px; flex-wrap: wrap; }
    .chip { min-height: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; }
    .chip.on { border-color: var(--text); }
  `,
})
export class InformePage {
  protected readonly extra = inject(WebExtraService);
  private readonly cuenta = inject(CuentaService);
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly email = signal('');
  protected readonly activo = signal(true);
  protected readonly pidiendo = signal(false);
  protected readonly msg = signal<string | null>(null);

  constructor() {
    effect(() => void this.extra.cargarComun(this.cuenta.version() > 0));
    effect(() => {
      const a = this.extra.ajustesInforme();
      if (a) { this.email.set(a.email ?? ''); this.activo.set(a.activo); }
    });
  }

  protected async pedir(): Promise<void> {
    this.pidiendo.set(true);
    const err = await this.extra.enviarInformeAhora();
    this.pidiendo.set(false);
    this.msg.set(err ?? 'Hecho: el informe está abajo y te lo he enviado al correo.');
  }
  protected async guardar(): Promise<void> {
    const err = await this.extra.guardarAjustesInforme({ email: this.email().trim(), hora: 7, activo: this.activo() });
    this.msg.set(err ?? 'Guardado.');
  }
  protected veredicto(v: string): string { return VEREDICTO[v] ?? v; }
  protected coma(n: number): string { return String(n).replace('.', ','); }
  protected fechaLarga(f: string): string {
    const t = new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
}
