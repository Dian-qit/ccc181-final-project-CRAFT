create or replace function private.can_delete_project_task_deliverable(input_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    path_folders text[] := storage.foldername(input_object_name);
    uuid_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
    if cardinality(path_folders) is distinct from 3
        or path_folders[1] !~ uuid_pattern
        or path_folders[2] !~ uuid_pattern
        or path_folders[3] !~ uuid_pattern
        or split_part(input_object_name, '/', 4) !~ uuid_pattern then
        return false;
    end if;

    return exists (
        select 1
        from public.tasks as task
        where task.id = path_folders[1]::uuid
            and (select private.is_project_leader(task.project_id))
    );
end;
$$;

revoke all on function private.can_delete_project_task_deliverable(text) from public, anon;
grant execute on function private.can_delete_project_task_deliverable(text) to authenticated;

drop policy if exists "Project leaders can clean up task deliverables" on storage.objects;
create policy "Project leaders can clean up task deliverables"
    on storage.objects
    for delete
    to authenticated
    using (
        bucket_id = 'craft-task-deliverables'
        and (select private.can_delete_project_task_deliverable(name))
    );

create or replace function public.delete_project(input_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    if not exists (
        select 1
        from public.projects as project
        where project.id = input_project_id
    ) then
        raise exception using errcode = 'P0002', message = 'Project not found';
    end if;

    if not (select private.is_project_leader(input_project_id)) then
        raise exception using errcode = '42501', message = 'Only the project leader can delete this project';
    end if;

    delete from public.task_submissions as submission
    using public.tasks as project_task
    where submission.task_id = project_task.id
        and project_task.project_id = input_project_id;

    delete from public.projects as project
    where project.id = input_project_id;
end;
$$;

revoke all on function public.delete_project(uuid) from public, anon, authenticated;
grant execute on function public.delete_project(uuid) to authenticated;
