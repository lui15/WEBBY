import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonIcon } from '@ionic/angular';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { WebExtraService } from '../../core/web-extra.service';
import { Flecha } from '../../shared/flecha';
import { SinConectar } from '../../shared/sin-conectar';

const VEREDICTO: Record<string, string> = { funciono: 'Funcionó', sin_efecto: 'Sin efecto', no_funciono: 'No funcionó' };

@Component({
  selector: 'app-vista-informe',
  imports: [SinConectar, Flecha, FormsModule, IonIcon],
  template: `
    @let inf = extra.informe();
    @if (inf === undefined) {
      <p class="muted">Cargando el informe…</p>
    } @else if (!inf || !w()) {
      <app-sin-conectar tipo="sin_datos" [color]="'--' + site()" [soft]="'--' + site() + '-soft'" titulo="Aún no hay informe diario"
        motivo="Se prepara cada día a las 7:00 (hora de Madrid) con lo de las 7:00 de ayer a las 7:00 de hoy. Puedes prepararlo ahora con el botón de abajo." />
    } @else {
      @let x = w()!;
      <header class="hero">
        <p class="cuando">{{ fechaLarga(inf.fecha) }} · de 7:00 a 7:00</p>
        <p class="resumen">{{ inf.contenido.resumen }}</p>
        @if (inf.enviado_at) {
          <p class="small ok"><ion-icon name="checkmark-circle-outline" aria-hidden="true" /> Enviado en PDF a {{ inf.enviado_a }} {{ ago(inf.enviado_at) }}</p>
        } @else if (inf.error) {
          <p class="small bad"><ion-icon name="alert-circle-outline" aria-hidden="true" /> No se envió por correo: {{ inf.error }}</p>
        }
      </header>

      <div class="grid-2">
        <section class="card">
          <h2 class="card-title">Visitas y presupuestos</h2>
          @if (x.ga) {
            <div class="fila"><span>Visitas</span><strong class="num">{{ x.ga.visitas }}</strong>
              <span class="cmp">ayer {{ x.ga.visitasAyer }} <app-flecha [ahora]="x.ga.visitas" [antes]="x.ga.visitasAyer" /></span>
              <span class="cmp">media 7 días {{ coma(x.ga.visitasMedia7) }} <app-flecha [ahora]="x.ga.visitas" [antes]="x.ga.visitasMedia7" /></span></div>
            <div class="fila"><span>Presupuestos</span><strong class="num">{{ x.ga.presupuestos }}</strong>
              <span class="cmp">ayer {{ x.ga.presupuestosAyer }} <app-flecha [ahora]="x.ga.presupuestos" [antes]="x.ga.presupuestosAyer" /></span>
              <span class="cmp">media 7 días {{ coma(x.ga.presupuestosMedia7) }} <app-flecha [ahora]="x.ga.presupuestos" [antes]="x.ga.presupuestosMedia7" /></span></div>
          } @else { <p class="muted">Analytics sin datos en esta ventana.</p> }
        </section>
        <section class="card">
          <h2 class="card-title">Google</h2>
          @if (x.gsc) {
            <p class="small muted">Último día disponible: {{ x.gsc.dia }}. {{ inf.contenido.notaGsc }}</p>
            <div class="fila"><span>Te vieron</span><strong class="num">{{ fmt(x.gsc.impresiones) }}</strong>
              <span class="cmp">día antes {{ x.gsc.impresionesAyer }} <app-flecha [ahora]="x.gsc.impresiones" [antes]="x.gsc.impresionesAyer" /></span>
              <span class="cmp">media 7 días {{ coma(x.gsc.impresionesMedia7) }} <app-flecha [ahora]="x.gsc.impresiones" [antes]="x.gsc.impresionesMedia7" /></span></div>
            <div class="fila"><span>Clics</span><strong class="num">{{ x.gsc.clics }}</strong>
              <span class="cmp">día antes {{ x.gsc.clicsAyer }} <app-flecha [ahora]="x.gsc.clics" [antes]="x.gsc.clicsAyer" /></span>
              <span class="cmp">media 7 días {{ coma(x.gsc.clicsMedia7) }} <app-flecha [ahora]="x.gsc.clics" [antes]="x.gsc.clicsMedia7" /></span></div>
          } @else { <p class="muted">Search Console sin datos.</p> }
        </section>
      </div>

      <div class="cols">
        <section class="card l bien"><h2 class="card-title">Lo que va bien</h2>
          @for (t of x.bien; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin datos suficientes hoy.</p> }</section>
        <section class="card l mal"><h2 class="card-title">Lo que va mal</h2>
          @for (t of x.mal; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin datos suficientes hoy.</p> }</section>
        <section class="card l hoy"><h2 class="card-title">Lo que toca hoy</h2>
          @for (t of x.hoy; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin tareas propuestas hoy.</p> }</section>
        <section class="card l"><h2 class="card-title">Propuestas</h2>
          @for (t of x.propuestas; track $index) { <p>{{ t }}</p> } @empty { <p class="muted">Sin propuestas hoy.</p> }</section>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2 class="card-title">Cambios en GitHub (24 horas)</h2>
          @for (c of x.cambios; track $index) {
            <p class="it">@if (c.enlace) { <a [href]="c.enlace" target="_blank" rel="noopener">{{ c.titulo }}</a> } @else { {{ c.titulo }} }
              @if (c.autor) { <span class="small muted"> · {{ c.autor }}</span> }</p>
          } @empty { <p class="muted">No hubo cambios.</p> }
        </section>
        <section class="card">
          <h2 class="card-title">Veredicto de cambios de hace 14 días</h2>
          @for (v of x.veredictos; track $index) {
            <p class="it"><span class="pill" [class]="'pill ' + v.veredicto">{{ veredicto(v.veredicto) }}</span> {{ v.titulo }}
              <span class="small muted">({{ v.metrica }}: {{ v.antes }} antes, {{ v.despues }} después)</span></p>
          } @empty { <p class="muted">Ningún cambio cumple 14 días hoy.</p> }
        </section>
        <section class="card">
          <h2 class="card-title">Ficha de Google y anuncios</h2>
          <p class="muted">Ficha: sin conectar (acceso a la API desde el 18 de enero).</p>
          <p class="muted">Anuncios: Google Ads sin conectar; hoy no se ha gastado nada desde Webby.</p>
          <p class="muted">Central de Solicitudes: {{ x.central ? x.central.ult24h + ' en 24 horas' : 'sin conectar' }}.</p>
        </section>
      </div>
    }

    <section class="card ajustes">
      <h2 class="card-title">Ajustes de envío</h2>
      <p class="small muted">Cada día a las 7:00, hora de Madrid (también con el cambio de hora). Llega como PDF adjunto, que no se puede editar.</p>
      <label for="em">Correo</label>
      <input id="em" type="email" autocomplete="email" [ngModel]="email()" (ngModelChange)="email.set($event)" />
      <label class="chk"><input type="checkbox" [ngModel]="activo()" (ngModelChange)="activo.set($event)" /> Enviar el informe cada mañana</label>
      <div class="btns">
        <button type="button" class="btn" (click)="guardar()">Guardar ajustes</button>
        <button type="button" class="btn btn-solid" (click)="enviar()" [disabled]="enviando()">
          {{ enviando() ? 'Preparando… (hasta 1 minuto)' : 'Preparar y enviar ahora' }}
        </button>
      </div>
      @if (msg()) { <p class="small" role="status">{{ msg() }}</p> }
      @if (extra.informes().length > 1) {
        <p class="small muted">Días anteriores:</p>
        <div class="dias">
          @for (d of extra.informes(); track d.fecha) {
            <button type="button" class="chip" [class.on]="d.fecha === extra.informe()?.fecha" (click)="extra.informeDe(d.fecha)">{{ d.fecha }}</button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .hero { padding: 22px; border-radius: var(--radius-card); background: var(--web-soft); border-left: 6px solid var(--web); }
    .cuando { margin: 0; color: var(--muted); font-size: 13px; }
    .resumen { margin: 6px 0 8px; font-family: var(--font-title); font-size: 21px; line-height: 1.35; font-weight: 600; }
    .ok { color: var(--up); display: flex; gap: 6px; align-items: center; margin: 0; }
    .bad { color: var(--down); display: flex; gap: 6px; align-items: center; margin: 0; }
    .fila { display: grid; grid-template-columns: 110px 60px 1fr 1fr; gap: 8px; align-items: center; padding: 10px 0; border-top: 1px solid var(--border); }
    .fila strong { font-size: 20px; }
    .cmp { font-size: 12px; color: var(--muted); display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
    @media (max-width: 560px) { .fila { grid-template-columns: 1fr auto; } .cmp { grid-column: 1 / -1; } }
    .cols { display: grid; grid-template-columns: 1fr; gap: var(--gap); }
    @media (min-width: 768px) { .cols { grid-template-columns: repeat(2, 1fr); } }
    @media (min-width: 1280px) { .cols { grid-template-columns: repeat(4, 1fr); } }
    .l p { margin: 8px 0 0; line-height: 1.5; }
    .bien { border-top: 4px solid var(--up); } .mal { border-top: 4px solid var(--down); } .hoy { border-top: 4px solid var(--web); }
    .it { margin: 8px 0 0; line-height: 1.5; }
    .it a { color: var(--text); }
    .pill.funciono { background: var(--soft-green); color: var(--up); }
    .pill.no_funciono { background: color-mix(in srgb, var(--down) 15%, var(--card)); color: var(--down); }
    .ajustes { display: flex; flex-direction: column; gap: 8px; }
    .ajustes label { font-size: 13px; font-weight: 600; }
    .ajustes input[type=email] { height: 48px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
    .chk { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 500 !important; }
    .chk input { width: 22px; height: 22px; }
    .btns { display: flex; flex-wrap: wrap; gap: 8px; }
    .dias { display: flex; gap: 6px; overflow-x: auto; }
    .chip { flex: none; min-height: 44px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; }
    .chip.on { border-color: var(--web); box-shadow: inset 0 0 0 1px var(--web); }
  `,
})
export class VistaInforme {
  readonly site = input.required<SiteId>();
  protected readonly extra = inject(WebExtraService);
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;
  protected readonly email = signal('');
  protected readonly activo = signal(true);
  protected readonly enviando = signal(false);
  protected readonly msg = signal<string | null>(null);

  protected readonly w = computed(() => this.extra.informe()?.contenido.webs.find((x) => x.id === this.site()) ?? null);

  constructor() {
    effect(() => {
      const a = this.extra.ajustesInforme();
      if (a) { this.email.set(a.email ?? ''); this.activo.set(a.activo); }
    });
  }

  protected async guardar(): Promise<void> {
    const err = await this.extra.guardarAjustesInforme({ email: this.email().trim(), hora: 7, activo: this.activo() });
    this.msg.set(err ?? 'Ajustes guardados.');
  }
  protected async enviar(): Promise<void> {
    this.enviando.set(true);
    const err = await this.extra.enviarInformeAhora();
    this.enviando.set(false);
    this.msg.set(err ?? 'Informe preparado y enviado a tu correo.');
  }
  protected veredicto(v: string): string { return VEREDICTO[v] ?? v; }
  protected coma(n: number): string { return String(n).replace('.', ','); }
  protected fechaLarga(f: string): string {
    const t = new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
}
