import { openDb, type Db } from '../server/db.ts';

/** An empty database: in memory, or the real Postgres server in TEST_DATABASE_URL, which gets wiped. */
export async function testDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openDb();
  const old = await openDb({ url });
  await old.query('drop schema public cascade');
  await old.query('create schema public');
  await old.close();
  return openDb({ url });
}
