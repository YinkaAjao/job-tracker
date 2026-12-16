import express from 'express';
import { createApp, handleErrors } from './app.ts';
import { openDb } from './db.ts';
import { createRefresher } from './refresh.ts';

const production = process.argv.includes('--production');
const port = Number(process.env.PORT ?? 3000);
const url = process.env.DATABASE_URL;
if (production && !url) console.warn('DATABASE_URL is not set: using the embedded database in .data/');

const db = await openDb(url ? { url } : { dir: process.env.DATA_DIR ?? '.data/pg' });
const refreshJobs = createRefresher(db);
const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = process.env;
// Render sets its own address; anywhere else, use APP_URL.
const appUrl = process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${port}`;
const google = clientId && clientSecret ? { clientId, clientSecret, appUrl } : undefined;
const app = createApp(db, { secure: production, google, refreshJobs: () => void refreshJobs() });

if (production) {
  app.use(express.static('dist'));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ configFile: 'vite.config.ts', server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}
app.use(handleErrors);

void refreshJobs();
setInterval(() => void refreshJobs(), 60 * 60_000).unref();

const server = app.listen(port, () => console.log(`AkaziFit: http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { server.close(); void db.close().finally(() => process.exit(0)); });
}
