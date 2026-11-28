create or replace function private.enforce_project_task_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
begin
    if signed_in_user_id is null
        or not (select private.is_project_member(old.project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    if (select private.is_project_leader(old.project_id))
        or old.created_by = signed_in_user_id then
        if tg_op = 'DELETE' then
            return old;
        end if;

        return new;
    end if;

    if tg_op = 'UPDATE' then
        if old.project_id is not distinct from new.project_id
            and old.title is not distinct from new.title
            and old.description is not distinct from new.description
            and old.due_date is not distinct from new.due_date
            and old.created_by is not distinct from new.created_by
            and old.created_at is not distinct from new.created_at
            and old.status is distinct from new.status
            and exists (
                select 1
                from public.task_assignees as assignment
                where assignment.task_id = old.id
                    and assignment.user_id = signed_in_user_id
            ) then
            return new;
        end if;
    end if;

    raise exception using errcode = '42501', message = 'Only task creators and project leaders can edit or delete this task';
end;
$$;

revoke all on function private.enforce_project_task_permissions() from public, anon, authenticated;

drop trigger if exists enforce_project_task_permissions on public.tasks;
create trigger enforce_project_task_permissions
    before update or delete on public.tasks
    for each row execute function private.enforce_project_task_permissions();

create or replace function public.update_project_task_status(
    input_task_id uuid,
    input_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
    task_project_id uuid;
    task_title text;
    previous_status text;
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    if input_status is null or input_status not in ('not_started', 'in_progress', 'completed') then
        raise exception using errcode = '22023', message = 'Invalid task status';
    end if;

    select task.project_id, task.title, task.status
        into task_project_id, task_title, previous_status
        from public.tasks as task
        where task.id = input_task_id
        for update;

    if not found then
        raise exception using errcode = 'P0002', message = 'Task not found';
    end if;

    if not (select private.is_project_member(task_project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    if not (select private.is_project_leader(task_project_id))
        and not exists (
            select 1
            from public.task_assignees as assignment
            where assignment.task_id = input_task_id
                and assignment.user_id = signed_in_user_id
        ) then
        raise exception using errcode = '42501', message = 'Only task assignees and project leaders can change task status';
    end if;

    if previous_status is distinct from input_status then
        update public.tasks
        set status = input_status, updated_at = now()
        where id = input_task_id;

        insert into public.project_activity (
            project_id,
            task_id,
            actor_id,
            event_type,
            task_title,
            changes
        )
        values (
            task_project_id,
            input_task_id,
            signed_in_user_id,
            'task_updated',
            task_title,
            jsonb_build_object(
                'status',
                jsonb_build_object('from', previous_status, 'to', input_status)
            )
        );
    end if;
end;
$$;

revoke all on function public.update_project_task_status(uuid, text) from public, anon, authenticated;
grant execute on function public.update_project_task_status(uuid, text) to authenticated;
