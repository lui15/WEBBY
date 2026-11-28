// PDF del informe diario: estático (no editable), portada con las tres webs y una sección por web con sus colores.
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1';
import type { Informe, WebInforme } from './informe.ts';

const COLOR: Record<string, [number, number, number]> = {
  armamuebles: [0x72, 0xa9, 0x1f], mudanzas: [0x07, 0x89, 0xe8], obralocal: [0x0b, 0x3d, 0x86],
};
const TINTA = rgb(0.08, 0.09, 0.11), GRIS = rgb(0.36, 0.38, 0.44), LINEA = rgb(0.88, 0.9, 0.92);
const VERDE = rgb(0.02, 0.47, 0.34), ROJO = rgb(0.71, 0.14, 0.09);
const W = 595, H = 842, M = 48;

/** Las fuentes estándar del PDF solo saben WinAnsi: se cambian los caracteres que no caben. */
function limpio(s: string): string {
  return s.replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/[→➔]/g, '->')
    .replace(/[▲↑]/g, '+').replace(/[▼↓]/g, '-').replace(/≈/g, '~')
    .replace(/[^\x20-\x7E -ÿ€–—•…]/g, '');
}

class Lienzo {
  page!: PDFPage; y = 0;
  constructor(public doc: PDFDocument, public f: PDFFont, public fb: PDFFont) {}
  nueva(): void { this.page = this.doc.addPage([W, H]); this.y = H - M; }
  espacio(alto: number): void { if (this.y - alto < M) this.nueva(); }
  texto(t: string, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; x?: number; ancho?: number; interlinea?: number } = {}): void {
    const size = o.size ?? 10.5, font = o.bold ? this.fb : this.f, x = o.x ?? M, ancho = o.ancho ?? W - M - x;
    const lh = size * (o.interlinea ?? 1.4);
    for (const parrafo of limpio(t).split('\n')) {
      let linea = '';
      for (const palabra of parrafo.split(' ')) {
        const prueba = linea ? linea + ' ' + palabra : palabra;
        if (font.widthOfTextAtSize(prueba, size) > ancho && linea) {
          this.espacio(lh); this.page.drawText(linea, { x, y: this.y - size, size, font, color: o.color ?? TINTA }); this.y -= lh; linea = palabra;
        } else linea = prueba;
      }
      this.espacio(lh); this.page.drawText(linea, { x, y: this.y - size, size, font, color: o.color ?? TINTA }); this.y -= lh;
    }
  }
  hueco(n: number): void { this.y -= n; }
  regla(): void { this.espacio(10); this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.6, color: LINEA }); this.y -= 10; }
}

const fmt = (n: number | null | undefined) => (n == null ? '-' : new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(n));
function compara(ahora: number, antes: number): { t: string; c: ReturnType<typeof rgb> } {
  if (antes === 0 && ahora === 0) return { t: 'igual', c: GRIS };
  if (antes === 0) return { t: 'nuevo', c: VERDE };
  const p = Math.round(((ahora - antes) / antes) * 100);
  if (p === 0) return { t: 'igual', c: GRIS };
  return p > 0 ? { t: `sube ${p} %`, c: VERDE } : { t: `baja ${Math.abs(p)} %`, c: ROJO };
}

export async function crearPdf(inf: Informe): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Webby - Informe ${inf.fecha}`);
  doc.setAuthor('Webby');
  const c = new Lienzo(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));

  // ---- Portada
  c.nueva();
  c.page.drawRectangle({ x: 0, y: H - 150, width: W, height: 150, color: rgb(0.08, 0.09, 0.11) });
  const franja = W / 3;
  ['armamuebles', 'mudanzas', 'obralocal'].forEach((id, i) => {
    const [r, g, b] = COLOR[id]; c.page.drawRectangle({ x: i * franja, y: H - 156, width: franja, height: 6, color: rgb(r / 255, g / 255, b / 255) });
  });
  c.page.drawText('Webby', { x: M, y: H - 70, size: 30, font: c.fb, color: rgb(1, 1, 1) });
  c.page.drawText(limpio(`Informe diario · ${fechaLarga(inf.fecha)}`), { x: M, y: H - 100, size: 13, font: c.f, color: rgb(0.85, 0.87, 0.9) });
  c.page.drawText('De las 7:00 de ayer a las 7:00 de hoy (hora de Madrid)', { x: M, y: H - 120, size: 10, font: c.f, color: rgb(0.7, 0.72, 0.76) });
  c.y = H - 190;
  c.texto(inf.resumen, { size: 13, interlinea: 1.5 });
  c.hueco(10);
  for (const w of inf.webs) resumenWeb(c, w);
  c.hueco(6);
  c.texto(inf.notaGsc, { size: 9, color: GRIS });

  // ---- Una sección por web
  for (const w of inf.webs) seccionWeb(c, w);
  return await doc.save();
}

function resumenWeb(c: Lienzo, w: WebInforme): void {
  const [r, g, b] = COLOR[w.id] ?? [0, 0, 0];
  c.espacio(60);
  c.page.drawRectangle({ x: M, y: c.y - 46, width: 4, height: 46, color: rgb(r / 255, g / 255, b / 255) });
  c.texto(w.nombre, { size: 13, bold: true, x: M + 14 });
  const partes = [
    w.ga ? `${fmt(w.ga.visitas)} visitas y ${fmt(w.ga.presupuestos)} presupuestos` : 'Analytics sin datos',
    w.gsc ? `${fmt(w.gsc.impresiones)} te vieron en Google y ${fmt(w.gsc.clics)} hicieron clic (${w.gsc.dia})` : 'Search Console sin datos',
    w.central ? `${w.central.ult24h} solicitudes en tu Central` : null,
  ].filter(Boolean).join('. ');
  c.texto(partes + '.', { size: 10, color: GRIS, x: M + 14 });
  c.hueco(10);
}

function seccionWeb(c: Lienzo, w: WebInforme): void {
  const [r, g, b] = COLOR[w.id] ?? [0, 0, 0];
  const marca = rgb(r / 255, g / 255, b / 255);
  c.nueva();
  c.page.drawRectangle({ x: 0, y: H - 90, width: W, height: 90, color: marca });
  c.page.drawText(limpio(w.nombre), { x: M, y: H - 52, size: 24, font: c.fb, color: rgb(1, 1, 1) });
  c.page.drawText(w.dominio, { x: M, y: H - 72, size: 11, font: c.f, color: rgb(1, 1, 1) });
  c.y = H - 116;

  titulo(c, 'Visitas y presupuestos (7:00 a 7:00)', marca);
  if (w.ga) {
    filaDato(c, 'Visitas', w.ga.visitas, w.ga.visitasAyer, w.ga.visitasMedia7);
    filaDato(c, 'Presupuestos pedidos', w.ga.presupuestos, w.ga.presupuestosAyer, w.ga.presupuestosMedia7);
    c.texto('Presupuestos = formularios enviados + pulsaciones en llamar + pulsaciones en WhatsApp.', { size: 9, color: GRIS });
  } else c.texto('Sin datos de Analytics. ' + w.errores.join(' '), { color: GRIS });

  titulo(c, 'Google (Search Console)', marca);
  if (w.gsc) {
    c.texto(`Último día disponible: ${w.gsc.dia} (Search Console va con 2-3 días de retraso).`, { size: 9, color: GRIS });
    filaDato(c, 'Te vieron en Google', w.gsc.impresiones, w.gsc.impresionesAyer, w.gsc.impresionesMedia7);
    filaDato(c, 'Hicieron clic', w.gsc.clics, w.gsc.clicsAyer, w.gsc.clicsMedia7);
    if (w.gsc.posicion) c.texto(`Posición media ese día: ${fmt(w.gsc.posicion)} (cuanto más bajo, mejor).`);
  } else c.texto('Sin datos de Search Console.', { color: GRIS });

  titulo(c, 'Central de Solicitudes', marca);
  c.texto(w.central ? `${w.central.ult24h} solicitudes en las últimas 24 horas y ${w.central.ult28} en 28 días.` : `Sin conectar: ${w.centralMotivo}`, w.central ? {} : { color: GRIS });

  titulo(c, 'Ficha de Google (Maps)', marca);
  c.texto('Sin conectar: Google da acceso a la API de Business Profile cuando la ficha lleva 60 días verificada (se pide el 18 de enero).', { color: GRIS });

  titulo(c, 'Anuncios', marca);
  c.texto(w.anuncios.conectado ? '' : `Google Ads sin conectar: hoy no se ha gastado nada desde Webby.${w.anuncios.topeDiario != null ? ` Tope diario fijado: ${fmt(w.anuncios.topeDiario)} €. Presupuesto del mes: ${fmt(w.anuncios.presupuestoMes)} €.` : ''}`, { color: GRIS });

  lista(c, 'Lo que va bien', w.bien, marca);
  lista(c, 'Lo que va mal', w.mal, marca);
  lista(c, 'Lo que toca hoy', w.hoy, marca);
  lista(c, 'Propuestas', w.propuestas, marca);

  titulo(c, 'Cambios en GitHub (últimas 24 horas)', marca);
  if (w.cambios.length) for (const x of w.cambios) c.texto(`• ${x.titulo}${x.autor ? ` (${x.autor})` : ''}`);
  else c.texto('No hubo cambios.', { color: GRIS });

  titulo(c, 'Veredicto de los cambios de hace 14 días', marca);
  if (w.veredictos.length) {
    const nombre: Record<string, string> = { funciono: 'Funcionó', sin_efecto: 'Sin efecto', no_funciono: 'No funcionó' };
    for (const v of w.veredictos) c.texto(`• ${nombre[v.veredicto] ?? v.veredicto}: ${v.titulo} (${v.metrica ?? ''}: ${fmt(v.antes)} antes, ${fmt(v.despues)} después)`);
  } else c.texto('Ningún cambio cumple 14 días hoy.', { color: GRIS });
}

function titulo(c: Lienzo, t: string, color: ReturnType<typeof rgb>): void {
  c.espacio(40); c.hueco(8);
  c.page.drawRectangle({ x: M, y: c.y - 13, width: 3, height: 13, color });
  c.texto(t, { size: 12.5, bold: true, x: M + 10 });
  c.hueco(2);
}
function filaDato(c: Lienzo, nombre: string, hoy: number, ayer: number, media7: number): void {
  const a = compara(hoy, ayer), m = compara(hoy, media7);
  c.espacio(18);
  c.page.drawText(limpio(nombre), { x: M, y: c.y - 11, size: 10.5, font: c.f, color: TINTA });
  c.page.drawText(fmt(hoy), { x: M + 190, y: c.y - 12, size: 13, font: c.fb, color: TINTA });
  c.page.drawText(`frente a ayer: ${a.t}`, { x: M + 260, y: c.y - 11, size: 9.5, font: c.f, color: a.c });
  c.page.drawText(`frente a la media de 7 días: ${m.t}`, { x: M + 370, y: c.y - 11, size: 9.5, font: c.f, color: m.c });
  c.y -= 18;
}
function lista(c: Lienzo, t: string, items: string[], color: ReturnType<typeof rgb>): void {
  titulo(c, t, color);
  if (!items.length) { c.texto('Sin datos suficientes hoy.', { color: GRIS }); return; }
  for (const i of items) c.texto('• ' + i);
}
function fechaLarga(f: string): string {
  return new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
}
