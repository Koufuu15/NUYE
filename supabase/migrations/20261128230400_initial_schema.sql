create table public.articles (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null unique,
  title text not null,
  summary text not null default '',
  category text not null default 'テクノロジー',
  cover_url text not null default '',
  content_json jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index articles_owner_updated_at_idx
  on public.articles (user_id, updated_at desc);
create index articles_published_at_idx
  on public.articles (published_at desc)
  where status = 'published';

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.article_tags (
  article_id text not null references public.articles (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (article_id, tag_id)
);

create table public.article_blocks (
  id uuid primary key default gen_random_uuid(),
  article_id text not null references public.articles (id) on delete cascade,
  block_type text not null,
  content jsonb not null,
  position integer not null check (position >= 0),
  layout jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (article_id, position)
);

alter table public.articles enable row level security;
alter table public.tags enable row level security;
alter table public.article_tags enable row level security;
alter table public.article_blocks enable row level security;

grant select on public.articles, public.tags, public.article_tags, public.article_blocks
  to anon, authenticated;
grant insert, update, delete on public.articles, public.article_tags, public.article_blocks
  to authenticated;
grant insert on public.tags to authenticated;

create policy "Published articles are public; authors can read their own"
  on public.articles for select
  to anon, authenticated
  using (status = 'published' or user_id = (select auth.uid()));

create policy "Authors can create their own articles"
  on public.articles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Authors can update their own articles"
  on public.articles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Authors can delete their own articles"
  on public.articles for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Tags are readable by everyone"
  on public.tags for select
  to anon, authenticated
  using (true);

create policy "Authenticated users can add tags"
  on public.tags for insert
  to authenticated
  with check ((select auth.uid()) is not null);

create policy "Tags for visible articles are readable"
  on public.article_tags for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.articles
      where articles.id = article_tags.article_id
        and (articles.status = 'published' or articles.user_id = (select auth.uid()))
    )
  );

create policy "Authors can tag their own articles"
  on public.article_tags for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.articles
      where articles.id = article_tags.article_id
        and articles.user_id = (select auth.uid())
    )
  );

create policy "Authors can remove tags from their own articles"
  on public.article_tags for delete
  to authenticated
  using (
    exists (
      select 1
      from public.articles
      where articles.id = article_tags.article_id
        and articles.user_id = (select auth.uid())
    )
  );

create policy "Blocks for visible articles are readable"
  on public.article_blocks for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.articles
      where articles.id = article_blocks.article_id
        and (articles.status = 'published' or articles.user_id = (select auth.uid()))
    )
  );

create policy "Authors can manage their own article blocks"
  on public.article_blocks for all
  to authenticated
  using (
    exists (
      select 1
      from public.articles
      where articles.id = article_blocks.article_id
        and articles.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.articles
      where articles.id = article_blocks.article_id
        and articles.user_id = (select auth.uid())
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'article-images',
  'article-images',
  true,
  52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Article images are publicly readable"
  on storage.objects for select
  to public
  using (bucket_id = 'article-images');

create policy "Users can upload article images to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete article images from their own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
