# Build steps for PH Study

Keep this file in the project folder next to CLAUDE.md. In Claude Code, type:

    Do step 1 in PROMPTS.md, then stop.

Try the result yourself before moving on. Type /clear between steps so each one starts fresh. CLAUDE.md is read again automatically.

---

## Step 1. Foundation and home page

Read CLAUDE.md first. Tell me in a few sentences how you plan to set the project up, then do it.

- Check that Node and Git are installed. If not, walk me through installing them.
- Set up the project and the Git repository.
- Create the color and type variables, the header and a simple footer.
- Create `src/storage.ts` with functions to list, get, save and delete sets.
- Build the home page: the list of study sets as rows showing title, subject and number of terms, with a search box and a "New set" button.
- Add three accurate sample sets of 12 to 20 cards each: Algebra 1 vocabulary, cell biology, and Spanish 1 food words. Load them only on the first visit, and let them be deleted.
- Build the page for one set: title, description, buttons for the study modes, and the full list of terms and definitions. Show only modes that exist, so none yet.

Start the site and tell me the address to open.

---

## Step 2. Create, edit and import

This is the most important screen in the demo.

**Create and edit.** A form with title, subject, description and rows of term and definition. Add, delete and reorder rows, with buttons as well as any dragging. Tab from the last definition adds a row. Warn me before I leave with unsaved changes. Ask before deleting a set.

**Import from Quizlet.** A large paste box with short instructions beside it: open your set on the Quizlet website, choose the More menu, then Export, then Copy text, and paste it here. Note that Quizlet exports only sets you created yourself, and does not include images.

- Default to tab between term and definition and a new line between cards.
- Also handle comma, dash, semicolon and custom separators. Guess the separator from the text and let me change it.
- Show a live preview table with a count, such as "24 cards found".
- Lines that don't fit are listed with their line numbers. Never drop a line silently.
- Handle Windows line endings, blank lines, accents, symbols, and commas inside definitions when tab is the separator.
- When a definition itself contains a line break, flag it and let me fix it in the preview.
- After import, open the edit form so I can name the set and check it before saving.

Write tests for the parser covering each case above.

---

## Step 3. Flashcards

- One large card. Click, tap or press Space to flip. Arrow keys go back and forward.
- Show the position as "4 of 18".
- Shuffle, start over, and a choice of seeing the term or the definition first.
- Star a card, and study starred cards only.
- Long definitions stay readable and never spill out of the card.
- A quick, plain flip. No animation when reduced motion is on.
- At the end: "Study again", "Study starred" and a link back to the set.

---

## Step 4. Learn

Practice that keeps going until every card is known.

- Work in rounds of up to 7 cards.
- Each card starts as a multiple-choice question. Once answered correctly, it comes back later as a typed question. A correct typed answer marks it as known.
- A wrong answer shows the correct one, moves the card back to multiple choice, and brings it back after at least two other cards when there are enough.
- Wrong choices come from the same set and are never duplicates of the right answer. With fewer than four cards, show fewer choices.
- Typed answers ignore capital letters, extra spaces and ending punctuation. A small typo counts, with the correct spelling shown. Numbers must match exactly.
- Accents: accept a missing accent but point it out.
- Include an "I was right" button for answers marked wrong unfairly.
- Between rounds, show how many are known and how many are left, in words and a plain bar.
- Save progress in this browser only, with a "Start over" option.

Put the logic in its own file, separate from the screen, and test it.

---

## Step 5. Practice test

- Options: number of questions, and which types to include (multiple choice, true/false, typed, matching).
- All questions on one page, with one "Check answers" button. If any are blank, say how many and let me go back or continue.
- Use the same answer checking as Learn.
- Results: score as "14 of 18", then every question with my answer and the correct answer.
- "Retake missed questions" and "New test".
- Printing: a clean black-and-white copy with a name line, and a separate answer key. This is for teachers, so make sure pages break between questions.

---

## Step 6. Match

- Six pairs, shuffled on a grid. Pick a term, then its definition. Matches disappear and wrong picks reset.
- Works with mouse, touch and keyboard. No dragging needed.
- A timer, and the best time saved in this browser only.
- Sets with fewer than six cards use what they have.
- Two cards with the same term or definition must not appear in the same game.
- Must fit without scrolling at 1366x768, even with long definitions.

---

## Step 7. Share

- A "Share" button on each set creates a link that contains the compressed set after the # sign. Nothing is uploaded.
- Opening the link goes straight to the set, ready to study, with no account. Offer "Save a copy".
- A "Copy link" button, and a QR code when the link is short enough to scan reliably. When it isn't, say so.
- For sets too large for a dependable link, offer "Download set file" and say why. Tell me the size limit you chose.
- Import and export of set files, plus a "Back up all sets" option, because clearing the browser erases saved sets.
- Treat shared links as untrusted: check the contents, show text as text only, and show a clear message for a broken link.
- You may add one small library for compression and one for QR codes. Tell me which first.

---

## Step 8. Design review

Look at every page at 1366px and 375px wide, using screenshots if you can. Compare each one against the Look and Words sections in CLAUDE.md.

List every problem before changing anything. Look for: anything on the "looks generated" list, more than one main button on a screen, uneven spacing, text that says nothing, extra boxes and borders, and anything that could be removed. Then fix the list.

---

## Step 9. Try to break it

Test these and fix what fails:

- A set with 1 card, 3 cards and 300 cards
- Very long terms and definitions, and text containing HTML tags
- Accented letters, exponents, fractions, Greek letters and right-to-left text
- Duplicate terms, blank definitions, browser storage full or turned off
- A damaged share link, and a link opened in a private window
- Every screen by keyboard only, then an automated accessibility check
- 200% zoom

Then confirm in the browser's network activity that the site contacts nothing except its own files. Report what you tested, what failed and what you fixed. List anything you could not test.

---

## Step 10. Publish and prepare the handoff

- Publish the site to GitHub Pages. Explain each step, and ask me before creating a repository or making anything public.
- Add a line in the footer: "Proof of concept. Not an official Park Hill School District site."
- Tell search engines not to list it.
- Write README.md for the district's developers: what it does, how to run it, how it is organized, what data it stores and where, what it does not do yet, and what would be needed for real use (district sign-in, database, hosting, security review, support). Be frank about the gaps.
- Test the live link, including opening a shared set on a phone.
