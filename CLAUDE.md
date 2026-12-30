# Park Hill Prep

A study-set site for Park Hill School District teachers and students, built as a proof of concept to show district leaders. "Park Hill Prep" is a working name, and the district has not approved it. Keep the name in one config file so it can change.

The owner is a teacher, not a professional developer. Explain decisions in plain language. When something needs a command run, run it yourself or give the exact command.

## What this version is

A working demo. A teacher signs in, pastes a Quizlet export or types a set, and sends students a link. Students study it with no account, and can get a save code to keep their own sets.

- There is a server, a database and teacher sign-in. One Node and TypeScript server sends the site and its API from the same address. Postgres holds accounts and sets. A private S3-style bucket holds images.
- The one exception to the next rule: a demo student account with an email and password, to show district leaders how a Park Hill sign-in would look. It is made by command only (`npm run student`), and its form says "Demo only. Do not type your real Park Hill password." Keep that notice. Do not let real students use this sign-in. The district's own single sign-on should replace it.
- Students never give a name, email or password. A student who wants to keep sets gets a save code: four words and four numbers, shown once, stored only as a one-way fingerprint. It holds that student's sets and images and the month it was last typed, nothing else. A code is made only from a set a teacher is sharing, has limited room, and is deleted with its sets after about a year unused.
- Students can't share sets from a save code. Never add a way for students to publish to each other.
- No student names, scores or usage are collected, stored or logged. Stars, Learn progress and Match times stay in the student's own browser (localStorage).
- Teacher accounts are made by command only. There is no public sign-up.
- The only cookie is a teacher's or student's sign-in. No analytics.
- Sets of a signed-in teacher or student are on the server. Anyone else's stay in their browser (IndexedDB), as in earlier versions.
- A signed-in teacher shares a set, images included, by a short link with a long random ID. The link is for studying only, and "Stop sharing" cuts off the set and its images.
- Old links that contain a whole set, and set files, must keep working. Signed out, a set without images is still shared by a link that contains it, and a set with images as a file. Never make a link that leaves the images out.
- Set files placed in `public/sets/` are built-in sets with short links, such as `#/sets/cell-parts`.
- No AI features. The import page tells teachers how to make a table with Brisk, a separate tool the site never calls. The prompt it copies is in `src/config.ts`.
- A pasted table is read from the clipboard in `src/lib/pastedTable.ts`. It is untrusted: only plain text may leave that file.
- The site in the browser calls only its own server. The server calls only its database and its bucket. Fonts are bundled.

If a request would break one of these, say so before building it.

## Hosting and safety

The hosting (Railway) is temporary and must be easy to move to the district.

- No host-only features in the code. Everything that differs between hosts is an environment variable, listed in `.env.example`. The Dockerfile must run anywhere.
- Passwords and keys live in the host's environment variables. Never in the code, Git or chat.
- Every request is checked on the server. Each query names the signed-in account or the share ID it is for. Someone else's set answers "not found", the same as one that does not exist.
- Images go through the server, never by a direct bucket address, and every API answer is `no-store`.
- Never change a database step that has been released. Add a new one at the end of `migrations` in `server/database.ts`.
- Never log share IDs, save codes, emails or visitor addresses.

## Not in this version

District single sign-on, public sign-up for teachers, student accounts with names, a shared district library, class rosters, progress reports, live classroom games, audio. Do not add placeholders, disabled buttons or "coming soon" labels for them.

## Stack

- Vite, React, TypeScript. Plain CSS with variables. No Tailwind, component library or icon pack.
- React Router with hash routing.
- Server: Node's own `http`, no web framework. `pg`, `argon2` for passwords, `@aws-sdk/client-s3` for the bucket.
- Vitest for the logic and for the server, with jsdom (testing only) to read pasted tables. Run the server tests with `TEST_DATABASE_URL` set to an empty Postgres database, because they are skipped without it.
- Ask before adding any other dependency.

The screens read and write sets only through `src/storage.ts`, which picks the server or the browser. Sets saved in a browser by earlier versions must keep opening, and copying them to an account never deletes the originals.

## Data

    Card = { id, term, definition, termImage?, definitionImage? }
    CardImage = { data, description }
    StudySet = { id, title, subject, description, cards, createdAt, updatedAt }

- Each side of a card has text, an image or both, but not neither.
- `description` is a short description for screen readers. It may be blank, but the edit screen points that out.
- Images are JPG, PNG, WebP or GIF, never SVG. They are shrunk in the browser to 1000px on the long side, aiming for under 150 KB, and always re-encoded so hidden data such as location is removed. A GIF becomes a still image. The server accepts only JPG, PNG and WebP up to 1 MB and checks each file's real contents.
- On the server a card holds an image's ID and description, and the file is in the bucket. The browser puts the picture back into the card when it loads a set.
- Deleting a card or set also deletes its image files.
- Never ask for a typed answer when the answer side has no text. Use multiple choice.

## Look

It should feel like a page of the district's own website: white, blue, plain, a bit institutional.

Colors, sampled from parkhill.k12.mo.us:

| Variable | Value | Use |
|---|---|---|
| --blue | #00609C | Header and footer bars, headings, links, main buttons |
| --navy | #1C364F | Body headings where blue is too much, main button hover |
| --green | #4D9D2E | Correct-answer borders and bars |
| --orange | #D95E16 | Still-learning borders and bars |
| --yellow | #FFD100 | Rare. Starred cards |
| --page | #E9EFF4 | Tint behind the white sheet |
| --text | #333333 | Body text |
| --muted | #5C5C5C | Secondary text |
| --line | #D5D9DD | Borders and dividers |
| --error | #B3261E | Error text |

- White text goes on blue or navy only. Green, orange and yellow are too light to carry white text or to be used as text on white.
- Never show right or wrong by color alone. Always include the word.
- Font: Montserrat, the district site's font, bundled with @fontsource. Weights 400, 500 and 600 only.
- Body text 16px or larger. Flashcard text about 28px, shrinking for long text.
- Solid blue header, 64px or so: site name on the left, two or three plain links on the right.
- A thin band of flat green, yellow and orange along the bottom of the header. It is the only place those colors are decoration.
- Content sits left-aligned in a column up to 960px wide, on one white sheet over a pale tint.
- Lists of sets and cards are rows with thin dividers, not grids of boxes.
- Corners 4px or less. Borders instead of shadows, with two exceptions that give the page depth: the white sheet, and flashcards and Match tiles, which are things you pick up.
- One main button per screen, solid blue. The exception is a set's page: its study modes are equal choices, so all four are outlined. Other actions are outlined buttons or text links.
- The owner chose to show the Park Hill logo: the mark beside the site name, and the version with the slogan and white lettering in the footer, on the blue. The district has not approved it yet. Never recolor, crop or redraw it, and keep the "Not an official" line next to it. To take it out, remove the two images in `src/components/Layout.tsx` and `src/assets/`.

### Things that make a site look generated. Do not do these.

- Gradients, glows, glass effects, blurred shapes, drop shadows on everything
- A big centered hero with a slogan and two buttons
- Rows of three feature cards with an icon on top
- Emoji or sparkles, anywhere
- Pill badges, or small uppercase labels above headings
- Cards that lift on hover, fade-ins on scroll, confetti
- Icons beside every label
- Invented statistics, testimonials or usage numbers

The home page is the list of study sets. There is no marketing page.

### Words

Write like a teacher labeling a folder: "New set", "Import from Quizlet", "Study", "12 terms". Sentence case. No exclamation points, and no "seamless", "powerful", "unlock", "elevate" or "supercharge". An error says what happened and what to do next.

Do not copy Quizlet's name, logo, wording, layout or colors. The only mention of Quizlet is in the import instructions.

## Accessibility

Meet WCAG 2.1 AA. Everything works by keyboard with a visible focus outline. Form fields have real labels. Screen readers hear when a card flips and whether an answer was right. Respect reduced-motion settings. It must work on a Chromebook (1366x768) and a phone (375px wide).

## How to work

- One step at a time. Do only the step asked for, then stop.
- Before calling a step done: run the tests and the build, open the pages if you can, and check at 1366px and 375px.
- Finish with what changed and a short list of things for me to click on.
- Commit after each finished step with a plain message.
- If something in here conflicts with what I ask, tell me.
