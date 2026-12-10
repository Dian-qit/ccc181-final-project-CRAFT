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

    -- Task permission triggers need the leader's membership, which the project deletion cascades away.
    delete from public.tasks as project_task
    where project_task.project_id = input_project_id;

    delete from public.projects as project
    where project.id = input_project_id;
end;
$$;

revoke all on function public.delete_project(uuid) from public, anon, authenticated;
grant execute on function public.delete_project(uuid) to authenticated;
