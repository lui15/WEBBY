-- =====================================================================
-- Webby · todas las fases: historial con GitHub y veredictos, informe diario,
-- anuncios (presupuesto, tope y modo automático) y ajustes.
-- Solo esquema webby. No toca nada de public.
-- =====================================================================

-- ---------- Historial: cada cambio con su commit/PR, archivos, autor y veredicto a 14 días ----------
alter table webby.actions drop constraint if exists actions_tipo_check;
alter table webby.actions add constraint actions_tipo_check check (tipo in (
  'cambio_web','cambio_manual','aprobada','rechazada','objetivo','resena','ficha',
  'commit','pull_request','anuncios','revertido'));

alter table webby.actions
  add column if not exists categoria text check (categoria in ('seo','anuncios','conversion','contenido','diseno','otro')),
  add column if not exists objetivo text,
  add column if not exists repo text,
  add column if not exists commit_sha text,
  add column if not exists archivos jsonb,
  add column if not exists autor text,
  add column if not exists metrica text check (metrica in ('clics','impresiones','presupuestos','sesiones')),
  add column if not exists valor_antes numeric,
  add column if not exists valor_despues numeric,
  add column if not exists veredicto text check (veredicto in ('midiendo','funciono','sin_efecto','no_funciono')),
  add column if not exists medir_desde date,
  add column if not exists medir_hasta date,
  add column if not exists revertido_por text;

-- ---------- Informe diario (7:00 a 7:00, hora de Madrid) ----------
create table if not exists webby.informes_diarios (
  fecha date primary key,
  desde timestamptz not null,
  hasta timestamptz not null,
  contenido jsonb not null,
  enviado_a text,
  enviado_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

-- ---------- Anuncios: presupuesto del mes, tope diario y modo automático por web ----------
create table if not exists webby.ads_config (
  site_id text primary key references webby.sites (id) on delete cascade,
  presupuesto_mes numeric(10,2) check (presupuesto_mes >= 0),
  tope_diario numeric(10,2) check (tope_diario >= 0),
  modo_auto boolean not null default false,
  customer_id text,
  updated_at timestamptz not null default now()
);
insert into webby.ads_config (site_id) select id from webby.sites on conflict do nothing;

create table if not exists webby.ads_gasto (
  site_id text not null references webby.sites (id) on delete cascade,
  fecha date not null,
  importe numeric(10,2) not null default 0,
  primary key (site_id, fecha)
);

-- Comprobación de topes EN LA BASE DE DATOS: cualquier gasto pasa por aquí antes de hacerse.
create or replace function webby.puede_gastar(p_site text, p_importe numeric)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare c record; hoy numeric; mes numeric;
begin
  select * into c from webby.ads_config where site_id = p_site;
  if c is null or c.tope_diario is null or c.presupuesto_mes is null or p_importe <= 0 then return false; end if;
  select coalesce(sum(importe), 0) into hoy from webby.ads_gasto where site_id = p_site and fecha = (now() at time zone 'Europe/Madrid')::date;
  select coalesce(sum(importe), 0) into mes from webby.ads_gasto where site_id = p_site
    and fecha >= date_trunc('month', now() at time zone 'Europe/Madrid')::date;
  return hoy + p_importe <= c.tope_diario and mes + p_importe <= c.presupuesto_mes;
end $$;

-- ---------- Ajustes (correo del informe, hora, etc.) ----------
create table if not exists webby.ajustes (
  clave text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------- Seguridad ----------
do $$
declare t text;
begin
  foreach t in array array['informes_diarios','ads_config','ads_gasto','ajustes'] loop
    execute format('alter table webby.%I enable row level security', t);
    execute format('grant all on webby.%I to service_role', t);
    execute format('grant select, insert, update on webby.%I to authenticated', t);
    execute format('drop policy if exists owner_all on webby.%I', t);
    execute format('create policy owner_all on webby.%I for all to authenticated using ((select webby.is_owner())) with check ((select webby.is_owner()))', t);
  end loop;
end $$;
revoke all on function webby.puede_gastar(text, numeric) from public, anon;
grant execute on function webby.puede_gastar(text, numeric) to authenticated, service_role;

-- Secreto del webhook de GitHub (se genera en el servidor y se enseña solo al dueño dentro de Webby)
create or replace function webby.github_webhook_secret(p_crear boolean default false)
returns text language plpgsql security definer set search_path = ''
as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'webby_github_webhook';
  if s is null and p_crear then
    s := encode(extensions.gen_random_bytes(24), 'hex');
    perform vault.create_secret(s, 'webby_github_webhook', 'Secreto del webhook de GitHub para Webby');
  end if;
  return s;
end $$;
revoke all on function webby.github_webhook_secret(boolean) from public, anon, authenticated;
grant execute on function webby.github_webhook_secret(boolean) to service_role;

-- (aplicado aparte como webby_tendencias_y_cron) función webby.busquedas_tendencia y calendario pg_cron:
-- 04:20 UTC sync-google · 04:40 UTC webby-motor diario · 05:00 y 06:00 UTC informe (solo envía a las 7:00 de Madrid)
-- lunes 06:15/06:25/06:35 UTC webby-analisis (una web cada vez). Ver supabase/migrations para el SQL completo.
