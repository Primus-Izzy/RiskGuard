# RiskGuard test report

Version 1.1.0, tested 2026-12-08. Built on the owner's latest version (`/home/user/gsheet/RiskGuard`, remediated August 2026) with our January review merged in.

## How it was tested

| Layer | Command | What it covers | Result |
|---|---|---|---|
| Static checks | `npm run check` (also part of `npm test`) | Syntax, sidebar to server wiring, menu handlers, Apps Script API usage typechecked against `@types/google-apps-script`, manifest scopes, inline handlers, unescaped `innerHTML` | 0 errors, 0 warnings |
| Runtime smoke tests | `npm test` | The add-on loads, `onOpen` builds the menu in `AuthMode.NONE` and `FULL` with `createAddonMenu()`, `onInstall` works, every menu item runs on a sample spreadsheet, alone and one after another | pass |
| Unit tests | `npm test` (`test/riskguard.test.mjs`) | 19 tests, listed below | 19/19 pass |
| Browser test | `npm run test:ui` | Renders the sidebar and the Help dialog in headless Chromium with `google.script.run` wired to the real server code, fills fields and clicks every visible button | pass |

Totals: `npm test` 32 tests, 32 pass, 0 fail; `npm run test:ui` 3 tests, 3 pass, 0 fail.

### Unit tests (`test/riskguard.test.mjs`)

1. `onOpen` builds the add-on menu in `AuthMode.NONE` and every item points at an existing function.
2. Setup creates the four sheets with the right headers, numeric example rows labelled "(Example)", live Risk Score / Risk Level formulas, the default categories, and dashboard formulas with quoted sheet names.
3. Running setup again changes nothing; on a spreadsheet that already has a register, setup keeps it, adds only the missing sheets and adds no example rows.
4. `createRisk` appends the next ID, score/level formulas, user text stored as text (a description starting with `=` does not become a formula), and the due date at midnight in the spreadsheet's time zone (set to Tokyo while the script time zone is New York).
5. Invalid input (blank description or owner, impact 7, non-numeric likelihood, 2025-02-30, no data) returns a friendly error and writes nothing.
6. Before setup, every sidebar call returns "sheet was not found. Run Setup Risk Register first" instead of crashing; categories fall back to the defaults.
7. 60 risks and 60 actions get unique sequential IDs; after deleting the last risk, its ID is not reused.
8. `getRisks` returns data `google.script.run` can deliver (no `Date` objects) with correct scores and levels; a header-only register gives an empty list and an all-zero analysis.
9. `updateRiskStatus` saves the status and Last Updated (ID match is case-insensitive) and rejects unknown IDs and statuses.
10. Mitigation actions must reference an existing risk; an action due yesterday is overdue, due today or tomorrow is not, and a completed action is never overdue (Auckland time zone).
11. `updateActionProgress` saves progress and status; changing only the status (On Hold) keeps the progress; out-of-range progress, unknown status and unknown ID are rejected.
12. `getRiskAnalysis` counts statuses, counts levels for open risks only (a closed critical risk is not counted), fills the heat map and groups blank categories as "Uncategorized".
13. `generateRiskReport` writes the *Risk Report* sheet (all sections, top risks open-only and sorted by score, overdue actions), activates it, returns client-safe data, and rebuilds rather than appends on a second run.
14. `updateRiskScores` adds formulas to rows typed into the sheet, computes their scores, and lists rows whose impact or likelihood is invalid.
15. Menu commands report back: an alert when the register is missing, the setup summary, a toast after the report and an alert with the outcome after updating scores.
16. The sidebar and the Help dialog render (shared styles included) and categories come from the *Risk Categories* sheet, de-duplicated.
17. The report never clears a *Risk Report* sheet that RiskGuard did not write (A1 must hold its title); the user is told why and their data is unchanged, from the sidebar call and the menu command.
18. The report rebuilds its own marked sheet on every run and reuses an empty sheet of that name.
19. Setup never clears or overwrites a sheet that already has content, whatever its title (*Mitigation Actions*, *Risk Categories* and *Risk Dashboard* with a user's data are untouched).

### Additional checks done during the review

- **Scripted browser session** (Playwright, same `google.script.run` bridge as the UI harness): on a fresh spreadsheet the Dashboard and Risks tabs show the "run setup" message; Setup creates the sheets and the dashboard shows 3 risks and a heat map; a risk with the description `<img src=x onerror=...>` and owner `"><b id="inj">bold</b>` is shown as plain text (no element injected, no script run); a mitigation strategy `=HYPERLINK(...)` is stored as text; changing a status, creating an action, moving the progress slider, setting an action On Hold (progress kept at 70%) and generating the report all update the sheet and the sidebar, with no page errors or console errors.
- **Mutation check**: each of the original bugs below that the unit tests target (random IDs, unquoted sheet names, `Date` objects sent to the sidebar, setup clearing sheets, UTC date parsing, status change resetting progress, closed risks counted, formula injection, due-today counted as overdue) was re-introduced in a scratch copy, and each one made at least one unit test fail.

## What the owner's version had already fixed

The owner's August 2026 version (`/home/user/gsheet/RiskGuard/Code.gs`, `sidebar.html`) differs from the January original in these places. Decision for each:

| Owner's change (their file:line) | Matches our bug | Decision |
|---|---|---|
| `await` removed from `generateRiskReport` (`Code.gs:633`) | #1, #2 | Already fixed; kept. |
| Dashboard formulas quote `'Risk Register'` / `'Mitigation Actions'` (`Code.gs:308-352`) | #6 (part) | Already fixed, but the formulas still counted the header row with `COUNTA(...)-1` on whole columns, counted actions without a due date as overdue, and had no category query. Replaced by our bounded, header-aware formulas. |
| `createAddonMenu()` without an argument (`Code.gs:18`) | #16 | Already fixed; kept. |
| `generateRiskReportFromMenu` / `updateRiskScoresFromMenu` wrappers that always tell the user the outcome (`Code.gs:813-872`) | #9, #10 | Their intent is kept. Neither of their wrappers did the work: `updateRiskScores` in their file still only calls `flush()`. Ours (`generateRiskReportMenu`, `updateRiskScoresMenu`) write the report and re-apply the scores, and both report the outcome; **Update Risk Scores** always shows an alert, as theirs does. |
| `nextRecordId_` sequential IDs with a document-property high-water mark (`Code.gs:741-784`) | #7 | Already fixed; our `nextId_` (same idea) is kept because it also runs under the document lock. |
| `sanitizeCellValue_` / `sanitizeRowValues_` on new risk rows (`Code.gs:882-911`, `LIVE_TEST_FINDINGS.md` formula-injection section) | part of #19 | Kept the behaviour (leading apostrophe stores text) as `asText_`, applied to every user-typed field of risks and actions. |
| `confirmDestructiveSetup_` asks YES/NO and then `sheet.clear()` on `Risk Register`, `Mitigation Actions`, `Risk Categories` (`Code.gs:63-68, 700-742`) | #4 (part) | Replaced. On YES it still erases sheets that may not belong to the add-on, and from the sidebar's Setup button it aborts with an error. Setup now never clears anything: it creates missing or empty sheets only and leaves every other sheet unchanged, so no confirmation is needed. |
| `getUiSafe_()` (`Code.gs:695`) | #18 | Not needed: setup shows no dialog from the sidebar. |
| `escapeHtml` and `jsArg` in the sidebar (`sidebar.html:544-548`) | #19 | Ours escapes every inserted value and passes IDs through `data-` attributes, so `jsArg` is not needed. |
| `for` attributes on labels | accessibility | Kept. |
| Manifest: `Africa/Lagos`, scopes `spreadsheets.currentonly` + `script.container.ui` | | Scopes kept; time zone changed to `Etc/UTC` (all dates are formatted in the spreadsheet's time zone). |

Of our 28 bugs, the owner's version had fully fixed 4 (#1, #2, #7, #16), partly fixed 5 (#4, #6, #9, #10, #19) and left 19 untouched.

## Bugs found in the original code

| # | Where (original) | Symptom | Fix |
|---|---|---|---|
| 1 | `src/Code.gs:624` | `await` inside the non-async `generateRiskReport()` is a syntax error, so the whole add-on failed to load: no menu, every sidebar action failed. | Removed `await` (server code is synchronous). |
| 2 | `src/sidebar.html:584-924`, `src/Code.gs` | Because of #1 none of the nine server functions the sidebar calls (`getRiskAnalysis`, `getRisks`, `createRisk`, `updateRiskStatus`, `getMitigationActions`, `createMitigationAction`, `updateActionProgress`, `generateRiskReport`, `setupRiskRegister`) existed at runtime. | All nine load and work; see the fixes below. |
| 3 | `src/Code.gs:405-421, 504-526, 621-626` | `getRisks`, `getMitigationActions` and `generateRiskReport` returned `Date` objects; `google.script.run` then delivers `null`, and the sidebar crashed on `result.success`. The Risks list, Actions list and report could never work. | Return plain objects; dates as `yyyy-MM-dd` and display text in the spreadsheet's time zone. |
| 4 | `src/Code.gs:85, 197, 243, 275` | Setup called `sheet.clear()` on existing sheets: running **Setup Risk Register** a second time erased the user's whole register, actions, categories and dashboard and replaced them with sample rows. (A missing sheet was detected by catching the `TypeError` from `null.clear()`.) | Setup creates only missing or empty sheets and never clears one. |
| 5 | `src/Code.gs:105, 111, 117` | Sample risks used the text "High"/"Medium"/"Low" for Impact and Likelihood, so `=D2*E2` and the level formula showed `#VALUE!` (and the values broke the column's own 1-5 validation). | Numeric 1-5 values. |
| 6 | `src/Code.gs:299-343` | Dashboard formulas referenced `Risk Register!A:A` and `Mitigation Actions!E:E` without quotes; sheet names with spaces must be quoted, so every dashboard cell was a formula error. The overdue `SUMPRODUCT` also counted actions with no due date as overdue. | Quoted references (`'Risk Register'!A2:A`), column letters taken from the actual headers, `COUNTIFS` that ignores blank due dates, and a `QUERY` for risks per category. |
| 7 | `src/Code.gs:685, 689` | IDs were `RSK`/`ACT` plus three random digits: duplicates after a few dozen records (or with the samples), and updates then hit the wrong row. | Sequential IDs from the highest existing number, plus a high-water mark in document properties so deleted IDs are not reused; written under a document lock. |
| 8 | `src/Code.gs:365-375` | Risks added from the sidebar stored static score and level values, so editing Impact or Likelihood in the sheet left them stale. | Every risk row gets the score and level formulas. |
| 9 | `src/Code.gs:23, 662-679` | **Update Risk Scores** only called `SpreadsheetApp.flush()` and showed nothing; it updated no scores. | Re-applies the formulas to every risk row, reports invalid rows, shows a toast or alert. |
| 10 | `src/Code.gs:22, 702-707` | The **Generate Risk Report** menu item ran a function that only returns data, so nothing visible happened; `generateRiskReportMenu()` existed but was not wired and only pointed to the sidebar. | The menu item writes the *Risk Report* sheet, opens it and shows a toast (or an alert explaining what to do). |
| 11 | `src/Code.gs:46-51` | Help text used `'\\n'`, so the alert showed literal `\n` characters. | Replaced with an HTML Help dialog with usage instructions. |
| 12 | `src/Code.gs:379, 476` | Due dates from the date picker were parsed with `new Date('YYYY-MM-DD')` (midnight UTC), so in time zones west of UTC the sheet showed the previous day. | Parsed as midnight in the spreadsheet's time zone (`Utilities.parseDate`), with validation. |
| 13 | `src/Code.gs:107-119, 214-216` | Sample dates were fixed in early 2024 (all overdue) and also parsed as UTC. | Sample dates are relative to today, in the spreadsheet's time zone. |
| 14 | `src/Code.gs:645-648` | An action due today counted as overdue from midnight (compared with the current time). | Compares calendar dates in the spreadsheet's time zone. |
| 15 | `src/Code.gs:355-391, 431-562` | No server-side validation: missing fields, impact outside 1-5 and non-existent risk IDs were accepted; status updates for unknown IDs reported success; a missing sheet produced "TypeError: Cannot read properties of null". | Validation with friendly messages; unknown IDs and missing sheets explain what to do. |
| 16 | `src/Code.gs:18` | `createAddonMenu('RiskGuard')`: the real method takes no arguments. | `createAddonMenu()`. |
| 17 | `src/Code.gs:128, 135` | `requireValueInList([1, 2, 3, 4, 5])` passed numbers where the API takes `String[]`. | `['1', '2', '3', '4', '5']`. |
| 18 | `src/Code.gs:68-70` | Setup showed a blocking alert even when started from the sidebar, which already shows the result. | The alert is shown only for the menu command. |
| 19 | `src/sidebar.html:635-666, 774-813` | Sheet data (descriptions, owners, notes, IDs) was inserted into `innerHTML` unescaped, so text with `<` or `&` broke the layout or injected markup; inline handlers interpolated IDs into JavaScript strings. | `escapeHtml` for every value; IDs passed through `data-` attributes to top-level handlers. |
| 20 | `src/sidebar.html:874` | Changing an action's status to On Hold reset its progress to 0% (In Progress forced 50%). | Only Completed (100%) and Not Started (0%) change progress; other statuses keep it. |
| 21 | `src/sidebar.html:951-957` | Errors were appended under "Loading..." and removed after 5 seconds, leaving "Loading risks..." on screen forever. | Errors replace the loading text and stay visible. |
| 22 | `src/sidebar.html:594` | The dashboard's failure handler was `console.error`, and a missing register silently showed zeros. | Visible error message with the next step. |
| 23 | `src/sidebar.html:572` | `showTab` used the implicit global `event`, which does not exist in Firefox. | The button is passed explicitly. |
| 24 | `src/sidebar.html:786` | Due dates were formatted in the browser's time zone (off by one day against the sheet) and showed "Invalid Date" when empty. | The server formats dates in the spreadsheet's time zone; empty dates show "Not set". |
| 25 | `src/sidebar.html:553, 558` | Default dates came from `toISOString()` (UTC), so the default could be a day off. | Local date. |
| 26 | `src/sidebar.html:632-633, 674` | `toLowerCase()`/`substring()` on cell values crashed for numbers or blanks; "..." was appended even to short descriptions. | Values are always text; ellipsis only when truncated. |
| 27 | `src/sidebar.html:891-919` | The report was shown with `alert()` (and received `null`, see #3). | Report summary rendered in the sidebar; full report in the *Risk Report* sheet. |
| 28 | `src/appsscript.json` | The original import had no manifest; the generated one had an empty scope list because the code could not be parsed. | `script.container.ui` and `spreadsheets.currentonly`. |

## New bugs found while merging

| # | Where | Symptom | Fix |
|---|---|---|---|
| 29 | `Code.gs` `writeReportSheet_` (our former `src/Code.gs:814`) | The report called `sheet.clear()` on any sheet called *Risk Report*, including a user's own sheet. | The sheet is cleared only if it is empty or A1 holds `RiskGuard Risk Report`; otherwise a friendly error leaves it unchanged (unit tests 17-19). |
| 30 | `sidebar.html:382, 549` | Class names from a lookup table inserted without `escapeHtml` (owner's `xss.js`; not exploitable because the table is constant). | Wrapped in `escapeHtml`. |
| 31 | `Code.gs` `updateRiskScoresMenu` | Showed only a toast when nothing was invalid, which the owner's `silent.js` check (and users who miss toasts) counts as no feedback. | Always an alert with the result, like the owner's wrapper. |

## The owner's checkers

Run on the final `src/` (`tools/` copied to the scratch folder, project placed under `layout/RiskGuard`):

| Checker | Result |
|---|---|
| wiring, callgraph, apisig, honesty, scopes, addon, tz, stub, dead, silent, injection (8 payloads stored as text), formula, smoke, ux, xss | clean |
| run | reports `Utilities.parseDate is not a function`: a gap in their mock (`gasmock.js`); the real `Utilities.parseDate(date, timeZone, format)` exists and our mock covers it. |
| crud | `createRisk` and `createMitigationAction` rejected the guessed input (owner and risk are required): validation working; covered by unit tests 4, 5 and 10. |
| idtest | skipped: `nextId_` needs arguments the harness cannot supply; unit test 7 proves IDs are unique, also after deletions. |
| finance, logic, locale, undo, blast, preview | not applicable. |

## Known limitations

- Risk Score and Risk Level are spreadsheet formulas. The mock runtime used by the unit tests does not evaluate formulas, so the tests check the formula text and the scores the server computes from Impact x Likelihood (the same rule the sidebar uses). Check the formula results once in real Google Sheets (manual checklist below).
- Dropdowns, date validation and formats are applied to the rows that exist when setup runs (rows 2-1000 of a new sheet). Rows added beyond that work, but have no dropdowns.
- The *Risk Dashboard* formulas use the column positions found at setup. Google Sheets adjusts them when you insert or move columns; if you rebuild the register differently, delete the dashboard sheet and run setup again.
- The *Risk Report* sheet is rebuilt on every report; anything typed into it is lost.
- RiskGuard covers a single spreadsheet. The specs in `specs/` describe a much larger product (predictive analytics, notifications, integrations) that is not implemented.

## Manual checklist (real Google Sheets)

1. Install the test deployment, open a new spreadsheet: **Extensions > RiskGuard** shows Open Risk Manager, Setup Risk Register, Generate Risk Report, Update Risk Scores, Help.
2. **Setup Risk Register**: four sheets appear; the example rows show scores 12, 8, 12 and levels High, Medium, High with colours; the *Risk Dashboard* shows numbers (no `#ERROR!`) and a category table.
3. Change an example's Impact to 5 in the sheet: its score and level update immediately.
4. Open the sidebar: the Dashboard shows the counts and heat map; add a risk with impact 5 and likelihood 4: it gets the next ID, score 20, Critical, and the target date in the sheet matches the date picked.
5. Change a status on the Risks tab, create an action on the Actions tab, move its slider to 100% (status becomes Completed), set another to On Hold (progress unchanged).
6. **Generate Risk Report** from the sidebar and from the menu: the *Risk Report* sheet opens with all sections; a toast appears for the menu command; **Update Risk Scores** always shows an alert with the result.
7. Type a new row (ID, description, impact, likelihood) directly into the register and run **Update Risk Scores**: the row gets a score; a row with impact 9 is listed as invalid.
8. Run **Setup Risk Register** again: the message says it is already set up and no data changed.
9. **Help** opens the dialog; **Close** closes it.
10. (LIVE_TEST_FINDINGS, formula injection) Add a risk whose description is `=HYPERLINK("https://example.com","x")` and an owner `+1+1`: both cells show the typed text and no formula.
11. Create your own sheet called *Risk Report* with some data and run **Generate Risk Report**: you get a message and the sheet is untouched.
12. Change the spreadsheet's time zone (File > Settings) and add a risk with a target date: the sheet shows the date you picked.
