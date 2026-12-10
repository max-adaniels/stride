insert into storage.buckets (id, name, public) values ('fit-originals', 'fit-originals', false);

create policy fit_originals_select on storage.objects for select
  using (bucket_id = 'fit-originals' and (storage.foldername(name))[1] = auth.uid()::text);
create policy fit_originals_insert on storage.objects for insert
  with check (bucket_id = 'fit-originals' and (storage.foldername(name))[1] = auth.uid()::text);
