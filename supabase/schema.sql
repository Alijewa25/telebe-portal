create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '', email text not null, university text not null default '',
  weekly_email_enabled boolean not null default true,
  warning_email_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  course_code text not null, name text not null, teacher text not null default '',
  credit int not null default 0 check (credit >= 0),
  lecture_hours int not null default 0 check (lecture_hours >= 0),
  seminar_hours int not null default 0 check (seminar_hours >= 0),
  lecture_limit int not null default 0, seminar_limit int not null default 0,
  lecture_absences int not null default 0 check (lecture_absences >= 0),
  seminar_absences int not null default 0 check (seminar_absences >= 0),
  pre_exam_score int check (pre_exam_score between 0 and 50),
  exam_score int check (exam_score between 0 and 50),
  warned boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, course_code)
);
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
create policy "own profile read" on public.profiles for select using (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "own subjects" on public.subjects for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- email dəyişdirilə bilməsin (başqasına məktub göndərilməsin)
revoke update on public.profiles from anon, authenticated;
grant update (full_name, university, weekly_email_enabled, warning_email_enabled) on public.profiles to authenticated;

create function public.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, university)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'university',''));
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();
