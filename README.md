# Job tracker

Track job applications from saved to offer, with follow-up reminders and a view of how far your applications get.

![Board with applications in five stages and a list of follow-ups due](docs/board.png)

## Features

- Board with five stages: drag a card, or use its menu on a phone or with a keyboard
- Follow-ups that are due or late appear at the top
- Interview rate, stage funnel and applications sent each week
- Accounts, plus a one-click demo with sample data

## Stack

React 19, TypeScript, Vite, Express 5, PostgreSQL, Zod, Vitest, GitHub Actions

## Run it

Needs Node.js 24 or newer. There is no database to install: local runs use an embedded Postgres (PGlite).

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

For production, set `DATABASE_URL` (see `.env.example`), then run `npm run build` and `npm start`.

## Design notes

- **Stage history is kept.** A rejected application still counts towards the interview rate if it got that far.
- **Dates are plain `YYYY-MM-DD` text** from database to browser, so they don't shift between time zones.
- **Security:** passwords are hashed with scrypt, session tokens are stored only as hashes, sign-in is rate limited, every query is limited to the signed-in user, and advert links must be http or https.
- **The same SQL runs everywhere:** tests use an in-memory Postgres instead of mocks.

## Next

- Deploy with a hosted Postgres
- Import jobs from public job APIs and score how well they fit
- Email reminders
