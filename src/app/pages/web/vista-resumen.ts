import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { DataService } from '../../core/data.service';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { PERIODO, WebDataService } from '../../core/web-data.service';
import { ActionList } from '../../shared/action-list';
import { MetricCard } from '../../shared/metric-card';
import { WeeklyChart } from '../../shared/weekly-chart';
import { WebExtraService } from '../../core/web-extra.service';
import { AgentAvatar } from '../../shared/agent-avatar';

@Component({
  selector: 'app-vista-resumen',
  imports: [MetricCard, WeeklyChart, ActionList, RouterLink, IonIcon, AgentAvatar],
  template: `
    @let d = web.datos(site());
    @if (web.error()) { <p class="err" role="alert">{{ web.error() }}</p> }
    @if (!d) {
      <p class="muted">Cargando los datos de {{ data.site(site()).nombre }}…</p>
    } @else {
      <!-- El embudo de la web: de verte en Google a pedirte presupuesto -->
      <section class="embudo" [attr.aria-label]="'Embudo de los últimos ' + periodo + ' días'">
        <div class="paso">
          <span class="num n">{{ fmt(d.actual.impresiones) }}</span>
          <span class="l">te vieron en Google</span>
        </div>
        <span class="sep" aria-hidden="true"><ion-icon name="chevron-forward-outline" /></span>
        <div class="paso">
          <span class="num n">{{ fmt(d.actual.sesiones) }}</span>
          <span class="l">entraron en tu web</span>
        </div>
        <span class="sep" aria-hidden="true"><ion-icon name="chevron-forward-outline" /></span>
        <div class="paso fin">
          <span class="num n">{{ fmt(d.actual.presupuestos) }}</span>
          <span class="l">pidieron presupuesto</span>
        </div>
        <p class="lectura">
          @if (d.actual.impresiones) {
            De cada 1.000 personas que te ven en Google, {{ porMil(d.actual.sesiones, d.actual.impresiones) }} entran y {{ porMil(d.actual.presupuestos, d.actual.impresiones) }} te piden presupuesto.
          } @else { Google aún no enseña esta web. }
          @if (extra.central()?.conectado) {
            Tu Central de Solicitudes recibió {{ extra.central()!.porWeb[site()].ult28 }} solicitudes de esta web en 28 días.
          }
        </p>
      </section>

      <p class="periodo small muted">
        Últimos {{ periodo }} días · Google hasta el {{ fecha(d.gscHasta) }} (llega con 2-3 días de retraso) · Analytics hasta el {{ fecha(d.gaHasta) }}.
        Las flechas comparan con los {{ periodo }} días anteriores.
      </p>

      <div class="cards">
        <app-metric-card label="Clics desde Google" icon="search-outline" color="--sec-google" soft="--sec-google-soft"
          [link]="['/web', site(), 'google']" [estado]="d.gscHasta ? 'ok' : 'sin_datos'"
          [value]="fmt(d.actual.clics)" [ahora]="d.actual.clics" [antes]="d.anterior.clics"
          [frase]="d.gscHasta ? fmt(d.actual.impresiones) + ' personas te vieron en Google y ' + fmt(d.actual.clics) + ' hicieron clic.' : 'Search Console aún no ha dado datos de esta web.'" />

        <app-metric-card label="Visitas a la web" icon="analytics-outline" color="--sec-visitas" soft="--sec-visitas-soft"
          [link]="['/web', site(), 'visitas']" [estado]="d.gaHasta ? 'ok' : 'sin_datos'"
          [value]="fmt(d.actual.sesiones)" [ahora]="d.actual.sesiones" [antes]="d.anterior.sesiones"
          [frase]="fmt(d.actual.usuarios) + ' personas distintas entraron en tu web ' + fmt(d.actual.sesiones) + ' veces.'" />

        <app-metric-card label="Presupuestos pedidos" icon="checkmark-circle-outline" [color]="'--' + site()" [soft]="'--' + site() + '-soft'"
          [link]="['/web', site(), 'visitas']" [estado]="d.gaHasta ? 'ok' : 'sin_datos'"
          [value]="fmt(d.actual.presupuestos)" [ahora]="d.actual.presupuestos" [antes]="d.anterior.presupuestos"
          [frase]="'Veces que alguien envió el formulario, pulsó llamar o abrió WhatsApp.'" />

        <app-metric-card label="Posición media en Google" icon="podium-outline" color="--sec-google" soft="--sec-google-soft"
          [link]="['/web', site(), 'google']" [estado]="d.actual.posicion ? 'ok' : 'sin_datos'" [menosEsMejor]="true"
          [value]="d.actual.posicion ? d.actual.posicion.toFixed(1).replace('.', ',') : ''" [ahora]="d.actual.posicion" [antes]="d.anterior.posicion"
          [frase]="d.actual.posicion ? 'De media sales en el puesto ' + d.actual.posicion.toFixed(0) + ' (página ' + pagina(d.actual.posicion) + ' de Google). Cuanto más bajo, mejor.' : 'Sin búsquedas en este periodo.'" />

        <app-metric-card label="Central de Solicitudes" icon="checkmark-circle-outline" [color]="'--' + site()" [soft]="'--' + site() + '-soft'"
          [estado]="extra.central()?.conectado ? 'ok' : 'sin_conectar'"
          [value]="'' + (extra.central()?.porWeb?.[site()]?.ult28 ?? '')"
          [ahora]="extra.central()?.porWeb?.[site()]?.ult28 ?? null" [antes]="extra.central()?.porWeb?.[site()]?.prev28 ?? null"
          [frase]="extra.central()?.conectado ? 'Solicitudes que te llegaron a tu app de trabajos desde esta web.' : 'Falta la clave de lectura de tu Central.'" />

        <app-metric-card label="Dinero en anuncios" icon="megaphone-outline" color="--sec-anuncios" soft="--sec-anuncios-soft"
          [link]="['/web', site(), 'anuncios']" estado="sin_conectar"
          [frase]="extra.ads()[site()]?.tope_diario != null ? 'Google Ads sin conectar. Tu tope diario está en ' + extra.ads()[site()]!.tope_diario + ' €.' : 'Google Ads sin conectar: hoy no gastas nada en anuncios.'" />

        <app-metric-card label="Ficha de Google (Maps)" icon="storefront-outline" color="--sec-visitas" soft="--sec-visitas-soft"
          [link]="['/web', site(), 'visitas']" estado="sin_conectar"
          frase="Llamadas, rutas y visitas a la ficha: Google da acceso a su API cuando la ficha cumple 60 días (desde el 18 de enero)." />

        <app-metric-card label="Propuestas pendientes" icon="git-branch-outline" [color]="'--' + site()" [soft]="'--' + site() + '-soft'"
          [link]="['/web', site(), 'propuestas']" [value]="'' + pendientes().length"
          [frase]="pendientes().length ? 'Esperan tu sí o tu no. Nada se publica sin tu permiso.' : 'No hay nada pendiente.'" />

        <app-metric-card label="Cambios este mes" icon="time-outline" color="--sec-historial" soft="--sec-historial-soft"
          [link]="['/web', site(), 'historial']" [value]="'' + cambiosMes()"
          frase="Cambios en la web, propuestas aprobadas y objetivos. Su resultado se mide a los 14 días." />

        <app-metric-card label="Competencia" icon="podium-outline" color="--sec-competencia" soft="--sec-competencia-soft"
          [link]="['/web', site(), 'competencia']" [estado]="extra.competencia()[site()] ? 'ok' : 'sin_datos'"
          [value]="'' + (extra.competencia()[site()]?.datos?.rivales?.length ?? '')"
          [frase]="extra.competencia()[site()] ? 'Rivales que salen por delante en tus búsquedas.' : 'Se revisa cada lunes. Pulsa para hacerlo ahora.'" />

        <app-metric-card label="Preguntas de la gente" icon="help-circle-outline" color="--sec-preguntas" soft="--sec-preguntas-soft"
          [link]="['/web', site(), 'preguntas']" [estado]="extra.preguntas()[site()] ? 'ok' : 'sin_datos'"
          [value]="'' + (extra.preguntas()[site()]?.datos?.preguntas?.length ?? '')"
          [frase]="extra.preguntas()[site()] ? 'Respuestas listas para publicar en tu web.' : 'Se preparan cada lunes. Pulsa para hacerlo ahora.'" />

        <app-metric-card label="Informe de hoy" icon="today-outline" [color]="'--' + site()" [soft]="'--' + site() + '-soft'"
          [link]="['/web', site(), 'informe']" [estado]="extra.informe() ? 'ok' : 'sin_datos'"
          [value]="extra.informe() ? diaCorto(extra.informe()!.fecha) : ''"
          [frase]="extra.informe() ? 'Lo que va bien, lo que va mal y lo que toca hoy.' : 'Llega cada día a las 7:00.'" />
      </div>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Clics y presupuestos · 12 semanas</h2></div>
        <app-weekly-chart [semanas]="d.semanas" [colorLinea]="'--' + site()" />
      </section>

      <section class="card equipo">
        <div class="card-head">
          <h2 class="card-title">Lo que dice tu equipo de esta web</h2>
          <a class="more" routerLink="/agentes">Hablar con el equipo <ion-icon name="chevron-forward-outline" aria-hidden="true" /></a>
        </div>
        @for (a of avisos(); track a.id) {
          <div class="av">
            @if (a.agentId) { <app-agent-avatar [agent]="data.agent(a.agentId)" [size]="34" [showBadge]="false" /> }
            <span class="avt"><strong>{{ a.titulo }}</strong><span class="small">{{ a.texto }}</span>
              <span class="small muted">{{ a.agentId ? data.agent(a.agentId).nombre + ' · ' : '' }}{{ ago(a.createdAt) }}</span></span>
          </div>
        } @empty {
          <p class="muted small">Tu equipo revisa esta web cada mañana a las 7:00 y te deja aquí sus avisos.</p>
        }
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Últimos cambios</h2>
            <a class="more" [routerLink]="['/web', site(), 'historial']">Ver todo <ion-icon name="chevron-forward-outline" aria-hidden="true" /></a>
          </div>
          <app-action-list [actions]="cambios()" emptyText="Aún no hay cambios registrados en esta web." />
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Propuestas pendientes</h2>
            <a class="more" [routerLink]="['/web', site(), 'propuestas']">Ver todas <ion-icon name="chevron-forward-outline" aria-hidden="true" /></a>
          </div>
          @for (p of pendientes().slice(0, 3); track p.id) {
            <a class="prop" [routerLink]="['/web', site(), 'propuestas']">
              <strong>{{ p.titulo }}</strong>
              <span class="small muted">{{ data.agent(p.agentId).nombre }} · {{ ago(p.createdAt) }}</span>
            </a>
          } @empty {
            <p class="muted small">No hay propuestas esperando.</p>
          }
        </section>
      </div>
    }
  `,
  styles: `
    .err { margin: 0; color: var(--down); }
    .embudo {
      display: grid; grid-template-columns: 1fr auto 1fr auto 1fr; align-items: end; gap: 6px 10px;
      padding: 22px 20px 18px; border-radius: 24px; background: var(--web-soft);
      border: 1px solid color-mix(in srgb, var(--web) 30%, transparent);
    }
    .paso { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .paso .n { font-size: clamp(28px, 6vw, 48px); line-height: 1; letter-spacing: -0.02em; color: var(--text); }
    .paso.fin .n { color: var(--web-text); }
    .paso .l { font-size: 13px; color: var(--muted); }
    .sep { color: var(--web-text); font-size: 22px; align-self: center; }
    .lectura { grid-column: 1 / -1; margin: 10px 0 0; line-height: 1.5; max-width: 70ch; }
    @media (max-width: 520px) {
      .embudo { grid-template-columns: 1fr; }
      .sep { transform: rotate(90deg); justify-self: start; margin-left: 8px; }
    }
    .equipo .av { display: flex; gap: 10px; align-items: flex-start; padding: 10px 0; border-top: 1px solid var(--border); }
    .avt { display: flex; flex-direction: column; gap: 2px; line-height: 1.45; min-width: 0; }
    .avt .small:not(.muted) { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .periodo { margin: 0; line-height: 1.5; }
    .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); }
    @media (min-width: 768px) { .cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (min-width: 1280px) { .cards { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
    @media (max-width: 380px) { .cards { gap: 8px; } }
    .more { display: inline-flex; align-items: center; gap: 2px; min-height: 44px; color: var(--text); font-weight: 600; text-decoration: none; font-size: 13px; }
    .prop { display: flex; flex-direction: column; gap: 2px; padding: 12px 0; border-top: 1px solid var(--border); color: var(--text); text-decoration: none; min-height: 44px; }
  `,
})
export class VistaResumen {
  readonly site = input.required<SiteId>();
  protected readonly data = inject(DataService);
  protected readonly web = inject(WebDataService);
  protected readonly extra = inject(WebExtraService);
  protected readonly avisos = computed(() =>
    this.data.avisos().filter((a) => a.siteId === this.site() || a.siteId === null).slice(0, 4));
  protected readonly periodo = PERIODO;
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;

  protected readonly pendientes = computed(() =>
    this.data.proposals().filter((p) => p.siteId === this.site() && p.estado === 'pendiente'));
  protected readonly cambios = computed(() => this.data.actions().filter((a) => a.siteId === this.site()).slice(0, 5));
  protected readonly cambiosMes = computed(() => {
    const mes = new Date().toISOString().slice(0, 7);
    return this.data.actions().filter((a) => a.siteId === this.site() && a.fecha.startsWith(mes)).length;
  });

  protected fecha(iso: string | null): string {
    return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '—';
  }
  protected pagina(pos: number): number { return Math.ceil(pos / 10); }
  protected porMil(a: number, b: number): string { return b ? String(Math.round((a / b) * 1000 * 10) / 10).replace('.', ',') : '0'; }
  protected diaCorto(f: string): string { return new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); }
}
