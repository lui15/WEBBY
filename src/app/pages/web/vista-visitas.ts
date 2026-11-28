import { Component, computed, inject, input } from '@angular/core';
import { fmt, timeAgo } from '../../core/format';
import { SiteId } from '../../core/models';
import { WebExtraService } from '../../core/web-extra.service';
import { PERIODO, WebDataService } from '../../core/web-data.service';
import { Flecha } from '../../shared/flecha';
import { MetricCard } from '../../shared/metric-card';
import { PostHogPanel } from './posthog-panel';
import { SinConectar } from '../../shared/sin-conectar';

const EVENTOS: { id: string; nombre: string; ayuda: string; presupuesto: boolean }[] = [
  { id: 'generate_lead', nombre: 'Formulario enviado', ayuda: 'Pidieron presupuesto con el formulario', presupuesto: true },
  { id: 'click_whatsapp', nombre: 'Abrieron WhatsApp', ayuda: 'Tocaron el botón de WhatsApp', presupuesto: true },
  { id: 'click_telefono', nombre: 'Pulsaron llamar', ayuda: 'Tocaron el botón de teléfono', presupuesto: true },
  { id: 'form_open', nombre: 'Abrieron el formulario', ayuda: 'Empezaron a pedir presupuesto', presupuesto: false },
  { id: 'form_step', nombre: 'Pasos del formulario', ayuda: 'Avanzaron un paso', presupuesto: false },
  { id: 'form_error', nombre: 'Errores del formulario', ayuda: 'Algo no se rellenó bien', presupuesto: false },
];
const CANAL: Record<string, string> = {
  'Organic Search': 'Google (sin pagar)', Direct: 'Directo (escriben tu web)', Referral: 'Otras webs', 'Organic Social': 'Redes sociales',
  'Paid Search': 'Google Ads', Unassigned: 'Sin identificar', 'Organic Shopping': 'Google Shopping', Email: 'Correo', 'AI Assistant': 'Asistentes de IA',
};

@Component({
  selector: 'app-vista-visitas',
  imports: [MetricCard, SinConectar, Flecha, PostHogPanel],
  template: `
    @let d = web.datos(site());
    @let det = extra.detalle()[site()]?.datos;
    @if (!d) {
      <p class="muted">Cargando Analytics…</p>
    } @else {
      <p class="small muted note">Últimos {{ periodo }} días hasta el {{ fecha(d.gaHasta) }}, comparados con los {{ periodo }} anteriores.</p>
      <div class="cards">
        <app-metric-card label="Visitas" icon="analytics-outline" color="--sec-visitas" soft="--sec-visitas-soft"
          [estado]="d.gaHasta ? 'ok' : 'sin_datos'" [value]="fmt(d.actual.sesiones)" [ahora]="d.actual.sesiones" [antes]="d.anterior.sesiones"
          [frase]="'Tu web recibió ' + fmt(d.actual.sesiones) + ' visitas.'" />
        <app-metric-card label="Personas" icon="people-outline" color="--sec-visitas" soft="--sec-visitas-soft"
          [estado]="d.gaHasta ? 'ok' : 'sin_datos'" [value]="fmt(d.actual.usuarios)" [ahora]="d.actual.usuarios" [antes]="d.anterior.usuarios"
          [frase]="fmt(d.actual.usuarios) + ' personas distintas.'" />
        <app-metric-card label="Presupuestos pedidos" icon="checkmark-circle-outline" [color]="'--' + site()" [soft]="'--' + site() + '-soft'"
          [estado]="d.gaHasta ? 'ok' : 'sin_datos'" [value]="fmt(d.actual.presupuestos)" [ahora]="d.actual.presupuestos" [antes]="d.anterior.presupuestos"
          [frase]="d.actual.sesiones ? 'De cada 100 visitas, ' + conv(d.actual.presupuestos, d.actual.sesiones) + ' pidieron presupuesto.' : 'Sin visitas en el periodo.'" />
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2 class="card-title">De dónde vienen</h2></div>
          @for (c of det?.canales ?? []; track c.canal) {
            <div class="bar-row">
              <span class="lb">{{ canal(c.canal) }}</span>
              <span class="track"><span class="fill" [style.width.%]="(c.sesiones / maxCanal()) * 100"></span></span>
              <span class="n num">{{ c.sesiones }}</span>
              <app-flecha [ahora]="c.sesiones" [antes]="web.datos(site())?.anterior?.sesiones != null ? c.sesionesPrev : null" />
            </div>
          } @empty { <p class="muted">Sin datos de canales todavía.</p> }
        </section>

        <section class="card">
          <div class="card-head"><h2 class="card-title">Ciudades</h2></div>
          <p class="small muted intro">Analytics da la ciudad, no el barrio: los barrios de Madrid salen todos como «Madrid».</p>
          @for (c of det?.ciudades ?? []; track c.ciudad) {
            <div class="bar-row two">
              <span class="lb">{{ c.ciudad === '(not set)' ? 'Sin identificar' : c.ciudad }}</span>
              <span class="track"><span class="fill" [style.width.%]="(c.sesiones / maxCiudad()) * 100"></span></span>
              <span class="n num">{{ c.sesiones }}</span>
            </div>
          } @empty { <p class="muted">Sin datos de ciudades todavía.</p> }
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2 class="card-title">Páginas por las que entran</h2></div>
        @if (!(det?.entradas ?? []).length) {
          <p class="muted">Sin datos de páginas de entrada todavía.</p>
        } @else {
          <div class="th small muted" aria-hidden="true"><span>Página</span><span>Visitas</span><span>Presupuestos</span><span>% que pide</span></div>
          @for (e of det!.entradas!; track e.pagina) {
            <div class="tr">
              <strong class="q">{{ e.pagina || '/' }}</strong>
              <span><span class="k">Visitas</span>{{ e.sesiones }}</span>
              <span><span class="k">Presupuestos</span>{{ e.presupuestos }}</span>
              <span><span class="k">% que pide</span>{{ e.sesiones ? coma((e.presupuestos / e.sesiones) * 100) + ' %' : '—' }}</span>
            </div>
          }
        }
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Lo que hace la gente en tu web</h2>
          @if (d.eventosActualizado) { <span class="small muted">28 días · {{ ago(d.eventosActualizado) }}</span> }
        </div>
        <div class="ev">
          @for (e of eventos(); track e.id) {
            <div class="evc" [class.lead]="e.presupuesto">
              <span class="num n">{{ e.veces }}</span>
              <strong>{{ e.nombre }}</strong>
              <span class="small muted">{{ e.ayuda }}</span>
            </div>
          }
        </div>
        @if (!eventos().length) { <p class="muted">Analytics aún no ha registrado estas acciones en esta web.</p> }
      </section>

      <app-sin-conectar color="--sec-visitas" soft="--sec-visitas-soft" titulo="Ficha de Google Business Profile"
        motivo="Llamadas, solicitudes de ruta, visitas a la ficha y reseñas. Google solo da acceso a su API cuando la ficha lleva 60 días verificada."
        [pasos]="['El 18 de enero te llega un aviso con el formulario ya preparado para pedir el acceso a Google.', 'Antes, añade lpichardosanchez2@gmail.com como propietario de las 3 fichas.']" />
    }
    <app-posthog-panel [site]="site()" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .note, .intro { margin: 0 0 8px; line-height: 1.5; }
    .cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); }
    @media (min-width: 1024px) { .cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .bar-row { display: grid; grid-template-columns: minmax(0, 150px) 1fr 40px 70px; gap: 10px; align-items: center; min-height: 40px; }
    .bar-row.two { grid-template-columns: minmax(0, 150px) 1fr 40px; }
    .lb { font-size: 13px; overflow-wrap: anywhere; }
    .track { height: 10px; border-radius: 5px; background: var(--track); overflow: hidden; }
    .fill { display: block; height: 100%; border-radius: 5px; background: var(--sec-visitas); }
    .n { text-align: right; }
    .th, .tr { display: grid; grid-template-columns: minmax(0, 1fr) 90px 110px 100px; gap: 10px; align-items: center; }
    .th span:not(:first-child), .tr > span { text-align: right; font-variant-numeric: tabular-nums; }
    .tr { padding: 12px 0; border-top: 1px solid var(--border); }
    .q { overflow-wrap: anywhere; }
    .k { display: none; }
    @media (max-width: 720px) {
      .th { display: none; }
      .tr { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .tr .q { grid-column: 1 / -1; }
      .tr > span { text-align: left; display: flex; flex-direction: column; font-weight: 700; }
      .k { display: block; font-size: 11px; font-weight: 500; color: var(--muted); }
      .bar-row { grid-template-columns: minmax(0, 110px) 1fr 32px 60px; }
    }
    .ev { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
    .evc { display: flex; flex-direction: column; gap: 2px; padding: 14px; border-radius: 16px; background: var(--bg); }
    .evc.lead { background: var(--web-soft); }
    .evc .n { font-size: 26px; text-align: left; }
  `,
})
export class VistaVisitas {
  readonly site = input.required<SiteId>();
  protected readonly web = inject(WebDataService);
  protected readonly extra = inject(WebExtraService);
  protected readonly periodo = PERIODO;
  protected readonly fmt = fmt;
  protected readonly ago = timeAgo;

  protected readonly eventos = computed(() => {
    const ev = this.web.datos(this.site())?.eventos ?? {};
    return EVENTOS.filter((e) => ev[e.id]).map((e) => ({ ...e, veces: ev[e.id].veces }));
  });
  protected readonly maxCanal = computed(() => Math.max(1, ...(this.extra.detalle()[this.site()]?.datos.canales ?? []).map((c) => c.sesiones)));
  protected readonly maxCiudad = computed(() => Math.max(1, ...(this.extra.detalle()[this.site()]?.datos.ciudades ?? []).map((c) => c.sesiones)));
  protected canal(c: string): string { return CANAL[c] ?? c; }
  protected conv(p: number, s: number): string { return this.coma((p / s) * 100); }
  protected coma(n: number): string { return n.toFixed(1).replace('.', ','); }
  protected fecha(iso: string | null): string {
    return iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '—';
  }
}
