# PH Study

A study-set site for teachers and students, built as a proof of concept. It is not an official Park Hill School District site, and it is not ready for daily use. See "Before real use" below.

A teacher pastes a Quizlet export or types a set, then sends students a link. Students open the link and study with flashcards, Learn, a practice test or Match. Nobody signs in. Each side of a card can have text, an image or both.

## Run it

You need Node 22.22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints, normally http://localhost:5173.

`npm test` runs the logic tests. `npm run build` checks types and writes the finished site to `dist`, which works from any folder on any static web host.

## Publish to GitHub Pages

1. Put this folder in a GitHub repository. On a free GitHub plan, Pages needs the repository to be public.
2. In the repository, open Settings, Pages, and set Source to GitHub Actions.
3. Open the Actions tab, choose "Publish site", then "Run workflow".

The published copy is at https://zpraiswater.github.io/ph-study/. Pushing changes does not update it. Run the workflow again each time.

The site asks search engines not to list it, but anyone with the address can open it.

## How it is organized

React, TypeScript and Vite, with plain CSS. Pages use hash routing, so the host needs no special setup.

| Place | What it holds |
|---|---|
| `src/config.ts` | Site name and footer notice |
| `src/storage.ts` | All reading and writing of sets and images. It uses `src/lib/database.ts` for IndexedDB |
| `src/studyData.ts` | Stars, Learn progress and best Match times |
| `src/lib/` | Logic with no screens: import parser, answer checking, Learn, test building, Match, share links, set files, and checks on outside data |
| `public/sets/` | Built-in sets. See below |
| `src/pages/` | One file for each screen |
| `src/components/` | Pieces shared between screens |
| `src/styles.css` | All styles. Colors and fonts are variables at the top |

Tests sit beside the files they cover. Only the logic has automated tests in this project. The screens were checked with a separate browser script that is not included.

Besides React and React Router, the site uses `fflate` (compression), `qrcode-generator` (QR codes) and `@fontsource/montserrat` (the font, bundled).

## What it stores, and where

Everything is in the browser, on that device and in that browser only.

Sets are in IndexedDB, in a database named `phstudy`. The `sets` table holds the text of each set and the `images` table holds its pictures, so the list of sets opens without loading any. Earlier versions kept sets in localStorage under `phstudy.set.<id>`. They are moved the first time the site opens, and each old copy is erased only after the new one is saved.

The rest is in localStorage:

| Key | Contents |
|---|---|
| `phstudy.stars.<id>` | Starred cards |
| `phstudy.learn.<id>` | Learn progress |
| `phstudy.match.<id>` | Best Match time |
| `phstudy.visited` | Marks that the sample sets were already added |

There are no accounts, cookies, analytics or calls to other services. The built page carries a Content-Security-Policy that makes the browser block requests to any other site. The web host itself still sees ordinary visitor information such as IP addresses.

## Images

A teacher can add a JPG, PNG, WebP or GIF to either side of a card. The browser checks the file's real type, turns the picture upright, shrinks it to at most 1000 pixels on the long side and saves it again, aiming for under 150 KB. That also removes hidden data such as where a photo was taken. A very detailed photo can end up slightly over 150 KB, because more compression would blur small labels. SVG files are refused because they can contain scripts.

Images in set files are checked the same way when a file is opened. Any that are damaged or not an allowed type are left out, and the site says how many.

## Built-in sets

Any set file in `public/sets/` gets a short link that works for anyone.

1. Open the set on the site, choose Share, then Download set file.
2. Rename the file with small letters, numbers and dashes, such as `cell-parts.json`.
3. Put it in `public/sets/` and run "Publish site" again.
4. The link is https://zpraiswater.github.io/ph-study/#/sets/cell-parts, using the file's name without `.json`.

To change a built-in set, replace its file and publish again. The link stays the same. `npm test` checks every file in the folder, so a damaged one stops the publish.

## Share links

This section is about sets without images. Images do not fit in a link, so a set that has any is shared as a file.

The whole set is compressed into the part of the link after `#`, which browsers do not send to the server. A link carries a checksum, so a cut-off link is reported instead of opening half a set. Contents are size-limited, type-checked and shown as plain text.

- Links stop at 8,000 characters. This is a cautious limit chosen because email and chat apps may cut long links. It has not been measured in the district's own apps.
- QR codes stop at 1,000 characters.
- Larger sets are shared as a file.

A link is a copy. Later edits do not reach people who have it, and it can't be withdrawn.

## What it does not do

- No sign-in, shared library, rosters, progress reports, live games or audio.
- A teacher's sets do not follow them to another computer. Clearing browser data erases them unless they made a backup. Backups include images. Some browsers also erase data for sites that are not visited for a while.
- Shared computers with a shared browser profile share the same sets and progress.
- Nothing checks or moderates what a shared link or set file says or shows.
- Practice test scores are not saved or reported. The answers are in the page, so it is for practice, not grading.
- Learn and typed test questions always show the definition and ask for the term.

## Before real use

- **Sign-in.** District accounts, with teacher and student roles.
- **Database and server.** `src/storage.ts` is the place to connect them. Its functions already return promises, so screens should not need to change to load and save sets. Ownership, permissions, simultaneous edits and moving existing sets would all be new work.
- **Hosting.** A district-run address with backups, monitoring and security headers sent by the server.
- **Security and privacy review.** An independent review, including student-privacy rules, once accounts or student data are involved. None has been done.
- **Accessibility review.** An automated check found no remaining problems, but no one has tested it with a screen reader or with people who rely on one.
- **Device testing.** It has been tested only in Chromium on Linux at Chromebook and phone sizes, not on a real Chromebook or phone, or in Safari or Firefox.
- **Content rules.** Who may publish, how problems are reported, and how copyright is handled for sets brought in from elsewhere.
- **Support.** Someone to own fixes, updates and questions.
- **Name and branding approval.** "PH Study" is a working name. The district logo is not used.
