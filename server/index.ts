import express from 'express';
import { createApp, handleErrors } from './app.ts';
import { openDb } from './db.ts';

const production = process.argv.includes('--production');
const port = Number(process.env.PORT ?? 3000);
const url = process.env.DATABASE_URL;
if (production && !url) console.warn('DATABASE_URL is not set: using the embedded database in .data/');

const db = await openDb(url ? { url } : { dir: '.data/pg' });
const app = createApp(db, { secure: production });

if (production) {
  app.use(express.static('dist'));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ configFile: 'vite.config.ts', server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}
app.use(handleErrors);

const server = app.listen(port, () => console.log(`Job tracker: http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { server.close(); void db.close().finally(() => process.exit(0)); });
}
