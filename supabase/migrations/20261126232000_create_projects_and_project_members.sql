create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

insert into public.profiles (id, full_name)
select
    auth_user.id,
    coalesce(
        nullif(btrim(auth_user.raw_user_meta_data ->> 'full_name'), ''),
        split_part(coalesce(auth_user.email, ''), '@', 1)
    )
from auth.users as auth_user
on conflict (id) do nothing;

create table if not exists public.projects (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(btrim(name)) between 1 and 120),
    course_code text check (course_code is null or char_length(course_code) <= 40),
    final_deadline date,
    invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)),
    created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table if not exists public.project_members (
    project_id uuid not null references public.projects (id) on delete cascade,
    user_id uuid not null references public.profiles (id) on delete cascade,
    role text not null check (role in ('leader', 'member')),
    joined_at timestamptz not null default now(),
    primary key (project_id, user_id)
);

create index if not exists project_members_user_id_idx
    on public.project_members (user_id, project_id);

alter table public.projects enable row level security;
alter table public.project_members enable row level security;

revoke all on public.projects from anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;

revoke all on public.project_members from anon, authenticated;
grant select on public.project_members to authenticated;

create or replace function private.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.project_members as member
        where member.project_id = target_project_id
            and member.user_id = (select auth.uid())
    );
$$;

create or replace function private.is_project_leader(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.project_members as member
        where member.project_id = target_project_id
            and member.user_id = (select auth.uid())
            and member.role = 'leader'
    );
$$;

revoke all on function private.is_project_member(uuid) from public, anon;
revoke all on function private.is_project_leader(uuid) from public, anon;
grant execute on function private.is_project_member(uuid) to authenticated;
grant execute on function private.is_project_leader(uuid) to authenticated;

drop policy if exists "Project members can view their projects" on public.projects;
create policy "Project members can view their projects"
    on public.projects
    for select
    to authenticated
    using ((select private.is_project_member(id)));

drop policy if exists "Authenticated users can create projects" on public.projects;
create policy "Authenticated users can create projects"
    on public.projects
    for insert
    to authenticated
    with check (created_by = (select auth.uid()));

drop policy if exists "Project leaders can update their projects" on public.projects;
create policy "Project leaders can update their projects"
    on public.projects
    for update
    to authenticated
    using ((select private.is_project_leader(id)))
    with check ((select private.is_project_leader(id)));

drop policy if exists "Project leaders can delete their projects" on public.projects;
create policy "Project leaders can delete their projects"
    on public.projects
    for delete
    to authenticated
    using ((select private.is_project_leader(id)));

drop policy if exists "Project members can view their roster" on public.project_members;
create policy "Project members can view their roster"
    on public.project_members
    for select
    to authenticated
    using ((select private.is_project_member(project_id)));

create or replace function private.add_project_creator_as_leader()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.project_members (project_id, user_id, role)
    values (new.id, new.created_by, 'leader');

    return new;
end;
$$;

drop trigger if exists on_project_created on public.projects;
create trigger on_project_created
    after insert on public.projects
    for each row execute function private.add_project_creator_as_leader();

create or replace function public.join_project(input_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
    matched_project_id uuid;
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    select project.id
        into matched_project_id
        from public.projects as project
        where project.invite_code = upper(btrim(input_invite_code));

    if matched_project_id is null then
        raise exception using errcode = 'P0002', message = 'Invalid project invite code';
    end if;

    insert into public.project_members (project_id, user_id, role)
    values (matched_project_id, signed_in_user_id, 'member')
    on conflict (project_id, user_id) do nothing;

    return matched_project_id;
end;
$$;

revoke all on function public.join_project(text) from public, anon, authenticated;
grant execute on function public.join_project(text) to authenticated;

grant select on public.profiles to authenticated;

drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Project members can view shared profiles" on public.profiles;
create policy "Project members can view shared profiles"
    on public.profiles
    for select
    to authenticated
    using (
        id = (select auth.uid())
        or exists (
            select 1
            from public.project_members as member
            where member.user_id = profiles.id
                and (select private.is_project_member(member.project_id))
        )
    );
