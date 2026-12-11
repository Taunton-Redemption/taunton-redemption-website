# Taunton Redemption Center site

One page, no build step. Files:

- `index.html`: the page
- `site-data.js`: everything that changes **except closures** (hours, phone, deposit lists, rules, verified date)
- `closures.json`: the closure list, edited through the closures form (or by hand)
- `.pages.yml`: describes the closures form for Pages CMS
- `status.js`: the open/closed logic
- `status.test.js`: tests for that logic (`node status.test.js`)
- `CONTEXT.md`: the project glossary

## Before launch
1. In `site-data.js`, set the real `phone` and `hours`, then change `hoursArePlaceholder` to `false`.
2. Check the deposit lists against the mass.gov page and update `lastVerified`.

## Closures (emergencies, holidays, anything planned)
Closures live in `closures.json`, one entry per closure. Normally an editor changes them through the form (next section). To edit by hand, copy an existing entry (dates are YYYY-MM-DD):

    { "start": "2026-12-29", "end": "2026-12-31", "untilFurtherNotice": false, "openUntil": "closed", "message": "Closed for inventory" }

- `end` empty means just the first day. `untilFurtherNotice: true` means there is no end date, and the closure stays until the entry is removed.
- `openUntil` is `"closed"` for a closed day, or a 24-hour time like `"12:30"` for a half day. It can only shorten a day, never extend the normal hours, and in a range it applies to every day.
- A closure shows in the "Upcoming closures" strip from 14 days before it starts (change `closureNoticeDays` in `site-data.js`) until its last day is over, then it disappears by itself. Old entries can stay or be deleted.
- On the closure days, the banner says "Closed" with the reason, and the shop reopens by itself afterward.
- If `closures.json` can't be loaded, or an entry has a bad date, the page shows a notice telling customers to check Google. Commit the change and the site updates in a minute or two.

## Letting an editor update closures (Pages CMS, free)
Pages CMS is a free editor that shows a form instead of the file and commits each save to the repo. These steps follow its documentation; test them on a branch first.
1. Sign in at app.pagescms.org with a GitHub account that has write access to the repo, and add the repo. Pages CMS reads `.pages.yml` from the branch you choose.
2. Open the project, go to Collaborators, and invite the editor by email. They don't need a GitHub account or access to the repo, and they can only change what `.pages.yml` exposes (the closures).
3. Invite a second address of your own first, and make a test edit to check what the editor sees.
4. Saved changes are committed to the branch and the site updates in a minute or two. The commits show Pages CMS as the author unless you set `commit.identity: user` in its settings.

The hour choices in `.pages.yml` run from 8:30 AM to 2:30 PM in 30-minute steps. Edit the list there if the shop's hours change.

## Closing soon banner
In the last 15 minutes before closing, the banner turns orange and says "Closing Soon". It uses the earlier of the normal closing time and any early close. To change the number of minutes, set `closingSoonMinutes` in `site-data.js`. Set it to `0` to turn the orange banner off. If the line is missing, it is 15.

## Publishing on GitHub Pages
1. Create the repo under the client’s account, named `<username>.github.io`.
2. Add these files to the repo root and commit to `main`.
3. In the repo, go to Settings > Pages and choose "Deploy from a branch", branch `main`, folder `/ (root)`.
4. The site appears at `https://<username>.github.io`.

## Preview on your computer
Closures load from `closures.json`, which browsers block when a page is opened by double-clicking. Use VS Code's Live Server, or run `python3 -m http.server` in the project folder and open `http://localhost:8000`. Times use Massachusetts time whatever your computer’s time zone is.