-- Attachment authorization follows the current document policy, not a second
-- visibility value written later by the app. Missing documents deny members.
drop policy file_assets_visible_read on public.file_assets;
create policy file_assets_visible_read on public.file_assets
for select to authenticated using (
  private.is_condominium_member(condominium_id)
  and (
    private.is_condominium_admin(condominium_id)
    or (
      parent_type = 'document'
      and exists (
        select 1 from public.documents d
        where d.id = file_assets.parent_id
          and d.condominium_id = file_assets.condominium_id
          and d.visibility = 'members'
      )
    )
    or (parent_type <> 'document' and visibility = 'members')
  )
);

-- The subquery runs with the caller's permissions and applies file_assets RLS.
-- The storage path must still belong to the same condominium.
drop policy condominium_files_member_read on storage.objects;
create policy condominium_files_member_read on storage.objects
for select to authenticated using (
  bucket_id = 'condominium-files'
  and exists (
    select 1 from public.file_assets asset
    where asset.storage_path = name
      and asset.condominium_id::text = (storage.foldername(name))[1]
  )
);
