# AkaziFit

**Live: [akazifit.onrender.com](https://akazifit.onrender.com)** (the first visit can take a minute while the free server wakes up)

*Akazi* means "work" in Kinyarwanda. Upload your CV and see real, current jobs in any field, ranked by how well they fit, with the full advert, how to apply and the skills you're missing. Save the good ones to a board and track them from applied to offer.

![Jobs ranked by match score, with the skills you have and the ones you're missing](docs/matches.png)

![One job's pay, type, level and location, with how to apply](docs/details.png)

![Missing skills, how many jobs ask for each, and how many strong matches each would add](docs/skills-gap.png)

![Board with applications by stage, follow-ups due and ones with no reply yet](docs/board.png)

## Features

- **Ranked jobs** from four job boards and the careers pages of 16 employers hiring in Africa, refreshed every six hours and sorted into 16 kinds of work, from finance and marketing to healthcare and software
- **Everything in one place:** pay, type, level, location, the full advert and what it says about applying. After you apply, one click adds it to your board
- **Only jobs you can apply for:** remote jobs that don't accept people in your country are left out unless you ask
- **Warnings before you apply:** adverts that ask for money, want 3+ years of experience or have been listed for a long time
- **Filters** for remote or on site, little or no experience, and adverts that show the pay
- **Paste any advert** from a noticeboard, LinkedIn or a WhatsApp group: it reads the title, company, closing date and contact, and scores it. Only you can see it
- **Skills gap:** which missing skills come up most, how many more strong matches each one would give you, and where to learn them
- **Private CV reading:** PDF and Word files are read in the browser. Only the skill names are sent to the server
- **Application board** with follow-up reminders, reply rate and interview rate
- **No reply?** After two weeks of silence it drafts a follow-up message for you, then helps you close the application
- One-click demo, no account needed

## How the score works

The score is the share of an advert's requirements you meet.

- "Java, Go or Python" is one requirement, met by any of the three.
- Some skills cover others: knowing PostgreSQL counts as knowing SQL.
- Skills in the job title count double. Ones expected everywhere, such as Git, count half, and passing mentions from another kind of work count a quarter.
- Jobs above your level are marked down. An advert that names only one or two skills can't score highly.

It looks for about 290 skills by name, so it can't judge how deep your experience is. It measures fit, not your chance of being hired. The code is in [`shared/match.ts`](shared/match.ts).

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
- **Saved jobs stay on the board,** and their adverts are kept, so you can still read them before an interview.
- **Adverts are stored as plain text.** Only headings and lists are kept, so a job board can't put its own code on the page.
- **Stage history is kept.** A closed application still counts towards the interview rate if it got that far.
- **Security:** passwords are hashed with scrypt, session tokens are stored only as hashes, sign-in is rate limited, every query is limited to the signed-in user, and advert links must be http or https.
- **The same SQL runs everywhere:** tests use an in-memory Postgres instead of mocks. Job boards are faked in tests, so they never touch the network.

- **Warnings are tuned on real adverts.** An early version read "prior AI experience is not required" as a beginner's job. The rules were corrected against about 1,900 real adverts, with none wrongly flagged for asking for money.

## Job sources

[Himalayas](https://himalayas.app), [Jobicy](https://jobicy.com), [Remote OK](https://remoteok.com) and [Arbeitnow](https://www.arbeitnow.com), through their public APIs, plus employers' own vacancies through the public Greenhouse and Ashby feeds (listed in [`server/employers.ts`](server/employers.ts)). Every job links back to its source.

## Next

- NGO and UN jobs from ReliefWeb
- Email reminders
