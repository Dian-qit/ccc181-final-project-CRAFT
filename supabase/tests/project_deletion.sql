begin;

do $$
declare
    leader_id uuid := gen_random_uuid();
    member_id uuid := gen_random_uuid();
    outsider_id uuid := gen_random_uuid();
    populated_project_id uuid := gen_random_uuid();
    empty_project_id uuid := gen_random_uuid();
    other_project_id uuid := gen_random_uuid();
    submitted_task_id uuid := gen_random_uuid();
    unsubmitted_task_id uuid := gen_random_uuid();
    other_task_id uuid := gen_random_uuid();
    test_submission_id uuid := gen_random_uuid();
begin
    insert into auth.users (id, email)
    values
        (leader_id, leader_id::text || '@example.test'),
        (member_id, member_id::text || '@example.test'),
        (outsider_id, outsider_id::text || '@example.test');

    insert into public.projects (id, name, created_by)
    values
        (populated_project_id, 'Project with members and submissions', leader_id),
        (empty_project_id, 'Empty project', leader_id),
        (other_project_id, 'Unrelated project', leader_id);

    insert into public.project_members (project_id, user_id, role)
    values (populated_project_id, member_id, 'member');

    insert into public.tasks (id, project_id, title, created_by)
    values
        (submitted_task_id, populated_project_id, 'Submitted task created by a member', member_id),
        (unsubmitted_task_id, populated_project_id, 'Task without submissions', leader_id),
        (other_task_id, other_project_id, 'Unrelated task', leader_id);

    insert into public.task_assignees (task_id, user_id)
    values (submitted_task_id, member_id);

    insert into public.task_submissions (id, task_id, submitted_by)
    values (test_submission_id, submitted_task_id, member_id);

    insert into public.task_submission_files (submission_id, file_name, storage_path, content_type, file_size)
    values (test_submission_id, 'deliverable.pdf', submitted_task_id::text || '/' || test_submission_id::text
        || '/' || member_id::text || '/' || gen_random_uuid()::text, 'application/pdf', 1);

    insert into public.task_submission_links (submission_id, title, url)
    values (test_submission_id, 'Deliverable link', 'https://example.test/deliverable');

    insert into public.project_activity (project_id, task_id, actor_id, event_type, task_title)
    values (populated_project_id, submitted_task_id, member_id, 'task_created', 'Submitted task created by a member');

    perform set_config('request.jwt.claim.sub', '', true);

    begin
        perform public.delete_project(populated_project_id);
        raise exception 'An unauthenticated user must not be allowed to delete projects';
    exception when insufficient_privilege then
        null;
    end;

    perform set_config('request.jwt.claim.sub', outsider_id::text, true);

    begin
        perform public.delete_project(populated_project_id);
        raise exception 'An outsider must not be allowed to delete projects';
    exception when insufficient_privilege then
        null;
    end;

    perform set_config('request.jwt.claim.sub', member_id::text, true);

    begin
        perform public.delete_project(populated_project_id);
        raise exception 'A regular member must not be allowed to delete projects';
    exception when insufficient_privilege then
        null;
    end;

    if not exists (select 1 from public.task_submissions where id = test_submission_id)
        or (select count(*) from public.tasks where project_id = populated_project_id) <> 2
        or (select count(*) from public.project_members where project_id = populated_project_id) <> 2 then
        raise exception 'Rejected project deletions must preserve project data';
    end if;

    perform set_config('request.jwt.claim.sub', leader_id::text, true);

    perform public.delete_project(empty_project_id);

    if exists (select 1 from public.projects where id = empty_project_id)
        or exists (select 1 from public.project_members where project_id = empty_project_id) then
        raise exception 'The leader must be able to delete an empty project';
    end if;

    perform public.delete_project(populated_project_id);

    if exists (select 1 from public.projects where id = populated_project_id)
        or exists (select 1 from public.project_members where project_id = populated_project_id)
        or exists (select 1 from public.tasks where project_id = populated_project_id)
        or exists (select 1 from public.task_assignees where task_id in (submitted_task_id, unsubmitted_task_id))
        or exists (select 1 from public.task_submissions where task_id in (submitted_task_id, unsubmitted_task_id))
        or exists (select 1 from public.task_submission_files as file where file.submission_id = test_submission_id)
        or exists (select 1 from public.task_submission_links as link where link.submission_id = test_submission_id)
        or exists (select 1 from public.project_activity where project_id = populated_project_id) then
        raise exception 'Deleting a populated project must remove all its dependent records';
    end if;

    if not exists (select 1 from public.projects where id = other_project_id)
        or not exists (select 1 from public.tasks where id = other_task_id)
        or not exists (select 1 from public.project_members where project_id = other_project_id and user_id = leader_id)
        or (select count(*) from public.profiles where id in (leader_id, member_id, outsider_id)) <> 3 then
        raise exception 'Deleting a project must preserve unrelated projects and user profiles';
    end if;

    begin
        perform public.delete_project(populated_project_id);
        raise exception 'Deleting a missing project must report that it was not found';
    exception when sqlstate 'P0002' then
        null;
    end;

    raise notice 'Project deletion regression checks passed';
end;
$$;

rollback;
