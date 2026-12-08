// Unit tests for RiskGuard's server code, run against the in-memory Apps Script mock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const RISK_HEADERS = [
  'Risk ID', 'Risk Description', 'Category', 'Impact Level', 'Likelihood', 'Risk Score', 'Risk Level',
  'Owner', 'Status', 'Mitigation Strategy', 'Due Date', 'Last Updated', 'Created Date',
];
const ACTION_HEADERS = ['Action ID', 'Risk ID', 'Action Description', 'Assigned To', 'Due Date', 'Status', 'Progress %', 'Notes', 'Created Date'];

function newRuntime(options = {}) {
  const rt = createAddonRuntime(SRC, { spreadsheet: { name: 'Project', sheets: { Sheet1: [['Notes']] } }, ...options });
  assert.equal(rt.loadError, null);
  rt.open('FULL');
  return rt;
}

function setUp(options) {
  const rt = newRuntime(options);
  assert.equal(rt.call('setupRiskRegister').success, true);
  return rt;
}

/** yyyy-MM-dd for today + days in a time zone. */
function dayKey(timeZone, days = 0) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const risk = overrides => ({ description: 'Supplier goes bankrupt', category: 'External', owner: 'Ana', impact: 4, likelihood: 4, mitigationStrategy: 'Second supplier', dueDate: '', ...overrides });
const sheetRows = (rt, name) => rt.values(name).slice(1);

test('onOpen builds the add-on menu in AuthMode.NONE and every item has a handler', () => {
  const rt = createAddonRuntime(SRC);
  const items = rt.open('NONE');
  assert.deepEqual(items.map(i => i.caption), ['Open Risk Manager', 'Setup Risk Register', 'Generate Risk Report', 'Update Risk Scores', 'Help']);
  assert.ok(rt.state.menus.at(-1).isAddon);
  for (const item of items) assert.ok(rt.hasFunction(item.functionName), item.functionName);
});

test('setup creates the four sheets, labelled example rows and live score formulas', () => {
  const rt = setUp();
  assert.deepEqual(rt.sheetNames(), ['Sheet1', 'Risk Register', 'Mitigation Actions', 'Risk Categories', 'Risk Dashboard']);

  const register = rt.values('Risk Register');
  assert.deepEqual(register[0], RISK_HEADERS);
  assert.deepEqual(register.slice(1).map(r => r[0]), ['RSK001', 'RSK002', 'RSK003']);
  for (const row of register.slice(1)) {
    assert.match(row[1], /^\(Example\) /);
    assert.ok(Number.isInteger(row[3]) && row[3] >= 1 && row[3] <= 5, 'impact is a number from 1 to 5');
    assert.ok(Number.isInteger(row[4]) && row[4] >= 1 && row[4] <= 5, 'likelihood is a number from 1 to 5');
  }
  const formulas = rt.formulas('Risk Register');
  assert.match(formulas.find(f => f.row === 2 && f.col === 6).formula, /VALUE\(D2\)\*VALUE\(E2\)/);
  assert.match(formulas.find(f => f.row === 2 && f.col === 7).formula, /F2>=15,"Critical"/);

  assert.deepEqual(rt.values('Mitigation Actions')[0], ACTION_HEADERS);
  assert.ok(sheetRows(rt, 'Mitigation Actions').every(r => r[2].startsWith('(Example) ')));
  assert.deepEqual(sheetRows(rt, 'Risk Categories').map(r => r[0]), ['Technical', 'Resource', 'Financial', 'Schedule', 'Quality', 'External']);

  // Sheet names with spaces must be quoted in formulas, or every dashboard cell shows an error.
  const dashboard = rt.formulas('Risk Dashboard').map(f => f.formula);
  assert.ok(dashboard.length >= 13);
  for (const formula of dashboard) assert.doesNotMatch(formula, /(^|[(,])(Risk Register|Mitigation Actions)!/);
  assert.ok(dashboard.includes('=COUNTIFS(\'Risk Register\'!G2:G,"Critical",\'Risk Register\'!I2:I,"<>Closed")'));
});

test('running setup again never overwrites existing data', () => {
  const rt = setUp();
  rt.call('createRisk', risk());
  const before = rt.values('Risk Register');
  const again = rt.callFromClient('setupRiskRegister');
  assert.equal(again.success, true);
  assert.deepEqual(again.created, []);
  assert.match(again.message, /already set up/);
  assert.deepEqual(rt.values('Risk Register'), before);

  // A user's own register is kept, only missing sheets are added, and no example rows are mixed in.
  const own = newRuntime({ spreadsheet: { sheets: { 'Risk Register': [RISK_HEADERS, ['R-1', 'Office flood', 'External', 2, 2, '', '', 'Sam', 'Active', '', '', '', '']] } } });
  const result = own.callFromClient('setupRiskRegister');
  assert.deepEqual(result.created, ['Mitigation Actions', 'Risk Categories', 'Risk Dashboard']);
  assert.equal(own.values('Risk Register').length, 2);
  assert.equal(own.values('Mitigation Actions').length, 1, 'no example actions for a register that was not created by setup');
});

test('createRisk appends the next ID with formulas, text values and the due date in the spreadsheet time zone', () => {
  const rt = setUp({ timeZone: 'America/New_York' });
  rt.spreadsheet.setSpreadsheetTimeZone('Asia/Tokyo');
  const result = rt.callFromClient('createRisk', risk({ dueDate: '2025-03-10', description: '=IMPORTXML("http://x")' }));
  assert.deepEqual(result, { success: true, riskId: 'RSK004', score: 16, level: 'Critical', message: 'Risk RSK004 added (score 16, Critical).' });

  const row = rt.values('Risk Register')[4];
  assert.equal(row[0], 'RSK004');
  assert.equal(row[1], '=IMPORTXML("http://x")', 'text that looks like a formula is stored as text');
  assert.equal(row[8], 'Active');
  assert.equal(row[10].toISOString(), '2025-03-09T15:00:00.000Z', 'midnight on 2025-03-10 in Tokyo');
  const formulas = rt.formulas('Risk Register').filter(f => f.row === 5).map(f => f.col);
  assert.deepEqual(formulas, [6, 7], 'only score and level are formulas');

  const listed = rt.callFromClient('getRisks').risks.find(r => r.id === 'RSK004');
  assert.equal(listed.score, 16);
  assert.equal(listed.level, 'Critical');
  assert.equal(listed.dueDate, '2025-03-10');
  assert.equal(listed.dueDateDisplay, 'Mar 10, 2025');
});

test('invalid risk input gets a friendly error and writes nothing', () => {
  const rt = setUp();
  const cases = [
    [risk({ description: '  ' }), /Risk description is required/],
    [risk({ owner: '' }), /Risk owner is required/],
    [risk({ impact: 7 }), /Impact level must be a whole number from 1 to 5/],
    [risk({ likelihood: 'often' }), /Likelihood must be a whole number from 1 to 5/],
    [risk({ dueDate: '2025-02-30' }), /Target date must be a valid date/],
    [null, /Risk description is required/],
  ];
  for (const [input, message] of cases) {
    const result = rt.call('createRisk', input);
    assert.equal(result.success, false);
    assert.match(result.error, message);
  }
  assert.equal(rt.values('Risk Register').length, 4);
});

test('before setup, every sidebar action explains how to set up instead of crashing', () => {
  const rt = newRuntime();
  for (const [fn, args] of [['getRisks', []], ['getRiskAnalysis', []], ['createRisk', [risk()]], ['getMitigationActions', []], ['generateRiskReport', []], ['updateRiskScores', []], ['updateRiskStatus', ['RSK001', 'Closed']]]) {
    const result = rt.callFromClient(fn, ...args);
    assert.equal(result.success, false, fn);
    assert.match(result.error, /"(Risk Register|Mitigation Actions)" sheet was not found\. Run Setup Risk Register first/, fn);
  }
  assert.deepEqual(rt.callFromClient('getRiskCategories').categories, ['Technical', 'Resource', 'Financial', 'Schedule', 'Quality', 'External']);
});

test('IDs stay unique across many records and are not reused after a row is deleted', () => {
  const rt = setUp();
  const riskIds = [];
  for (let i = 0; i < 60; i++) riskIds.push(rt.call('createRisk', risk({ description: `Risk ${i}` })).riskId);
  assert.equal(new Set(riskIds).size, 60);
  assert.equal(riskIds[0], 'RSK004');
  assert.equal(riskIds.at(-1), 'RSK063');

  const actionIds = [];
  for (let i = 0; i < 60; i++) {
    actionIds.push(rt.call('createMitigationAction', { riskId: riskIds[i], description: `Action ${i}`, assignedTo: 'Lee', dueDate: '2030-01-01' }).actionId);
  }
  assert.equal(new Set(actionIds).size, 60);
  assert.equal(actionIds.at(-1), 'ACT063');

  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Risk Register').deleteRow(${rt.values('Risk Register').length})`);
  assert.equal(rt.call('createRisk', risk()).riskId, 'RSK064');
  const all = rt.values('Risk Register').slice(1).map(r => r[0]);
  assert.equal(new Set(all).size, all.length);
});

test('getRisks returns data the sidebar can receive, and an empty list for a header-only register', () => {
  const rt = setUp();
  const result = rt.callFromClient('getRisks');
  assert.notEqual(result, null, 'google.script.run would deliver null if the result contained a Date');
  assert.equal(result.risks.length, 3);
  assert.equal(typeof result.risks[0].dueDate, 'string');
  assert.deepEqual(
    result.risks.map(r => [r.id, r.score, r.level, r.status]),
    [['RSK001', 12, 'High', 'Active'], ['RSK002', 8, 'Medium', 'Active'], ['RSK003', 12, 'High', 'Monitored']],
  );

  const empty = newRuntime({ spreadsheet: { sheets: { 'Risk Register': [RISK_HEADERS] } } });
  assert.deepEqual(empty.callFromClient('getRisks'), { success: true, risks: [] });
  const analysis = empty.callFromClient('getRiskAnalysis').analysis;
  assert.equal(analysis.totalRisks, 0);
  assert.deepEqual(analysis.heatMap, [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]);
});

test('updateRiskStatus saves the status and Last Updated, and rejects unknown risks and statuses', () => {
  const rt = setUp();
  const result = rt.callFromClient('updateRiskStatus', 'rsk002', 'Closed');
  assert.equal(result.success, true);
  const row = rt.values('Risk Register')[2];
  assert.equal(row[8], 'Closed');
  assert.ok(Date.now() - row[11].getTime() < 60000, 'Last Updated is now');

  assert.match(rt.call('updateRiskStatus', 'RSK999', 'Closed').error, /RSK999 was not found/);
  assert.match(rt.call('updateRiskStatus', 'RSK001', 'Done').error, /Status must be one of: Active, Monitored, Closed, Realized/);
  assert.equal(rt.values('Risk Register')[1][8], 'Active');
});

test('mitigation actions link to existing risks and are overdue only after their due date', () => {
  const tz = 'Pacific/Auckland';
  const rt = setUp({ timeZone: tz });
  const create = (description, days) => rt.call('createMitigationAction', { riskId: 'RSK003', description, assignedTo: 'Kim', dueDate: dayKey(tz, days), notes: 'note' });
  assert.equal(create('Yesterday', -1).success, true);
  create('Today', 0);
  create('Tomorrow', 1);

  const result = rt.callFromClient('getMitigationActions', 'RSK003');
  assert.deepEqual(result.actions.map(a => [a.id, a.description, a.status, a.progress, a.isOverdue]), [
    ['ACT004', 'Yesterday', 'Not Started', 0, true],
    ['ACT005', 'Today', 'Not Started', 0, false],
    ['ACT006', 'Tomorrow', 'Not Started', 0, false],
  ]);
  // The completed example action is past due but not overdue.
  const all = rt.callFromClient('getMitigationActions').actions;
  assert.deepEqual(all.filter(a => a.isOverdue).map(a => a.id), ['ACT003', 'ACT004']);

  const missing = rt.call('createMitigationAction', { riskId: 'RSK404', description: 'x', assignedTo: 'y', dueDate: '2030-01-01' });
  assert.match(missing.error, /RSK404 was not found/);
  assert.match(rt.call('createMitigationAction', { riskId: 'RSK001', description: 'x', assignedTo: 'y', dueDate: '' }).error, /Due date is required/);
});

test('updateActionProgress saves progress and status; changing only the status keeps the progress', () => {
  const rt = setUp();
  assert.equal(rt.callFromClient('updateActionProgress', 'ACT003', 55, 'In Progress').success, true);
  assert.deepEqual(rt.values('Mitigation Actions')[3].slice(5, 7), ['In Progress', 0.55]);

  rt.callFromClient('updateActionProgress', 'ACT001', null, 'On Hold');
  assert.deepEqual(rt.values('Mitigation Actions')[1].slice(5, 7), ['On Hold', 0.7]);

  assert.match(rt.call('updateActionProgress', 'ACT001', 150, 'Completed').error, /Progress must be a number from 0 to 100/);
  assert.match(rt.call('updateActionProgress', 'ACT001', 10, 'Blocked').error, /Status must be one of/);
  assert.match(rt.call('updateActionProgress', 'ACT777', 10, 'In Progress').error, /ACT777 was not found/);
  assert.equal(rt.callFromClient('getMitigationActions').actions.find(a => a.id === 'ACT003').progress, 55);
});

test('getRiskAnalysis counts open risks by level, by status and in the heat map', () => {
  const rt = setUp();
  rt.call('createRisk', risk({ impact: 5, likelihood: 5, category: '' }));
  rt.call('createRisk', risk({ impact: 5, likelihood: 4 }));
  rt.call('updateRiskStatus', 'RSK005', 'Closed');
  rt.call('updateRiskStatus', 'RSK002', 'Realized');

  const { analysis } = rt.callFromClient('getRiskAnalysis');
  assert.equal(analysis.totalRisks, 5);
  assert.equal(analysis.openRisks, 4);
  assert.equal(analysis.closedRisks, 1);
  assert.equal(analysis.realizedRisks, 1);
  assert.equal(analysis.activeRisks, 2);
  assert.equal(analysis.criticalRisks, 1, 'the closed critical risk is not counted');
  assert.equal(analysis.highRisks, 2);
  assert.equal(analysis.mediumRisks, 1);
  assert.equal(analysis.heatMap[4][4], 1);
  assert.equal(analysis.heatMap[4][3], 0);
  assert.equal(analysis.heatMap[3][2], 1);
  assert.deepEqual(analysis.categories.find(c => c.name === 'Uncategorized'), { name: 'Uncategorized', count: 1 });
  assert.equal(analysis.overdueActions, 1);
});

test('generateRiskReport writes the Risk Report sheet and returns data the sidebar can receive', () => {
  const rt = setUp();
  rt.call('createRisk', risk({ impact: 5, likelihood: 5, description: 'Data centre outage' }));
  rt.call('updateRiskStatus', 'RSK001', 'Closed');

  const result = rt.callFromClient('generateRiskReport');
  assert.notEqual(result, null);
  assert.equal(result.success, true);
  assert.deepEqual(result.topRisks.map(r => r.id), ['RSK004', 'RSK003', 'RSK002'], 'open risks only, highest score first');
  assert.deepEqual(result.overdueActions.map(a => a.id), ['ACT003']);
  assert.match(result.message, /3 open risk\(s\), 1 critical, 1 overdue action\(s\)/);

  const report = rt.values('Risk Report');
  const firstColumn = report.map(r => r[0]);
  for (const section of ['RiskGuard Risk Report', 'Summary', 'Risks by Category', 'Top Risks (open, highest score first)', 'Overdue Mitigation Actions']) {
    assert.ok(firstColumn.includes(section), section);
  }
  const top = firstColumn.indexOf('Top Risks (open, highest score first)');
  assert.deepEqual(report[top + 2].slice(0, 5), ['RSK004', 'Data centre outage', 'External', 25, 'Critical']);
  assert.equal(rt.spreadsheet.getActiveSheet().getName(), 'Risk Report');

  // Generating again rebuilds the sheet instead of appending to it.
  rt.call('generateRiskReport');
  assert.equal(rt.values('Risk Report').length, report.length);
});

test('updateRiskScores adds formulas to rows typed into the sheet and lists rows with invalid scale values', () => {
  const rt = setUp();
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Risk Register')
    .appendRow(['RSK010', 'Typed by hand', 'Quality', 2, 5, '', '', 'Jo', 'Active', '', '', '', '']);`);
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Risk Register')
    .appendRow(['RSK011', 'Bad scale', 'Quality', 9, 'High', '', '', 'Jo', 'Active', '', '', '', '']);`);

  const result = rt.callFromClient('updateRiskScores');
  assert.equal(result.success, true);
  assert.equal(result.updated, 5);
  assert.deepEqual(result.invalidIds, ['RSK011']);
  assert.match(result.message, /1 risk\(s\) have no score .*RSK011/);
  const formulas = rt.formulas('Risk Register');
  assert.match(formulas.find(f => f.row === 5 && f.col === 6).formula, /VALUE\(D5\)\*VALUE\(E5\)/);
  assert.match(formulas.find(f => f.row === 5 && f.col === 7).formula, /IF\(F5=""/);
  assert.deepEqual(rt.callFromClient('getRisks').risks.slice(3).map(r => [r.id, r.score, r.level]), [['RSK010', 10, 'High'], ['RSK011', null, '']]);
});

test('menu commands tell the user what happened', () => {
  const rt = newRuntime();
  rt.call('generateRiskReportMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /Run Setup Risk Register first/);

  rt.call('setupRiskRegisterMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /^Created: Risk Register, Mitigation Actions, Risk Categories, Risk Dashboard\./);

  rt.call('generateRiskReportMenu');
  assert.match(rt.state.toasts.at(-1).message, /Risk report written to the "Risk Report" sheet/);

  rt.call('updateRiskScoresMenu');
  assert.equal(rt.state.alerts.at(-1).prompt, 'Risk scores updated for 3 risk(s).');
});

test('the sidebar and the Help dialog render, and categories come from the Risk Categories sheet', () => {
  const rt = setUp();
  rt.call('openSidebar');
  assert.equal(rt.lastUi().type, 'sidebar');
  assert.match(rt.lastUi().html, /function escapeHtml/);
  assert.match(rt.lastUi().html, /\.heatmap/, 'shared styles are included');

  rt.call('showHelp');
  assert.equal(rt.lastUi().type, 'modal');
  assert.equal(rt.lastUi().title, 'RiskGuard Help');
  assert.match(rt.lastUi().html, /Risk Score = Impact x Likelihood/);

  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Risk Categories').getRange('A2:A3').setValues([['Legal'], ['Legal']]);`);
  assert.deepEqual(rt.callFromClient('getRiskCategories').categories, ['Legal', 'Financial', 'Schedule', 'Quality', 'External']);
});

test('the report never clears a "Risk Report" sheet that RiskGuard did not write', () => {
  const foreign = [['Quarter', 'Spend'], ['Q1', 100], ['Q2', 120]];
  const rt = setUp({ spreadsheet: { name: 'Project', sheets: { Sheet1: [['Notes']], 'Risk Report': foreign } } });
  const result = rt.callFromClient('generateRiskReport');
  assert.equal(result.success, false);
  assert.match(result.error, /already exists and was not created by RiskGuard/);
  assert.deepEqual(rt.values('Risk Report'), foreign, 'the user\'s sheet is untouched');
  rt.call('generateRiskReportMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /not created by RiskGuard/);
  assert.deepEqual(rt.values('Risk Report'), foreign);
});

test('the report rebuilds its own marked sheet on every run and reuses an empty sheet of that name', () => {
  const rt = setUp();
  assert.equal(rt.callFromClient('generateRiskReport').success, true);
  assert.equal(rt.values('Risk Report')[0][0], 'RiskGuard Risk Report');
  const length = rt.values('Risk Report').length;
  assert.equal(rt.callFromClient('generateRiskReport').success, true);
  assert.equal(rt.values('Risk Report').length, length);

  const empty = setUp({ spreadsheet: { name: 'Project', sheets: { Sheet1: [['Notes']], 'Risk Report': [] } } });
  assert.equal(empty.callFromClient('generateRiskReport').success, true);
});

test('setup never clears or overwrites a sheet that already has content, whatever its title', () => {
  const own = [['Name', 'Cost'], ['Pump', 1]];
  const rt = newRuntime({ spreadsheet: { name: 'Project', sheets: { 'Mitigation Actions': own, 'Risk Categories': own, 'Risk Dashboard': own } } });
  const result = rt.callFromClient('setupRiskRegister');
  assert.ok(result.success);
  for (const name of ['Mitigation Actions', 'Risk Categories', 'Risk Dashboard']) assert.deepEqual(rt.values(name), own, name);
  assert.equal(rt.values('Risk Register')[0][0], 'Risk ID');
});
