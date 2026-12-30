import pg from 'pg'

export type Client = pg.PoolClient
export type Database = pg.Pool

/** Steps that build the tables. Add new ones to the end. Never change one that has been released. */
const migrations = [
  `
  create table teachers (
    id text primary key,
    email text not null unique,
    password_hash text,
    created_at timestamptz not null default now()
  );
  create table sessions (
    token_hash text primary key,
    teacher_id text not null references teachers on delete cascade,
    expires_at timestamptz not null
  );
  create table login_failures (
    key text not null,
    at timestamptz not null default now()
  );
  create index on login_failures (key, at);

  -- A set's id is chosen by the browser, so it is only unique for one teacher.
  create table sets (
    teacher_id text not null references teachers on delete cascade,
    id text not null,
    title text not null,
    subject text not null,
    description text not null,
    cards jsonb not null,
    share_id text unique,
    created_at bigint not null,
    updated_at bigint not null,
    primary key (teacher_id, id)
  );

  -- One row for each file in the bucket. set_id is empty until the set is saved.
  create table images (
    id text primary key,
    teacher_id text not null references teachers on delete cascade,
    set_id text,
    type text not null,
    size integer not null,
    ready boolean not null default false,
    created_at timestamptz not null default now(),
    foreign key (teacher_id, set_id) references sets (teacher_id, id) on delete cascade
  );
  create index on images (teacher_id, set_id);

  -- Files still to be erased from the bucket. Filled whenever an image row goes
  -- away for any reason, so no file is forgotten if the bucket is down.
  create table files_to_delete (id text primary key);
  create function note_deleted_image() returns trigger language plpgsql as $$
    begin
      insert into files_to_delete values (old.id) on conflict do nothing;
      return null;
    end $$;
  create trigger image_deleted after delete on images
    for each row execute function note_deleted_image();
  `,
  `
  -- Students' save codes. An account has an email or a code, never both.
  alter table teachers alter column email drop not null;
  alter table teachers add column code_hash text unique;
  -- The first day of the month the code was last typed. Nothing finer is kept.
  alter table teachers add column code_used date;
  alter table teachers add check ((email is null) = (code_hash is not null));
  `,
  `
  -- A demo student who signs in with an email and password. Save codes are students without this.
  alter table teachers add column student boolean not null default false;
  `,
]

export function connect(url: string): Database {
  const db = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10_000 })
  // Without this, losing an idle connection would stop the whole server.
  db.on('error', (error) => console.error('Database connection lost:', error.message))
  return db
}

export async function transaction<T>(db: Database, work: (client: Client) => Promise<T>): Promise<T> {
  const client = await db.connect()
  let broken: Error | undefined
  try {
    await client.query('begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch((problem: Error) => (broken = problem))
    throw error
  } finally {
    client.release(broken)
  }
}

export async function migrate(db: Database): Promise<void> {
  await transaction(db, async (client) => {
    // Two copies of the server starting together must not both build the tables.
    await client.query('select pg_advisory_xact_lock(740211)')
    await client.query('create table if not exists migrations (version integer primary key)')
    const { rows } = await client.query('select coalesce(max(version), 0)::int as version from migrations')
    for (let version = rows[0].version + 1; version <= migrations.length; version++) {
      await client.query(migrations[version - 1])
      await client.query('insert into migrations values ($1)', [version])
    }
  })
}
