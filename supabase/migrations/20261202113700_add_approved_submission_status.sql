alter table public.task_submissions
    drop constraint if exists task_submissions_status_check;

alter table public.task_submissions
    add constraint task_submissions_status_check
    check (status in ('submitted', 'in_review', 'revision_needed', 'approved'));

create or replace function public.review_task_submission(
    input_submission_id uuid,
    input_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
    task_id uuid;
    task_project_id uuid;
    task_title text;
    task_creator_id uuid;
    submitter_id uuid;
    previous_status text;
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    if input_status is null or input_status not in ('in_review', 'revision_needed', 'approved') then
        raise exception using errcode = '22023', message = 'Choose a valid review status';
    end if;

    select submission.task_id, submission.submitted_by, submission.status
        into task_id, submitter_id, previous_status
        from public.task_submissions as submission
        where submission.id = input_submission_id
        for update;

    if not found then
        raise exception using errcode = 'P0002', message = 'Submission not found';
    end if;

    select task.project_id, task.title, task.created_by
        into task_project_id, task_title, task_creator_id
        from public.tasks as task
        where task.id = task_id;

    if not found then
        raise exception using errcode = 'P0002', message = 'Task not found';
    end if;

    if not (select private.is_project_member(task_project_id)) then
        raise exception using errcode = '42501', message = 'You are not a member of this project';
    end if;

    if submitter_id = signed_in_user_id then
        raise exception using errcode = '42501', message = 'You cannot review your own submission';
    end if;

    if not (select private.is_project_leader(task_project_id))
        and task_creator_id is distinct from signed_in_user_id
        and not exists (
            select 1
            from public.task_assignees as assignment
            where assignment.task_id = task_id
                and assignment.user_id = signed_in_user_id
        ) then
        raise exception using errcode = '42501', message = 'Only the project leader, task creator, or another assignee can review this submission';
    end if;

    if previous_status is distinct from input_status then
        update public.task_submissions
        set
            status = input_status,
            reviewed_by = signed_in_user_id,
            reviewed_at = now()
        where id = input_submission_id;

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
            task_id,
            signed_in_user_id,
            'submission_reviewed',
            task_title,
            jsonb_build_object(
                'submission_id', input_submission_id,
                'status',
                jsonb_build_object('from', previous_status, 'to', input_status)
            )
        );
    end if;
end;
$$;

revoke all on function public.review_task_submission(uuid, text) from public, anon, authenticated;
grant execute on function public.review_task_submission(uuid, text) to authenticated;
