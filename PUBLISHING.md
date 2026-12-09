# Publishing RiskGuard on the Google Workspace Marketplace

This guide takes RiskGuard from this repository to a public listing on the
[Google Workspace Marketplace](https://workspace.google.com/marketplace). Steps 1 to 3 are done once
per Google account; the rest once per add-on. Google's reference:
[Publish an add-on](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview),
[Configure the Marketplace SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk),
[Create a store listing](https://developers.google.com/workspace/marketplace/create-listing).

**OAuth verification needed:** yes, sensitive-scope verification (free; Google asks for a demo video and it typically takes up to about 10 days).
Check the classification Google shows for each scope on the consent screen's Data Access page; it is authoritative.

## 1. Prepare your computer (once)

1. Install [Node.js](https://nodejs.org) 22 or later and [Git](https://git-scm.com).
2. Turn on the Apps Script API for your Google account: <https://script.google.com/home/usersettings>.
3. In this folder: `npm install`, then `npm run deploy -- login` (opens a browser to sign in).

## 2. Website and domain (once for all add-ons)

The listing needs a homepage, privacy policy, terms of service and support URL. They are already
written for RiskGuard and served by GitHub Pages:

| Page | URL |
|---|---|
| Homepage | https://primus-izzy.github.io/RiskGuard/ |
| Privacy policy | https://primus-izzy.github.io/RiskGuard/privacy.html |
| Terms of service | https://primus-izzy.github.io/RiskGuard/terms.html |
| Support | https://github.com/Primus-Izzy/RiskGuard/issues |

They are published from the `Primus-Izzy.github.io` repository (Settings > Pages > Deploy from
branch `main`, folder `/`). For the OAuth consent screen, Google must see that you own the domain:
in [Google Search Console](https://search.google.com/search-console) add the URL-prefix property
`https://primus-izzy.github.io/`, choose *HTML file* verification, and put the downloaded file in `publish/site-extra/` of
the GSheet-Addons repository (the website is rebuilt from that repository each time it is published,
so a file committed straight to `Primus-Izzy.github.io` would be removed). Once the website has been
published again with the file, press Verify. One verification covers all add-ons.

## 3. Create the Apps Script project

```bash
npm run deploy -- setup
npm run deploy -- push
```

`setup` creates a standalone Apps Script project called "RiskGuard" and writes `.clasp.json`
(keep it; it is ignored by git). To try the add-on before publishing: `npm run deploy -- open`, then
in the Apps Script editor **Deploy > Test deployments > Install**, open any spreadsheet and use
**Extensions > RiskGuard**.

## 4. Google Cloud project

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project
   named `riskguard`. Note its **project number** (Dashboard).
   Publishing needs this *standard* project; the default one Apps Script creates cannot be used.
2. In the Apps Script editor: **Project Settings > Google Cloud Platform (GCP) Project > Change
   project**, paste the project number, and confirm.

## 5. OAuth consent screen (Google Auth Platform)

In the Cloud console open **Google Auth Platform** (formerly *OAuth consent screen*):

- **Branding**: App name `RiskGuard` (50 characters max, must not contain "Google"); user support
  email; app logo `docs/assets/logo-120.png`; app homepage, privacy policy and terms links from the
  table above; authorized domain `primus-izzy.github.io`; developer contact email.
- **Audience**: User type **External**, then **Publish app** so the status is *In production* (an app
  left in *Testing* or set to *Internal* is a common rejection reason).
- **Data access**: add exactly these scopes (the same list as `src/appsscript.json`):

| Scope | What users see | Justification to paste |
|---|---|---|
| `https://www.googleapis.com/auth/script.container.ui` | Display and run third-party web content in prompts and sidebars inside Google applications | Shows the RiskGuard menu, the Risk Manager sidebar, the Help dialog and result messages inside Google Sheets. |
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | View and manage the spreadsheet you use the add-on in | Creates and updates the RiskGuard sheets (risk register, mitigation actions, categories, dashboard and report) in the spreadsheet where the add-on is used, and reads them to show risks and actions in the sidebar. It cannot access any other file. |

- **Verification**: submit the app for verification. Record a short screen video (unlisted YouTube
  link) that shows installing RiskGuard, the consent screen with the scopes above, and each feature
  that uses them.
  You can configure the Marketplace listing while verification is pending, but cannot publish until
  it is approved.

## 6. Google Workspace Marketplace SDK

1. **APIs & Services > Library**: enable **Google Workspace Marketplace SDK**.
2. Create a version to publish:
   ```bash
   npm run deploy -- release "RiskGuard 1.1.0"
   ```
   It prints the **Script ID** and **version number**.
3. Marketplace SDK > **App Configuration**:
   - App visibility: **Public**. This choice is permanent.
   - Installation settings: Individual + Admin install.
   - App integration: **Google Workspace add-on > Editor add-on > Sheets add-on**: enter the Script
     ID and the version number.
   - OAuth scopes: the same scopes as in step 5.
   - Developer information: name, website `https://primus-izzy.github.io/RiskGuard/`, email.
4. Marketplace SDK > **Store Listing**:

| Field | Value |
|---|---|
| App name | RiskGuard |
| Short description (200 characters max) | Set up a risk register, score risks by impact and likelihood, track mitigation actions and overdue work, and generate a risk report, all inside your spreadsheet. |
| Detailed description | the `description` text in `marketplace.json` (copy below) |
| Category | Task management |
| Application icon 128x128 | `docs/assets/icon-128.png` |
| Application icon 32x32 | `docs/assets/icon-32.png` |
| Card banner 220x140 | `docs/assets/banner-220x140.png` |
| Screenshots (1280x800) | `docs/assets/screenshot-1.png`; add real screenshots from your own spreadsheets too |
| Terms of service URL | https://primus-izzy.github.io/RiskGuard/terms.html |
| Privacy policy URL | https://primus-izzy.github.io/RiskGuard/privacy.html |
| Support URL | https://github.com/Primus-Izzy/RiskGuard/issues |

Detailed description to paste:

```text
RiskGuard turns a Google Sheets spreadsheet into a project risk register. One click creates a Risk Register, a Mitigation Actions sheet, a Risk Categories sheet and a live Risk Dashboard, with dropdowns, date formats and colour-coded risk levels.

Each risk is scored as Impact (1-5) x Likelihood (1-5). The score sets the level: Critical, High, Medium or Low. Scores are spreadsheet formulas, so they update as soon as you edit a risk in the sheet.

The Risk Manager sidebar shows totals and a heat map of open risks, lists every risk with a status dropdown, and has forms to add risks and mitigation actions. Move a slider to record an action's progress; actions past their due date are highlighted as overdue.

Generate Risk Report writes a report sheet with a summary, risks by category, the heat map, the top 10 open risks and all overdue actions. Update Risk Scores fixes rows you typed straight into the sheet and lists rows with invalid values.

RiskGuard only works with the spreadsheet you open it in. Your data stays in that spreadsheet and is never sent anywhere.

Features:
- One-click setup of a risk register, mitigation actions, categories and a live dashboard sheet
- Risk score = impact x likelihood, with Critical/High/Medium/Low levels that update automatically
- Sidebar dashboard with totals and a 5 x 5 heat map of open risks
- Add risks and change their status from the sidebar
- Mitigation actions linked to risks, with progress, status and overdue highlighting
- Risk report sheet with top risks and overdue actions
- Update Risk Scores for rows typed directly into the sheet
- Custom risk categories from the Risk Categories sheet
- Sequential IDs that are never reused
- Setup and the risk report never overwrite a sheet that already holds your data

How to use:
1. Open a spreadsheet and choose Extensions > RiskGuard > Setup Risk Register.
2. Delete the example rows marked "(Example)" when you add your own risks.
3. Choose Extensions > RiskGuard > Open Risk Manager to open the sidebar.
4. Add risks on the Add Risk tab with an impact and likelihood from 1 to 5.
5. Track status on the Risks tab and create mitigation actions on the Actions tab.
6. Click Generate Risk Report to write the Risk Report sheet.
7. Run Update Risk Scores after typing risks directly into the sheet.

RiskGuard is free and open source: https://github.com/Primus-Izzy/RiskGuard
```

5. Press **Publish**. Google reviews the listing (and the OAuth verification if needed) and emails
   you the result.

## 7. Releasing updates

```bash
npm test && npm run test:ui
npm run deploy -- release "What changed"
```

Then change the version number on the Marketplace SDK **App Configuration** page and save. Do not
create a new *deployment* for updates; editor add-ons are published by version number.
