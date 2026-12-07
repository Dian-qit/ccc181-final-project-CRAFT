begin;

alter table public.profiles
    add column if not exists first_name text,
    add column if not exists last_name text,
    add column if not exists program text,
    add column if not exists avatar_path text;

do $$
begin
    if not exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'profiles' and column_name = 'profile_completed_at'
    ) then
        alter table public.profiles add column profile_completed_at timestamptz;
        update public.profiles set profile_completed_at = created_at;
    end if;
end;
$$;

revoke update on public.profiles from authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, full_name)
    values (new.id, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)));

    update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('craft_profile_complete', false)
    where id = new.id;

    return new;
end;
$$;

create or replace function public.save_my_profile(input_first_name text, input_last_name text, input_program text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid := (select auth.uid());
    saved_profile public.profiles%rowtype;
begin
    if current_user_id is null then
        raise exception using errcode = '42501', message = 'Sign in before updating your profile';
    end if;
    if char_length(btrim(coalesce(input_first_name, ''))) not between 1 and 80
        or char_length(btrim(coalesce(input_last_name, ''))) not between 1 and 80
        or char_length(btrim(coalesce(input_program, ''))) > 120 then
        raise exception using errcode = '22023', message = 'Enter your first name and surname, up to 80 characters each';
    end if;

    update public.profiles
    set first_name = btrim(input_first_name),
        last_name = btrim(input_last_name),
        full_name = btrim(input_first_name) || ' ' || btrim(input_last_name),
        program = nullif(btrim(input_program), ''),
        profile_completed_at = coalesce(profile_completed_at, now()),
        updated_at = now()
    where id = current_user_id
    returning * into saved_profile;

    if not found then
        raise exception using errcode = 'P0002', message = 'Profile not found';
    end if;

    update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('craft_profile_complete', true)
    where id = current_user_id;

    return to_jsonb(saved_profile);
end;
$$;

create or replace function public.get_my_account()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
    current_user_id uuid := (select auth.uid());
    own_profile public.profiles%rowtype;
begin
    select * into own_profile from public.profiles where id = current_user_id;
    if not found then
        raise exception using errcode = 'P0002', message = 'Profile not found';
    end if;

    return jsonb_build_object(
        'profile', to_jsonb(own_profile),
        'stats', jsonb_build_object(
            'projects', (select count(*) from public.project_members where user_id = current_user_id),
            'tasks_assigned', (select count(*) from public.task_assignees where user_id = current_user_id),
            'tasks_completed', (select count(*) from public.task_assignees as assignment join public.tasks as task on task.id = assignment.task_id where assignment.user_id = current_user_id and task.status = 'completed'),
            'files_submitted', (select count(*) from public.task_submission_files as file join public.task_submissions as submission on submission.id = file.submission_id join public.tasks as task on task.id = submission.task_id where submission.submitted_by = current_user_id)
        )
    );
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('craft-profile-avatars', 'craft-profile-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their own avatar" on storage.objects;
create policy "Users read their own avatar" on storage.objects for select to authenticated
    using (bucket_id = 'craft-profile-avatars' and name = (select auth.uid())::text || '/avatar');
drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar" on storage.objects for insert to authenticated
    with check (bucket_id = 'craft-profile-avatars' and name = (select auth.uid())::text || '/avatar');
drop policy if exists "Users replace their own avatar" on storage.objects;
create policy "Users replace their own avatar" on storage.objects for update to authenticated
    using (bucket_id = 'craft-profile-avatars' and name = (select auth.uid())::text || '/avatar')
    with check (bucket_id = 'craft-profile-avatars' and name = (select auth.uid())::text || '/avatar');
drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar" on storage.objects for delete to authenticated
    using (bucket_id = 'craft-profile-avatars' and name = (select auth.uid())::text || '/avatar');

create or replace function public.set_my_profile_avatar(input_avatar_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_user_id uuid := (select auth.uid());
    saved_profile public.profiles%rowtype;
begin
    if current_user_id is null or (input_avatar_path is not null and input_avatar_path <> current_user_id::text || '/avatar') then
        raise exception using errcode = '42501', message = 'You can only update your own avatar';
    end if;
    if input_avatar_path is not null and not exists (
        select 1 from storage.objects where bucket_id = 'craft-profile-avatars' and name = input_avatar_path
    ) then
        raise exception using errcode = '22023', message = 'Upload the profile photo first';
    end if;

    update public.profiles set avatar_path = input_avatar_path, updated_at = now()
    where id = current_user_id and profile_completed_at is not null returning * into saved_profile;
    if not found then
        raise exception using errcode = '42501', message = 'Complete your first name and surname first';
    end if;
    return to_jsonb(saved_profile);
end;
$$;

revoke all on function public.save_my_profile(text, text, text) from public, anon, authenticated;
revoke all on function public.get_my_account() from public, anon, authenticated;
revoke all on function public.set_my_profile_avatar(text) from public, anon, authenticated;
grant execute on function public.save_my_profile(text, text, text) to authenticated;
grant execute on function public.get_my_account() to authenticated;
grant execute on function public.set_my_profile_avatar(text) to authenticated;

create or replace function private.broadcast_profile_name_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    membership record;
begin
    if new.full_name is distinct from old.full_name then
        for membership in select project_id from public.project_members where user_id = new.id loop
            perform realtime.send(jsonb_build_object('project_id', membership.project_id), 'workspace_changed', 'craft:project:' || membership.project_id::text, true);
        end loop;
    end if;
    return null;
end;
$$;

revoke all on function private.broadcast_profile_name_change() from public, anon, authenticated;
drop trigger if exists broadcast_profile_name_change on public.profiles;
create trigger broadcast_profile_name_change after update of full_name on public.profiles
    for each row execute function private.broadcast_profile_name_change();

commit;
