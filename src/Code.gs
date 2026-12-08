/**
 * RiskGuard - Project risk identification and management
 * Author: Isreal Oyarinde
 */

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates custom menu in the spreadsheet
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open Risk Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Risk Register', 'setupRiskRegister')
    .addItem('Generate Risk Report', 'generateRiskReportFromMenu')
    .addItem('Update Risk Scores', 'updateRiskScoresFromMenu')
    .addItem('Help', 'showHelp')
    .addToUi();
}

/**
 * Opens the RiskGuard sidebar
 */
function openSidebar() {
  const html = HtmlService.createTemplateFromFile('sidebar')
    .evaluate()
    .setTitle('RiskGuard')
    .setWidth(400);

  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Shows help dialog
 */
function showHelp() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('RiskGuard Help',
    'RiskGuard helps manage project risks:\\n\\n' +
    '• Create comprehensive risk registers\\n' +
    '• Assess risk impact and likelihood\\n' +
    '• Track mitigation strategies\\n' +
    '• Monitor risk status and owners\\n' +
    '• Generate risk analysis reports\\n\\n' +
    'Use "Setup Risk Register" to initialize your risk management system.',
    ui.ButtonSet.OK);
}

/**
 * Sets up the risk management system
 */
function setupRiskRegister() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    const confirmation = confirmDestructiveSetup_(spreadsheet,
      ['Risk Register', 'Mitigation Actions', 'Risk Categories']);
    if (!confirmation.proceed) {
      return { success: false, cancelled: true, error: confirmation.message, message: confirmation.message };
    }

    setupRisksSheet(spreadsheet);
    setupMitigationActionsSheet(spreadsheet);
    setupRiskCategoriesSheet(spreadsheet);
    setupRiskDashboardSheet(spreadsheet);

    const ui = getUiSafe_();
    if (ui) {
      ui.alert('Setup Complete',
        'Risk management system ready! Start identifying and tracking project risks.',
        ui.ButtonSet.OK);
    }

    return { success: true, message: 'Risk register setup completed' };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Sets up the main risks sheet
 */
function setupRisksSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Risk Register');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Risk Register');
  }

  const headers = [
    'Risk ID', 'Risk Description', 'Category', 'Impact Level', 'Likelihood',
    'Risk Score', 'Risk Level', 'Owner', 'Status', 'Mitigation Strategy',
    'Due Date', 'Last Updated', 'Created Date'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#d32f2f');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample risks
  const sampleRisks = [
    [
      'RSK001', 'Key team member might leave during critical phase',
      'Resource', 'High', 'Medium', '=D2*E2', '=IF(F2>=15,"Critical",IF(F2>=10,"High",IF(F2>=5,"Medium","Low")))',
      'Project Manager', 'Active', 'Cross-train team members, maintain good communication',
      new Date('2024-02-15'), new Date(), new Date()
    ],
    [
      'RSK002', 'Third-party API integration might fail',
      'Technical', 'High', 'Low', '=D3*E3', '=IF(F3>=15,"Critical",IF(F3>=10,"High",IF(F3>=5,"Medium","Low")))',
      'Tech Lead', 'Active', 'Implement fallback solution, test early',
      new Date('2024-01-30'), new Date(), new Date()
    ],
    [
      'RSK003', 'Budget overrun due to scope creep',
      'Financial', 'Medium', 'High', '=D4*E4', '=IF(F4>=15,"Critical",IF(F4>=10,"High",IF(F4>=5,"Medium","Low")))',
      'Project Manager', 'Monitored', 'Strict change control process',
      new Date('2024-03-01'), new Date(), new Date()
    ]
  ];

  sheet.getRange(2, 1, sampleRisks.length, headers.length).setValues(sampleRisks);

  // Add data validation for Impact Level (1-5 scale)
  const impactRange = sheet.getRange(2, 4, 100, 1);
  const impactRule = SpreadsheetApp.newDataValidation()
    .requireValueInList([1, 2, 3, 4, 5])
    .build();
  impactRange.setDataValidation(impactRule);

  // Add data validation for Likelihood (1-5 scale)
  const likelihoodRange = sheet.getRange(2, 5, 100, 1);
  const likelihoodRule = SpreadsheetApp.newDataValidation()
    .requireValueInList([1, 2, 3, 4, 5])
    .build();
  likelihoodRange.setDataValidation(likelihoodRule);

  // Add data validation for Status
  const statusRange = sheet.getRange(2, 9, 100, 1);
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Active', 'Monitored', 'Closed', 'Realized'])
    .build();
  statusRange.setDataValidation(statusRule);

  // Format date columns
  sheet.getRange(2, 11, 100, 1).setNumberFormat('mm/dd/yyyy'); // Due Date
  sheet.getRange(2, 12, 100, 2).setNumberFormat('mm/dd/yyyy'); // Last Updated & Created Date

  // Add conditional formatting for Risk Level
  const riskLevelRange = sheet.getRange(2, 7, 100, 1);

  // Critical risks - Red
  const criticalRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Critical')
    .setBackground('#ffcdd2')
    .setFontColor('#d32f2f')
    .setRanges([riskLevelRange])
    .build();

  // High risks - Orange
  const highRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('High')
    .setBackground('#ffe0b2')
    .setFontColor('#f57c00')
    .setRanges([riskLevelRange])
    .build();

  // Medium risks - Yellow
  const mediumRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Medium')
    .setBackground('#fff9c4')
    .setFontColor('#f9a825')
    .setRanges([riskLevelRange])
    .build();

  // Low risks - Green
  const lowRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('Low')
    .setBackground('#dcedc8')
    .setFontColor('#689f38')
    .setRanges([riskLevelRange])
    .build();

  sheet.setConditionalFormatRules([criticalRule, highRule, mediumRule, lowRule]);

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up mitigation actions sheet
 */
function setupMitigationActionsSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Mitigation Actions');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Mitigation Actions');
  }

  const headers = [
    'Action ID', 'Risk ID', 'Action Description', 'Assigned To', 'Due Date',
    'Status', 'Progress %', 'Notes', 'Created Date'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#ff9800');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample mitigation actions
  const sampleActions = [
    ['ACT001', 'RSK001', 'Document all critical processes', 'Team Lead', new Date('2024-02-01'), 'In Progress', 0.7, 'Documentation 70% complete', new Date()],
    ['ACT002', 'RSK001', 'Cross-train backup team member', 'Project Manager', new Date('2024-01-25'), 'Completed', 1, 'Training completed successfully', new Date()],
    ['ACT003', 'RSK002', 'Develop API fallback solution', 'Developer', new Date('2024-01-30'), 'In Progress', 0.4, 'Basic framework implemented', new Date()]
  ];

  sheet.getRange(2, 1, sampleActions.length, headers.length).setValues(sampleActions);

  // Add data validation for Status
  const statusRange = sheet.getRange(2, 6, 100, 1);
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Not Started', 'In Progress', 'Completed', 'On Hold'])
    .build();
  statusRange.setDataValidation(statusRule);

  // Format columns
  sheet.getRange(2, 5, 100, 1).setNumberFormat('mm/dd/yyyy'); // Due Date
  sheet.getRange(2, 7, 100, 1).setNumberFormat('0%'); // Progress %
  sheet.getRange(2, 9, 100, 1).setNumberFormat('mm/dd/yyyy'); // Created Date

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up risk categories sheet
 */
function setupRiskCategoriesSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Risk Categories');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Risk Categories');
  }

  const headers = ['Category', 'Description', 'Color Code', 'Example Risks'];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#4caf50');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  const categories = [
    ['Technical', 'Technology and system-related risks', '#2196f3', 'API failures, system crashes, data corruption'],
    ['Resource', 'Human resource and skill-related risks', '#ff9800', 'Key person leaving, skills shortage, unavailability'],
    ['Financial', 'Budget and cost-related risks', '#f44336', 'Budget overrun, funding cuts, currency fluctuation'],
    ['Schedule', 'Timeline and delivery-related risks', '#9c27b0', 'Delays, missed deadlines, dependency issues'],
    ['Quality', 'Product quality and compliance risks', '#795548', 'Defects, non-compliance, testing failures'],
    ['External', 'External factors and dependencies', '#607d8b', 'Vendor issues, regulatory changes, market conditions']
  ];

  sheet.getRange(2, 1, categories.length, headers.length).setValues(categories);
  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up risk dashboard sheet
 */
function setupRiskDashboardSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Risk Dashboard');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Risk Dashboard');
  }

  // Dashboard title
  sheet.getRange(1, 1).setValue('Risk Management Dashboard');
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(16);

  // Risk Summary Section
  sheet.getRange(3, 1).setValue('Risk Summary');
  sheet.getRange(3, 1).setFontWeight('bold').setFontSize(14);

  const summaryLabels = [
    'Total Risks:',
    'Active Risks:',
    'Critical Risks:',
    'High Risks:',
    'Medium Risks:',
    'Low Risks:',
    'Closed Risks:'
  ];

  const summaryFormulas = [
    '=COUNTA(\'Risk Register\'!A:A)-1',
    '=COUNTIF(\'Risk Register\'!I:I,"Active")',
    '=COUNTIF(\'Risk Register\'!G:G,"Critical")',
    '=COUNTIF(\'Risk Register\'!G:G,"High")',
    '=COUNTIF(\'Risk Register\'!G:G,"Medium")',
    '=COUNTIF(\'Risk Register\'!G:G,"Low")',
    '=COUNTIF(\'Risk Register\'!I:I,"Closed")'
  ];

  sheet.getRange(4, 1, summaryLabels.length, 1).setValues(summaryLabels.map(label => [label]));
  sheet.getRange(4, 2, summaryFormulas.length, 1).setValues(summaryFormulas.map(formula => [formula]));

  // Risk by Category Section
  sheet.getRange(12, 1).setValue('Risks by Category');
  sheet.getRange(12, 1).setFontWeight('bold').setFontSize(14);

  const categoryLabels = ['Technical:', 'Resource:', 'Financial:', 'Schedule:', 'Quality:', 'External:'];
  const categoryFormulas = [
    '=COUNTIF(\'Risk Register\'!C:C,"Technical")',
    '=COUNTIF(\'Risk Register\'!C:C,"Resource")',
    '=COUNTIF(\'Risk Register\'!C:C,"Financial")',
    '=COUNTIF(\'Risk Register\'!C:C,"Schedule")',
    '=COUNTIF(\'Risk Register\'!C:C,"Quality")',
    '=COUNTIF(\'Risk Register\'!C:C,"External")'
  ];

  sheet.getRange(13, 1, categoryLabels.length, 1).setValues(categoryLabels.map(label => [label]));
  sheet.getRange(13, 2, categoryFormulas.length, 1).setValues(categoryFormulas.map(formula => [formula]));

  // Mitigation Progress Section
  sheet.getRange(20, 1).setValue('Mitigation Progress');
  sheet.getRange(20, 1).setFontWeight('bold').setFontSize(14);

  const progressLabels = [
    'Total Actions:',
    'Completed Actions:',
    'In Progress Actions:',
    'Overdue Actions:'
  ];

  const progressFormulas = [
    '=COUNTA(\'Mitigation Actions\'!A:A)-1',
    '=COUNTIF(\'Mitigation Actions\'!F:F,"Completed")',
    '=COUNTIF(\'Mitigation Actions\'!F:F,"In Progress")',
    '=SUMPRODUCT((\'Mitigation Actions\'!E:E<TODAY())*(\'Mitigation Actions\'!F:F<>"Completed")*(\'Mitigation Actions\'!A:A<>""))'
  ];

  sheet.getRange(21, 1, progressLabels.length, 1).setValues(progressLabels.map(label => [label]));
  sheet.getRange(21, 2, progressFormulas.length, 1).setValues(progressFormulas.map(formula => [formula]));

  sheet.autoResizeColumns(1, 2);
}

/**
 * Creates a new risk
 */
function createRisk(riskData) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Risk Register');

    if (!sheet) {
      return { success: false, error: 'Risk Register sheet not found. Please setup risk register first.' };
    }

    const riskId = generateRiskId(sheet);
    const riskScore = riskData.impact * riskData.likelihood;
    const riskLevel = calculateRiskLevel(riskScore);

    const riskRecord = [
      riskId,
      riskData.description,
      riskData.category,
      riskData.impact,
      riskData.likelihood,
      riskScore,
      riskLevel,
      riskData.owner,
      'Active',
      riskData.mitigationStrategy,
      riskData.dueDate ? new Date(riskData.dueDate) : '',
      new Date(),
      new Date()
    ];

    sheet.appendRow(sanitizeRowValues_(riskRecord));

    return { success: true, riskId: riskId, message: `Risk "${riskId}" created successfully` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets all risks
 */
function getRisks() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Risk Register');

    if (!sheet) {
      return { success: false, error: 'Risk Register sheet not found' };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, risks: [] };
    }

    const headers = data[0];
    const risks = data.slice(1)
      .filter(row => row[0])
      .map(row => {
        const risk = {};
        headers.forEach((header, index) => {
          risk[header] = row[index];
        });
        return risk;
      });

    return { success: true, risks: risks };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Updates risk status
 */
function updateRiskStatus(riskId, status) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Risk Register');

    const data = sheet.getDataRange().getValues();
    const headers = data[0];

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === riskId) {
        const statusColIndex = headers.indexOf('Status') + 1;
        const lastUpdatedColIndex = headers.indexOf('Last Updated') + 1;

        sheet.getRange(i + 1, statusColIndex).setValue(status);
        sheet.getRange(i + 1, lastUpdatedColIndex).setValue(new Date());
        break;
      }
    }

    return { success: true, message: 'Risk status updated successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Creates a mitigation action
 */
function createMitigationAction(actionData) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Mitigation Actions');

    if (!sheet) {
      return { success: false, error: 'Mitigation Actions sheet not found. Please setup risk register first.' };
    }

    const actionId = generateActionId(sheet);

    const actionRecord = [
      actionId,
      actionData.riskId,
      actionData.description,
      actionData.assignedTo,
      actionData.dueDate ? new Date(actionData.dueDate) : '',
      'Not Started',
      0,
      actionData.notes || '',
      new Date()
    ];

    sheet.appendRow(actionRecord);

    return { success: true, actionId: actionId, message: `Mitigation action "${actionId}" created successfully` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets mitigation actions for a risk
 */
function getMitigationActions(riskId) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Mitigation Actions');

    if (!sheet) {
      return { success: false, error: 'Mitigation Actions sheet not found' };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, actions: [] };
    }

    const headers = data[0];
    let actions = data.slice(1);

    if (riskId) {
      actions = actions.filter(row => row[1] === riskId);
    }

    const actionsList = actions
      .filter(row => row[0])
      .map(row => {
        const action = {};
        headers.forEach((header, index) => {
          action[header] = row[index];
        });
        return action;
      });

    return { success: true, actions: actionsList };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Updates mitigation action progress
 */
function updateActionProgress(actionId, progress, status) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Mitigation Actions');

    const data = sheet.getDataRange().getValues();
    const headers = data[0];

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === actionId) {
        const progressColIndex = headers.indexOf('Progress %') + 1;
        const statusColIndex = headers.indexOf('Status') + 1;

        sheet.getRange(i + 1, progressColIndex).setValue(progress / 100);
        if (status) {
          sheet.getRange(i + 1, statusColIndex).setValue(status);
        }
        break;
      }
    }

    return { success: true, message: 'Action progress updated successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets risk analysis summary
 */
function getRiskAnalysis() {
  try {
    const risksResult = getRisks();
    if (!risksResult.success) {
      return risksResult;
    }

    const risks = risksResult.risks;
    const analysis = {
      totalRisks: risks.length,
      activeRisks: risks.filter(r => r.Status === 'Active').length,
      criticalRisks: risks.filter(r => r['Risk Level'] === 'Critical').length,
      highRisks: risks.filter(r => r['Risk Level'] === 'High').length,
      mediumRisks: risks.filter(r => r['Risk Level'] === 'Medium').length,
      lowRisks: risks.filter(r => r['Risk Level'] === 'Low').length,
      closedRisks: risks.filter(r => r.Status === 'Closed').length,
      categoryBreakdown: {}
    };

    // Calculate category breakdown
    risks.forEach(risk => {
      const category = risk.Category;
      if (!analysis.categoryBreakdown[category]) {
        analysis.categoryBreakdown[category] = 0;
      }
      analysis.categoryBreakdown[category]++;
    });

    return { success: true, analysis: analysis };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Generates a risk report
 */
function generateRiskReport() {
  try {
    const analysisResult = getRiskAnalysis();
    if (!analysisResult.success) {
      return analysisResult;
    }

    const risksResult = getRisks();
    if (!risksResult.success) {
      return risksResult;
    }

    // Sort risks by risk score (descending)
    const sortedRisks = risksResult.risks.sort((a, b) => (b['Risk Score'] || 0) - (a['Risk Score'] || 0));
    const topRisks = sortedRisks.slice(0, 10); // Top 10 risks

    const report = {
      summary: analysisResult.analysis,
      topRisks: topRisks,
      overdueMitigations: getOverdueMitigations(),
      generatedAt: new Date()
    };

    return { success: true, report: report };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets overdue mitigation actions
 */
function getOverdueMitigations() {
  try {
    const actionsResult = getMitigationActions();
    if (!actionsResult.success) {
      return [];
    }

    const today = new Date();
    const overdueActions = actionsResult.actions.filter(action => {
      const dueDate = new Date(action['Due Date']);
      return dueDate < today && action.Status !== 'Completed';
    });

    return overdueActions;

  } catch (error) {
    console.error('Error getting overdue mitigations:', error);
    return [];
  }
}

/**
 * Updates all risk scores based on current impact and likelihood
 */
function updateRiskScores() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Risk Register');

    if (!sheet) {
      return { success: false, error: 'Risk Register sheet not found' };
    }

    // Force recalculation of formulas
    SpreadsheetApp.flush();

    return { success: true, message: 'Risk scores updated successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Helper functions
 */

/**
 * Returns the spreadsheet UI, or null when there is no UI context
 * (installable triggers, API executions). Callers must treat null as
 * "cannot ask the user".
 */
function getUiSafe_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    return null;
  }
}

/**
 * Guards setup routines that rebuild sheets from scratch.
 * Returns { proceed: boolean, message: string }. Setup is silent on first
 * run (nothing to lose). When sheets already hold data the user must
 * confirm; without a UI context we never destroy data.
 */
function confirmDestructiveSetup_(spreadsheet, sheetNames) {
  const populated = [];

  sheetNames.forEach(function(name) {
    const sheet = spreadsheet.getSheetByName(name);
    if (!sheet) return;
    const rows = sheet.getLastRow() - 1;
    if (rows > 0) {
      populated.push('• ' + name + ' — ' + rows + ' row' + (rows === 1 ? '' : 's'));
    }
  });

  if (populated.length === 0) {
    return { proceed: true, message: '' };
  }

  const ui = getUiSafe_();
  if (!ui) {
    return {
      proceed: false,
      message: 'Setup aborted: existing data was found and there is no UI ' +
        'available to confirm erasing it. Run Setup from the RiskGuard menu.'
    };
  }

  const response = ui.alert('Existing data will be erased',
    'Setup rebuilds these sheets from scratch. The following data will be ' +
    'permanently erased and replaced with sample rows:\n\n' +
    populated.join('\n') +
    '\n\nThis cannot be undone. Continue?',
    ui.ButtonSet.YES_NO);

  if (response !== ui.Button.YES) {
    return { proceed: false, message: 'Setup cancelled. No data was changed.' };
  }

  return { proceed: true, message: '' };
}

/**
 * Returns the next sequential record ID for a sheet.
 * Takes the highest suffix already present in the ID column and the highest
 * ever issued (persisted in document properties), then adds one — so an ID
 * is never reused, even after rows are deleted.
 */
function nextRecordId_(sheet, prefix, padding) {
  let max = 0;

  if (sheet && sheet.getLastRow() > 1) {
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      const id = String(values[i][0] || '');
      if (id.indexOf(prefix) === 0) {
        const n = parseInt(id.substring(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    }
  }

  const props = PropertiesService.getDocumentProperties();
  const key = 'RISKGUARD_SEQ_' + prefix;
  const issued = parseInt(props.getProperty(key) || '0', 10);
  if (!isNaN(issued) && issued > max) max = issued;

  const next = max + 1;
  props.setProperty(key, String(next));

  return prefix + String(next).padStart(padding, '0');
}

function generateRiskId(sheet) {
  return nextRecordId_(sheet, 'RSK', 3);
}

function generateActionId(sheet) {
  return nextRecordId_(sheet, 'ACT', 3);
}

function calculateRiskLevel(score) {
  if (score >= 15) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

/**
 * Menu action handlers
 */
function generateRiskReportMenu() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('Generate Risk Report',
    'Use the RiskGuard sidebar to generate comprehensive risk analysis reports.',
    ui.ButtonSet.OK);
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Menu wrapper for generateRiskReport.
 *
 * generateRiskReport is a sidebar API function: it hands a result object back to
 * google.script.run. Wired straight to a menu item that object went nowhere,
 * so clicking "Generate Risk Report" did nothing the user could see, including
 * when it failed. This reports the outcome either way.
 */
function generateRiskReportFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var result;

  try {
    result = generateRiskReport();
  } catch (error) {
    ui.alert('Generate Risk Report', 'That did not finish: ' + (error && error.message ? error.message : error), ui.ButtonSet.OK);
    return;
  }

  // A declined confirmation is the user's own answer, not something to report back at them.
  if (result && result.cancelled) return;

  if (result && result.success === false) {
    ui.alert('Generate Risk Report', String(result.error || result.message || 'That did not complete.'), ui.ButtonSet.OK);
    return;
  }

  var note = result && (result.message || result.summary);
  ui.alert('Generate Risk Report', String(note || 'Done.'), ui.ButtonSet.OK);
}

/**
 * Menu wrapper for updateRiskScores.
 *
 * updateRiskScores is a sidebar API function: it hands a result object back to
 * google.script.run. Wired straight to a menu item that object went nowhere,
 * so clicking "Update Risk Scores" did nothing the user could see, including
 * when it failed. This reports the outcome either way.
 */
function updateRiskScoresFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var result;

  try {
    result = updateRiskScores();
  } catch (error) {
    ui.alert('Update Risk Scores', 'That did not finish: ' + (error && error.message ? error.message : error), ui.ButtonSet.OK);
    return;
  }

  // A declined confirmation is the user's own answer, not something to report back at them.
  if (result && result.cancelled) return;

  if (result && result.success === false) {
    ui.alert('Update Risk Scores', String(result.error || result.message || 'That did not complete.'), ui.ButtonSet.OK);
    return;
  }

  var note = result && (result.message || result.summary);
  ui.alert('Update Risk Scores', String(note || 'Done.'), ui.ButtonSet.OK);
}

/**
 * Neutralises spreadsheet formula injection on the way into a cell.
 *
 * A cell whose value starts with = + - or @ is a formula, not text. Anything
 * that reached this add-on from outside — something typed into a form, pasted
 * from a spreadsheet, imported from a file — would otherwise be written as a
 * LIVE formula: =IMPORTXML(...) can post a neighbouring cell to another site,
 * and =HYPERLINK(...) puts a link in the sheet that its owner never wrote.
 *
 * A leading apostrophe tells Sheets to store the value as literal text. The
 * apostrophe is a formatting marker, not part of the value, so what the user
 * typed is what they read back.
 */
function sanitizeCellValue_(value) {
  if (typeof value !== 'string') {
    return value;
  }
  // A plain number, signed or not, cannot be a formula. Left alone so "-2"
  // stays a number rather than becoming text.
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value.trim())) {
    return value;
  }
  // The formula parser ignores leading whitespace, so look past it.
  if (/^\s*[=+\-@]/.test(value)) {
    return "'" + value;
  }
  return value;
}

/**
 * sanitizeCellValue_ across one row.
 */
function sanitizeRowValues_(row) {
  return (row || []).map(sanitizeCellValue_);
}
