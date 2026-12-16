# AkaziFit

*Akazi* means "work" in Kinyarwanda. Upload your CV and see real, current software jobs ranked by how well they fit, with the skills you're missing. Save the good ones to a board and track them from applied to offer.

![Jobs ranked by match score, with the skills you have and the ones you're missing](docs/matches.png)

![Missing skills, how many jobs ask for each, and how many strong matches each would add](docs/skills-gap.png)

![Board with applications in five stages and a list of follow-ups due](docs/board.png)

## Features

- **Ranked jobs** from four job boards, refreshed every six hours
- **Only jobs you can apply for:** remote jobs that don't accept people in your country are left out unless you ask
- **Skills gap:** which missing skills come up most, and how many more strong matches each one would give you
- **Private CV reading:** PDF and Word files are read in the browser. Only the skill names are sent to the server
- **Application board** with follow-up reminders and interview rate
- One-click demo, no account needed

## How the score works

The score is the share of an advert's requirements you meet.

- "Java, Go or Python" is one requirement, met by any of the three.
- Some skills cover others: knowing PostgreSQL counts as knowing SQL.
- Skills in the job title count double. Ones expected everywhere, such as Git, count half.
- Jobs above your level are marked down. An advert that names only one or two skills can't score highly.

It compares skills by name, so it can't judge how deep your experience is. It measures fit, not your chance of being hired. The code is in [`shared/match.ts`](shared/match.ts).

## Stack

React 19, TypeScript, Vite, Express 5, PostgreSQL, Zod, Vitest, GitHub Actions

## Run it

Needs Node.js 24 or newer. There is no database to install: local runs use an embedded Postgres (PGlite).

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

The first run takes a minute or two to collect jobs. For production, set `DATABASE_URL` (see `.env.example`), then run `npm run build` and `npm start`.

## Design notes

- **One job board failing doesn't stop the rest.** Each is read separately, at most once every six hours, with a wait after an error.
- **The same job on several boards appears once,** keeping the copy that's clearest about who can apply.
- **Saved jobs are copied to the board,** so they stay after the advert is taken down.
- **Stage history is kept.** A rejected application still counts towards the interview rate if it got that far.
- **Security:** passwords are hashed with scrypt, session tokens are stored only as hashes, sign-in is rate limited, every query is limited to the signed-in user, and advert links must be http or https.
- **The same SQL runs everywhere:** tests use an in-memory Postgres instead of mocks. Job boards are faked in tests, so they never touch the network.

## Job sources

[Himalayas](https://himalayas.app), [Jobicy](https://jobicy.com), [Remote OK](https://remoteok.com) and [Arbeitnow](https://www.arbeitnow.com), through their public APIs. Every job links back to its source.

## Next

- Put it online (`render.yaml` has the Render settings; the database is on Neon)
- Add a job by pasting its description, for local jobs that aren't on these boards
- Email reminders
