-- Concreazy schema, as applied to the Supabase project (migration: concreazy_init).

create table public.concreazy_days (
  day date primary key,
  float_override numeric(7,2),
  updated_at timestamptz not null default now()
);

create table public.concreazy_loads (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  ordered_at timestamptz not null default now(),
  order_m3 numeric(7,2) not null check (order_m3 > 0),
  mpa smallint not null check (mpa between 40 and 120 and mpa % 5 = 0),
  truck_number text,
  lorry_status text check (lorry_status in ('on_way','on_site','unloading','left_site')),
  job_m3 numeric(7,2) check (job_m3 >= 0),
  float_delta numeric(7,2),
  float_confirmed_at timestamptz,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index concreazy_loads_day_idx on public.concreazy_loads (day, ordered_at);

-- Opening float for a day: the latest manual override on or before that day,
-- plus every confirmed amount back to float since then (up to the day before).
create function public.concreazy_opening_float(p_day date)
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  with o as (
    select day, float_override
    from public.concreazy_days
    where day <= p_day and float_override is not null
    order by day desc
    limit 1
  )
  select coalesce((select float_override from o), 0)
       + coalesce((
           select sum(l.float_delta)
           from public.concreazy_loads l
           where l.day < p_day
             and l.float_delta is not null
             and l.day >= coalesce((select day from o), '-infinity'::date)
         ), 0);
$$;

alter table public.concreazy_days enable row level security;
alter table public.concreazy_loads enable row level security;

-- No login yet: the app uses the public key, so anyone with the app can read and write these two tables.
create policy "concreazy_days open access" on public.concreazy_days
  for all to anon, authenticated using (true) with check (true);
create policy "concreazy_loads open access" on public.concreazy_loads
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.concreazy_days, public.concreazy_loads to anon, authenticated;
grant execute on function public.concreazy_opening_float(date) to anon, authenticated;

alter publication supabase_realtime add table public.concreazy_loads, public.concreazy_days;
