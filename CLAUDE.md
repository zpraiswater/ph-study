# PH Study

A study-set site for Park Hill School District teachers and students, built as a proof of concept to show district leaders. "PH Study" is a working name. Keep the name in one config file so it can change.

The owner is a teacher, not a professional developer. Explain decisions in plain language. When something needs a command run, run it yourself or give the exact command.

## What this version is

A working demo. A teacher pastes a Quizlet export, gets a study set, and sends students a link. Students study it with no account.

- No accounts, logins, database, server, analytics or cookies.
- No student names, emails, scores or usage sent anywhere.
- Sets and images are saved in the browser (IndexedDB, because localStorage is too small for images). Stars, Learn progress and Match times stay in localStorage.
- A set without images is shared through a link that contains the set itself. A set with images is shared as a file, because images do not fit in a link. Never make a link that leaves the images out.
- Set files placed in `public/sets/` are built-in sets with short links, such as `#/sets/cell-parts`.
- No AI features.
- No calls to outside services while the site is running. Fonts are bundled.

If a request would break one of these, say so before building it.

## Not in this version

District sign-in, a shared district library, class rosters, progress reports, live classroom games, audio. Do not add placeholders, disabled buttons or "coming soon" labels for them.

## Stack

- Vite, React, TypeScript. Plain CSS with variables. No Tailwind, component library or icon pack.
- React Router with hash routing, so it runs from any static web host.
- Vitest for the logic: import parsing, answer checking, question building, share links.
- Ask before adding any other dependency.

Keep all reading and writing of sets and their images behind one file, `src/storage.ts`, so a district database can replace IndexedDB later without touching the screens. Sets saved in localStorage by earlier versions are moved over the first time the site opens. Never remove an old copy until the new one is written.

## Data

    Card = { id, term, definition, termImage?, definitionImage? }
    CardImage = { data, description }
    StudySet = { id, title, subject, description, cards, createdAt, updatedAt }

- Each side of a card has text, an image or both, but not neither.
- `description` is a short description for screen readers. It may be blank, but the edit screen points that out.
- Images are JPG, PNG, WebP or GIF, never SVG. They are shrunk in the browser to 1000px on the long side, aiming for under 150 KB, and always re-encoded so hidden data such as location is removed. A GIF becomes a still image.
- Never ask for a typed answer when the answer side has no text. Use multiple choice.

## Look

It should feel like a page of the district's own website: white, blue, plain, a bit institutional.

Colors, sampled from parkhill.k12.mo.us:

| Variable | Value | Use |
|---|---|---|
| --blue | #00609C | Header bar, headings, links, main buttons |
| --navy | #1C364F | Footer, body headings where blue is too much |
| --green | #4D9D2E | Correct-answer borders and bars |
| --orange | #D95E16 | Still-learning borders and bars |
| --yellow | #FFD100 | Rare. Starred cards |
| --text | #333333 | Body text |
| --muted | #5C5C5C | Secondary text |
| --line | #D5D9DD | Borders and dividers |
| --error | #B3261E | Error text |

- White text goes on blue or navy only. Green, orange and yellow are too light to carry white text or to be used as text on white.
- Never show right or wrong by color alone. Always include the word.
- Font: Montserrat, the district site's font, bundled with @fontsource. Weights 400, 500 and 600 only.
- Body text 16px or larger. Flashcard text about 28px, shrinking for long text.
- Solid blue header, 64px or so: site name on the left, two or three plain links on the right.
- Content sits left-aligned in a column up to 960px wide.
- Lists of sets and cards are rows with thin dividers, not grids of boxes.
- Corners 4px or less. Borders instead of shadows.
- One main button per screen, solid blue. Other actions are outlined buttons or text links.
- Do not use the Park Hill logo. The district has not approved it. The site name in text is enough.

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
