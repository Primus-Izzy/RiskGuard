/**
 * RiskGuard - Project risk identification and management
 * Author: Isreal Oyarinde
 */

const RISK_SHEET = 'Risk Register';
const ACTION_SHEET = 'Mitigation Actions';
const CATEGORY_SHEET = 'Risk Categories';
const DASHBOARD_SHEET = 'Risk Dashboard';
const REPORT_SHEET = 'Risk Report';
const REPORT_TITLE = 'RiskGuard Risk Report'; // marker in A1: only a sheet that starts with it is ours to rebuild

const RISK_HEADERS = [
  'Risk ID', 'Risk Description', 'Category', 'Impact Level', 'Likelihood',
  'Risk Score', 'Risk Level', 'Owner', 'Status', 'Mitigation Strategy',
  'Due Date', 'Last Updated', 'Created Date'
];
const REQUIRED_RISK_COLUMNS = ['Risk ID', 'Risk Description', 'Impact Level', 'Likelihood', 'Risk Score', 'Risk Level', 'Status'];

const ACTION_HEADERS = [
  'Action ID', 'Risk ID', 'Action Description', 'Assigned To', 'Due Date',
  'Status', 'Progress %', 'Notes', 'Created Date'
];
const REQUIRED_ACTION_COLUMNS = ['Action ID', 'Risk ID', 'Action Description', 'Due Date', 'Status', 'Progress %'];

const RISK_STATUSES = ['Active', 'Monitored', 'Closed', 'Realized'];
const ACTION_STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'];
const LEVEL_COLORS = { Critical: '#ffcdd2', High: '#ffe0b2', Medium: '#fff9c4', Low: '#dcedc8' };

const DEFAULT_CATEGORIES = [
  ['Technical', 'Technology and system-related risks', '#2196f3', 'API failures, system crashes, data corruption'],
  ['Resource', 'Human resource and skill-related risks', '#ff9800', 'Key person leaving, skills shortage, unavailability'],
  ['Financial', 'Budget and cost-related risks', '#f44336', 'Budget overrun, funding cuts, currency fluctuation'],
  ['Schedule', 'Timeline and delivery-related risks', '#9c27b0', 'Delays, missed deadlines, dependency issues'],
  ['Quality', 'Product quality and compliance risks', '#795548', 'Defects, non-compliance, testing failures'],
  ['External', 'External factors and dependencies', '#607d8b', 'Vendor issues, regulatory changes, market conditions']
];

const SHEET_DATE_FORMAT = 'yyyy-mm-dd';
const USER_ERROR = 'RiskGuardError';

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates the add-on menu. Only builds the menu, so it is safe in AuthMode.NONE.
 */
function onOpen(e) {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open Risk Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Risk Register', 'setupRiskRegisterMenu')
    .addItem('Generate Risk Report', 'generateRiskReportMenu')
    .addItem('Update Risk Scores', 'updateRiskScoresMenu')
    .addSeparator()
    .addItem('Help', 'showHelp')
    .addToUi();
}

/**
 * Opens the RiskGuard sidebar
 */
function openSidebar() {
  const html = HtmlService.createTemplateFromFile('sidebar')
    .evaluate()
    .setTitle('RiskGuard');

  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Shows the help dialog
 */
function showHelp() {
  const html = HtmlService.createTemplateFromFile('help')
    .evaluate()
    .setWidth(560)
    .setHeight(620);

  SpreadsheetApp.getUi().showModalDialog(html, 'RiskGuard Help');
}

/**
 * Menu action handlers
 */
function setupRiskRegisterMenu() {
  const result = setupRiskRegister();
  const ui = SpreadsheetApp.getUi();
  ui.alert('RiskGuard', result.success ? result.message : result.error, ui.ButtonSet.OK);
}

function generateRiskReportMenu() {
  const result = generateRiskReport();
  if (result.success) {
    SpreadsheetApp.getActiveSpreadsheet().toast(result.message, 'RiskGuard', 6);
  } else {
    const ui = SpreadsheetApp.getUi();
    ui.alert('RiskGuard', result.error, ui.ButtonSet.OK);
  }
}

function updateRiskScoresMenu() {
  const result = updateRiskScores();
  const ui = SpreadsheetApp.getUi();
  // Always an alert (as in the owner's menu wrapper): the user clicked a command that may change nothing visible.
  ui.alert('RiskGuard', result.success ? result.message : result.error, ui.ButtonSet.OK);
}

/**
 * Sets up the risk management system. Creates only the sheets that are missing (or empty) and
 * never overwrites a sheet that already holds data, so it is safe to run again.
 */
function setupRiskRegister() {
  return runRiskAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const isNew = name => !spreadsheet.getSheetByName(name);
    const addExampleRisks = isNew(RISK_SHEET);
    const addExampleActions = addExampleRisks && isNew(ACTION_SHEET);
    const steps = [
      { name: RISK_SHEET, setup: sheet => setupRisksSheet_(sheet, addExampleRisks) },
      { name: ACTION_SHEET, setup: sheet => setupMitigationActionsSheet_(spreadsheet, sheet, addExampleActions) },
      { name: CATEGORY_SHEET, setup: sheet => setupRiskCategoriesSheet_(sheet) },
      { name: DASHBOARD_SHEET, setup: sheet => setupRiskDashboardSheet_(sheet) }
    ];

    const created = [];
    steps.forEach(step => {
      const existing = spreadsheet.getSheetByName(step.name);
      if (existing && existing.getLastRow() > 0) return;
      step.setup(existing || spreadsheet.insertSheet(step.name));
      created.push(step.name);
    });
    spreadsheet.setActiveSheet(spreadsheet.getSheetByName(RISK_SHEET));

    let message = created.length
      ? `Created: ${created.join(', ')}. Existing sheets were left unchanged.`
      : 'RiskGuard is already set up. Your existing sheets and data were left unchanged.';
    if (addExampleRisks) {
      message += ' Example rows (marked "(Example)") were added to show how the register works; delete them when you add your own risks.';
    }
    return { success: true, created: created, message: message };
  }, { lock: true });
}

/**
 * Sets up the main risks sheet
 */
function setupRisksSheet_(sheet, addExamples) {
  writeHeaderRow_(sheet, RISK_HEADERS, '#d32f2f');
  const col = indexHeaders_(RISK_HEADERS);

  if (addExamples) {
    const now = new Date();
    const examples = [
      ['(Example) Key team member might leave during a critical phase', 'Resource', 4, 3, 'Project Manager', 'Active',
        'Cross-train team members and document critical knowledge', 30],
      ['(Example) Third-party API integration might fail', 'Technical', 4, 2, 'Tech Lead', 'Active',
        'Build a fallback solution and test the integration early', 14],
      ['(Example) Budget overrun due to scope creep', 'Financial', 3, 4, 'Project Manager', 'Monitored',
        'Apply a strict change control process', 45]
    ];
    const rows = examples.map((example, index) => {
      const rowNumber = index + 2;
      return [
        formatId_('RSK', index + 1), example[0], example[1], example[2], example[3],
        scoreFormula_(rowNumber, col), levelFormula_(rowNumber, col),
        example[4], example[5], example[6], dateInDays_(example[7]), now, now
      ];
    });
    sheet.getRange(2, 1, rows.length, RISK_HEADERS.length).setValues(rows);
  }

  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  const scaleRule = helpText => SpreadsheetApp.newDataValidation()
    .requireValueInList(['1', '2', '3', '4', '5'], true)
    .setHelpText(helpText)
    .build();
  sheet.getRange(2, col['Impact Level'] + 1, dataRows, 1)
    .setDataValidation(scaleRule('Impact: 1 = Minimal, 2 = Minor, 3 = Moderate, 4 = Major, 5 = Severe'));
  sheet.getRange(2, col.Likelihood + 1, dataRows, 1)
    .setDataValidation(scaleRule('Likelihood: 1 = Rare, 2 = Unlikely, 3 = Possible, 4 = Likely, 5 = Almost certain'));
  sheet.getRange(2, col.Status + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(RISK_STATUSES, true)
    .build());
  sheet.getRange(2, col['Due Date'] + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireDate()
    .setHelpText('Enter a date, for example 2025-06-30.')
    .build());

  // Due Date, Last Updated and Created Date are adjacent columns
  sheet.getRange(2, col['Due Date'] + 1, dataRows, 3).setNumberFormat(SHEET_DATE_FORMAT);

  // Conditional formatting for Risk Level
  const riskLevelRange = sheet.getRange(2, col['Risk Level'] + 1, dataRows, 1);
  const levelFonts = { Critical: '#d32f2f', High: '#f57c00', Medium: '#f9a825', Low: '#689f38' };
  const rules = Object.keys(levelFonts).map(level => SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(level)
    .setBackground(LEVEL_COLORS[level])
    .setFontColor(levelFonts[level])
    .setRanges([riskLevelRange])
    .build());
  sheet.setConditionalFormatRules(rules);

  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, RISK_HEADERS.length);
}

/**
 * Sets up mitigation actions sheet
 */
function setupMitigationActionsSheet_(spreadsheet, sheet, addExamples) {
  writeHeaderRow_(sheet, ACTION_HEADERS, '#ff9800');
  const col = indexHeaders_(ACTION_HEADERS);

  if (addExamples) {
    const now = new Date();
    const examples = [
      ['ACT001', 'RSK001', '(Example) Document all critical processes', 'Team Lead', dateInDays_(7), 'In Progress', 0.7, 'Documentation 70% complete', now],
      ['ACT002', 'RSK001', '(Example) Cross-train a backup team member', 'Project Manager', dateInDays_(-5), 'Completed', 1, 'Training completed', now],
      ['ACT003', 'RSK002', '(Example) Develop an API fallback solution', 'Developer', dateInDays_(-2), 'In Progress', 0.4, 'Basic framework implemented', now]
    ];
    sheet.getRange(2, 1, examples.length, ACTION_HEADERS.length).setValues(examples);
  }

  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  sheet.getRange(2, col.Status + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(ACTION_STATUSES, true)
    .build());
  sheet.getRange(2, col['Progress %'] + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberBetween(0, 1)
    .setHelpText('Enter a percentage between 0% and 100%.')
    .build());
  sheet.getRange(2, col['Due Date'] + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireDate()
    .setHelpText('Enter a date, for example 2025-06-30.')
    .build());

  // Offer the register's Risk IDs as a dropdown when typing actions directly into the sheet
  const register = spreadsheet.getSheetByName(RISK_SHEET);
  if (register) {
    const registerHeaders = register.getRange(1, 1, 1, Math.max(register.getLastColumn(), 1)).getValues()[0]
      .map(header => String(header).trim());
    const riskIdColumn = registerHeaders.indexOf('Risk ID') + 1;
    if (riskIdColumn > 0) {
      const idRange = register.getRange(2, riskIdColumn, Math.max(register.getMaxRows() - 1, 1), 1);
      sheet.getRange(2, col['Risk ID'] + 1, dataRows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInRange(idRange, true)
        .setHelpText('Choose a Risk ID from the Risk Register.')
        .build());
    }
  }

  sheet.getRange(2, col['Due Date'] + 1, dataRows, 1).setNumberFormat(SHEET_DATE_FORMAT);
  sheet.getRange(2, col['Progress %'] + 1, dataRows, 1).setNumberFormat('0%');
  sheet.getRange(2, col['Created Date'] + 1, dataRows, 1).setNumberFormat(SHEET_DATE_FORMAT);

  // Highlight overdue actions (due before today and not completed)
  const due = columnLetter_(col['Due Date'] + 1);
  const status = columnLetter_(col.Status + 1);
  sheet.setConditionalFormatRules([SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=AND($${due}2<>"",$${due}2<TODAY(),$${status}2<>"Completed")`)
    .setBackground('#ffebee')
    .setRanges([sheet.getRange(2, 1, dataRows, ACTION_HEADERS.length)])
    .build()]);

  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, ACTION_HEADERS.length);
}

/**
 * Sets up risk categories sheet. The first column feeds the sidebar's category list.
 */
function setupRiskCategoriesSheet_(sheet) {
  const headers = ['Category', 'Description', 'Color Code', 'Example Risks'];
  writeHeaderRow_(sheet, headers, '#4caf50');

  sheet.getRange(2, 1, DEFAULT_CATEGORIES.length, headers.length).setValues(DEFAULT_CATEGORIES);
  sheet.getRange(2, 3, DEFAULT_CATEGORIES.length, 1).setBackgrounds(DEFAULT_CATEGORIES.map(category => [category[2]]));
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up risk dashboard sheet (live formulas over the register and the actions sheet)
 */
function setupRiskDashboardSheet_(sheet) {
  const spreadsheet = sheet.getParent();
  // Column letters come from the actual header rows, so a customised register still works.
  const letter = (sheetName, defaultHeaders, header) => {
    const source = spreadsheet.getSheetByName(sheetName);
    const headers = source && source.getLastColumn() > 0
      ? source.getRange(1, 1, 1, source.getLastColumn()).getValues()[0].map(value => String(value).trim())
      : defaultHeaders;
    const index = headers.indexOf(header);
    return columnLetter_((index >= 0 ? index : defaultHeaders.indexOf(header)) + 1);
  };
  const riskColumn = header => {
    const column = letter(RISK_SHEET, RISK_HEADERS, header);
    return sheetRef_(RISK_SHEET, `${column}2:${column}`);
  };
  const actionColumn = header => {
    const column = letter(ACTION_SHEET, ACTION_HEADERS, header);
    return sheetRef_(ACTION_SHEET, `${column}2:${column}`);
  };
  const ids = riskColumn('Risk ID');
  const statuses = riskColumn('Status');
  const levels = riskColumn('Risk Level');
  const categoryLetter = letter(RISK_SHEET, RISK_HEADERS, 'Category');

  sheet.getRange(1, 1).setValue('Risk Management Dashboard').setFontWeight('bold').setFontSize(16);

  sheet.getRange(3, 1).setValue('Risk Summary').setFontWeight('bold').setFontSize(14);
  const summary = [
    ['Total Risks:', `=COUNTA(${ids})`],
    ['Active Risks:', `=COUNTIF(${statuses},"Active")`],
    ['Monitored Risks:', `=COUNTIF(${statuses},"Monitored")`],
    ['Realized Risks:', `=COUNTIF(${statuses},"Realized")`],
    ['Closed Risks:', `=COUNTIF(${statuses},"Closed")`],
    ['Critical Risks (open):', `=COUNTIFS(${levels},"Critical",${statuses},"<>Closed")`],
    ['High Risks (open):', `=COUNTIFS(${levels},"High",${statuses},"<>Closed")`],
    ['Medium Risks (open):', `=COUNTIFS(${levels},"Medium",${statuses},"<>Closed")`],
    ['Low Risks (open):', `=COUNTIFS(${levels},"Low",${statuses},"<>Closed")`]
  ];
  sheet.getRange(4, 1, summary.length, 1).setValues(summary.map(row => [row[0]]));
  sheet.getRange(4, 2, summary.length, 1).setFormulas(summary.map(row => [row[1]]));

  const actionIds = actionColumn('Action ID');
  const actionStatuses = actionColumn('Status');
  const actionDueDates = actionColumn('Due Date');
  sheet.getRange(14, 1).setValue('Mitigation Progress').setFontWeight('bold').setFontSize(14);
  const progress = [
    ['Total Actions:', `=COUNTA(${actionIds})`],
    ['Completed Actions:', `=COUNTIF(${actionStatuses},"Completed")`],
    ['In Progress Actions:', `=COUNTIF(${actionStatuses},"In Progress")`],
    ['Overdue Actions:', `=COUNTIFS(${actionDueDates},"<"&TODAY(),${actionStatuses},"<>Completed")`]
  ];
  sheet.getRange(15, 1, progress.length, 1).setValues(progress.map(row => [row[0]]));
  sheet.getRange(15, 2, progress.length, 1).setFormulas(progress.map(row => [row[1]]));

  // Category counts grow with whatever categories are used in the register
  sheet.getRange(3, 4).setValue('Risks by Category').setFontWeight('bold').setFontSize(14);
  sheet.getRange(4, 4).setFormula(
    `=IFERROR(QUERY(${riskColumn('Category')},"select ${categoryLetter}, count(${categoryLetter}) ` +
    `where ${categoryLetter} <> '' group by ${categoryLetter} order by count(${categoryLetter}) desc ` +
    `label count(${categoryLetter}) ''",0),"No risks yet")`
  );

  sheet.getRange(20, 1).setValue('These counts update automatically. Level counts exclude closed risks.').setFontColor('#666666');
  sheet.autoResizeColumns(1, 5);
}

/**
 * Creates a new risk
 */
function createRisk(riskData) {
  return runRiskAction_(() => {
    const input = riskData || {};
    const description = requireText_(input.description, 'Risk description');
    const owner = requireText_(input.owner, 'Risk owner');
    const impact = requireScale_(input.impact, 'Impact level');
    const likelihood = requireScale_(input.likelihood, 'Likelihood');
    const dueDate = parseDateInput_(input.dueDate, 'Target date');

    const sheet = requireSheet_(RISK_SHEET);
    const table = readTable_(sheet, REQUIRED_RISK_COLUMNS);
    const riskId = nextId_('RSK', table.rows.map(row => row[table.col['Risk ID']]));
    const rowNumber = sheet.getLastRow() + 1;
    const now = new Date();

    sheet.appendRow(rowFromObject_(table.headers, {
      'Risk ID': riskId,
      'Risk Description': asText_(description),
      'Category': asText_(input.category),
      'Impact Level': impact,
      'Likelihood': likelihood,
      'Risk Score': scoreFormula_(rowNumber, table.col),
      'Risk Level': levelFormula_(rowNumber, table.col),
      'Owner': asText_(owner),
      'Status': 'Active',
      'Mitigation Strategy': asText_(input.mitigationStrategy),
      'Due Date': dueDate,
      'Last Updated': now,
      'Created Date': now
    }));

    const score = impact * likelihood;
    const level = calculateRiskLevel_(score);
    return {
      success: true,
      riskId: riskId,
      score: score,
      level: level,
      message: `Risk ${riskId} added (score ${score}, ${level}).`
    };
  }, { lock: true });
}

/**
 * Gets all risks as plain objects the sidebar can receive (dates as text)
 */
function getRisks() {
  return runRiskAction_(() => ({ success: true, risks: loadRisks_() }));
}

/**
 * Updates risk status
 */
function updateRiskStatus(riskId, status) {
  return runRiskAction_(() => {
    const id = requireText_(riskId, 'Risk ID');
    if (RISK_STATUSES.indexOf(status) < 0) {
      throw userError_(`Status must be one of: ${RISK_STATUSES.join(', ')}.`);
    }
    const sheet = requireSheet_(RISK_SHEET);
    const table = readTable_(sheet, ['Risk ID', 'Status']);
    const index = findRowIndex_(table, 'Risk ID', id);
    if (index < 0) {
      throw userError_(`Risk ${id} was not found in the ${RISK_SHEET} sheet. It may have been deleted; refresh the list.`);
    }

    const rowNumber = index + 2;
    sheet.getRange(rowNumber, table.col.Status + 1).setValue(status);
    if (table.col['Last Updated'] !== undefined) {
      sheet.getRange(rowNumber, table.col['Last Updated'] + 1).setValue(new Date());
    }
    return { success: true, riskId: id, status: status, message: `Risk ${id} is now ${status}.` };
  }, { lock: true });
}

/**
 * Creates a mitigation action
 */
function createMitigationAction(actionData) {
  return runRiskAction_(() => {
    const input = actionData || {};
    const riskId = requireText_(input.riskId, 'Risk');
    const description = requireText_(input.description, 'Action description');
    const assignedTo = requireText_(input.assignedTo, 'Assigned to');
    const dueDate = parseDateInput_(requireText_(input.dueDate, 'Due date'), 'Due date');

    const riskTable = readTable_(requireSheet_(RISK_SHEET), ['Risk ID']);
    const riskIndex = findRowIndex_(riskTable, 'Risk ID', riskId);
    if (riskIndex < 0) {
      throw userError_(`Risk ${riskId} was not found in the ${RISK_SHEET} sheet. Choose an existing risk.`);
    }

    const sheet = requireSheet_(ACTION_SHEET);
    const table = readTable_(sheet, REQUIRED_ACTION_COLUMNS);
    const actionId = nextId_('ACT', table.rows.map(row => row[table.col['Action ID']]));

    sheet.appendRow(rowFromObject_(table.headers, {
      'Action ID': actionId,
      'Risk ID': cellText_(riskTable.rows[riskIndex][riskTable.col['Risk ID']]),
      'Action Description': asText_(description),
      'Assigned To': asText_(assignedTo),
      'Due Date': dueDate,
      'Status': 'Not Started',
      'Progress %': 0,
      'Notes': asText_(input.notes),
      'Created Date': new Date()
    }));

    return { success: true, actionId: actionId, message: `Mitigation action ${actionId} created for ${riskId}.` };
  }, { lock: true });
}

/**
 * Gets mitigation actions (all, or only those for one risk) as plain objects
 */
function getMitigationActions(riskId) {
  return runRiskAction_(() => {
    let actions = loadActions_(true);
    if (riskId) {
      const wanted = String(riskId).trim().toUpperCase();
      actions = actions.filter(action => action.riskId.toUpperCase() === wanted);
    }
    return { success: true, actions: actions };
  });
}

/**
 * Updates mitigation action progress (0-100) and/or status. Pass null as progress to keep it.
 */
function updateActionProgress(actionId, progress, status) {
  return runRiskAction_(() => {
    const id = requireText_(actionId, 'Action ID');
    const hasProgress = progress !== null && progress !== undefined && progress !== '';
    const percent = hasProgress ? Number(progress) : null;
    if (hasProgress && !(percent >= 0 && percent <= 100)) {
      throw userError_('Progress must be a number from 0 to 100.');
    }
    if (status && ACTION_STATUSES.indexOf(status) < 0) {
      throw userError_(`Status must be one of: ${ACTION_STATUSES.join(', ')}.`);
    }
    if (!hasProgress && !status) {
      throw userError_('Nothing to update: choose a progress value or a status.');
    }

    const sheet = requireSheet_(ACTION_SHEET);
    const table = readTable_(sheet, ['Action ID', 'Status', 'Progress %']);
    const index = findRowIndex_(table, 'Action ID', id);
    if (index < 0) {
      throw userError_(`Action ${id} was not found in the ${ACTION_SHEET} sheet. It may have been deleted; refresh the list.`);
    }

    const rowNumber = index + 2;
    if (hasProgress) {
      sheet.getRange(rowNumber, table.col['Progress %'] + 1).setValue(Math.round(percent) / 100);
    }
    if (status) {
      sheet.getRange(rowNumber, table.col.Status + 1).setValue(status);
    }
    return { success: true, actionId: id, message: `Action ${id} updated.` };
  }, { lock: true });
}

/**
 * Gets risk analysis summary
 */
function getRiskAnalysis() {
  return runRiskAction_(() => ({ success: true, analysis: buildAnalysis_(loadRisks_(), loadActions_(false)) }));
}

/**
 * Generates a risk report, writes it to the "Risk Report" sheet and returns a summary
 */
function generateRiskReport() {
  return runRiskAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const risks = loadRisks_();
    const actions = loadActions_(false);
    const summary = buildAnalysis_(risks, actions);

    // Top 10 open risks by risk score (descending)
    const topRisks = risks
      .filter(risk => risk.status !== 'Closed' && risk.score !== null)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, 10);
    const overdueActions = getOverdueMitigations_(actions);
    const generatedAt = Utilities.formatDate(new Date(), spreadsheetTimeZone_(), 'yyyy-MM-dd HH:mm');

    const report = {
      summary: summary,
      topRisks: topRisks,
      overdueActions: overdueActions,
      generatedAt: generatedAt
    };
    const sheet = writeReportSheet_(spreadsheet, report);
    spreadsheet.setActiveSheet(sheet);

    report.success = true;
    report.sheetName = REPORT_SHEET;
    report.message = `Risk report written to the "${REPORT_SHEET}" sheet: ${summary.openRisks} open risk(s), ` +
      `${summary.criticalRisks} critical, ${overdueActions.length} overdue action(s).`;
    return report;
  }, { lock: true });
}

/**
 * Gets overdue mitigation actions (due before today in the spreadsheet's time zone, not completed)
 */
function getOverdueMitigations_(actions) {
  return actions.filter(action => action.isOverdue);
}

/**
 * Re-applies the Risk Score and Risk Level formulas (Impact x Likelihood) to every risk row,
 * e.g. rows typed directly into the sheet, and reports rows whose scale values are invalid.
 */
function updateRiskScores() {
  return runRiskAction_(() => {
    const sheet = requireSheet_(RISK_SHEET);
    const table = readTable_(sheet, REQUIRED_RISK_COLUMNS);
    const col = table.col;
    if (!table.rows.length) {
      return { success: true, updated: 0, invalidIds: [], message: 'There are no risks to update yet.' };
    }

    const scoreRange = sheet.getRange(2, col['Risk Score'] + 1, table.rows.length, 1);
    const levelRange = sheet.getRange(2, col['Risk Level'] + 1, table.rows.length, 1);
    const keepExisting = range => {
      const formulas = range.getFormulas();
      return range.getValues().map((row, i) => [formulas[i][0] || row[0]]);
    };
    const scores = keepExisting(scoreRange);
    const levels = keepExisting(levelRange);
    const invalidIds = [];
    let updated = 0;

    table.rows.forEach((row, i) => {
      const id = cellText_(row[col['Risk ID']]);
      if (!id) return;
      scores[i] = [scoreFormula_(i + 2, col)];
      levels[i] = [levelFormula_(i + 2, col)];
      updated++;
      if (scaleValue_(row[col['Impact Level']]) === null || scaleValue_(row[col.Likelihood]) === null) {
        invalidIds.push(id);
      }
    });
    scoreRange.setValues(scores);
    levelRange.setValues(levels);
    SpreadsheetApp.flush();

    let message = `Risk scores updated for ${updated} risk(s).`;
    if (invalidIds.length) {
      const shown = invalidIds.slice(0, 10).join(', ') + (invalidIds.length > 10 ? ', ...' : '');
      message += ` ${invalidIds.length} risk(s) have no score because Impact Level or Likelihood is not a number from 1 to 5: ${shown}.`;
    }
    return { success: true, updated: updated, invalidIds: invalidIds, message: message };
  }, { lock: true });
}

/**
 * Category names for the sidebar, from the Risk Categories sheet (falls back to the defaults)
 */
function getRiskCategories() {
  return runRiskAction_(() => {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CATEGORY_SHEET);
    let names = [];
    if (sheet && sheet.getLastRow() > 1) {
      names = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
        .map(row => cellText_(row[0]))
        .filter((name, index, list) => name && list.indexOf(name) === index);
    }
    if (!names.length) names = DEFAULT_CATEGORIES.map(category => category[0]);
    return { success: true, categories: names };
  });
}

/**
 * Helper functions
 */
function runRiskAction_(action, options) {
  const lock = options && options.lock ? LockService.getDocumentLock() : null;
  if (lock && !lock.tryLock(20000)) {
    return { success: false, error: 'Another RiskGuard update is in progress. Please try again in a few seconds.' };
  }
  try {
    return action();
  } catch (error) {
    if (error && error.name === USER_ERROR) return { success: false, error: error.message };
    throw error;
  } finally {
    if (lock) lock.releaseLock();
  }
}

function userError_(message) {
  const error = new Error(message);
  error.name = USER_ERROR;
  return error;
}

function requireSheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) {
    throw userError_(`The "${name}" sheet was not found. Run Setup Risk Register first ` +
      '(Extensions > RiskGuard > Setup Risk Register, or the Setup button on the sidebar Dashboard).');
  }
  return sheet;
}

/** Reads a sheet into { headers, rows, col } where col maps a header to its 0-based index. */
function readTable_(sheet, requiredColumns) {
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(header => String(header).trim());
  const col = indexHeaders_(headers);
  const missing = requiredColumns.filter(name => col[name] === undefined);
  if (missing.length) {
    throw userError_(`The "${sheet.getName()}" sheet is missing the column(s): ${missing.join(', ')}. ` +
      'Restore the header row (row 1) or delete the sheet and run Setup Risk Register again.');
  }
  return { headers: headers, rows: values.slice(1), col: col };
}

function indexHeaders_(headers) {
  const col = {};
  headers.forEach((header, index) => {
    if (header && col[header] === undefined) col[header] = index;
  });
  return col;
}

function rowFromObject_(headers, valuesByHeader) {
  return headers.map(header => (Object.prototype.hasOwnProperty.call(valuesByHeader, header) ? valuesByHeader[header] : ''));
}

function findRowIndex_(table, column, id) {
  const wanted = String(id).trim().toUpperCase();
  return table.rows.findIndex(row => cellText_(row[table.col[column]]).toUpperCase() === wanted);
}

function writeHeaderRow_(sheet, headers, color) {
  sheet.getRange(1, 1, 1, headers.length)
    .setValues([headers])
    .setFontWeight('bold')
    .setBackground(color)
    .setFontColor('white');
}

/** Risk rows as plain objects; score and level are computed from Impact x Likelihood. */
function loadRisks_() {
  const table = readTable_(requireSheet_(RISK_SHEET), REQUIRED_RISK_COLUMNS);
  const timeZone = spreadsheetTimeZone_();
  const col = table.col;
  const text = (row, header) => (col[header] === undefined ? '' : cellText_(row[col[header]], timeZone));
  const value = (row, header) => (col[header] === undefined ? '' : row[col[header]]);

  return table.rows
    .filter(row => cellText_(row[col['Risk ID']]) !== '')
    .map(row => {
      const impact = scaleValue_(row[col['Impact Level']]);
      const likelihood = scaleValue_(row[col.Likelihood]);
      const score = impact !== null && likelihood !== null ? impact * likelihood : null;
      return {
        id: text(row, 'Risk ID'),
        description: text(row, 'Risk Description'),
        category: text(row, 'Category'),
        impact: impact,
        likelihood: likelihood,
        score: score,
        level: score === null ? '' : calculateRiskLevel_(score),
        owner: text(row, 'Owner'),
        status: text(row, 'Status') || 'Active',
        mitigation: text(row, 'Mitigation Strategy'),
        dueDate: dateKey_(value(row, 'Due Date'), timeZone),
        dueDateDisplay: displayDate_(value(row, 'Due Date'), timeZone),
        lastUpdated: displayDate_(value(row, 'Last Updated'), timeZone)
      };
    });
}

/** Mitigation actions as plain objects. Returns [] when the sheet is missing unless required. */
function loadActions_(required) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!required && !spreadsheet.getSheetByName(ACTION_SHEET)) return [];
  const table = readTable_(requireSheet_(ACTION_SHEET), REQUIRED_ACTION_COLUMNS);
  const timeZone = spreadsheetTimeZone_();
  const today = todayKey_(timeZone);
  const col = table.col;
  const text = (row, header) => (col[header] === undefined ? '' : cellText_(row[col[header]], timeZone));

  return table.rows
    .filter(row => cellText_(row[col['Action ID']]) !== '')
    .map(row => {
      const status = text(row, 'Status') || 'Not Started';
      const dueDate = dateKey_(row[col['Due Date']], timeZone);
      return {
        id: text(row, 'Action ID'),
        riskId: text(row, 'Risk ID'),
        description: text(row, 'Action Description'),
        assignedTo: text(row, 'Assigned To'),
        dueDate: dueDate,
        dueDateDisplay: displayDate_(row[col['Due Date']], timeZone),
        status: status,
        progress: progressPercent_(row[col['Progress %']]),
        notes: text(row, 'Notes'),
        isOverdue: dueDate !== '' && dueDate < today && status !== 'Completed'
      };
    });
}

function buildAnalysis_(risks, actions) {
  const openRisks = risks.filter(risk => risk.status !== 'Closed');
  const countStatus = status => risks.filter(risk => risk.status === status).length;
  const countLevel = level => openRisks.filter(risk => risk.level === level).length;

  // heatMap[impact - 1][likelihood - 1] = number of open risks
  const heatMap = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]);
  openRisks.forEach(risk => {
    if (risk.score !== null) heatMap[Math.round(risk.impact) - 1][Math.round(risk.likelihood) - 1]++;
  });

  const categoryCounts = new Map();
  risks.forEach(risk => {
    const name = risk.category || 'Uncategorized';
    categoryCounts.set(name, (categoryCounts.get(name) || 0) + 1);
  });
  const categories = Array.from(categoryCounts, ([name, count]) => ({ name: name, count: count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    totalRisks: risks.length,
    openRisks: openRisks.length,
    activeRisks: countStatus('Active'),
    monitoredRisks: countStatus('Monitored'),
    realizedRisks: countStatus('Realized'),
    closedRisks: countStatus('Closed'),
    criticalRisks: countLevel('Critical'),
    highRisks: countLevel('High'),
    mediumRisks: countLevel('Medium'),
    lowRisks: countLevel('Low'),
    unscoredRisks: openRisks.filter(risk => risk.score === null).length,
    categories: categories,
    heatMap: heatMap,
    totalActions: actions.length,
    completedActions: actions.filter(action => action.status === 'Completed').length,
    overdueActions: actions.filter(action => action.isOverdue).length
  };
}

function writeReportSheet_(spreadsheet, report) {
  let sheet = spreadsheet.getSheetByName(REPORT_SHEET);
  if (sheet) {
    // Never clear a sheet this add-on did not write: it must carry our title in A1 (or be empty).
    const hasData = sheet.getLastRow() > 0 || sheet.getLastColumn() > 0;
    if (hasData && String(sheet.getRange(1, 1).getValue()) !== REPORT_TITLE) {
      throw userError_(`The sheet "${REPORT_SHEET}" already exists and was not created by RiskGuard, so it was left unchanged. ` +
        'Rename or delete it, then generate the report again.');
    }
    sheet.clear();
  } else {
    sheet = spreadsheet.insertSheet(REPORT_SHEET);
  }

  const rows = [];
  const titleRows = [];
  const headerRows = [];
  const add = (cells, kind) => {
    rows.push(cells);
    if (kind === 'title') titleRows.push(rows.length);
    if (kind === 'header') headerRows.push(rows.length);
  };
  const summary = report.summary;

  add([REPORT_TITLE]);
  add(['Generated', new Date()]);
  add([]);
  add(['Summary'], 'title');
  [
    ['Total risks', summary.totalRisks],
    ['Open risks (not closed)', summary.openRisks],
    ['Active', summary.activeRisks],
    ['Monitored', summary.monitoredRisks],
    ['Realized', summary.realizedRisks],
    ['Closed', summary.closedRisks],
    ['Critical (open)', summary.criticalRisks],
    ['High (open)', summary.highRisks],
    ['Medium (open)', summary.mediumRisks],
    ['Low (open)', summary.lowRisks],
    ['Open risks without a valid score', summary.unscoredRisks],
    ['Mitigation actions', summary.totalActions],
    ['Completed actions', summary.completedActions],
    ['Overdue actions', summary.overdueActions]
  ].forEach(row => add(row));

  add([]);
  add(['Risks by Category'], 'title');
  add(['Category', 'Risks'], 'header');
  if (!summary.categories.length) add(['No risks yet']);
  summary.categories.forEach(category => add([asText_(category.name), category.count]));

  add([]);
  add(['Heat Map: open risks by impact (rows) and likelihood (columns)'], 'title');
  add(['Impact \\ Likelihood', 1, 2, 3, 4, 5], 'header');
  const heatMapStart = rows.length + 1;
  for (let impact = 5; impact >= 1; impact--) add([impact].concat(summary.heatMap[impact - 1]));

  add([]);
  add(['Top Risks (open, highest score first)'], 'title');
  add(['Risk ID', 'Description', 'Category', 'Score', 'Level', 'Owner', 'Status', 'Due Date'], 'header');
  if (!report.topRisks.length) add(['No open risks with a valid score.']);
  report.topRisks.forEach(risk => add([
    asText_(risk.id), asText_(risk.description), asText_(risk.category), risk.score, risk.level,
    asText_(risk.owner), asText_(risk.status), risk.dueDate
  ]));

  add([]);
  add(['Overdue Mitigation Actions'], 'title');
  add(['Action ID', 'Risk ID', 'Description', 'Assigned To', 'Due Date', 'Status', 'Progress'], 'header');
  if (!report.overdueActions.length) add(['No overdue actions.']);
  const overdueStart = rows.length + 1;
  report.overdueActions.forEach(action => add([
    asText_(action.id), asText_(action.riskId), asText_(action.description), asText_(action.assignedTo),
    action.dueDate, asText_(action.status), action.progress / 100
  ]));

  const width = Math.max.apply(null, rows.map(row => row.length));
  const grid = rows.map(row => row.concat(new Array(width - row.length).fill('')));
  sheet.getRange(1, 1, grid.length, width).setValues(grid);

  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(16);
  sheet.getRange(2, 2).setNumberFormat('yyyy-mm-dd hh:mm').setHorizontalAlignment('left');
  if (report.overdueActions.length) {
    sheet.getRange(overdueStart, 7, report.overdueActions.length, 1).setNumberFormat('0%');
  }
  titleRows.forEach(row => sheet.getRange(row, 1).setFontWeight('bold').setFontSize(12).setFontColor('#d32f2f'));
  headerRows.forEach(row => sheet.getRange(row, 1, 1, width).setFontWeight('bold').setBackground('#f5f5f5'));

  const heatColors = [];
  for (let impact = 5; impact >= 1; impact--) {
    heatColors.push([1, 2, 3, 4, 5].map(likelihood => LEVEL_COLORS[calculateRiskLevel_(impact * likelihood)]));
  }
  sheet.getRange(heatMapStart, 2, 5, 5).setBackgrounds(heatColors).setHorizontalAlignment('center');
  sheet.autoResizeColumns(1, width);
  return sheet;
}

/** Next sequential ID (RSK004, ACT012, ...). Never reuses a number, even after rows are deleted. */
function nextId_(prefix, existingIds) {
  const pattern = new RegExp(`^${prefix}(\\d+)$`, 'i');
  let highest = 0;
  existingIds.forEach(id => {
    const match = pattern.exec(String(id).trim());
    if (match) highest = Math.max(highest, Number(match[1]));
  });
  const properties = PropertiesService.getDocumentProperties();
  const key = `riskguard.lastId.${prefix}`;
  highest = Math.max(highest, Number(properties.getProperty(key)) || 0);
  properties.setProperty(key, String(highest + 1));
  return formatId_(prefix, highest + 1);
}

function formatId_(prefix, number) {
  return prefix + String(number).padStart(3, '0');
}

function calculateRiskLevel_(score) {
  if (score >= 15) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

/** Impact or likelihood as a number from 1 to 5, or null when the cell is blank or invalid. */
function scaleValue_(value) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') return null;
  if (Object.prototype.toString.call(value) === '[object Date]') return null;
  const number = Number(value);
  return isFinite(number) && number >= 1 && number <= 5 ? number : null;
}

/** Score formula matching scaleValue_: blank unless Impact and Likelihood are between 1 and 5. */
function scoreFormula_(rowNumber, col) {
  const impact = `VALUE(${columnLetter_(col['Impact Level'] + 1)}${rowNumber})`;
  const likelihood = `VALUE(${columnLetter_(col.Likelihood + 1)}${rowNumber})`;
  return `=IFERROR(IF(AND(${impact}>=1,${impact}<=5,${likelihood}>=1,${likelihood}<=5),${impact}*${likelihood},""),"")`;
}

function levelFormula_(rowNumber, col) {
  const score = `${columnLetter_(col['Risk Score'] + 1)}${rowNumber}`;
  return `=IF(${score}="","",IF(${score}>=15,"Critical",IF(${score}>=10,"High",IF(${score}>=5,"Medium","Low"))))`;
}

function columnLetter_(columnNumber) {
  let letters = '';
  let n = columnNumber;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function sheetRef_(sheetName, a1) {
  return `'${sheetName.replace(/'/g, "''")}'!${a1}`;
}

function progressPercent_(value) {
  if (value === '' || value === null || value === undefined) return 0;
  const text = String(value);
  let number = typeof value === 'number' ? value : parseFloat(text.replace('%', ''));
  if (!isFinite(number)) return 0;
  if (text.indexOf('%') < 0 && number <= 1) number *= 100; // stored as a fraction: 0.7 = 70%
  return Math.round(Math.min(100, Math.max(0, number)));
}

function requireText_(value, label) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) throw userError_(`${label} is required.`);
  return text;
}

function requireScale_(value, label) {
  const number = Number(value);
  if (value === '' || value === null || typeof value === 'boolean' || !Number.isInteger(number) || number < 1 || number > 5) {
    throw userError_(`${label} must be a whole number from 1 to 5.`);
  }
  return number;
}

/** Parses a YYYY-MM-DD date from an <input type="date"> as midnight in the spreadsheet's time zone. */
function parseDateInput_(value, label) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) return '';
  const timeZone = spreadsheetTimeZone_();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Utilities.parseDate(text, timeZone, 'yyyy-MM-dd') : null;
  if (!date || Utilities.formatDate(date, timeZone, 'yyyy-MM-dd') !== text) {
    throw userError_(`${label} must be a valid date (YYYY-MM-DD).`);
  }
  return date;
}

/** Text typed by the user is stored as text, never as a formula. */
function asText_(value) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function cellText_(value, timeZone) {
  if (value === null || value === undefined) return '';
  if (Object.prototype.toString.call(value) === '[object Date]') return displayDate_(value, timeZone || spreadsheetTimeZone_());
  return String(value).trim();
}

function spreadsheetTimeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime());
}

/** yyyy-MM-dd in the spreadsheet's time zone ('' when the cell holds no date). */
function dateKey_(value, timeZone) {
  if (isDate_(value)) return Utilities.formatDate(value, timeZone, 'yyyy-MM-dd');
  const text = value === null || value === undefined ? '' : String(value).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function displayDate_(value, timeZone) {
  if (isDate_(value)) return Utilities.formatDate(value, timeZone, 'MMM d, yyyy');
  return value === null || value === undefined ? '' : String(value).trim();
}

function todayKey_(timeZone) {
  return Utilities.formatDate(new Date(), timeZone, 'yyyy-MM-dd');
}

/** Midnight (spreadsheet time zone) a number of days from today. */
function dateInDays_(days) {
  const timeZone = spreadsheetTimeZone_();
  const parts = todayKey_(timeZone).split('-').map(Number);
  const target = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return Utilities.parseDate(Utilities.formatDate(target, 'UTC', 'yyyy-MM-dd'), timeZone, 'yyyy-MM-dd');
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
