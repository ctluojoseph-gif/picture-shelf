create table if not exists google_connections (
  viewer_key text primary key,
  refresh_token text not null,
  access_token text,
  access_expires_at timestamptz,
  google_email text,
  updated_at timestamptz not null default now()
);

create table if not exists drive_catalog (
  viewer_key text primary key,
  payload text not null,
  updated_at timestamptz not null default now()
);

create table if not exists book_progress (
  viewer_key text not null,
  book_id text not null,
  read_count integer not null default 0,
  listen_count integer not null default 0,
  favorite boolean not null default false,
  last_page integer not null default 1,
  audio_seconds double precision not null default 0,
  audio_file_id text,
  updated_at timestamptz not null default now(),
  primary key (viewer_key, book_id)
);
