begin;

drop policy if exists "Project members can view teammate avatars" on storage.objects;
create policy "Project members can view teammate avatars"
    on storage.objects
    for select
    to authenticated
    using (
        bucket_id = 'craft-profile-avatars'
        and exists (
            select 1
            from public.project_members as member
            where storage.objects.name = member.user_id::text || '/avatar'
                and (select private.is_project_member(member.project_id))
        )
    );

commit;
