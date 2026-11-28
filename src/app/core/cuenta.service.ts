import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface EstadoGoogle {
  estado: 'cargando' | 'sin_conectar' | 'conectado';
  conectadoEl?: string;
  ultimaSync?: string;
  error?: string;
}

/** Conexión con Google y botón «Actualizar». */
@Injectable({ providedIn: 'root' })
export class CuentaService {
  private readonly sb = inject(SupabaseService);
  readonly google = signal<EstadoGoogle>({ estado: 'cargando' });
  readonly actualizando = signal(false);
  /** Sube cada vez que se actualiza: las pantallas vuelven a leer sus datos. */
  readonly version = signal(0);

  async cargarEstado(): Promise<void> {
    const { data, error } = await this.sb.client.rpc('integration_status');
    const g = (data as { proveedor: string; connected_at: string; last_sync_at: string; last_error: string }[] | null)
      ?.find((r) => r.proveedor === 'google');
    if (error || !g?.connected_at) { this.google.set({ estado: 'sin_conectar' }); return; }
    this.google.set({ estado: 'conectado', conectadoEl: g.connected_at, ultimaSync: g.last_sync_at ?? undefined, error: g.last_error ?? undefined });
  }

  /** Abre la pantalla de permisos de Google (Search Console, Analytics y enviar el informe por Gmail). */
  async conectarGoogle(volverA = '/ajustes'): Promise<string | null> {
    try {
      const r = await this.sb.fn<{ url?: string; error?: string }>('google-oauth', { returnTo: `${window.location.origin}${volverA}` });
      if (!r.url) return r.error ?? 'No se pudo abrir Google.';
      window.location.href = r.url;
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  /** Trae ahora los datos de Google y el detalle, y recarga todas las pantallas. */
  async actualizar(): Promise<string | null> {
    if (this.actualizando()) return null;
    this.actualizando.set(true);
    try {
      const r = await this.sb.fn<{ ok: boolean; error?: string }>('sync-google', { action: 'sync', days: 5 });
      await this.sb.fn('webby-motor', { action: 'diario' }).catch(() => null);
      await this.cargarEstado();
      this.version.update((v) => v + 1);
      return r.ok ? null : r.error ?? 'No se pudieron traer los datos.';
    } catch (e) {
      return (e as Error).message;
    } finally {
      this.actualizando.set(false);
    }
  }
}
