import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { SiteId } from '../../core/models';
import { SupabaseService } from '../../core/supabase.service';
import { WebExtraService } from '../../core/web-extra.service';
import { promptDeshacer } from '../../core/recomendaciones';

interface Cambio {
  id: string; fecha: string; tipo: string; categoria: string | null; titulo: string; detalle: string | null; objetivo: string | null;
  enlace: string | null; commit_sha: string | null; repo: string | null; autor: string | null;
  archivos: { añadidos?: string[]; cambiados?: string[]; borrados?: string[] } | null;
  metrica: string | null; veredicto: string | null; valor_antes: number | null; valor_despues: number | null;
  medir_hasta: string | null; revertido_por: string | null;
}

const TIPO: Record<string, string> = {
  seo: 'SEO', anuncios: 'Anuncios', conversion: 'Conversión', contenido: 'Contenido', diseno: 'Diseño', otro: 'Otro',
};
const ORIGEN: Record<string, string> = {
  commit: 'Commit', pull_request: 'Pull Request', aprobada: 'Propuesta aprobada', rechazada: 'Propuesta rechazada',
  anuncios: 'Anuncios', revertido: 'Deshacer', objetivo: 'Objetivo', cambio_web: 'Cambio en la web', cambio_manual: 'Cambio manual',
};
const VEREDICTO: Record<string, string> = { funciono: 'Funcionó', sin_efecto: 'Sin efecto', no_funciono: 'No funcionó', midiendo: 'Midiendo' };
const METRICA: Record<string, string> = { clics: 'clics de Google', impresiones: 'impresiones', presupuestos: 'presupuestos', sesiones: 'visitas' };

@Component({
  selector: 'app-vista-historial',
  imports: [IonIcon],
  template: `
    <div class="sum" role="list" aria-label="Resumen del mes">
      <div class="s" role="listitem"><span class="num v">{{ mes().length }}</span><span class="small muted">Cambios este mes</span></div>
      <div class="s ok" role="listitem"><span class="num v">{{ cuenta('funciono') }}</span><span class="small muted">Funcionaron</span></div>
      <div class="s" role="listitem"><span class="num v">{{ cuenta('sin_efecto') }}</span><span class="small muted">Sin efecto</span></div>
      <div class="s bad" role="listitem"><span class="num v">{{ cuenta('no_funciono') }}</span><span class="small muted">Salieron mal</span></div>
      <div class="s" role="listitem"><span class="num v">{{ cuenta('midiendo') }}</span><span class="small muted">Midiendo</span></div>
    </div>

    <section class="card gh">
      <div class="card-head"><h2 class="card-title">Conexión con GitHub</h2></div>
      @if (!hayGithub()) {
        <p class="small">Para que cada commit y Pull Request de tus webs llegue aquí solo, añade un aviso (webhook) en cada repositorio. Es una vez.</p>
      } @else {
        <p class="small ok"><ion-icon name="checkmark-circle-outline" aria-hidden="true" /> Ya llegan cambios de GitHub a esta web.</p>
      }
      @if (cfg(); as c) {
        <ol class="pasos">
          <li>Abre <a [href]="'https://github.com/' + repo() + '/settings/hooks/new'" target="_blank" rel="noopener">github.com/{{ repo() }} → Settings → Webhooks → Add webhook</a>.</li>
          <li><strong>Payload URL:</strong> <code>{{ c.url }}</code> <button type="button" class="mini" (click)="copiar(c.url)">Copiar</button></li>
          <li><strong>Content type:</strong> application/json</li>
          <li><strong>Secret:</strong> <code class="sec">{{ ver() ? c.secreto : '••••••••••••' }}</code>
            <button type="button" class="mini" (click)="ver.set(!ver())">{{ ver() ? 'Ocultar' : 'Ver' }}</button>
            <button type="button" class="mini" (click)="copiar(c.secreto)">Copiar</button></li>
          <li>En «Which events», elige <strong>Let me select individual events</strong> y marca <strong>Pushes</strong> y <strong>Pull requests</strong>. Pulsa <strong>Add webhook</strong>.</li>
          <li>Repite en los otros dos repositorios con la misma URL y el mismo secreto.</li>
        </ol>
      } @else {
        <button type="button" class="btn" (click)="mostrarConfig()">Ver cómo conectar GitHub</button>
      }
      @if (msg()) { <p class="small" role="status">{{ msg() }}</p> }
    </section>

    <section class="card">
      <div class="card-head"><h2 class="card-title">Todos los cambios</h2></div>
      <p class="small muted intro">El tipo sale del inicio del mensaje del commit (seo:, anuncios:, conversion:, contenido:, diseño:). Durante 14 días se mide su métrica principal y luego se marca si funcionó.</p>
      @for (c of cambios(); track c.id) {
        <article class="ch">
          <div class="meta">
            <span class="small muted">{{ fecha(c.fecha) }}</span>
            <span class="pill">{{ origen(c.tipo) }}</span>
            @if (c.categoria) { <span class="pill cat">{{ tipo(c.categoria) }}</span> }
            @if (c.veredicto) { <span class="pill" [class]="'pill v-' + c.veredicto">{{ veredicto(c.veredicto) }}</span> }
          </div>
          <h3>@if (c.enlace) { <a [href]="c.enlace" target="_blank" rel="noopener">{{ c.titulo }}</a> } @else { {{ c.titulo }} }</h3>
          @if (c.objetivo) { <p class="obj">{{ c.objetivo }}</p> }
          @if (c.detalle) { <p class="small muted">{{ c.detalle }}</p> }
          <p class="small muted det">
            @if (c.autor) { <span>Autor: {{ c.autor }}</span> }
            @if (nArchivos(c)) { <span>{{ nArchivos(c) }} archivos</span> }
            @if (c.commit_sha) { <span>Commit {{ c.commit_sha.slice(0, 7) }}</span> }
          </p>
          @if (c.veredicto && c.veredicto !== 'midiendo') {
            <p class="small res">{{ metrica(c.metrica) }}: {{ c.valor_antes }} en los 14 días de antes y {{ c.valor_despues }} en los 14 de después.</p>
          } @else if (c.veredicto === 'midiendo') {
            <p class="small muted">Midiendo {{ metrica(c.metrica) }} hasta el {{ c.medir_hasta }}.</p>
          }
          @if (c.commit_sha && !c.revertido_por && c.tipo === 'commit') {
            @if (confirmar() === c.id) {
              <div class="conf" role="alert">
                <p class="small">Copia este prompt y pégalo en Claude: deshará el cambio en tu proyecto, te enseñará el resultado y lo subirá a GitHub cuando le digas que sí.</p>
                <pre class="prompt">{{ prompt(c) }}</pre>
                <button type="button" class="btn" (click)="confirmar.set(null)">Cerrar</button>
                <button type="button" class="btn danger" (click)="copiar(prompt(c))">Copiar prompt para Claude</button>
              </div>
            } @else {
              <button type="button" class="btn-link undo" (click)="confirmar.set(c.id)"><ion-icon name="arrow-undo-outline" aria-hidden="true" /> Deshacer</button>
            }
          } @else if (c.revertido_por) {
            <p class="small muted">Pediste deshacerlo (rama {{ c.revertido_por }}).</p>
          }
        </article>
      } @empty {
        <p class="muted">Aún no hay cambios registrados en esta web.</p>
      }
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--gap); }
    .sum { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    @media (min-width: 768px) { .sum { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
    .s { display: flex; flex-direction: column; gap: 2px; padding: 14px; border-radius: var(--radius-card); background: var(--card); border: 1px solid var(--border); border-top: 4px solid var(--sec-historial); }
    .s.ok { border-top-color: var(--up); } .s.bad { border-top-color: var(--down); }
    .v { font-size: 28px; }
    .gh p { margin: 0 0 8px; line-height: 1.5; }
    .ok { color: var(--up); display: flex; gap: 6px; align-items: center; }
    .pasos { margin: 0; padding-left: 20px; line-height: 1.7; }
    .pasos a { color: var(--text); }
    code { font-family: var(--font-mono); font-size: 12px; background: var(--track); padding: 2px 6px; border-radius: 6px; overflow-wrap: anywhere; }
    .mini { min-height: 32px; margin-left: 4px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; font-size: 12px; }
    .intro { margin: 0 0 8px; line-height: 1.5; }
    .ch { padding: 14px 0; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .cat { background: var(--sec-historial-soft); color: var(--sec-historial); }
    .v-funciono { background: var(--soft-green); color: var(--up); }
    .v-no_funciono { background: color-mix(in srgb, var(--down) 15%, var(--card)); color: var(--down); }
    .v-midiendo { background: var(--sec-historial-soft); color: var(--sec-historial); }
    h3 { margin: 2px 0; font-size: 15px; line-height: 1.4; }
    h3 a { color: var(--text); }
    .obj { margin: 0; line-height: 1.5; white-space: pre-line; }
    .det { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; }
    .res { margin: 0; font-weight: 600; }
    .undo { align-self: flex-start; color: var(--down); }
    .conf { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 14px; background: color-mix(in srgb, var(--down) 10%, var(--card)); }
    .conf p { flex-basis: 100%; margin: 0; }
    .danger { background: var(--down); border-color: var(--down); color: #fff; }
    .prompt { flex-basis: 100%; margin: 0; padding: 12px; border-radius: 12px; background: var(--bg); font-family: var(--font-mono); font-size: 12px; white-space: pre-wrap; }
  `,
})
export class VistaHistorial {
  readonly site = input.required<SiteId>();
  private readonly sb = inject(SupabaseService);
  private readonly extra = inject(WebExtraService);
  protected readonly cambios = signal<Cambio[]>([]);
  protected readonly cfg = signal<{ url: string; secreto: string } | null>(null);
  protected readonly ver = signal(false);
  protected readonly confirmar = signal<string | null>(null);
  protected readonly msg = signal<string | null>(null);
  protected readonly repo = signal('');

  protected readonly mes = computed(() => {
    const m = new Date().toISOString().slice(0, 7);
    return this.cambios().filter((c) => c.fecha.startsWith(m));
  });
  protected readonly hayGithub = computed(() => this.cambios().some((c) => c.tipo === 'commit' || c.tipo === 'pull_request'));

  constructor() {
    effect(() => void this.cargar(this.site()));
  }

  private async cargar(site: SiteId): Promise<void> {
    const [{ data }, { data: s }] = await Promise.all([
      this.sb.client.from('actions').select('*').eq('site_id', site).order('fecha', { ascending: false }).limit(300),
      this.sb.client.from('sites').select('repo_github').eq('id', site).maybeSingle(),
    ]);
    if (this.site() !== site) return;
    this.cambios.set((data ?? []) as Cambio[]);
    this.repo.set(s?.repo_github ?? '');
  }

  protected cuenta(v: string): number { return this.mes().filter((c) => c.veredicto === v).length; }
  protected nArchivos(c: Cambio): number {
    const a = c.archivos; return a ? (a.añadidos?.length ?? 0) + (a.cambiados?.length ?? 0) + (a.borrados?.length ?? 0) : 0;
  }
  protected tipo(t: string): string { return TIPO[t] ?? t; }
  protected origen(t: string): string { return ORIGEN[t] ?? t; }
  protected veredicto(v: string): string { return VEREDICTO[v] ?? v; }
  protected metrica(m: string | null): string { return m ? METRICA[m] ?? m : 'Métrica'; }
  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  protected async mostrarConfig(): Promise<void> {
    const r = await this.extra.githubConfig();
    if (typeof r === 'string') this.msg.set(r); else this.cfg.set(r);
  }
  protected async copiar(t: string): Promise<void> {
    try { await navigator.clipboard.writeText(t); this.msg.set('Copiado.'); } catch { this.msg.set('No se pudo copiar: selecciónalo a mano.'); }
  }
  protected prompt(c: Cambio): string { return promptDeshacer(this.site(), c.commit_sha ?? '', c.titulo); }
}
