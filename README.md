# COMP202 – Theoretical Computer Science: Solutions Dashboard

A plain HTML/CSS/JS website for GitHub Pages. No build tools, no installs.

**How it is organised**

- Home page: 6 big buttons (Tutorials, Minor Quizzes, Major Quizzes, Exam Papers, Cheat Sheets, Notes), topic filter chips, and search.
- Each button opens a section page with one card per solution page.
- "Open" shows the solution page inside a viewer with a floating "← Dashboard" button. The browser Back button works too.
- `manifest.json` is the list of pages. The site reads it every time, so you never edit code to add or remove a page.

```
index.html      home (6 section buttons + search)
section.html    one section (Tutorials, Minor Quizzes, ...)
viewer.html     opens a solution page with the "← Dashboard" button
manifest.json   the list of groups and pages
pages/          all solution pages (t01.html, mq01.html, major1.html, exam-dec2025.html ...)
pdfs/           question-paper PDFs (optional links on the cards)
tools/          build_index.py (question search), build_cheatsheets.py, build_notes.py, docx_to_html.py
assets/         style.css and app.js shared by every page
```

---

## New in this version

For students:

- **Practice mode** (button at the bottom right of every solution page). Hides each solution until you press **Show solution**. Sub-questions such as Q1(a), Q1(b) each have their own button. **Reveal all** shows everything again.
- **Mark done** tick on every question, with a counter and a progress bar on each dashboard card. Saved only in the student's own browser.
- **Search inside questions.** The search box on the home and section pages now finds individual questions (for example "pumping lemma"), and the result opens the page at that question.
- **Report a mistake** link on every question. It opens a prefilled GitHub issue. This needs **Issues** to be on in the repository (Settings, General, Features).
- **Works offline.** After the first visit the whole site is stored in the browser (needs the https:// address).
- Dashboard dark/light choice is now also applied inside the solution pages.

For you, after you add, remove or edit pages: run the index builder once so search and progress bars know about the change.

```
pip install playwright
playwright install chromium
python3 tools/build_index.py
```

Then commit `search-index.json` and `manifest.json`. Pages added with "+ Add page" get the practice-mode features automatically, but they appear in question search only after you run the builder.

New files: `assets/enhance.js` (the page extras), `sw.js` (offline), `search-index.json` (generated), `tools/build_index.py`.

## Merged version: what changed

- **Practice mode is now ON by default.** Solutions stay hidden until a student presses Show solution. Students can still switch it off with the button at the bottom right, and the choice is remembered.
- **The "Summary of final answers" is hidden too** (it has its own Show all final answers button). It used to show every answer even in practice mode.
- **Save (star) button** on every question, next to Mark done. Cards show "★ 2 saved".
- **Topic chips** on the home page: Counting, Generating functions & recurrences, Induction & recursion, Logic & proofs, Relations, Automata & languages, Full papers, plus **In progress** and **Saved**. Add `"tags": ["Counting"]` to a page in `manifest.json` to put it under a chip.
- **Formula Cheat Sheet** (`pages/cheatsheet.html`, group `ref`) (kept as the one-page printable version).
- The offline cache name is now `tcs-v4`, so students get the new files on their next visit. Notes pictures and PDFs are cached after they are first opened, not at install.

---

## Part 1 – Put the site online (about 10 minutes)

### 1. Create a GitHub account
1. Go to <https://github.com> and click **Sign up**.
2. Follow the steps and confirm your email.

### 2. Create a repository (a folder for your site)
1. Click the **+** at the top right, then **New repository**.
2. Repository name: for example `tcs-solutions` (small letters, no spaces).
3. Choose **Public** (free GitHub Pages needs a public repository).
4. Tick **Add a README file** and click **Create repository**.

### 3. Upload the files
1. Unzip the ZIP I gave you on your computer.
2. In your repository click **Add file → Upload files**.
3. Open the unzipped folder, select **everything inside it** (`index.html`, `section.html`, `viewer.html`, `manifest.json`, and the folders `assets`, `pages`, `pdfs`) and drag it into the GitHub page.
   - Drag the **contents** of the folder, not the folder itself. `index.html` must sit at the top of the repository.
   - If your browser will not upload folders, upload the files in a few rounds: first the 4 top-level files plus `assets`, then `pages`, then `pdfs`. In GitHub you can also type a folder name in the file path box (for example `pages/`) when you create or upload files.
4. Wait until all files show, then click **Commit changes**.

### 4. Turn on GitHub Pages
1. In the repository click **Settings** (top tab).
2. In the left menu click **Pages**.
3. Under **Build and deployment** → **Source**, choose **Deploy from a branch**.
4. Under **Branch** choose **main** and **/ (root)**, then click **Save**.
5. Wait about 1 minute and refresh the page.

### 5. Find your site link
After a minute the Pages screen shows: **Your site is live at …**

Your link looks like this:

`https://USERNAME.github.io/REPO/`

For example `https://sam.github.io/tcs-solutions/`. Open it. Bookmark it, and share it with friends if you like.

---

## Part 2 – Create the token (needed only for adding, renaming, removing)

The token is the real key. Without it, nobody can change your site, even if they know the password.

1. On GitHub click your profile picture → **Settings**.
2. Scroll down in the left menu → **Developer settings**.
3. **Personal access tokens → Fine-grained tokens → Generate new token**.
4. **Token name:** `tcs-dashboard`. **Expiration:** 90 days (you can make a new one later).
5. **Repository access:** choose **Only select repositories**, then pick your `tcs-solutions` repository.
6. **Permissions → Repository permissions → Contents:** set to **Read and write**. Leave everything else as it is.
7. Click **Generate token** and **copy it now**. GitHub shows it only once. It starts with `github_pat_`.

Keep it private, like a password. Never put it in a file or a chat.

---

## Part 3 – Add a new page for the first time

1. Open your site and click a section, for example **Exam Papers**.
2. Click **+ Add page**.
3. Type the password (see below).
4. Fill in the form:
   - **Button name:** for example `End Term – Dec 2026`.
   - **Group:** for example Exam Paper.
   - **HTML file:** choose the file from your computer (`.html` only, up to 5 MB). The file name becomes the page name. Letters are made lowercase and spaces become `-`.
   - **Repository:** `USERNAME/REPO` (usually filled in for you).
   - **GitHub token:** paste the token.
5. Click **Publish page**. You will see each step tick off.
6. The page reloads. The new button appears right away, but GitHub Pages needs about **1 minute** to publish the file. If the button says "not found", wait and refresh.

**Rename** and **Remove** buttons appear on every card after you enter the password. They also ask for the token.

If something goes wrong, the form tells you why in plain words (wrong token, wrong repository name, duplicate file name, file too big, no internet).

### Changing topic lines by hand
Open `manifest.json` on GitHub, click the pencil icon, and edit the `"topic"` text of any page. Click **Commit changes**.

---

## What is secure and what is not

**Be honest about this: a static website cannot hide a password.**

| Thing | Safe? | Why |
|---|---|---|
| The password (`1819`) | **No, it is a soft lock** | The site only stores a scrambled version (SHA-256 hash). A short number like this can be guessed by anyone who views the page source. It only hides the buttons from casual visitors. |
| The GitHub token | **Yes, this is the real key** | Only someone who has your token can change the repository. The password cannot do that alone. |
| Where the token lives | Browser tab only | It is kept in `sessionStorage`. It disappears when you close the tab. It is never written to the repository. |
| Your solution pages | **Public** | Anyone with the link can read them. A public repository is also readable on GitHub. Do not upload anything private. |
| Names you type | Safe | Every name is shown as plain text, so HTML typed into a name cannot run. |

Tips: use a token that expires, limit it to this one repository, and only paste it on your own site. If you ever think it leaked, delete it in GitHub (Developer settings) and make a new one.

## Notes

- Fonts (Caveat and Patrick Hand) load from Google Fonts. Offline, the pages still work with fallback fonts. The dashboard needs the internet anyway because it loads `manifest.json` from the site.
- Dark mode follows your device. The button at the top right switches it.
- Page order: natural sorting, so Tutorial 2 comes before Tutorial 10.


## Cheat Sheets (chapter-wise) and Notes

- **Cheat Sheets** (group `ref`): 9 chapter pages `pages/cs-*.html`, one per chapter, built by `python3 tools/build_cheatsheets.py` from `tools/cheatsheet_data.py`. Every formula is tagged *Must know*, *Good to know* or *Rarely asked*. The tag comes from (a) the instructor's "do not skip" list in your notes (page 2) and (b) how many past questions (tutorials, quizzes, exams) match the formula's keywords. Run `python3 tools/build_cheatsheets.py --report` to see the counts. Edit the keywords or the text in `cheatsheet_data.py`, then rebuild.
- **Notes** (group `notes`): 9 pages `pages/n-*.html` converted from your Word files (colours, strike-through, tables, shaded boxes and pictures are kept), with a contents list. The original `.docx` files are in `notes/` and linked from each page. To refresh after editing a Word file, put it in `notes/` and run `python3 tools/build_notes.py notes`. Needs `pip install lxml pillow`.
- The Notes pages are a clean view: crossed-out text, the red-cross/green-tick labels, review-log sections and "check the handwriting" flags are left out, and only the corrected text is shown. What is removed is set by `DROP_TITLES`, `DROP_BLOCKS` and `DROP_STARTS` in `tools/build_notes.py`. The original Word files keep everything.
- Both sections are searchable from the home page (each formula and each heading is one search result).
- `python3 tools/build_index.py` still rebuilds the question search and keeps these two sections in the index.
