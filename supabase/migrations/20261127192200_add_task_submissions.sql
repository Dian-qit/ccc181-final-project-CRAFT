insert into storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
values (
    'craft-task-deliverables',
    'craft-task-deliverables',
    false,
    26214400,
    array[
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.oasis.opendocument.text',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.oasis.opendocument.presentation',
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'application/zip',
        'application/x-zip-compressed',
        'text/plain',
        'text/csv',
        'text/markdown',
        'application/json',
        'text/javascript',
        'application/javascript',
        'text/x-python',
        'text/x-java-source',
        'text/x-c',
        'text/x-c++',
        'text/css'
    ]::text[]
)
on conflict (id) do update
set
    name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.task_submissions (
    id uuid primary key,
    task_id uuid not null references public.tasks (id) on delete cascade,
    submitted_by uuid not null constraint task_submissions_submitted_by_fkey references public.profiles (id) on delete restrict,
    status text not null default 'submitted'
        check (status in ('submitted', 'in_review', 'revision_needed')),
    submitted_at timestamptz not null default now(),
    reviewed_by uuid constraint task_submissions_reviewed_by_fkey references public.profiles (id) on delete set null,
    reviewed_at timestamptz
);

create table if not exists public.task_submission_files (
    id uuid primary key default gen_random_uuid(),
    submission_id uuid not null references public.task_submissions (id) on delete cascade,
    file_name text not null check (char_length(file_name) between 1 and 255),
    storage_path text not null unique,
    content_type text not null,
    file_size bigint not null check (file_size between 1 and 26214400),
    uploaded_at timestamptz not null default now()
);

create index if not exists task_submissions_task_submitted_at_idx
    on public.task_submissions (task_id, submitted_at desc);

create index if not exists task_submission_files_submission_id_idx
    on public.task_submission_files (submission_id);

alter table public.task_submissions enable row level security;
alter table public.task_submission_files enable row level security;

revoke all on public.task_submissions from anon, authenticated;
revoke all on public.task_submission_files from anon, authenticated;
grant select on public.task_submissions to authenticated;
grant select on public.task_submission_files to authenticated;

drop policy if exists "Project members can view task submissions" on public.task_submissions;
create policy "Project members can view task submissions"
    on public.task_submissions
    for select
    to authenticated
    using (
        exists (
            select 1
            from public.tasks as task
            where task.id = task_submissions.task_id
                and (select private.is_project_member(task.project_id))
        )
    );

drop policy if exists "Project members can view submission files" on public.task_submission_files;
create policy "Project members can view submission files"
    on public.task_submission_files
    for select
    to authenticated
    using (
        exists (
            select 1
            from public.task_submissions as submission
            join public.tasks as task on task.id = submission.task_id
            where submission.id = task_submission_files.submission_id
                and (select private.is_project_member(task.project_id))
        )
    );

alter table public.project_activity
    drop constraint if exists project_activity_event_type_check;

alter table public.project_activity
    add constraint project_activity_event_type_check
    check (event_type in (
        'task_created',
        'task_updated',
        'task_deleted',
        'submission_uploaded',
        'submission_reviewed'
    ));

create or replace function private.can_submit_task_deliverable(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.tasks as task
        where task.id = target_task_id
            and (select private.is_project_member(task.project_id))
            and (
                task.created_by = (select auth.uid())
                or (select private.is_project_leader(task.project_id))
                or exists (
                    select 1
                    from public.task_assignees as assignment
                    where assignment.task_id = task.id
                        and assignment.user_id = (select auth.uid())
                )
            )
    );
$$;

create or replace function private.can_access_task_submission_object(
    input_object_name text,
    input_operation text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    path_folders text[] := storage.foldername(input_object_name);
    parsed_task_id uuid;
    task_project_id uuid;
    signed_in_user_id uuid := (select auth.uid());
    uuid_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
    if signed_in_user_id is null
        or cardinality(path_folders) is distinct from 3
        or path_folders[1] !~ uuid_pattern
        or path_folders[2] !~ uuid_pattern
        or path_folders[3] !~ uuid_pattern
        or split_part(input_object_name, '/', 4) !~ uuid_pattern then
        return false;
    end if;

    parsed_task_id := path_folders[1]::uuid;

    if input_operation = 'read' then
        return exists (
            select 1
            from public.tasks as task
            where task.id = parsed_task_id
                and (select private.is_project_member(task.project_id))
        );
    end if;

    if input_operation in ('upload', 'delete')
        and path_folders[2] = signed_in_user_id::text then
        return (select private.can_submit_task_deliverable(parsed_task_id));
    end if;

    return false;
end;
$$;

revoke all on function private.can_submit_task_deliverable(uuid) from public, anon;
revoke all on function private.can_access_task_submission_object(text, text) from public, anon;
grant execute on function private.can_submit_task_deliverable(uuid) to authenticated;
grant execute on function private.can_access_task_submission_object(text, text) to authenticated;

drop policy if exists "Project members can read task deliverables" on storage.objects;
create policy "Project members can read task deliverables"
    on storage.objects
    for select
    to authenticated
    using (
        bucket_id = 'craft-task-deliverables'
        and (select private.can_access_task_submission_object(name, 'read'))
    );

drop policy if exists "Responsible members can upload task deliverables" on storage.objects;
create policy "Responsible members can upload task deliverables"
    on storage.objects
    for insert
    to authenticated
    with check (
        bucket_id = 'craft-task-deliverables'
        and (select private.can_access_task_submission_object(name, 'upload'))
    );

drop policy if exists "Uploaders can clean up task deliverables" on storage.objects;
create policy "Uploaders can clean up task deliverables"
    on storage.objects
    for delete
    to authenticated
    using (
        bucket_id = 'craft-task-deliverables'
        and (select private.can_access_task_submission_object(name, 'delete'))
    );

create or replace function public.create_task_submission(
    input_submission_id uuid,
    input_task_id uuid,
    input_files jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    signed_in_user_id uuid := (select auth.uid());
    task_project_id uuid;
    task_title text;
    total_file_size bigint;
    file_count integer;
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    if input_submission_id is null or input_task_id is null then
        raise exception using errcode = '22023', message = 'A task and submission ID are required';
    end if;

    if coalesce(jsonb_typeof(input_files), '') <> 'array' then
        raise exception using errcode = '22023', message = 'Submission files must be provided as a list';
    end if;

    file_count := jsonb_array_length(input_files);

    if file_count < 1 or file_count > 10 then
        raise exception using errcode = '22023', message = 'A submission must contain between 1 and 10 files';
    end if;

    select task.project_id, task.title
        into task_project_id, task_title
        from public.tasks as task
        where task.id = input_task_id;

    if not found then
        raise exception using errcode = 'P0002', message = 'Task not found';
    end if;

    if not (select private.can_submit_task_deliverable(input_task_id)) then
        raise exception using errcode = '42501', message = 'Only task assignees, creators, and project leaders can submit work';
    end if;

    if exists (
        select 1
        from jsonb_to_recordset(input_files) as file(
            file_name text,
            storage_path text,
            content_type text,
            file_size bigint
        )
        where file.file_name is null
            or char_length(file.file_name) not between 1 and 255
            or position('/' in file.file_name) > 0
            or position(chr(92) in file.file_name) > 0
            or file.content_type not in (
                'application/pdf',
                'application/msword',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/vnd.ms-powerpoint',
                'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'application/vnd.ms-excel',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'application/vnd.oasis.opendocument.text',
                'application/vnd.oasis.opendocument.spreadsheet',
                'application/vnd.oasis.opendocument.presentation',
                'image/jpeg',
                'image/png',
                'image/gif',
                'image/webp',
                'application/zip',
                'application/x-zip-compressed',
                'text/plain',
                'text/csv',
                'text/markdown',
                'application/json',
                'text/javascript',
                'application/javascript',
                'text/x-python',
                'text/x-java-source',
                'text/x-c',
                'text/x-c++',
                'text/css'
            )
            or file.file_size is null
            or file.file_size not between 1 and 26214400
            or file.storage_path !~* (
                '^' || input_task_id::text
                || '/' || signed_in_user_id::text
                || '/' || input_submission_id::text
                || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            )
    ) then
        raise exception using errcode = '22023', message = 'A submission contains invalid file metadata';
    end if;

    select coalesce(sum(file.file_size), 0)
        into total_file_size
        from jsonb_to_recordset(input_files) as file(
            file_name text,
            storage_path text,
            content_type text,
            file_size bigint
        );

    if total_file_size > 52428800 then
        raise exception using errcode = '22023', message = 'A submission cannot exceed 50 MB in total';
    end if;

    if exists (
        select 1
        from jsonb_to_recordset(input_files) as file(
            file_name text,
            storage_path text,
            content_type text,
            file_size bigint
        )
        where not exists (
            select 1
            from storage.objects as stored_file
            where stored_file.bucket_id = 'craft-task-deliverables'
                and stored_file.name = file.storage_path
        )
    ) then
        raise exception using errcode = '22023', message = 'Upload all selected files before submitting';
    end if;

    insert into public.task_submissions (id, task_id, submitted_by)
    values (input_submission_id, input_task_id, signed_in_user_id);

    insert into public.task_submission_files (
        submission_id,
        file_name,
        storage_path,
        content_type,
        file_size
    )
    select
        input_submission_id,
        file.file_name,
        file.storage_path,
        file.content_type,
        file.file_size
    from jsonb_to_recordset(input_files) as file(
        file_name text,
        storage_path text,
        content_type text,
        file_size bigint
    );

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
        'submission_uploaded',
        task_title,
        jsonb_build_object(
            'submission_id', input_submission_id,
            'file_count', file_count
        )
    );

    return input_submission_id;
end;
$$;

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

    if input_status is null or input_status not in ('in_review', 'revision_needed') then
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

revoke all on function public.create_task_submission(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.review_task_submission(uuid, text) from public, anon, authenticated;
grant execute on function public.create_task_submission(uuid, uuid, jsonb) to authenticated;
grant execute on function public.review_task_submission(uuid, text) to authenticated;

create or replace function private.prevent_task_deletion_with_submissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1
        from public.task_submissions as submission
        where submission.task_id = old.id
    ) then
        raise exception using errcode = '55000', message = 'This task has submission history and cannot be deleted';
    end if;

    return old;
end;
$$;

revoke all on function private.prevent_task_deletion_with_submissions() from public, anon, authenticated;

drop trigger if exists prevent_task_deletion_with_submissions on public.tasks;
create trigger prevent_task_deletion_with_submissions
    before delete on public.tasks
    for each row execute function private.prevent_task_deletion_with_submissions();
