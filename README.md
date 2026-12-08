# RiskGuard

Keep a project risk register in Google Sheets: score risks by impact and likelihood, track mitigation actions, and generate a risk report.

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy) · **Repository:** https://github.com/Primus-Izzy/RiskGuard · **Website:** https://primus-izzy.github.io/RiskGuard/

## Features

- **Risk register setup**: one click creates four sheets: *Risk Register*, *Mitigation Actions*, *Risk Categories* and *Risk Dashboard*, with headers, dropdowns (impact, likelihood, status), date formats and colour-coded risk levels. A new register starts with three rows marked "(Example)". Running setup again only adds missing sheets and never overwrites your data.
- **Risk scoring**: Risk Score = Impact (1-5) x Likelihood (1-5). The score sets the level: Critical (15-25), High (10-14), Medium (5-9), Low (1-4). Score and level are formulas, so they update when you edit Impact or Likelihood in the sheet.
- **Sidebar (Risk Manager)**:
  - *Dashboard*: total and active risks, open critical and high risks, and a 5 x 5 heat map of open risks by impact and likelihood.
  - *Risks*: every risk with its score, level, owner and mitigation; change the status (Active, Monitored, Closed, Realized) from a dropdown.
  - *Add Risk*: a form for new risks. IDs are sequential (RSK004, RSK005, ...) and never reused.
  - *Actions*: create mitigation actions linked to a risk, update progress with a slider and change the status. Overdue actions (past their due date and not completed) are highlighted.
- **Risk report**: writes a *Risk Report* sheet with a summary, risks by category, the heat map, the top 10 open risks by score and every overdue mitigation action.
- **Update Risk Scores**: re-applies the score and level formulas to every risk (for example rows you typed straight into the sheet) and lists risks whose impact or likelihood is missing or outside 1-5.
- **Live dashboard sheet**: formulas count risks by status and level, actions by status, overdue actions and risks per category.
- **Custom categories**: the sidebar's category list comes from the first column of the *Risk Categories* sheet.
- **Help** dialog with usage instructions.

Dates are shown and compared in the spreadsheet's time zone (File > Settings).

## Install

**Google Workspace Marketplace:** coming soon.

### Try it from source

**(a) Without any tools**

1. Create a new Google Sheets spreadsheet.
2. Open **Extensions > Apps Script**.
3. For each file in [`src/`](src/), create a file with the same name in the Apps Script editor and paste its contents: `Code.gs` (script file), and `sidebar.html`, `help.html` and `styles.html` (HTML files; enter the name without `.html`).
4. Open **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, then replace the contents of `appsscript.json` with [`src/appsscript.json`](src/appsscript.json).
5. Save, then reload the spreadsheet. The RiskGuard menu appears under **Extensions**.

**(b) With clasp**

```bash
npm install
npm run deploy -- login     # sign in to Google once
npm run deploy -- setup     # creates the Apps Script project and .clasp.json
npm run deploy -- push      # uploads src/
```

Then, in the Apps Script editor (`npm run deploy -- open`), choose **Deploy > Test deployments > Install** and open a spreadsheet to try it.

## Usage

1. **Extensions > RiskGuard > Setup Risk Register.** The four sheets are created and the Risk Register opens. Delete the "(Example)" rows when you add your own risks.
2. **Extensions > RiskGuard > Open Risk Manager** opens the sidebar.
3. **Add a risk** on the *Add Risk* tab: description, category, owner, impact, likelihood, mitigation strategy and target date, then **Add Risk**.
4. **Track risks** on the *Risks* tab: change a risk's status from its dropdown. Closed risks stay in the register but are left out of level counts, the heat map and the top risks.
5. **Plan mitigation** on the *Actions* tab: choose a risk, describe the action, assign it and set a due date, then **Create Action**. Move the slider to record progress (100% marks it Completed) or pick a status.
6. **Review** the *Dashboard* tab, or click **Generate Risk Report** (also in the menu) to write the *Risk Report* sheet. The report sheet is rebuilt each time, so do not edit it by hand. RiskGuard marks it with its title in cell A1 and refuses to overwrite an existing sheet with that name that it did not write.
7. If you add or edit risks directly in the sheet, run **Extensions > RiskGuard > Update Risk Scores**.
8. **Extensions > RiskGuard > Help** explains scoring and every command.

## Permissions

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | Create and update the RiskGuard sheets (register, actions, categories, dashboard, report) in the spreadsheet where you use the add-on. It cannot open any other file. |
| `https://www.googleapis.com/auth/script.container.ui` | Show the RiskGuard menu, the sidebar, the Help dialog and confirmation messages inside Google Sheets. |

## Privacy

RiskGuard reads and writes only the spreadsheet you use it in. All risk data stays in that spreadsheet in your Google account. RiskGuard stores two counters (the last risk and action ID numbers) in the spreadsheet's document properties so IDs are never reused. It does not call any external service, and it does not collect, send or share any data.

## Development

```bash
npm install
npm test          # static checks, runtime smoke tests and unit tests (node:test)
npm run test:ui   # renders the sidebar and Help dialog in headless Chromium (needs: npx playwright install chromium)
npm run check     # readable static-check report
```

Layout:

- `src/` - the add-on: `Code.gs` (server), `sidebar.html`, `help.html`, `styles.html` (shared CSS), `appsscript.json`
- `test/` - unit tests (`riskguard.test.mjs`) plus the generic static and smoke tests
- `test-ui/` - browser test for the sidebar and dialog
- `tools/` - static checker, Apps Script mock runtime, UI harness and clasp deploy helper
- `specs/` - original design notes (they describe a much larger product than this add-on implements)

See [TESTING.md](TESTING.md) for the test report and [CHANGELOG.md](CHANGELOG.md) for changes.

## Contributing

Issues and pull requests are welcome on GitHub: https://github.com/Primus-Izzy/RiskGuard. Please run `npm test` and `npm run test:ui` before opening a pull request.

## License

MIT. See [LICENSE](LICENSE).
