create or replace function public.remove_project_member(
    input_project_id uuid,
    input_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_role text;
begin
    if (select auth.uid()) is null
        or not (select private.is_project_leader(input_project_id)) then
        raise exception 'Only project leaders can remove members'
            using errcode = '42501';
    end if;

    if input_user_id = (select auth.uid()) then
        raise exception 'You cannot remove yourself from the project'
            using errcode = '42501';
    end if;

    select member.role
    into target_role
    from public.project_members as member
    where member.project_id = input_project_id
        and member.user_id = input_user_id
    for update;

    if not found then
        raise exception 'This user is not a member of the project';
    end if;

    if target_role <> 'member' then
        raise exception 'Project leaders cannot be removed';
    end if;

    delete from public.task_assignees as assignment
    using public.tasks as task
    where assignment.task_id = task.id
        and task.project_id = input_project_id
        and assignment.user_id = input_user_id;

    delete from public.project_members as member
    where member.project_id = input_project_id
        and member.user_id = input_user_id
        and member.role = 'member';
end;
$$;

revoke all on function public.remove_project_member(uuid, uuid) from public, anon;
grant execute on function public.remove_project_member(uuid, uuid) to authenticated;
