// Central de Solicitudes (app GESTION-TRABAJO, otro proyecto de Supabase).
// Solo lectura: cuenta cuántas solicitudes llegaron de cada web. Necesita el secreto CENTRAL_KEY
// (clave de servicio de ese proyecto) guardado por el dueño en los secretos de Supabase.
const CENTRAL_URL = 'https://obdetimymgchgqnlxbew.supabase.co';
const FUENTE: Record<string, string> = { armamuebles: 'armamuebles', mudanzas360: 'mudanzas', obralocalmadrid: 'obralocal' };

export interface CentralResumen {
  conectado: boolean;
  motivo?: string;
  porWeb: Record<string, { ult28: number; prev28: number; ult24h: number; ultima: string | null }>;
}

export async function leerCentral(): Promise<CentralResumen> {
  const key = Deno.env.get('CENTRAL_KEY');
  const vacio = () => Object.fromEntries(Object.values(FUENTE).map((s) => [s, { ult28: 0, prev28: 0, ult24h: 0, ultima: null }]));
  if (!key) return { conectado: false, motivo: 'Falta la clave de lectura de la Central (secreto CENTRAL_KEY).', porWeb: vacio() };
  const desde = new Date(Date.now() - 56 * 86_400_000).toISOString();
  const res = await fetch(`${CENTRAL_URL}/rest/v1/requests?select=source,created_at&created_at=gte.${desde}&limit=5000`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) return { conectado: false, motivo: `La Central respondió ${res.status}. Revisa la clave CENTRAL_KEY.`, porWeb: vacio() };
  const filas = (await res.json()) as { source: string; created_at: string }[];
  const porWeb = vacio();
  const ahora = Date.now();
  for (const f of filas) {
    const site = FUENTE[f.source];
    if (!site) continue;
    const edad = ahora - new Date(f.created_at).getTime();
    const w = porWeb[site];
    if (edad <= 28 * 86_400_000) w.ult28++; else w.prev28++;
    if (edad <= 86_400_000) w.ult24h++;
    if (!w.ultima || f.created_at > w.ultima) w.ultima = f.created_at;
  }
  return { conectado: true, porWeb };
}
