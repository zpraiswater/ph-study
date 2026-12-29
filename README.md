# Park Hill Prep

A study-set site for teachers and students, built as a proof of concept. It is not an official Park Hill School District site, and it is not ready for daily use. See "Before real use" below.

A teacher signs in, pastes a Quizlet export or types a set, then sends students a link. Students open the link and study with flashcards, Learn, a practice test or Match. Students never sign in. Each side of a card can have text, an image or both.

## Teacher accounts

There is no sign-up page. Run these where the server runs. Each asks for what it needs, and a password never shows as it is typed.

```bash
npm run teacher -- list
```

```bash
npm run teacher -- add someone@school.org
```

```bash
npm run teacher -- reset someone@school.org
```

```bash
npm run teacher -- remove someone@school.org
```

`reset` signs the teacher out everywhere. `remove` deletes their sets, images and share links for good.

## Back up and restore everything

```bash
npm run export -- /tmp/ph-study.gz
```

```bash
npm run restore -- /tmp/ph-study.gz
```

The file holds every teacher's email, set, share link and image. Keep it private. Passwords are left out, so a restored account needs `reset` before it can sign in. Restore reads the whole file before changing anything, and never replaces a set that is already there. Copy the file off the server afterward, because the server's own disk is wiped each time it is redeployed.

## Hosting

The site is one Docker image plus two ordinary services: a Postgres database and an S3-style bucket. Set these where it runs:

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Address of the Postgres database, password included |
| `S3_ENDPOINT` | Address of the storage service |
| `S3_REGION` | Its region. `auto` if not set |
| `S3_BUCKET` | Name of the bucket. Keep it private |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Keys for the bucket |
| `S3_FORCE_PATH_STYLE` | `true` if the service puts the bucket's name after its address |
| `CLIENT_IP_HEADER` | Header where the host's proxy puts the visitor's address, used only to limit sign-in attempts. `x-real-ip` on Railway. Set it only if the proxy always overwrites that header |
| `PORT` | Set by most hosts. 3000 if not set |

The tables are made the first time it starts. It must be served over HTTPS, or sign-in will not work. `/healthz` answers when the server and database are working.

### Moving to the district

1. Run `export` on the old host and copy the file off it.
2. Start the same Docker image on the new host with its own database, bucket and variables.
3. Run `restore` there, then `reset` a password for each teacher.
4. Share links keep the same ending. Only the site address in front changes, so either move the address too or send new links.

## Run it on your own computer

You need Node 22.22 or newer, a Postgres database and an S3-style bucket. Copy `.env.example` to `.env.local` and fill it in.

```bash
npm install
```

```bash
npm run dev:server
```

In a second window:

```bash
npm run dev
```

Then open the address it prints, normally http://localhost:5173. Without the server, the site still works for sets kept in the browser.

`npm test` runs the tests. The server's tests need `TEST_DATABASE_URL` set to an empty Postgres database, which they erase. Without it they are skipped. `npm run build` checks types, writes the site to `dist` and the server to `dist-server`.

## The earlier copy on GitHub Pages

The version at https://zpraiswater.github.io/ph-study/ has no server, so it has no sign-in or short links. Leave it up so links already sent out keep working. Sets saved there are in the browser under that address, and the new address can't see them. To move them, open Backup there, choose "Back up all sets", then sign in on the new site and open that file.

## How it is organized

React, TypeScript and Vite, with plain CSS. The server is plain Node with no web framework.

| Place | What it holds |
|---|---|
| `src/config.ts` | Site name and footer notice |
| `src/storage.ts` | All reading and writing of sets. Uses the server when a teacher is signed in, and the browser otherwise |
| `src/account.ts`, `src/lib/api.ts` | Who is signed in, and every request to the server |
| `src/studyData.ts` | Stars, Learn progress and best Match times |
| `src/lib/` | Logic with no screens: import parser, answer checking, Learn, test building, Match, share links, set files, and checks on outside data |
| `src/pages/`, `src/components/` | Screens, and pieces shared between them |
| `src/styles.css` | All styles. Colors and fonts are variables at the top |
| `public/sets/` | Built-in sets. See below |
| `server/app.ts` | Every address the server answers, and who may use it |
| `server/sets.ts`, `server/teachers.ts` | Questions to the database about sets, and about accounts |
| `server/files.ts`, `server/imageCheck.ts` | The bucket, and the check that an upload is really an image |
| `server/archive.ts`, `server/cli.ts` | Export, restore and the commands |
| `server/database.ts` | The tables |

Tests sit beside the files they cover. The screens were checked with a separate browser script that is not included.

## What it stores, and where

On the server, for teachers: email, a one-way Argon2id hash of the password, sign-ins, sets and images. Failed sign-ins are counted for 15 minutes using scrambled values, not the email or address itself.

About students, nothing. Stars, Learn progress and Match times stay in their own browser. The server keeps no record of who opened a link. The hosting company may keep ordinary web request logs, which can include IP addresses.

Signed out, sets are in the browser's IndexedDB, in a database named `phstudy`. The rest is in localStorage:

| Key | Contents |
|---|---|
| `phstudy.stars.<id>`, `phstudy.learn.<id>`, `phstudy.match.<id>` | Starred cards, Learn progress, best Match time |
| `phstudy.visited` | Marks that the sample sets were already added |
| `phstudy.signedin` | Marks that a teacher signed in here, so a server problem is not mistaken for being signed out |
| `phstudy.copied.<account>` | Which browser sets a teacher already copied or dismissed |

The only cookie is the teacher's sign-in, which lasts 14 days.

## Images

A teacher can add a JPG, PNG, WebP or GIF to either side of a card. The browser checks the file's real type, turns the picture upright, shrinks it to at most 1000 pixels on the long side and saves it again, aiming for under 150 KB. That also removes hidden data such as where a photo was taken. A very detailed photo can end up slightly over 150 KB, because more compression would blur small labels. SVG files are refused because they can contain scripts.

Images in set files are checked the same way when a file is opened. Any that are damaged or not an allowed type are left out, and the site says how many.

## Built-in sets

Any set file in `public/sets/` gets a short link that works for anyone.

1. Open the set on the site, choose Share, then Download set file.
2. Rename the file with small letters, numbers and dashes, such as `cell-parts.json`.
3. Put it in `public/sets/` and deploy the site again.
4. The link is the site address followed by `/#/sets/cell-parts`, using the file's name without `.json`.

To change a built-in set, replace its file and deploy again. The link stays the same. `npm test` checks every file in the folder, so run it after adding one.

## Share links

**Signed in**, Share makes a short link such as `/#/s/` followed by 22 random characters. Anyone with it can study the set, images included, but not change it. Edits show the next time the link is opened. "Stop sharing" ends the link for good, and sharing again makes a new one. The server checks that the set is still shared for the set and for each image. A page already open keeps what it loaded until it is closed, and copies people saved are theirs.

**Signed out**, and in older links, the set is inside the link itself. Images do not fit, so a set that has any is shared as a file.

The whole set is compressed into the part of the link after `#`, which browsers do not send to the server. A link carries a checksum, so a cut-off link is reported instead of opening half a set. Contents are size-limited, type-checked and shown as plain text.

- Links stop at 8,000 characters. This is a cautious limit chosen because email and chat apps may cut long links. It has not been measured in the district's own apps.
- QR codes stop at 1,000 characters.
- Larger sets are shared as a file.

A long link is a copy. Later edits do not reach people who have it, and it can't be withdrawn.

## What it does not do

- No district single sign-on, student accounts, shared library, rosters, progress reports, live games or audio.
- Teachers can't change their own password on the site. Someone runs `reset` for them.
- If two people edit the same set at once, the last save wins.
- Sets made while signed out do not follow a person to another computer. Clearing browser data erases them unless they made a backup. Backups include images. Some browsers also erase data for sites that are not visited for a while.
- Shared computers with a shared browser profile share the same sets and progress.
- Nothing checks or moderates what a shared link or set file says or shows.
- Practice test scores are not saved or reported. The answers are in the page, so it is for practice, not grading.
- Learn and typed test questions always show the definition and ask for the term.

## Before real use

- **Sign-in.** District accounts in place of separate passwords.
- **Hosting.** A district-run address with scheduled backups and monitoring. Today a backup happens only when someone runs `export`.
- **Security and privacy review.** An independent review, including student-privacy rules. None has been done.
- **Accessibility review.** An automated check found no remaining problems, but no one has tested it with a screen reader or with people who rely on one.
- **Device testing.** It has been tested only in Chromium on Linux at Chromebook and phone sizes, not on a real Chromebook or phone, or in Safari or Firefox.
- **Content rules.** Who may publish, how problems are reported, and how copyright is handled for sets brought in from elsewhere.
- **Support.** Someone to own fixes, updates and questions.
- **Name and branding approval.** "Park Hill Prep" is a working name. The district logo is not used.
