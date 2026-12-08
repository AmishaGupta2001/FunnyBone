create table if not exists public.caption_comments (
  id uuid primary key default gen_random_uuid(),
  caption_id uuid not null references public.captions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_datetime_utc timestamptz not null default now()
);

create index if not exists caption_comments_caption_created_idx
  on public.caption_comments (caption_id, created_datetime_utc asc, id asc);

create index if not exists captions_public_category_recommendations_idx
  on public.captions (category, like_count desc, created_datetime_utc desc)
  where is_public = true and category is not null;

alter table public.caption_comments enable row level security;

drop policy if exists "Public can read comments on public captions" on public.caption_comments;
create policy "Public can read comments on public captions"
  on public.caption_comments for select to anon, authenticated
  using (
    exists (
      select 1
      from public.captions c
      join public.images i on i.id = c.image_id
      where c.id = caption_comments.caption_id
        and c.is_public = true
        and i.is_public = true
    )
  );

drop policy if exists "Authenticated users can comment as themselves" on public.caption_comments;
create policy "Authenticated users can comment as themselves"
  on public.caption_comments for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    and exists (
      select 1
      from public.captions c
      join public.images i on i.id = c.image_id
      where c.id = caption_comments.caption_id
        and c.is_public = true
        and i.is_public = true
    )
  );

drop policy if exists "Users can delete their own comments" on public.caption_comments;
create policy "Users can delete their own comments"
  on public.caption_comments for delete to authenticated
  using (profile_id = (select auth.uid()));

grant select on public.caption_comments to anon, authenticated;
grant insert, delete on public.caption_comments to authenticated;

create or replace function public.fetch_caption_comments(
  target_caption_id uuid,
  page_size integer default 50,
  page_offset integer default 0
)
returns table (
  id uuid,
  caption_id uuid,
  profile_id uuid,
  first_name text,
  last_name text,
  content text,
  created_datetime_utc timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select cc.id, cc.caption_id, cc.profile_id,
    p.first_name, p.last_name, cc.content, cc.created_datetime_utc
  from public.caption_comments cc
  join public.profiles p on p.id = cc.profile_id
  join public.captions c on c.id = cc.caption_id
  join public.images i on i.id = c.image_id
  where cc.caption_id = target_caption_id
    and c.is_public = true
    and i.is_public = true
  order by cc.created_datetime_utc asc, cc.id asc
  limit greatest(1, least(coalesce(page_size, 50), 100))
  offset greatest(coalesce(page_offset, 0), 0);
$$;

revoke all on function public.fetch_caption_comments(uuid, integer, integer) from public;
grant execute on function public.fetch_caption_comments(uuid, integer, integer) to anon, authenticated;
