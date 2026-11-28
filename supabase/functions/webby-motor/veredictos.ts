// Fase 3: veredicto de cada cambio a los 14 días.
// Compara la métrica principal del cambio en los 14 días anteriores con los 14 posteriores.
// Funcionó si mejora un 10 % o más, No funcionó si empeora un 10 % o más; si no, Sin efecto.
// Search Console va con retraso: se espera 3 días más antes de decidir.
import { admin, diasAtras } from './comun.ts';

const COLUMNA: Record<string, string> = {
  clics: 'clics', impresiones: 'impresiones', presupuestos: 'conversiones', sesiones: 'sesiones',
};

export async function calcularVeredictos(): Promise<number> {
  const { data: pendientes } = await admin.from('actions')
    .select('id, site_id, metrica, medir_desde, medir_hasta')
    .eq('veredicto', 'midiendo').lte('medir_hasta', diasAtras(3));
  let hechos = 0;
  for (const a of pendientes ?? []) {
    if (!a.metrica || !a.medir_desde) continue;
    const col = COLUMNA[a.metrica];
    const desde = new Date(a.medir_desde);
    const antesIni = new Date(desde.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
    const { data: filas } = await admin.from('metrics_daily').select(`fecha, ${col}`)
      .eq('site_id', a.site_id).gte('fecha', antesIni).lte('fecha', a.medir_hasta);
    const suma = (f: (d: string) => boolean) =>
      (filas ?? []).filter((r) => f(r.fecha)).reduce((n, r) => n + (Number((r as Record<string, unknown>)[col]) || 0), 0);
    const antes = suma((d) => d < a.medir_desde);
    const despues = suma((d) => d >= a.medir_desde && d <= a.medir_hasta);
    let veredicto: string;
    if (antes === 0 && despues === 0) veredicto = 'sin_efecto';
    else if (antes === 0) veredicto = 'funciono';
    else {
      const cambio = (despues - antes) / antes;
      veredicto = cambio >= 0.1 ? 'funciono' : cambio <= -0.1 ? 'no_funciono' : 'sin_efecto';
    }
    await admin.from('actions').update({ veredicto, valor_antes: antes, valor_despues: despues }).eq('id', a.id);
    hechos++;
  }
  return hechos;
}
