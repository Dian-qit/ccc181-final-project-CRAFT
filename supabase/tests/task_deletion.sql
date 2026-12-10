begin;

do $$
declare
    leader_id uuid := gen_random_uuid();
    creator_id uuid := gen_random_uuid();
    submitter_id uuid := gen_random_uuid();
    outsider_id uuid := gen_random_uuid();
    test_project_id uuid := gen_random_uuid();
    creator_task_id uuid := gen_random_uuid();
    leader_task_id uuid := gen_random_uuid();
    preserved_task_id uuid := gen_random_uuid();
    creator_submission_id uuid := gen_random_uuid();
    leader_submission_id uuid := gen_random_uuid();
    creator_file_path text;
    leader_file_path text;
begin
    insert into auth.users (id, email)
    select user_id, user_id::text || '@example.test'
    from unnest(array[leader_id, creator_id, submitter_id, outsider_id]) as fixture(user_id);

    insert into public.projects (id, name, created_by)
    values (test_project_id, 'Task deletion regression', leader_id);

    insert into public.project_members (project_id, user_id, role)
    values (test_project_id, creator_id, 'member'), (test_project_id, submitter_id, 'member');

    insert into public.tasks (id, project_id, title, created_by)
    values
        (creator_task_id, test_project_id, 'Creator deletes this task', creator_id),
        (leader_task_id, test_project_id, 'Leader deletes this task', creator_id),
        (preserved_task_id, test_project_id, 'Unrelated task', leader_id);

    insert into public.task_assignees (task_id, user_id)
    values (creator_task_id, submitter_id), (leader_task_id, submitter_id);

    insert into public.task_submissions (id, task_id, submitted_by)
    values (creator_submission_id, creator_task_id, submitter_id), (leader_submission_id, leader_task_id, submitter_id);

    creator_file_path := creator_task_id::text || '/' || submitter_id::text || '/' || creator_submission_id::text || '/' || gen_random_uuid()::text;
    leader_file_path := leader_task_id::text || '/' || submitter_id::text || '/' || leader_submission_id::text || '/' || gen_random_uuid()::text;

    insert into public.task_submission_files (submission_id, file_name, storage_path, content_type, file_size)
    values
        (creator_submission_id, 'report.pdf', creator_file_path, 'application/pdf', 1),
        (leader_submission_id, 'report.pdf', leader_file_path, 'application/pdf', 1);

    insert into public.task_submission_links (submission_id, title, url)
    values
        (creator_submission_id, 'Report', 'https://example.test/report'),
        (leader_submission_id, 'Report', 'https://example.test/report');

    perform set_config('request.jwt.claim.sub', '', true);
    begin
        perform public.delete_project_task(creator_task_id);
        raise exception 'Unauthenticated users must not delete tasks';
    exception when insufficient_privilege then
        null;
    end;

    perform set_config('request.jwt.claim.sub', outsider_id::text, true);
    begin
        perform public.delete_project_task(creator_task_id);
        raise exception 'Outsiders must not delete tasks';
    exception when insufficient_privilege then
        null;
    end;

    if private.can_delete_project_task_deliverable(creator_file_path) then
        raise exception 'Outsiders must not be able to clean up task deliverables';
    end if;

    perform set_config('request.jwt.claim.sub', submitter_id::text, true);
    begin
        perform public.delete_project_task(creator_task_id);
        raise exception 'Assignees and submitters must not delete tasks they did not create';
    exception when insufficient_privilege then
        null;
    end;

    if private.can_delete_project_task_deliverable(creator_file_path)
        or (select count(*) from public.task_submissions where task_id in (creator_task_id, leader_task_id)) <> 2
        or exists (select 1 from public.project_activity where project_id = test_project_id) then
        raise exception 'Denied task deletions must preserve submissions and leave no deletion activity';
    end if;

    perform set_config('request.jwt.claim.sub', creator_id::text, true);
    if not private.can_delete_project_task_deliverable(creator_file_path)
        or private.can_delete_project_task_deliverable('invalid/path') then
        raise exception 'Task creators must be able to clean up other members'' deliverables using valid paths';
    end if;

    perform public.delete_project_task(creator_task_id);

    perform set_config('request.jwt.claim.sub', leader_id::text, true);
    if not private.can_delete_project_task_deliverable(leader_file_path) then
        raise exception 'Project leaders must be able to clean up task deliverables';
    end if;

    perform public.delete_project_task(leader_task_id);

    if exists (select 1 from public.tasks where id in (creator_task_id, leader_task_id))
        or exists (select 1 from public.task_assignees where task_id in (creator_task_id, leader_task_id))
        or exists (select 1 from public.task_submissions where task_id in (creator_task_id, leader_task_id))
        or exists (select 1 from public.task_submission_files where submission_id in (creator_submission_id, leader_submission_id))
        or exists (select 1 from public.task_submission_links where submission_id in (creator_submission_id, leader_submission_id)) then
        raise exception 'Task deletion must remove submissions, files, links, and assignments';
    end if;

    if (select count(*) from public.project_activity
        where project_id = test_project_id and event_type = 'task_deleted' and task_id is null) <> 2
        or not exists (select 1 from public.project_activity
            where project_id = test_project_id and event_type = 'task_deleted' and actor_id = creator_id and task_title = 'Creator deletes this task')
        or not exists (select 1 from public.project_activity
            where project_id = test_project_id and event_type = 'task_deleted' and actor_id = leader_id and task_title = 'Leader deletes this task') then
        raise exception 'Task deletion must retain activity with the actor and deleted task title';
    end if;

    if not exists (select 1 from public.tasks where id = preserved_task_id)
        or not exists (select 1 from public.projects where id = test_project_id)
        or (select count(*) from public.project_members where project_id = test_project_id) <> 3 then
        raise exception 'Task deletion must preserve unrelated tasks, projects, and memberships';
    end if;

    raise notice 'Task deletion regression checks passed';
end;
$$;

rollback;
