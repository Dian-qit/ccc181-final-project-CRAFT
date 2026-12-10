drop trigger if exists prevent_task_deletion_with_submissions on public.tasks;
drop function if exists private.prevent_task_deletion_with_submissions();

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
            and (select private.is_project_member(task.project_id))
            and (
                task.created_by = (select auth.uid())
                or (select private.is_project_leader(task.project_id))
            )
    );
end;
$$;

revoke all on function private.can_delete_project_task_deliverable(text) from public, anon;
grant execute on function private.can_delete_project_task_deliverable(text) to authenticated;

drop policy if exists "Project leaders can clean up task deliverables" on storage.objects;
drop policy if exists "Task managers can clean up task deliverables" on storage.objects;
create policy "Task managers can clean up task deliverables"
    on storage.objects
    for delete
    to authenticated
    using (
        bucket_id = 'craft-task-deliverables'
        and (select private.can_delete_project_task_deliverable(name))
    );
