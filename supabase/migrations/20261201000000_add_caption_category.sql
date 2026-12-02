alter table public.captions
  add column if not exists category text;

alter table public.captions
  add constraint captions_category_check
  check (category is null or category in (
    'College & University', 'Relationships', 'Work & Career', 'Pop Culture',
    'Everyday Life', 'Sarcasm', 'Dark Humor', 'Food', 'Travel'
  ));

create index if not exists captions_category_idx on public.captions (category);
