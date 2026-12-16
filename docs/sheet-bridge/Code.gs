// OADL sheet bridge: lets the OADL API write order rows into this sheet.
//
// Paste this whole file into the orders sheet: Extensions > Apps Script,
// replace everything in Code.gs, save. Steps: docs/INTEGRATIONS.md, section 1,
// "Apps Script bridge".
//
// It runs as the sheet's owner, so it needs no Google Cloud project and no
// service account. It only answers requests that carry the secret saved in
// Project Settings > Script Properties as OADL_SECRET (32 or more
// characters), and it only touches the sheet it is pasted into.
//
// What it does, all by numeric tab id (the gid in the tab's address):
// - rowCount: the tab's number of rows, or null when there is no such tab.
// - readOrderIds: column A from row 2 down, as shown, without trailing blanks.
// - writeRow: one row from column A. Text cells are set to Plain text first,
//   so 07... phones and dd/mm/yyyy dates stay text, as the Sheets API's RAW
//   input does.
// - addRows: adds empty rows at the end of the tab.
//
// Answers are JSON: {ok: true, result} or {ok: false, code}. Errors never
// include cell contents; details go to this script's Executions log only.

var MIN_SECRET_LENGTH = 32;
var COLUMNS = 9; // A to I
var MAX_ADD_ROWS = 10000;
var LOCK_WAIT_MS = 20000;

function doGet() {
  // Opening the address in a browser shows this, so the deployment can be
  // checked without sending any data.
  return answer_({ ok: true, result: 'OADL sheet bridge is running' });
}

function doPost(e) {
  var request;
  try {
    request = JSON.parse((e && e.postData && e.postData.contents) || '');
  } catch (err) {
    return answer_({ ok: false, code: 'bad_request' });
  }
  if (!request || typeof request !== 'object') {
    return answer_({ ok: false, code: 'bad_request' });
  }

  var stored = PropertiesService.getScriptProperties().getProperty('OADL_SECRET');
  if (!stored || stored.length < MIN_SECRET_LENGTH) {
    return answer_({ ok: false, code: 'not_set_up' });
  }
  if (typeof request.secret !== 'string' || !sameText_(request.secret, stored)) {
    return answer_({ ok: false, code: 'forbidden' });
  }

  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet || spreadsheet.getId() !== request.spreadsheetId) {
    return answer_({ ok: false, code: 'wrong_sheet' });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) {
    return answer_({ ok: false, code: 'busy' });
  }
  try {
    return answer_(run_(spreadsheet, request));
  } catch (err) {
    console.error('OADL sheet bridge failed: ' + (err && err.message));
    return answer_({ ok: false, code: 'error' });
  } finally {
    lock.releaseLock();
  }
}

function run_(spreadsheet, request) {
  if (!isWhole_(request.tabId, 0)) return { ok: false, code: 'bad_request' };
  var sheet = gridTab_(spreadsheet, request.tabId);

  if (request.op === 'rowCount') {
    return { ok: true, result: sheet ? sheet.getMaxRows() : null };
  }
  if (!sheet) return { ok: false, code: 'bad_request' };

  if (request.op === 'readOrderIds') {
    var maxRows = sheet.getMaxRows();
    if (maxRows < 2) return { ok: true, result: [] };
    var shown = sheet.getRange(2, 1, maxRows - 1, 1).getDisplayValues();
    var ids = shown.map(function (row) {
      return String(row[0]).trim();
    });
    while (ids.length > 0 && ids[ids.length - 1] === '') ids.pop();
    return { ok: true, result: ids };
  }

  if (request.op === 'writeRow') {
    var cells = request.cells;
    if (!isWhole_(request.rowIndex, 1) || !Array.isArray(cells)) {
      return { ok: false, code: 'bad_request' };
    }
    if (cells.length < 1 || cells.length > COLUMNS) {
      return { ok: false, code: 'bad_request' };
    }
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var isText = typeof cell === 'string';
      var isNumber = typeof cell === 'number' && isFinite(cell);
      if (!isText && !isNumber) return { ok: false, code: 'bad_request' };
    }
    var row = request.rowIndex + 1; // rowIndex is zero-based, getRange is not
    if (row > sheet.getMaxRows()) return { ok: false, code: 'bad_request' };
    var textCells = [];
    for (var j = 0; j < cells.length; j++) {
      if (typeof cells[j] === 'string') {
        textCells.push(sheet.getRange(row, j + 1).getA1Notation());
      }
    }
    // "@" is the Plain text number format: typed text is kept as it is.
    if (textCells.length > 0) sheet.getRangeList(textCells).setNumberFormat('@');
    sheet.getRange(row, 1, 1, cells.length).setValues([cells]);
    return { ok: true, result: null };
  }

  if (request.op === 'addRows') {
    if (!isWhole_(request.count, 1) || request.count > MAX_ADD_ROWS) {
      return { ok: false, code: 'bad_request' };
    }
    sheet.insertRowsAfter(sheet.getMaxRows(), request.count);
    return { ok: true, result: null };
  }

  return { ok: false, code: 'bad_request' };
}

function gridTab_(spreadsheet, tabId) {
  var sheets = spreadsheet.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() === tabId) {
      // A chart sheet has no rows to write to.
      return sheets[i].getType() === SpreadsheetApp.SheetType.GRID ? sheets[i] : null;
    }
  }
  return null;
}

function isWhole_(value, min) {
  return typeof value === 'number' && Math.floor(value) === value && value >= min;
}

// Compares every character, so the time taken does not show how much of a
// wrong secret was right.
function sameText_(a, b) {
  var diff = a.length ^ b.length;
  for (var i = 0; i < b.length; i++) {
    diff |= (i < a.length ? a.charCodeAt(i) : 0) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function answer_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
