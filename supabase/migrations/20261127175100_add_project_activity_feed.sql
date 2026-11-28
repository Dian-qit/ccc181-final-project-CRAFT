create table if not exists public.project_activity (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references public.projects (id) on delete cascade,
    task_id uuid references public.tasks (id) on delete set null,
    actor_id uuid constraint project_activity_actor_id_fkey references public.profiles (id) on delete set null,
    event_type text not null check (event_type in ('task_created', 'task_updated', 'task_deleted')),
    task_title text not null check (char_length(btrim(task_title)) between 1 and 160),
    changes jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists project_activity_project_created_at_idx
    on public.project_activity (project_id, created_at desc);

alter table public.project_activity enable row level security;

revoke all on public.project_activity from anon, authenticated;
grant select on public.project_activity to authenticated;

drop policy if exists "Project members can view project activity" on public.project_activity;
create policy "Project members can view project activity"
    on public.project_activity
    for select
    to authenticated
    using ((select private.is_project_member(project_id)));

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
    previous_task public.tasks%rowtype;
    previous_assignee_ids uuid[] := array[]::uuid[];
    current_assignee_ids uuid[] := array[]::uuid[];
    added_assignee_ids uuid[] := array[]::uuid[];
    removed_assignee_ids uuid[] := array[]::uuid[];
    normalized_title text;
    normalized_description text;
    activity_changes jsonb := '{}'::jsonb;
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

    normalized_title := btrim(input_title);
    normalized_description := nullif(btrim(coalesce(input_description, '')), '');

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
            normalized_title,
            normalized_description,
            input_due_date,
            input_status,
            signed_in_user_id
        )
        returning id into saved_task_id;
    else
        select task.*
            into previous_task
            from public.tasks as task
            where task.id = input_task_id
                and task.project_id = input_project_id
            for update;

        if not found then
            raise exception using errcode = 'P0002', message = 'Task not found in this project';
        end if;

        select coalesce(array_agg(assignment.user_id order by assignment.user_id), array[]::uuid[])
            into previous_assignee_ids
            from public.task_assignees as assignment
            where assignment.task_id = input_task_id;

        update public.tasks
        set
            title = normalized_title,
            description = normalized_description,
            due_date = input_due_date,
            status = input_status,
            updated_at = now()
        where id = input_task_id
            and project_id = input_project_id
        returning id into saved_task_id;

        delete from public.task_assignees
        where task_id = saved_task_id;
    end if;

    insert into public.task_assignees (task_id, user_id)
    select distinct saved_task_id, selected.user_id
    from unnest(coalesce(input_assignee_ids, array[]::uuid[])) as selected(user_id);

    select coalesce(array_agg(assignment.user_id order by assignment.user_id), array[]::uuid[])
        into current_assignee_ids
        from public.task_assignees as assignment
        where assignment.task_id = saved_task_id;

    if input_task_id is null then
        insert into public.project_activity (
            project_id,
            task_id,
            actor_id,
            event_type,
            task_title
        )
        values (
            input_project_id,
            saved_task_id,
            signed_in_user_id,
            'task_created',
            normalized_title
        );
    else
        if previous_task.title is distinct from normalized_title then
            activity_changes := activity_changes || jsonb_build_object(
                'title',
                jsonb_build_object('from', previous_task.title, 'to', normalized_title)
            );
        end if;

        if previous_task.description is distinct from normalized_description then
            activity_changes := activity_changes || jsonb_build_object(
                'description',
                jsonb_build_object('from', previous_task.description, 'to', normalized_description)
            );
        end if;

        if previous_task.due_date is distinct from input_due_date then
            activity_changes := activity_changes || jsonb_build_object(
                'due_date',
                jsonb_build_object('from', previous_task.due_date, 'to', input_due_date)
            );
        end if;

        if previous_task.status is distinct from input_status then
            activity_changes := activity_changes || jsonb_build_object(
                'status',
                jsonb_build_object('from', previous_task.status, 'to', input_status)
            );
        end if;

        select coalesce(array_agg(selected.user_id order by selected.user_id), array[]::uuid[])
            into added_assignee_ids
            from unnest(current_assignee_ids) as selected(user_id)
            where not (selected.user_id = any(previous_assignee_ids));

        select coalesce(array_agg(selected.user_id order by selected.user_id), array[]::uuid[])
            into removed_assignee_ids
            from unnest(previous_assignee_ids) as selected(user_id)
            where not (selected.user_id = any(current_assignee_ids));

        if cardinality(added_assignee_ids) > 0 then
            activity_changes := activity_changes || jsonb_build_object('assignees_added', added_assignee_ids);
        end if;

        if cardinality(removed_assignee_ids) > 0 then
            activity_changes := activity_changes || jsonb_build_object('assignees_removed', removed_assignee_ids);
        end if;

        if activity_changes <> '{}'::jsonb then
            insert into public.project_activity (
                project_id,
                task_id,
                actor_id,
                event_type,
                task_title,
                changes
            )
            values (
                input_project_id,
                saved_task_id,
                signed_in_user_id,
                'task_updated',
                normalized_title,
                activity_changes
            );
        end if;
    end if;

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
    signed_in_user_id uuid := (select auth.uid());
    task_project_id uuid;
    task_title text;
begin
    select task.project_id, task.title
        into task_project_id, task_title
        from public.tasks as task
        where task.id = input_task_id;

    if task_project_id is null then
        raise exception using errcode = 'P0002', message = 'Task not found';
    end if;

    if signed_in_user_id is null
        or not (select private.is_project_member(task_project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    insert into public.project_activity (
        project_id,
        task_id,
        actor_id,
        event_type,
        task_title
    )
    values (
        task_project_id,
        input_task_id,
        signed_in_user_id,
        'task_deleted',
        task_title
    );

    delete from public.tasks
    where id = input_task_id;
end;
$$;

revoke all on function public.save_project_task(uuid, uuid, text, text, date, text, uuid[]) from public, anon, authenticated;
revoke all on function public.delete_project_task(uuid) from public, anon, authenticated;
grant execute on function public.save_project_task(uuid, uuid, text, text, date, text, uuid[]) to authenticated;
grant execute on function public.delete_project_task(uuid) to authenticated;
