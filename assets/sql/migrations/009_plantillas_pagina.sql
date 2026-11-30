-- ============================================================
-- 009 — Plantillas de la página pública (profiles.tema_plantilla)
-- Idempotente: se puede correr más de una vez.
--
--   tarjeta    (gratis) columna angosta de siempre
--   portafolio (gratis) ancho completo, trabajos en rejilla
--   enfoque    (Pro)    una sola acción
--   catalogo   (Pro)    rejilla de productos + pedido por WhatsApp
--   minimal    (Pro)    oscura y sobria
--
-- La BD manda: un perfil Gratis NO puede guardar una plantilla Pro
-- (aunque llame a la API a mano). Pasan el SQL Editor / service role
-- (auth.uid() NULL) y el admin.
-- ============================================================

alter table public.profiles
  add column if not exists tema_plantilla text not null default 'tarjeta';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_tema_plantilla_check') then
    alter table public.profiles
      add constraint profiles_tema_plantilla_check
      check (tema_plantilla in ('tarjeta','portafolio','enfoque','catalogo','minimal'));
  end if;
end $$;

create or replace function public.limitar_plantilla_pro()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro boolean;
begin
  if new.tema_plantilla not in ('enfoque','catalogo','minimal') then
    return new;                                   -- plantillas gratis: siempre permitidas
  end if;
  if tg_op = 'UPDATE' and new.tema_plantilla is not distinct from old.tema_plantilla then
    return new;                                   -- no la está cambiando (p. ej. plan vencido): no bloquear otros guardados
  end if;
  if auth.uid() is null or public.es_admin() then
    return new;                                   -- SQL Editor / admin
  end if;

  if tg_op = 'UPDATE' then
    -- Se usa el plan ya guardado (old): proteger_columnas_plan impide que el usuario lo cambie
    v_pro := old.plan = 'pro'
             and (old.plan_vence_en is null
                  or old.plan_vence_en >= (now() at time zone 'America/Lima')::date);
  else
    v_pro := false;                               -- un perfil nuevo nace en Gratis
  end if;

  if not v_pro then
    raise exception 'La plantilla "%" es del plan Pro.', new.tema_plantilla
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_limitar_plantilla_pro on public.profiles;
create trigger trg_limitar_plantilla_pro
  before insert or update on public.profiles
  for each row execute function public.limitar_plantilla_pro();
