# AkaziFit

**Live: [akazifit.onrender.com](https://akazifit.onrender.com)** (the first visit can take a minute while the free server wakes up)

*Akazi* means "work" in Kinyarwanda. Upload your CV and see real, current jobs in any field, ranked by how well they fit, with the full advert, how to apply and the skills you're missing. Save the good ones to a board and track them from applied to offer.

![A list of jobs with match scores, next to one job's pay, steps to apply and matching skills](docs/matches.png)

![The best skill to learn next, how long it takes, what it adds and how to show it on a CV](docs/skills-gap.png)

![Board with applications by stage, follow-ups due and ones with no reply yet](docs/board.png)

## Features

- **Ranked jobs** from four job boards and employers' own job pages, refreshed every six hours and sorted into 16 kinds of work, from finance and marketing to healthcare and software
- **Finds employers by itself:** it looks for the own job page of every company it sees on the job boards, so people can apply directly. Anyone can add a company by name, and everyone gets its jobs
- **Clear steps to apply:** what to expect on each job site, a link to look for the job on the company's own site, and one click to track it afterwards
- **Only jobs you can apply for:** remote jobs that don't accept people in your country are left out unless you ask
- **Warnings before you apply:** adverts that ask for money, want 3+ years of experience or have been listed for a long time
- **No stale adverts:** anything posted over a year ago is left out, and you can show only the past day, week, month or three months
- **Filters** for remote or on site, little or no experience, pay shown, and jobs on the employer's own site. Hidden jobs can be brought back
- **Paste any advert** from a noticeboard, LinkedIn or a WhatsApp group: it reads the title, company, closing date and contact, and scores it. Only you can see it
- **Skills gap:** which missing skills come up most, how many more strong matches each one would give you, roughly how long it takes to learn, where to start, and how to show it on your CV
- **Private CV reading:** PDF and Word files are read in the browser. Only the skill names are sent to the server
- **Application board** with follow-up reminders, reply rate and interview rate
- **No reply?** After two weeks of silence it drafts a follow-up message for you, then helps you close the application
- **Google sign-in** or email and password, and a short guide the first time you open each page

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

Google sign-in is optional, and its button stays hidden until it's set up. Create a web OAuth client in Google Cloud with the redirect address `https://your-site/api/auth/google/callback`, then set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and, outside Render, `APP_URL`.

## Design notes

- **One job board failing doesn't stop the rest.** Each is read separately, at most once every six hours, with a wait after an error.
- **The same job on several boards appears once,** keeping the copy that's clearest about who can apply.
- **Saved jobs stay on the board,** and their adverts are kept, so you can still read them before an interview.
- **Adverts are stored as plain text.** Only headings and lists are kept, so a job board can't put its own code on the page.
- **Stage history is kept.** A closed application still counts towards the interview rate if it got that far.
- **A company's page has to prove itself.** Names clash, so a page found automatically only counts if it lists one of the same vacancies. In the first test, 471 of 918 companies were matched this way. Pages with nothing for our users' countries are checked weekly instead of every six hours.
- **"Remote" often isn't.** When an advert's location is only "Remote", the app looks for limits in its title and text, such as "Remote in US" or a security clearance, and at where the company's other jobs are.
- **AI-training tasks are kept apart.** About a third of the adverts open to Rwanda were paid tasks such as checking a model's accounting answers, posted as "Accountant". They now have their own kind of work, so they don't crowd out real vacancies.
- **Learning times are estimates.** They are our own rough bands for the basics at about five hours a week, in [`shared/effort.ts`](shared/effort.ts), and the page says so.
- **Google sign-in closes a loophole.** Email sign-ups aren't verified, so someone could register with your address first. When you sign in with Google, the old password and sessions stop working.
- **Security:** passwords are hashed with scrypt, session tokens are stored only as hashes, sign-in is rate limited, every query is limited to the signed-in user, and advert links must be http or https.
- **The same SQL runs everywhere:** tests use an in-memory Postgres instead of mocks. Job boards are faked in tests, so they never touch the network.
- **Warnings are tuned on real adverts.** An early version read "prior AI experience is not required" as a beginner's job. The rules were corrected against about 1,900 real adverts, with none wrongly flagged for asking for money.

## Job sources

[Himalayas](https://himalayas.app), [Jobicy](https://jobicy.com), [Remote OK](https://remoteok.com) and [Arbeitnow](https://www.arbeitnow.com), through their public APIs, plus employers' own vacancies through the public Greenhouse, Ashby and Lever feeds (listed in [`server/employers.ts`](server/employers.ts)). Every job links back to its source. Skill logos are from [Simple Icons](https://simpleicons.org) (CC0) and other icons from [Lucide](https://lucide.dev) (ISC).

## Next

- NGO and UN jobs from ReliefWeb
- Email reminders
