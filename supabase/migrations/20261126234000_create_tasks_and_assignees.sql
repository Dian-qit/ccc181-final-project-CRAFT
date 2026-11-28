create table if not exists public.tasks (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references public.projects (id) on delete cascade,
    title text not null check (char_length(btrim(title)) between 1 and 160),
    description text check (description is null or char_length(description) <= 4000),
    due_date date,
    status text not null default 'not_started'
        check (status in ('not_started', 'in_progress', 'completed')),
    created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.task_assignees (
    task_id uuid not null references public.tasks (id) on delete cascade,
    user_id uuid not null references public.profiles (id) on delete cascade,
    assigned_at timestamptz not null default now(),
    primary key (task_id, user_id)
);

create index if not exists tasks_project_created_at_idx
    on public.tasks (project_id, created_at desc);

create index if not exists task_assignees_user_id_idx
    on public.task_assignees (user_id, task_id);

alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;

revoke all on public.tasks from anon, authenticated;
grant select on public.tasks to authenticated;

revoke all on public.task_assignees from anon, authenticated;
grant select on public.task_assignees to authenticated;

create or replace function private.can_access_project_task(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.tasks as task
        where task.id = target_task_id
            and (select private.is_project_member(task.project_id))
    );
$$;

revoke all on function private.can_access_project_task(uuid) from public, anon;
grant execute on function private.can_access_project_task(uuid) to authenticated;

drop policy if exists "Project members can view their tasks" on public.tasks;
create policy "Project members can view their tasks"
    on public.tasks
    for select
    to authenticated
    using ((select private.is_project_member(project_id)));

drop policy if exists "Project members can view task assignees" on public.task_assignees;
create policy "Project members can view task assignees"
    on public.task_assignees
    for select
    to authenticated
    using ((select private.can_access_project_task(task_id)));

create or replace function public.save_project_task(
    input_task_id uuid,
    input_project_id uuid,
    input_title text,
    input_description text,
    input_due_date date,
    input_status text,
    input_assignee_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
    saved_task_id uuid;
begin
    if signed_in_user_id is null
        or not (select private.is_project_member(input_project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    if input_title is null or char_length(btrim(input_title)) not between 1 and 160 then
        raise exception using errcode = '22023', message = 'Task title must be between 1 and 160 characters';
    end if;

    if char_length(coalesce(input_description, '')) > 4000 then
        raise exception using errcode = '22023', message = 'Task description cannot exceed 4000 characters';
    end if;

    if input_status is null or input_status not in ('not_started', 'in_progress', 'completed') then
        raise exception using errcode = '22023', message = 'Invalid task status';
    end if;

    if exists (
        select 1
        from unnest(coalesce(input_assignee_ids, array[]::uuid[])) as selected(user_id)
        where not exists (
            select 1
            from public.project_members as member
            where member.project_id = input_project_id
                and member.user_id = selected.user_id
        )
    ) then
        raise exception using errcode = '22023', message = 'Every assignee must be a member of this project';
    end if;

    if input_task_id is null then
        insert into public.tasks (
            project_id,
            title,
            description,
            due_date,
            status,
            created_by
        )
        values (
            input_project_id,
            btrim(input_title),
            nullif(btrim(coalesce(input_description, '')), ''),
            input_due_date,
            input_status,
            signed_in_user_id
        )
        returning id into saved_task_id;
    else
        update public.tasks
        set
            title = btrim(input_title),
            description = nullif(btrim(coalesce(input_description, '')), ''),
            due_date = input_due_date,
            status = input_status,
            updated_at = now()
        where id = input_task_id
            and project_id = input_project_id
        returning id into saved_task_id;

        if saved_task_id is null then
            raise exception using errcode = 'P0002', message = 'Task not found in this project';
        end if;

        delete from public.task_assignees
        where task_id = saved_task_id;
    end if;

    insert into public.task_assignees (task_id, user_id)
    select distinct saved_task_id, selected.user_id
    from unnest(coalesce(input_assignee_ids, array[]::uuid[])) as selected(user_id);

    return saved_task_id;
end;
$$;

create or replace function public.delete_project_task(input_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    task_project_id uuid;
begin
    select project_id
        into task_project_id
        from public.tasks
        where id = input_task_id;

    if task_project_id is null then
        raise exception using errcode = 'P0002', message = 'Task not found';
    end if;

    if not (select private.is_project_member(task_project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    delete from public.tasks
    where id = input_task_id;
end;
$$;

revoke all on function public.save_project_task(uuid, uuid, text, text, date, text, uuid[]) from public, anon, authenticated;
revoke all on function public.delete_project_task(uuid) from public, anon, authenticated;
grant execute on function public.save_project_task(uuid, uuid, text, text, date, text, uuid[]) to authenticated;
grant execute on function public.delete_project_task(uuid) to authenticated;
