begin;

create or replace function private.can_receive_workspace_broadcast(target_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select target_topic = 'craft:user:' || (select auth.uid())::text
        or exists (
            select 1
            from public.project_members as member
            where member.user_id = (select auth.uid())
                and target_topic = 'craft:project:' || member.project_id::text
        );
$$;

revoke all on function private.can_receive_workspace_broadcast(text) from public, anon, authenticated;
grant execute on function private.can_receive_workspace_broadcast(text) to authenticated;

drop policy if exists "CRAFT members receive workspace notifications" on realtime.messages;
create policy "CRAFT members receive workspace notifications"
    on realtime.messages
    for select
    to authenticated
    using (
        extension = 'broadcast'
        and topic = (select realtime.topic())
        and private.can_receive_workspace_broadcast((select realtime.topic()))
    );

drop policy if exists "CRAFT notification access stays private" on realtime.messages;
create policy "CRAFT notification access stays private"
    on realtime.messages
    as restrictive
    for select
    to authenticated
    using (
        topic not like 'craft:%'
        or (
            extension = 'broadcast'
            and topic = (select realtime.topic())
            and private.can_receive_workspace_broadcast((select realtime.topic()))
        )
    );

drop policy if exists "CRAFT notifications come from the database" on realtime.messages;
create policy "CRAFT notifications come from the database"
    on realtime.messages
    as restrictive
    for insert
    to authenticated
    with check (topic not like 'craft:%');

create or replace function private.broadcast_workspace_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    changed_row jsonb;
    changed_project_id uuid;
    changed_user_id uuid;
begin
    changed_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;

    if tg_table_name = 'projects' then
        changed_project_id := (changed_row ->> 'id')::uuid;
    elsif tg_table_name in ('project_members', 'tasks', 'project_activity') then
        changed_project_id := (changed_row ->> 'project_id')::uuid;
    elsif tg_table_name in ('task_assignees', 'task_submissions') then
        select task.project_id into changed_project_id
        from public.tasks as task
        where task.id = (changed_row ->> 'task_id')::uuid;
    elsif tg_table_name = 'task_submission_files' then
        select task.project_id into changed_project_id
        from public.task_submissions as submission
        join public.tasks as task on task.id = submission.task_id
        where submission.id = (changed_row ->> 'submission_id')::uuid;
    end if;

    if changed_project_id is not null then
        perform realtime.send(
            jsonb_build_object('project_id', changed_project_id),
            'workspace_changed',
            'craft:project:' || changed_project_id::text,
            true
        );
    end if;

    if tg_table_name = 'project_members' then
        changed_user_id := (changed_row ->> 'user_id')::uuid;
        perform realtime.send(
            jsonb_build_object('project_id', changed_project_id),
            'workspace_changed',
            'craft:user:' || changed_user_id::text,
            true
        );
    end if;

    return null;
end;
$$;

revoke all on function private.broadcast_workspace_change() from public, anon, authenticated;

do $$
declare
    target_table text;
begin
    foreach target_table in array array[
        'projects', 'project_members', 'tasks', 'task_assignees',
        'task_submissions', 'task_submission_files', 'project_activity'
    ] loop
        execute format('drop trigger if exists broadcast_workspace_change on public.%I', target_table);
        execute format(
            'create trigger broadcast_workspace_change after insert or update or delete on public.%I for each row execute function private.broadcast_workspace_change()',
            target_table
        );
    end loop;
end;
$$;

commit;
