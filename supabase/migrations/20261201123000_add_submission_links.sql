create table if not exists public.task_submission_links (
    id uuid primary key default gen_random_uuid(),
    submission_id uuid not null references public.task_submissions (id) on delete cascade,
    title text not null check (char_length(btrim(title)) between 1 and 160),
    url text not null check (char_length(url) between 1 and 2048),
    created_at timestamptz not null default now()
);

create index if not exists task_submission_links_submission_id_idx
    on public.task_submission_links (submission_id);

alter table public.task_submission_links enable row level security;

revoke all on public.task_submission_links from anon, authenticated;
grant select on public.task_submission_links to authenticated;

drop policy if exists "Project members can view submission links" on public.task_submission_links;
create policy "Project members can view submission links"
    on public.task_submission_links
    for select
    to authenticated
    using (
        exists (
            select 1
            from public.task_submissions as submission
            join public.tasks as task on task.id = submission.task_id
            where submission.id = task_submission_links.submission_id
                and (select private.is_project_member(task.project_id))
        )
    );

create or replace function public.create_task_submission_with_links(
    input_submission_id uuid,
    input_task_id uuid,
    input_files jsonb,
    input_links jsonb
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
    file_count integer;
    link_count integer;
begin
    if signed_in_user_id is null then
        raise exception using errcode = '42501', message = 'Authentication required';
    end if;

    if input_submission_id is null or input_task_id is null then
        raise exception using errcode = '22023', message = 'A task and submission ID are required';
    end if;

    if coalesce(jsonb_typeof(input_files), '') <> 'array'
        or coalesce(jsonb_typeof(input_links), '') <> 'array' then
        raise exception using errcode = '22023', message = 'Files and links must be provided as lists';
    end if;

    file_count := jsonb_array_length(input_files);
    link_count := jsonb_array_length(input_links);

    if file_count + link_count < 1 or file_count + link_count > 10 then
        raise exception using errcode = '22023', message = 'A submission must contain between 1 and 10 files or links';
    end if;

    if exists (
        select 1
        from jsonb_to_recordset(input_links) as link(title text, url text)
        where link.title is null
            or char_length(btrim(link.title)) not between 1 and 160
            or link.url is null
            or char_length(link.url) not between 1 and 2048
            or link.url !~* '^https?://[^/?#[:space:]]+([/?#][^[:space:]]*)?$'
            or split_part(split_part(link.url, '://', 2), '/', 1) like '%@%'
    ) then
        raise exception using errcode = '22023', message = 'A submission contains an invalid web link';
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

    if file_count > 0 then
        perform public.create_task_submission(
            input_submission_id,
            input_task_id,
            input_files
        );
    else
        insert into public.task_submissions (id, task_id, submitted_by)
        values (input_submission_id, input_task_id, signed_in_user_id);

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
                'file_count', 0,
                'link_count', link_count
            )
        );
    end if;

    if link_count > 0 then
        insert into public.task_submission_links (submission_id, title, url)
        select
            input_submission_id,
            btrim(link.title),
            btrim(link.url)
        from jsonb_to_recordset(input_links) as link(title text, url text);

        if file_count > 0 then
            update public.project_activity
            set changes = changes || jsonb_build_object('link_count', link_count)
            where task_id = input_task_id
                and actor_id = signed_in_user_id
                and event_type = 'submission_uploaded'
                and changes ->> 'submission_id' = input_submission_id::text;
        end if;
    end if;

    return input_submission_id;
end;
$$;

revoke all on function public.create_task_submission_with_links(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_task_submission_with_links(uuid, uuid, jsonb, jsonb) to authenticated;
