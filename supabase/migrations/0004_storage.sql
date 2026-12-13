-- Private storage bucket for handover deliverables.
-- Files are uploaded by server-side code with the service role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'handover-documents',
  'handover-documents',
  false,
  52428800,
  array['application/pdf', 'application/zip', 'application/json', 'text/plain', 'text/markdown']
)
on conflict (id) do nothing;

create policy "handover_documents_read_authorized"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'handover-documents'
    and exists (
      select 1
      from public.handover_documents d
      join public.handover_sessions s on s.id = d.handover_session_id
      where d.storage_path = storage.objects.name
        and (
          s.developer_id = (select auth.uid())
          or s.client_identity_id = (select auth.uid())
        )
    )
  );
