// Recibe los avisos (webhooks) de GitHub de los 3 repos y apunta cada commit y PR en el Historial.
// Seguridad: GitHub firma cada aviso con el secreto que el dueño copió de Webby; si la firma no cuadra, se ignora.
// Tipo del cambio según el prefijo del commit: seo:, anuncios:, conversion:, contenido:, diseño:.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'webby' },
  auth: { persistSession: false },
});

const CATEGORIA: [RegExp, string][] = [
  [/^seo\b/i, 'seo'], [/^anuncios?\b/i, 'anuncios'], [/^conversi[oó]n\b/i, 'conversion'],
  [/^contenidos?\b/i, 'contenido'], [/^dise[nñ]o\b/i, 'diseno'],
];
/** Métrica principal que se mide durante 14 días según el tipo de cambio. */
const METRICA: Record<string, string> = {
  seo: 'clics', contenido: 'impresiones', conversion: 'presupuestos', diseno: 'presupuestos', anuncios: 'presupuestos', otro: 'sesiones',
};

function categoria(mensaje: string): string {
  const m = mensaje.trim().match(/^([^:(]+)(\([^)]*\))?:/);
  if (!m) return 'otro';
  return CATEGORIA.find(([re]) => re.test(m[1].trim()))?.[1] ?? 'otro';
}

async function firmaValida(req: Request, cuerpo: string): Promise<boolean> {
  const { data: secreto } = await admin.rpc('github_webhook_secret', { p_crear: false });
  const firma = req.headers.get('x-hub-signature-256') ?? '';
  if (!secreto || !firma.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto as string), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(cuerpo)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const esperada = 'sha256=' + hex;
  if (esperada.length !== firma.length) return false;
  let dif = 0;
  for (let i = 0; i < firma.length; i++) dif |= firma.charCodeAt(i) ^ esperada.charCodeAt(i);
  return dif === 0;
}

const hoy = (d: string) => d.slice(0, 10);
const mas14 = (d: string) => new Date(new Date(d).getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Solo POST', { status: 405 });
  const cuerpo = await req.text();
  if (!(await firmaValida(req, cuerpo))) return new Response('Firma no válida', { status: 401 });
  const evento = req.headers.get('x-github-event');
  const p = JSON.parse(cuerpo);
  if (evento === 'ping') return new Response('ok');

  const repo: string = p.repository?.full_name ?? '';
  const { data: site } = await admin.from('sites').select('id').ilike('repo_github', repo).maybeSingle();
  if (!site) return new Response('Repositorio no vinculado a ninguna web', { status: 202 });

  if (evento === 'push') {
    const rama = String(p.ref ?? '').replace('refs/heads/', '');
    if (rama !== (p.repository?.default_branch ?? 'main')) return new Response('Solo se registra la rama principal', { status: 202 });
    const filas = (p.commits ?? []).map((c: Record<string, any>) => {
      const [titulo, ...resto] = String(c.message ?? '').split('\n');
      const cat = categoria(titulo);
      const esRevert = /^revert/i.test(titulo);
      return {
        fecha: c.timestamp, site_id: site.id, tipo: esRevert ? 'revertido' : 'commit', categoria: cat,
        titulo: titulo.slice(0, 200), objetivo: resto.join('\n').replace(/Co-Authored-By:.*$/gim, '').trim().slice(0, 1000) || null,
        repo, commit_sha: c.id, enlace: c.url, autor: c.author?.name ?? c.author?.username ?? null,
        archivos: { añadidos: c.added ?? [], cambiados: c.modified ?? [], borrados: c.removed ?? [] },
        metrica: METRICA[cat], veredicto: esRevert ? null : 'midiendo', medir_desde: hoy(c.timestamp), medir_hasta: mas14(c.timestamp),
        origen_ref: `commit:${repo}:${c.id}`,
      };
    });
    if (filas.length) {
      const { error } = await admin.from('actions').upsert(filas, { onConflict: 'origen_ref', ignoreDuplicates: true });
      if (error) { console.error(error); return new Response('Error al guardar', { status: 500 }); }
    }
    return new Response(`ok: ${filas.length} commits`);
  }

  if (evento === 'pull_request') {
    const pr = p.pull_request;
    const estado = pr.merged_at ? 'fusionado' : pr.state === 'open' ? 'abierto' : 'cerrado sin fusionar';
    const cat = categoria(pr.title ?? '');
    const { error } = await admin.from('actions').upsert({
      fecha: pr.merged_at ?? pr.created_at, site_id: site.id, tipo: 'pull_request', categoria: cat,
      titulo: `PR #${pr.number}: ${pr.title}`.slice(0, 200), objetivo: (pr.body ?? '').slice(0, 1000) || null,
      detalle: `Pull Request ${estado}.`, repo, enlace: pr.html_url, autor: pr.user?.login ?? null,
      origen_ref: `pr:${repo}#${pr.number}`,
    }, { onConflict: 'origen_ref' });
    if (error) { console.error(error); return new Response('Error al guardar', { status: 500 }); }
    // Si es de una propuesta de Webby, se actualiza su estado.
    const rama = pr.head?.ref ?? '';
    if (rama.startsWith('webby/')) {
      await admin.from('proposals').update({ pr_url: pr.html_url, estado: pr.merged_at ? 'fusionada' : pr.state === 'open' ? 'pr_abierto' : 'aprobada' })
        .eq('rama', rama);
    }
    return new Response('ok: PR');
  }
  return new Response('Evento ignorado', { status: 202 });
});
