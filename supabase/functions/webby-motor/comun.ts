// Piezas comunes del motor de Webby: cliente de Supabase, autorización y acceso a Google.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const CLIENT_ID = '397144334108-gau6mnvdbg6pk8e49qq72elcg1st6f5o.apps.googleusercontent.com';

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'webby' },
  auth: { persistSession: false },
});

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webby-cron',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Error con un mensaje que se puede enseñar tal cual al dueño. */
export class PlainError extends Error {}

export interface Site {
  id: string;
  nombre: string;
  dominio: string;
  gsc_property: string | null;
  ga4_property_id: string | null;
  repo_github: string | null;
}

/** Eventos que cuentan como «pidió presupuesto». */
export const EVENTOS_SOLICITUD = ['generate_lead', 'click_telefono', 'click_whatsapp'];

export async function quien(req: Request): Promise<'cron' | 'owner' | null> {
  const cron = req.headers.get('x-webby-cron');
  if (cron) {
    const { data } = await admin.rpc('check_cron_secret', { p: cron });
    return data === true ? 'cron' : null;
  }
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return null;
  const { data } = await admin.from('owners').select('user_id').eq('user_id', user.id).maybeSingle();
  return data ? 'owner' : null;
}

export async function sitios(): Promise<Site[]> {
  const { data } = await admin.from('sites').select('id,nombre,dominio,gsc_property,ga4_property_id,repo_github').order('id');
  return (data ?? []) as Site[];
}

/** Token de acceso a Google a partir del refresh token guardado en Vault. Devuelve también los permisos. */
export async function googleToken(): Promise<{ token: string; scopes: string[] }> {
  const { data: refresh } = await admin.rpc('get_google_token');
  if (!refresh) throw new PlainError('Webby no está conectado con Google.');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',
      refresh_token: refresh as string,
      grant_type: 'refresh_token',
    }),
  });
  const tok = await res.json();
  if (!res.ok) {
    throw new PlainError(tok.error === 'invalid_grant'
      ? 'Google ha retirado el permiso. Vuelve a pulsar «Conectar con Google».'
      : 'Google no responde ahora mismo.');
  }
  return { token: tok.access_token, scopes: String(tok.scope ?? '').split(' ') };
}

export async function g<T>(token: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message ?? res.statusText;
    console.error('Google API', res.status, url, msg);
    throw new PlainError('Google devolvió un error: ' + msg);
  }
  return data as T;
}

export type GaReport = { rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] };
export type GscRows = { rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] };

export const ga = (token: string, prop: string, body: unknown) =>
  g<GaReport>(token, `https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, body);
export const gsc = (token: string, property: string, body: unknown) =>
  g<GscRows>(token, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, body);

export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const DAY = 86_400_000;
export const diasAtras = (n: number, desde = new Date()) => iso(new Date(desde.getTime() - n * DAY));

/** Hora y fecha actuales en Madrid (con el cambio de hora resuelto por el propio sistema). */
export function madrid(d = new Date()): { fecha: string; hora: number } {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return { fecha: `${v('year')}-${v('month')}-${v('day')}`, hora: Number(v('hour')) };
}

/** Instante UTC que corresponde a las HH:00 de una fecha en Madrid. */
export function madridInstante(fecha: string, hora: number): Date {
  for (const off of [1, 2]) {
    const d = new Date(`${fecha}T${String(hora - off).padStart(2, '0')}:00:00Z`);
    if (hora - off < 0) continue;
    const m = madrid(d);
    if (m.fecha === fecha && m.hora === hora) return d;
  }
  // Si la hora es < 2, caemos al día anterior en UTC.
  const base = new Date(`${fecha}T00:00:00Z`);
  for (let h = -3; h <= 3; h++) {
    const d = new Date(base.getTime() + (hora + h) * 3_600_000);
    const m = madrid(d);
    if (m.fecha === fecha && m.hora === hora) return d;
  }
  throw new Error('No pude calcular la hora de Madrid');
}

export const pct = (a: number, b: number): number | null => (b ? Math.round(((a - b) / b) * 100) : null);
