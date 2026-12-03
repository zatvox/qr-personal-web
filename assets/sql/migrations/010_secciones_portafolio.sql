-- ============================================================
-- 010 · Secciones propias del portafolio
-- Antes: 2 grupos fijos (Funcional / En desarrollo) por el campo `estado`.
-- Ahora: secciones con nombre libre, ordenables.
--   Gratis: hasta 2 secciones · Pro: hasta 6 (tope forzado en la BD).
-- Idempotente: se puede correr más de una vez.
-- Los trabajos de quien ya tenía nombres de grupo pasan solos a sus
-- secciones. `estado` se conserva (solo importa 'privado' vs público).
-- ============================================================

-- 1) Tabla de secciones
create table if not exists public.portfolio_secciones (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  nombre     text not null check (char_length(btrim(nombre)) between 1 and 40),
  orden      int  not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_psecc_profile_orden
  on public.portfolio_secciones (profile_id, orden);

-- 2) Cada trabajo apunta (opcional) a una sección.
--    Si se borra la sección, el trabajo NO se pierde: queda "sin sección".
alter table public.portfolio_items
  add column if not exists seccion_id uuid
  references public.portfolio_secciones(id) on delete set null;

create index if not exists idx_pitems_seccion on public.portfolio_items (seccion_id);

-- 3) Tope por plan (solo frena altas; con auth.uid() NULL — SQL Editor — no aplica)
create or replace function public.limitar_secciones_portafolio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan  text;
  v_total int;
  v_max   int;
begin
  if auth.uid() is null then
    return new;
  end if;
  v_plan := public.plan_efectivo(new.profile_id);
  select count(*) into v_total from public.portfolio_secciones where profile_id = new.profile_id;
  v_max := case when v_plan = 'pro' then 6 else 2 end;
  if v_total >= v_max then
    raise exception 'Tu plan permite hasta % sección(es) en el portafolio.', v_max;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_limitar_secciones on public.portfolio_secciones;
create trigger trg_limitar_secciones
  before insert on public.portfolio_secciones
  for each row execute function public.limitar_secciones_portafolio();

-- 4) Integridad: la sección de un trabajo debe ser del mismo perfil
create or replace function public.validar_seccion_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.seccion_id is not null and not exists (
    select 1 from public.portfolio_secciones s
    where s.id = new.seccion_id and s.profile_id = new.profile_id
  ) then
    raise exception 'La sección no pertenece a este perfil.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validar_seccion_item on public.portfolio_items;
create trigger trg_validar_seccion_item
  before insert or update of seccion_id on public.portfolio_items
  for each row execute function public.validar_seccion_item();

-- 5) RLS: el visitante puede leer los NOMBRES de sección si el portafolio es público
alter table public.portfolio_secciones enable row level security;

drop policy if exists "psecc_select" on public.portfolio_secciones;
create policy "psecc_select" on public.portfolio_secciones
  for select
  using (
    exists (select 1 from public.profiles p
            where p.id = portfolio_secciones.profile_id and p.user_id = auth.uid())
    or exists (select 1 from public.profiles p
               where p.id = portfolio_secciones.profile_id
                 and p.activo = true and p.mostrar_portafolio = true)
  );

drop policy if exists "psecc_insert" on public.portfolio_secciones;
create policy "psecc_insert" on public.portfolio_secciones
  for insert
  with check (exists (select 1 from public.profiles p
                      where p.id = portfolio_secciones.profile_id and p.user_id = auth.uid()));

drop policy if exists "psecc_update" on public.portfolio_secciones;
create policy "psecc_update" on public.portfolio_secciones
  for update
  using (exists (select 1 from public.profiles p
                 where p.id = portfolio_secciones.profile_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.profiles p
                      where p.id = portfolio_secciones.profile_id and p.user_id = auth.uid()));

drop policy if exists "psecc_delete" on public.portfolio_secciones;
create policy "psecc_delete" on public.portfolio_secciones
  for delete
  using (exists (select 1 from public.profiles p
                 where p.id = portfolio_secciones.profile_id and p.user_id = auth.uid()));

-- 6) Migrar los grupos antiguos a secciones (solo perfiles con nombres de grupo
--    y que aún no tengan secciones). Los perfiles sin nombres siguen en lista única.
do $$
declare
  r  record;
  s1 uuid;
  s2 uuid;
begin
  for r in
    select p.id,
           nullif(btrim(coalesce(p.portafolio_label_a, '')), '') as a,
           nullif(btrim(coalesce(p.portafolio_label_b, '')), '') as b
      from public.profiles p
     where (nullif(btrim(coalesce(p.portafolio_label_a, '')), '') is not null
         or nullif(btrim(coalesce(p.portafolio_label_b, '')), '') is not null)
       and not exists (select 1 from public.portfolio_secciones s where s.profile_id = p.id)
  loop
    if exists (select 1 from public.portfolio_items where profile_id = r.id and estado = 'funcional') then
      insert into public.portfolio_secciones (profile_id, nombre, orden)
      values (r.id, coalesce(r.a, 'Funcionales'), 0) returning id into s1;
      update public.portfolio_items set seccion_id = s1
       where profile_id = r.id and estado = 'funcional';
    end if;
    if exists (select 1 from public.portfolio_items where profile_id = r.id and estado = 'desarrollo') then
      insert into public.portfolio_secciones (profile_id, nombre, orden)
      values (r.id, coalesce(r.b, 'En desarrollo'), 1) returning id into s2;
      update public.portfolio_items set seccion_id = s2
       where profile_id = r.id and estado = 'desarrollo';
    end if;
  end loop;
end $$;
