# Changelog

## 1.1.0 - 2026-12-08

### Fixed

- The add-on did not load at all: `await` inside a non-async function was a syntax error, so there was no menu and every sidebar action failed.
- The Risks list, the Actions list and the risk report never reached the sidebar because the server returned `Date` objects (which `google.script.run` turns into `null`); data is now sent as plain text and numbers.
- **Setup Risk Register** no longer erases existing sheets: it creates only missing sheets and leaves your data untouched.
- Example risks used text ("High", "Medium") for impact and likelihood, so their scores showed `#VALUE!`; they now use 1-5.
- Every formula on the *Risk Dashboard* was broken because sheet names with spaces were not quoted; the overdue count also included actions with no due date.
- Risk and action IDs were random three-digit numbers that collided after a few dozen records; they are now sequential and never reused.
- Scores of risks added from the sidebar did not update when Impact or Likelihood was edited in the sheet; every risk now has score and level formulas.
- **Update Risk Scores** did nothing; it now re-applies the formulas to every risk and lists invalid rows.
- **Generate Risk Report** in the menu did nothing visible; it now writes the *Risk Report* sheet.
- Due dates were saved one day early in time zones west of UTC; dates now use the spreadsheet's time zone everywhere, and an action due today is no longer shown as overdue.
- Changing an action's status to On Hold reset its progress to 0%.
- Sheet data shown in the sidebar is now HTML-escaped, and text that starts with `=` is saved as text instead of becoming a formula.
- Errors no longer disappear after a few seconds leaving "Loading..." on screen; every server call shows its error in the sidebar.
- The Help text showed literal `\n` characters.
- Server-side validation with clear messages for missing fields, out-of-range values, unknown risk or action IDs and missing sheets.
- `createAddonMenu()` and `requireValueInList()` are now called with the arguments the Apps Script API expects; tab switching no longer relies on the non-standard global `event`.

### Added

- The risk report (*Risk Report*) is only rebuilt when cell A1 holds RiskGuard's title (or the sheet is empty); a sheet of that name that RiskGuard did not write is left unchanged and the user is told why.
- Help dialog with usage instructions (Extensions > RiskGuard > Help).
- Heat map of open risks (impact x likelihood) on the sidebar Dashboard and in the report.
- *Risk Report* sheet: summary, risks by category, heat map, top 10 open risks and overdue actions; a summary is also shown in the sidebar.
- The sidebar's category list is read from the *Risk Categories* sheet.
- Dashboard sheet counts for Monitored and Realized risks and a risks-per-category table; Mitigation Actions sheet highlights overdue rows and offers the register's Risk IDs as a dropdown.
- Document lock around every change so simultaneous users cannot create duplicate IDs or overwrite each other.
- Unit tests (`test/riskguard.test.mjs`), README, TESTING.md and marketplace listing data.

### Changed

- Critical/High/Medium/Low counts, the heat map and the report's top risks now include only open (not closed) risks.
- Example rows are labelled "(Example)" and are added only when setup creates a new register.
- Dates in RiskGuard sheets use the `yyyy-mm-dd` format.
- OAuth scopes are limited to the current spreadsheet and the add-on UI.

### Removed

- Nothing.

## 1.0.0

- Original release.
