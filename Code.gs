/**
 * ==============================================================================
 * DANTEWADA APAAR PENDING SURVEY PORTAL - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ==============================================================================
 * 
 * यह स्क्रिप्ट आपके Google Sheet को एक शक्तिशाली API और बैकएंड में बदल देती है।
 * इसके माध्यम से वेब पोर्टल सीधे आपकी Google Sheet से रियल-टाइम डेटा पढ़ेगा (GET)
 * और सर्वे का डेटा (Aadhaar Provided, Verified, Reason) सीधे शीट में सेव करेगा (POST)।
 *
 * COLUMNS MATCHED (चित्र के अनुसार):
 * A: Block Name
 * B: School Name
 * C: UDISE Code
 * D: CLUSTER NAME
 * E: School Management
 * F: School Category
 * G: Class
 * H: Section
 * I: Student PEN
 * J: Student Name
 * K: Is AADHAAR Provided
 * L: Is AADHAAR Verified
 * M: Reason For Not Generated Apaar Id
 * ==============================================================================
 */

// शीट का नाम (आपकी शीट के टैब का नाम: "APAAR Pending Status Report" या "Sheet1")
var SHEET_NAME = "APAAR Pending Status Report";

/**
 * Google Sheets मेन्यू में 'APAAR Survey' ऑप्शन जोड़ना
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu("📋 APAAR Survey Portal")
    .addItem("📊 सर्वे स्थिति देखें (Check Survey Stats)", "showSurveyStats")
    .addItem("⚙️ हेडर की जांच करें (Verify Column Headers)", "verifyHeaders")
    .addSeparator()
    .addItem("⚡ 1-Click: सभी नए सर्वे कॉलम जोड़ें (Auto Add All Survey Columns)", "autoAddSurveyColumns")
    .addItem("📅 जन्मतिथि (DOB) फॉर्मेट ठीक करें (DD/MM/YYYY)", "fixExistingDobFormats")
    .addToUi();
}

/**
 * Date/DOB मान को हमेशा DD/MM/YYYY टेक्स्ट फॉर्मेट में बदलता है
 */
function formatDobValue(val) {
  if (val === null || val === undefined || val === "") return "";
  var tz = Session.getScriptTimeZone() || "Asia/Kolkata";
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, "dd/MM/yyyy");
  }
  if (typeof val === "number" && val >= 10000 && val <= 80000) {
    var serialDate = new Date(Date.UTC(1899, 11, 30) + Math.floor(val) * 86400000);
    return Utilities.formatDate(serialDate, "UTC", "dd/MM/yyyy");
  }
  var raw = String(val).trim();
  if (!raw) return "";

  if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
    var serial = Number(raw);
    if (serial >= 10000 && serial <= 80000) {
      var serialDateStr = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
      return Utilities.formatDate(serialDateStr, "UTC", "dd/MM/yyyy");
    }
  }

  var slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s.*)?$/);
  if (slashMatch) {
    var first = Number(slashMatch[1]);
    var second = Number(slashMatch[2]);
    var isMonthFirst = second > 12 && first <= 12;
    var day = ("0" + (isMonthFirst ? second : first)).slice(-2);
    var month = ("0" + (isMonthFirst ? first : second)).slice(-2);
    return day + "/" + month + "/" + slashMatch[3];
  }

  if (/^\d{4}-\d{1,2}-\d{1,2}T.+(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    var parsedIso = new Date(raw);
    if (!isNaN(parsedIso.getTime())) {
      return Utilities.formatDate(parsedIso, tz, "dd/MM/yyyy");
    }
  }

  var isoMatch = raw.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return ("0" + isoMatch[3]).slice(-2) + "/" + ("0" + isoMatch[2]).slice(-2) + "/" + isoMatch[1];
  }

  var jsMatch = raw.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})\b/);
  if (jsMatch) {
    if (/\b(?:GMT|UTC)[+-]\d{4}\b/i.test(raw)) {
      var parsedJs = new Date(raw);
      if (!isNaN(parsedJs.getTime())) {
        return Utilities.formatDate(parsedJs, tz, "dd/MM/yyyy");
      }
    }
    var months = {
      jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
      jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
    };
    var m = months[jsMatch[1].toLowerCase()];
    if (m) {
      return ("0" + jsMatch[2]).slice(-2) + "/" + m + "/" + jsMatch[3];
    }
  }

  var dmyTextMatch = raw.match(/^(\d{1,2})[\s\/\-]+([A-Za-z]{3,})[\s\/\-]+(\d{4})$/);
  if (dmyTextMatch) {
    var monthsMap = {
      jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
      jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
    };
    var mText = monthsMap[dmyTextMatch[2].slice(0, 3).toLowerCase()];
    if (mText) {
      return ("0" + dmyTextMatch[1]).slice(-2) + "/" + mText + "/" + dmyTextMatch[3];
    }
  }

  return raw;
}

/**
 * GET Request Handler - वेब पोर्टल को सभी छात्रों का डेटा JSON में भेजता है
 */
function doGet(e) {
  try {
    var params = e ? e.parameter : {};
    var action = params.action || "getStudents";

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];

    // अगर नए सर्वे कॉलम ऑटो-सेटअप करने हों
    if (action === "setupColumns" || action === "addColumns") {
      var setupRes = setupSurveyColumns(sheet);
      return sendJsonResponse({
        success: true,
        message: "Columns setup completed",
        added: setupRes.added,
        totalColumns: setupRes.totalCols
      });
    }

    // अगर केवल आँकड़े (Stats) चाहिए
    if (action === "stats") {
      return sendJsonResponse(getStats(sheet));
    }

    // Operators शीट से सभी अधिकृत ऑपरेटर्स की सूची प्राप्त करें
    if (action === "getOperators") {
      return sendJsonResponse(getOperatorsList(ss));
    }

    // सभी छात्रों की सूची प्राप्त करें
    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return sendJsonResponse({ success: true, count: 0, students: [] });
    }

    var headers = data[0].map(function(h) { return String(h).trim(); });
    
    // कॉलम इंडेक्स का पता लगाना
    var colMap = getColumnMapping(headers);

    var students = [];
    var filterBlock = params.block ? String(params.block).trim().toUpperCase() : null;
    var filterCluster = params.cluster ? String(params.cluster).trim().toUpperCase() : null;
    var filterUdise = params.udise ? String(params.udise).trim() : null;

    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      var pen = String(row[colMap.studentPen] || "").trim();
      
      // खाली लाइन छोड़ें
      if (!pen && !row[colMap.studentName]) continue;

      var block = String(row[colMap.blockName] || "").trim();
      var cluster = String(row[colMap.clusterName] || "").trim();
      var udise = String(row[colMap.udiseCode] || "").trim();

      // फ़िल्टर लागू करें
      if (filterUdise && udise !== filterUdise) continue;
      if (filterBlock && block.toUpperCase() !== filterBlock) continue;
      if (filterCluster && cluster.toUpperCase() !== filterCluster) continue;

      var isAadhaarProvided = String(row[colMap.isAadhaarProvided] || "").trim();
      var isAadhaarVerified = String(row[colMap.isAadhaarVerified] || "").trim();
      var reason = String(row[colMap.reason] || "").trim();
      var isApaarGen = colMap.isApaarGenerated !== -1 && colMap.isApaarGenerated !== undefined ? String(row[colMap.isApaarGenerated] || "").trim() : "";

      var studentNameAadhaar = colMap.studentNameAadhaar !== -1 ? String(row[colMap.studentNameAadhaar] || "").trim() : "";
      var dobMarksheetVal = colMap.dobMarksheet !== -1 ? formatDobValue(row[colMap.dobMarksheet]) : "";
      var dobAadhaarVal = colMap.dobAadhaar !== -1 ? formatDobValue(row[colMap.dobAadhaar]) : "";
      var fatherNameVal = colMap.fatherName !== -1 ? String(row[colMap.fatherName] || "").trim() : "";
      var docsAvailableVal = colMap.documentsAvailable !== -1 ? String(row[colMap.documentsAvailable] || "").trim() : "";

      var isCompleted = Boolean(isAadhaarProvided || isAadhaarVerified || reason || isApaarGen);
      var isIncompleteReSurvey = isCompleted && isApaarGen !== "YES" && !reason &&
        (!studentNameAadhaar || !dobMarksheetVal || !dobAadhaarVal || !fatherNameVal || !docsAvailableVal);
      var resolvedSurveyStatus = isIncompleteReSurvey ? "FOLLOW-UP REQUIRED" : (isCompleted ? "SURVEY COMPLETED" : "PENDING");

      students.push({
        rowIndex: i + 1, // 1-based sheet row
        id: pen || "ROW_" + (i + 1),
        block_name: block,
        school_name: String(row[colMap.schoolName] || "").trim(),
        udise_code: String(row[colMap.udiseCode] || "").trim(),
        sankul_name: cluster,
        cluster_name: cluster,
        school_management: String(row[colMap.schoolManagement] || "").trim(),
        school_category: String(row[colMap.schoolCategory] || "").trim(),
        class_name: String(row[colMap.className] || "").trim(),
        section: String(row[colMap.section] || "").trim(),
        student_pen_number: pen,
        pen_number: pen,
        student_name_marksheet: String(row[colMap.studentName] || "").trim(),
        student_name_aadhaar: studentNameAadhaar,
        name_match_status: colMap.nameMatchStatus !== -1 ? String(row[colMap.nameMatchStatus] || "").trim() : "",
        dob_marksheet: dobMarksheetVal,
        dob_aadhaar: dobAadhaarVal,
        dob_match_status: colMap.dobMatchStatus !== -1 ? String(row[colMap.dobMatchStatus] || "").trim() : "",
        father_name: fatherNameVal,
        district_name: colMap.districtName !== -1 ? String(row[colMap.districtName] || "").trim() : "",
        student_district: colMap.districtName !== -1 ? String(row[colMap.districtName] || "").trim() : "",
        documents_available: docsAvailableVal,
        is_aadhaar_provided: isAadhaarProvided,
        is_aadhaar_verified: isAadhaarVerified,
        is_apaar_generated: isApaarGen,
        apaar_pending_reason: reason,
        operator_remark: colMap.operatorRemark !== -1 ? String(row[colMap.operatorRemark] || "").trim() : "",
        operator_name: colMap.operatorName !== -1 ? String(row[colMap.operatorName] || "").trim() : "",
        operator_id: colMap.operatorId !== -1 ? String(row[colMap.operatorId] || "").trim() : "",
        operator_remark_date: colMap.operatorRemarkDate !== -1 ? String(row[colMap.operatorRemarkDate] || "").trim() : "",
        survey_status: resolvedSurveyStatus
      });
    }

    return sendJsonResponse({
      success: true,
      totalRecords: students.length,
      students: students
    });

  } catch (error) {
    return sendJsonResponse({
      success: false,
      error: error.toString()
    });
  }
}

/**
 * POST Request Handler - वेब पोर्टल से आए सर्वे डेटा को Google Sheet में सेव करता है
 */
function doPost(e) {
  // मल्टी-यूजर लॉकिंग ताकि एक साथ कई लोग सेव करें तो डेटा ओवरराइट न हो
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000); // 15 सेकंड तक लॉक प्रतीक्षा
  } catch (err) {
    return sendJsonResponse({ success: false, error: "सर्वर व्यस्त है, कृपया पुनः प्रयास करें (Lock Timeout)" });
  }

  try {
    var contents = e.postData ? e.postData.contents : "";
    var body = {};
    try {
      body = JSON.parse(contents);
    } catch (parseErr) {
      body = e.parameter || {};
    }

    var action = body.action || "updateSurvey";
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];

    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      lock.releaseLock();
      return sendJsonResponse({ success: false, error: "शीट में कोई डेटा नहीं है।" });
    }

    var headers = data[0].map(function(h) { return String(h).trim(); });
    var colMap = getColumnMapping(headers);

    // यदि बल्क अपडेट (Bulk Updates) है
    if (action === "bulkUpdate" && Array.isArray(body.updates)) {
      var updatedCount = 0;
      var penRowIndexMap = {};
      for (var r = 1; r < data.length; r++) {
        var p = String(data[r][colMap.studentPen] || "").trim();
        if (p) penRowIndexMap[p] = r + 1; // 1-indexed
      }

      body.updates.forEach(function(item) {
        var rowNum = penRowIndexMap[String(item.studentPen).trim()];
        if (rowNum) {
          if (item.isAadhaarProvided !== undefined) sheet.getRange(rowNum, colMap.isAadhaarProvided + 1).setValue(item.isAadhaarProvided);
          if (item.isAadhaarVerified !== undefined) sheet.getRange(rowNum, colMap.isAadhaarVerified + 1).setValue(item.isAadhaarVerified);
          if (item.reason !== undefined) sheet.getRange(rowNum, colMap.reason + 1).setValue(item.reason);
          updatedCount++;
        }
      });

      SpreadsheetApp.flush();
      lock.releaseLock();
      return sendJsonResponse({ success: true, updatedCount: updatedCount, message: updatedCount + " रिकॉर्ड सफलतापूर्वक सहेजे गए।" });
    }

    // एकल छात्र का सर्वे सेव करना (Single Survey Update)
    var studentPen = String(body.studentPen || body.student_pen_number || "").trim();
    var rowIndex = body.rowIndex ? parseInt(body.rowIndex) : null;

    var targetRow = null;

    // 1. PEN नंबर से सर्च करें
    if (studentPen) {
      for (var i = 1; i < data.length; i++) {
        var currentPen = String(data[i][colMap.studentPen] || "").trim();
        if (currentPen === studentPen) {
          targetRow = i + 1;
          break;
        }
      }
    }

    // 2. यदि PEN नहीं मिला लेकिन rowIndex भेजा गया था
    if (!targetRow && rowIndex && rowIndex >= 2 && rowIndex <= data.length) {
      targetRow = rowIndex;
    }

    if (!targetRow) {
      lock.releaseLock();
      return sendJsonResponse({ success: false, error: "छात्र का PEN (" + studentPen + ") शीट में नहीं मिला।" });
    }

    // UDISE सुरक्षा जांच (Security Check: Ensure student belongs to school's UDISE)
    var reqUdise = String(body.udiseCode || body.udise_code || body.udise || "").trim();
    if (reqUdise) {
      var rowUdise = String(data[targetRow - 1][colMap.udiseCode] || "").trim();
      if (rowUdise && rowUdise !== reqUdise) {
        lock.releaseLock();
        return sendJsonResponse({
          success: false,
          error: "सुरक्षा उल्लंघन (Unauthorized): यह छात्र आपके स्कूल (UDISE: " + reqUdise + ") का नहीं है।"
        });
      }
    }

    // कॉलम K, L, M में मान लिखें
    var isProvided = body.isAadhaarProvided !== undefined ? body.isAadhaarProvided : body.is_aadhaar_provided;
    var isVerified = body.isAadhaarVerified !== undefined ? body.isAadhaarVerified : body.is_aadhaar_verified;
    var reasonVal = body.reason !== undefined ? body.reason : body.apaar_pending_reason;

    if (isProvided !== undefined) {
      sheet.getRange(targetRow, colMap.isAadhaarProvided + 1).setValue(isProvided);
    }
    if (isVerified !== undefined) {
      sheet.getRange(targetRow, colMap.isAadhaarVerified + 1).setValue(isVerified);
    }
    if (reasonVal !== undefined) {
      sheet.getRange(targetRow, colMap.reason + 1).setValue(reasonVal);
    }

    // ऑटो-कॉलम क्रिएशन हेल्पर (अगर शीट में कॉलम नहीं है तो खुद बना देगा)
    function getOrCreateCol(colKey, defaultHeader) {
      if (colMap[colKey] !== -1 && colMap[colKey] !== undefined) {
        return colMap[colKey] + 1;
      }
      var newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue(defaultHeader).setFontWeight("bold");
      colMap[colKey] = newCol - 1;
      return newCol;
    }

    // नए सर्वे फ़ील्ड्स (Name, DOB, Father Name, District, Documents Availability)
    var aadhaarName = body.studentNameAadhaar !== undefined ? body.studentNameAadhaar : body.student_name_aadhaar;
    if (aadhaarName !== undefined && aadhaarName !== "") {
      var colIdx = getOrCreateCol("studentNameAadhaar", "Aadhaar Name");
      sheet.getRange(targetRow, colIdx).setValue(aadhaarName);
    }

    var nameMatch = body.nameMatchStatus !== undefined ? body.nameMatchStatus : body.name_match_status;
    if (nameMatch !== undefined && nameMatch !== "") {
      var colIdx = getOrCreateCol("nameMatchStatus", "Name Match Status");
      sheet.getRange(targetRow, colIdx).setValue(nameMatch);
    }

    var dobM = body.dobMarksheet !== undefined ? body.dobMarksheet : body.dob_marksheet;
    if (dobM !== undefined && dobM !== "") {
      var colIdx = getOrCreateCol("dobMarksheet", "DOB Marksheet");
      var dobMRange = sheet.getRange(targetRow, colIdx);
      dobMRange.setNumberFormat("@");
      dobMRange.setValue(formatDobValue(dobM));
    }

    var dobA = body.dobAadhaar !== undefined ? body.dobAadhaar : body.dob_aadhaar;
    if (dobA !== undefined && dobA !== "") {
      var colIdx = getOrCreateCol("dobAadhaar", "DOB Aadhaar");
      var dobARange = sheet.getRange(targetRow, colIdx);
      dobARange.setNumberFormat("@");
      dobARange.setValue(formatDobValue(dobA));
    }

    var dobMatch = body.dobMatchStatus !== undefined ? body.dobMatchStatus : body.dob_match_status;
    if (dobMatch !== undefined && dobMatch !== "") {
      var colIdx = getOrCreateCol("dobMatchStatus", "DOB Match Status");
      sheet.getRange(targetRow, colIdx).setValue(dobMatch);
    }

    var father = body.fatherName !== undefined ? body.fatherName : body.father_name;
    if (father !== undefined && father !== "") {
      var colIdx = getOrCreateCol("fatherName", "Father Name");
      sheet.getRange(targetRow, colIdx).setValue(father);
    }

    var district = body.districtName !== undefined ? body.districtName : (body.student_district || body.district_name);
    if (district !== undefined && district !== "") {
      var colIdx = getOrCreateCol("districtName", "District Name");
      sheet.getRange(targetRow, colIdx).setValue(district);
    }

    var docAvail = body.documentsAvailable !== undefined ? body.documentsAvailable : body.documents_available;
    if (docAvail !== undefined && docAvail !== "") {
      var colIdx = getOrCreateCol("documentsAvailable", "Documents Available");
      sheet.getRange(targetRow, colIdx).setValue(docAvail);
    }

    var isApaarGen = body.isApaarGenerated !== undefined ? body.isApaarGenerated : body.is_apaar_generated;
    if (isApaarGen !== undefined && isApaarGen !== "") {
      var colIdx = getOrCreateCol("isApaarGenerated", "क्या विद्यार्थी की APAAR ID बन गई है?");
      sheet.getRange(targetRow, colIdx).setValue(isApaarGen);
    }

    var opRemark = body.operatorRemark !== undefined ? body.operatorRemark : body.operator_remark;
    if (opRemark !== undefined && opRemark !== "") {
      var colIdx = getOrCreateCol("operatorRemark", "Operator Remark");
      sheet.getRange(targetRow, colIdx).setValue(opRemark);
    }

    var opName = body.operatorName !== undefined ? body.operatorName : body.operator_name;
    if (opName !== undefined && opName !== "") {
      var colIdx = getOrCreateCol("operatorName", "Operator Name");
      sheet.getRange(targetRow, colIdx).setValue(opName);
    }

    var opId = body.operatorId !== undefined ? body.operatorId : body.operator_id;
    if (opId !== undefined && opId !== "") {
      var colIdx = getOrCreateCol("operatorId", "Operator ID");
      sheet.getRange(targetRow, colIdx).setValue(opId);
    }

    var opDate = body.operatorRemarkDate !== undefined ? body.operatorRemarkDate : body.operator_remark_date;
    if (opDate !== undefined && opDate !== "") {
      var colIdx = getOrCreateCol("operatorRemarkDate", "Operator Remark Date");
      sheet.getRange(targetRow, colIdx).setValue(opDate);
    }

    SpreadsheetApp.flush();
    lock.releaseLock();

    return sendJsonResponse({
      success: true,
      message: "सर्वेक्षण सफलतापूर्वक सहेजा गया! (Saved)",
      studentPen: studentPen,
      rowUpdated: targetRow
    });

  } catch (error) {
    lock.releaseLock();
    return sendJsonResponse({ success: false, error: error.toString() });
  }
}

/**
 * कॉलम मैपिंग फ़ंक्शन - हेडर के नाम या क्रम से कॉलम इंडेक्स निर्धारित करता है
 */
function getColumnMapping(headers) {
  // डिफ़ॉल्ट इंडेक्स (0-based) चित्र के अनुसार:
  // A=0, B=1, C=2, D=3, E=4, F=5, G=6, H=7, I=8, J=9, K=10, L=11, M=12
  var map = {
    blockName: 0,
    schoolName: 1,
    udiseCode: 2,
    clusterName: 3,
    schoolManagement: 4,
    schoolCategory: 5,
    className: 6,
    section: 7,
    studentPen: 8,
    studentName: 9,
    isAadhaarProvided: 10,
    isAadhaarVerified: 11,
    reason: 12,
    studentNameAadhaar: -1,
    nameMatchStatus: -1,
    dobMarksheet: -1,
    dobAadhaar: -1,
    dobMatchStatus: -1,
    fatherName: -1,
    districtName: -1,
    documentsAvailable: -1,
    operatorRemark: -1,
    operatorName: -1,
    operatorId: -1,
    operatorRemarkDate: -1,
    isApaarGenerated: 20 // Default Fallback to Column U (21st col = index 20)
  };

  // हेडर के नाम से डायनेमिक मैचिंग
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i].toLowerCase().replace(/\s+/g, " ");

    // 1. सर्वोच्च प्राथमिकता: क्या विद्यार्थी की APAAR ID बन गई है? (Column U)
    if (
      h.indexOf("apaar generated") !== -1 ||
      h.indexOf("apaar id generated") !== -1 ||
      h.indexOf("apaar बन गई") !== -1 ||
      h.indexOf("apaar id बन गई") !== -1 ||
      h.indexOf("अपार आईडी बन गई") !== -1 ||
      h.indexOf("अपार बन गई") !== -1 ||
      h.indexOf("विद्यार्थी की apaar") !== -1 ||
      h.indexOf("विद्यार्थी की अपार") !== -1 ||
      h.indexOf("क्या विद्यार्थी की apaar") !== -1 ||
      h.indexOf("क्या विद्यार्थी की अपार") !== -1 ||
      h.indexOf("apaar id बन गई है") !== -1 ||
      h.indexOf("is apaar") !== -1 ||
      h.indexOf("apaar id") !== -1 ||
      h.indexOf("apaar_id") !== -1
    ) {
      map.isApaarGenerated = i;
    }
    else if (h.indexOf("block") !== -1) map.blockName = i;
    else if (h.indexOf("school name") !== -1) map.schoolName = i;
    else if (h.indexOf("udise") !== -1) map.udiseCode = i;
    else if (h.indexOf("cluster") !== -1 || h.indexOf("संकुल") !== -1) map.clusterName = i;
    else if (h.indexOf("management") !== -1) map.schoolManagement = i;
    else if (h.indexOf("category") !== -1) map.schoolCategory = i;
    else if (h === "class" || h.indexOf("कक्षा") !== -1) map.className = i;
    else if (h === "section" || h.indexOf("वर्ग") !== -1) map.section = i;
    else if (h.indexOf("pen") !== -1) map.studentPen = i;
    else if (h.indexOf("name match") !== -1 || h.indexOf("नाम मिलान") !== -1) map.nameMatchStatus = i;
    else if (h.indexOf("aadhaar") !== -1 && (h.indexOf("name") !== -1 || h.indexOf("नाम") !== -1)) map.studentNameAadhaar = i;
    else if (h.indexOf("student name") !== -1 || h.indexOf("विद्यार्थी का नाम") !== -1 || (h.indexOf("विद्यार्थी") !== -1 && h.indexOf("apaar") === -1 && h.indexOf("अपार") === -1)) map.studentName = i;
    else if (h.indexOf("dob match") !== -1 || h.indexOf("जन्मतिथि मिलान") !== -1) map.dobMatchStatus = i;
    else if ((h.indexOf("dob") !== -1 || h.indexOf("जन्म") !== -1) && h.indexOf("aadhaar") !== -1) map.dobAadhaar = i;
    else if ((h.indexOf("dob") !== -1 || h.indexOf("जन्म") !== -1) && h.indexOf("marksheet") !== -1) map.dobMarksheet = i;
    else if (h.indexOf("father") !== -1 || h.indexOf("पिता") !== -1) map.fatherName = i;
    else if (h.indexOf("district") !== -1 || h.indexOf("जिला") !== -1) map.districtName = i;
    else if (h.indexOf("document") !== -1 || h.indexOf("दस्तावेज") !== -1 || h.indexOf("दस्तावेज़") !== -1) map.documentsAvailable = i;
    else if (h.indexOf("provided") !== -1) map.isAadhaarProvided = i;
    else if (h.indexOf("verified") !== -1) map.isAadhaarVerified = i;
    else if (h.indexOf("operator remark date") !== -1) map.operatorRemarkDate = i;
    else if (h.indexOf("operator remark") !== -1) map.operatorRemark = i;
    else if (h.indexOf("operator name") !== -1) map.operatorName = i;
    else if (h.indexOf("operator id") !== -1) map.operatorId = i;
    else if (h.indexOf("reason") !== -1 || h.indexOf("कारण") !== -1) map.reason = i;
  }

  return map;
}

/**
 * "Operators" शीट से सभी ऑपरेटर विवरण (S.NO., BLOCK NAME, CLUSTER NAME, OPERATOR NAME, User ID) पढ़ता है
 */
function getOperatorsList(ss) {
  var sheet = ss.getSheetByName("Operators") || ss.getSheetByName("operators");
  if (!sheet) {
    var allSheets = ss.getSheets();
    for (var s = 0; s < allSheets.length; s++) {
      if (allSheets[s].getName().toLowerCase().trim() === "operators") {
        sheet = allSheets[s];
        break;
      }
    }
  }

  if (!sheet) {
    return { success: false, error: '"Operators" शीट नहीं मिली।', operators: [] };
  }

  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    return { success: true, operators: [] };
  }

  // शीर्षक पंक्ति (Title banner जैसे Row 1) को छोड़कर वास्तविक Header Row खोजें
  var headerRowIdx = 0;
  var maxScanRows = Math.min(5, data.length);
  for (var rowScan = 0; rowScan < maxScanRows; rowScan++) {
    var normalizedRow = data[rowScan].map(function(cell) {
      return String(cell).replace(/\s+/g, " ").trim().toLowerCase();
    });
    var hasOpHeader = normalizedRow.some(function(h) {
      return h === "operator name" || h === "user id" || h === "operator id" || h === "block name" || h === "cluster name";
    });
    var hasBasicHeader = normalizedRow.some(function(h) { return h === "name"; }) &&
      normalizedRow.some(function(h) { return h === "id"; });
    if (hasOpHeader || hasBasicHeader) {
      headerRowIdx = rowScan;
      break;
    }
  }

  var headers = data[headerRowIdx].map(function(h) {
    return String(h).replace(/\s+/g, " ").trim().toLowerCase();
  });

  var sNoIdx = -1;
  var blockIdx = -1;
  var clusterIdx = -1;
  var nameIdx = -1;
  var idIdx = -1;

  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    if (!h) continue;
    if (h === "s.no." || h === "s.no" || h === "sno" || h === "sr.no" || h === "sr no") {
      sNoIdx = i;
    } else if (h === "block name" || h === "block" || h.indexOf("block") !== -1) {
      blockIdx = i;
    } else if (h === "cluster name" || h === "cluster" || h.indexOf("cluster") !== -1 || h.indexOf("sankul") !== -1) {
      clusterIdx = i;
    } else if (h === "operator name" || h === "name") {
      nameIdx = i;
    } else if (h === "user id" || h === "operator id" || h === "station id" || h === "id") {
      idIdx = i;
    }
  }

  // Fallback अगर exact match न मिले
  if (nameIdx === -1) {
    for (var j = 0; j < headers.length; j++) {
      if (headers[j].indexOf("name") !== -1 && headers[j].indexOf("block") === -1 && headers[j].indexOf("cluster") === -1) {
        nameIdx = j;
        break;
      }
    }
  }
  if (idIdx === -1) {
    for (var k = 0; k < headers.length; k++) {
      if (headers[k].indexOf("id") !== -1) {
        idIdx = k;
        break;
      }
    }
  }
  if (nameIdx === -1) nameIdx = 0;
  if (idIdx === -1) idIdx = 1;

  var operators = [];
  for (var r = headerRowIdx + 1; r < data.length; r++) {
    var name = String(data[r][nameIdx] || "").trim();
    var id = String(data[r][idIdx] || "").trim();
    if (!name || !id) continue;
    operators.push({
      sNo: sNoIdx !== -1 ? String(data[r][sNoIdx] || "").trim() : "",
      blockName: blockIdx !== -1 ? String(data[r][blockIdx] || "").trim() : "",
      clusterName: clusterIdx !== -1 ? String(data[r][clusterIdx] || "").trim() : "",
      name: name,
      id: id
    });
  }

  return { success: true, count: operators.length, operators: operators };
}

/**
 * सर्वे स्टैट्स सारांश
 */
function getStats(sheet) {
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { total: 0, completed: 0, pending: 0 };

  var headers = data[0].map(function(h) { return String(h).trim(); });
  var colMap = getColumnMapping(headers);

  var total = 0;
  var completed = 0;
  var apaarGenerated = 0;

  for (var i = 1; i < data.length; i++) {
    var pen = data[i][colMap.studentPen];
    if (!pen && !data[i][colMap.studentName]) continue;
    total++;

    var isProvided = String(data[i][colMap.isAadhaarProvided] || "").trim();
    var isVerified = String(data[i][colMap.isAadhaarVerified] || "").trim();
    var reason = String(data[i][colMap.reason] || "").trim();
    var isApaar = (colMap.isApaarGenerated !== -1 && colMap.isApaarGenerated !== undefined) ? String(data[i][colMap.isApaarGenerated] || "").trim().toUpperCase() : "";

    if (isProvided || isVerified || reason || isApaar) {
      completed++;
    }

    if (isApaar === "YES" || reason === "APAAR ID बन गई है") {
      apaarGenerated++;
    }
  }

  return {
    totalStudents: total,
    surveyCompleted: completed,
    surveyPending: total - completed,
    apaarGenerated: apaarGenerated,
    completionPercentage: total > 0 ? ((completed / total) * 100).toFixed(1) + "%" : "0%"
  };
}

/**
 * शीट में पहले से मौजूद गलत DOB फॉर्मेट (Date object या GMT+0530 टेक्स्ट) को DD/MM/YYYY टेक्स्ट में बदलता है
 */
function fixExistingDobFormats() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return;

  var colMap = getColumnMapping(data[0]);
  var dobCols = [colMap.dobMarksheet, colMap.dobAadhaar].filter(function(idx) {
    return idx !== -1 && idx !== undefined;
  });
  if (dobCols.length === 0) {
    SpreadsheetApp.getUi().alert("शीट में DOB Marksheet या DOB Aadhaar कॉलम नहीं मिला।");
    return;
  }

  var fixedCount = 0;
  for (var c = 0; c < dobCols.length; c++) {
    var colIndex = dobCols[c];
    var colNum = colIndex + 1;
    var range = sheet.getRange(2, colNum, data.length - 1, 1);
    var values = range.getValues();
    var updated = false;

    for (var r = 0; r < values.length; r++) {
      var orig = values[r][0];
      if (orig !== "" && orig !== null && orig !== undefined) {
        var formatted = formatDobValue(orig);
        if (formatted !== String(orig)) {
          values[r][0] = formatted;
          fixedCount++;
          updated = true;
        }
      }
    }

    range.setNumberFormat("@");
    if (updated) {
      range.setValues(values);
    }
  }

  SpreadsheetApp.flush();
  SpreadsheetApp.getUi().alert("✅ कुल " + fixedCount + " जन्मतिथि (DOB) सेल को DD/MM/YYYY टेक्स्ट फॉर्मेट में ठीक किया गया!");
}

/**
 * Google Sheets UI में स्थिति दिखाने का फ़ंक्शन
 */
function showSurveyStats() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];
  var stats = getStats(sheet);

  var ui = SpreadsheetApp.getUi();
  ui.alert(
    "📊 Dantewada APAAR Survey Status",
    "कुल छात्र (Total Students): " + stats.totalStudents + "\n" +
    "✨ APAAR ID बन गई (Generated): " + stats.apaarGenerated + "\n" +
    "सर्वे पूर्ण (Completed): " + stats.surveyCompleted + "\n" +
    "सर्वे लंबित (Pending): " + stats.surveyPending + "\n" +
    "प्रगति (Completion %): " + stats.completionPercentage,
    ui.ButtonSet.OK
  );
}

/**
 * हेडर वेरीफाई करने का फ़ंक्शन
 */
function verifyHeaders() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var colMap = getColumnMapping(headers);

  var ui = SpreadsheetApp.getUi();
  var getColLetter = function(idx) {
    return (idx !== -1 && idx !== undefined) ? String.fromCharCode(65 + idx) : "N/A";
  };

  ui.alert(
    "✅ Column Mapping Verification",
    "Block (" + getColLetter(colMap.blockName) + "): " + headers[colMap.blockName] + "\n" +
    "School (" + getColLetter(colMap.schoolName) + "): " + headers[colMap.schoolName] + "\n" +
    "UDISE (" + getColLetter(colMap.udiseCode) + "): " + headers[colMap.udiseCode] + "\n" +
    "Cluster (" + getColLetter(colMap.clusterName) + "): " + headers[colMap.clusterName] + "\n" +
    "Student PEN (" + getColLetter(colMap.studentPen) + "): " + headers[colMap.studentPen] + "\n" +
    "Student Name (" + getColLetter(colMap.studentName) + "): " + headers[colMap.studentName] + "\n" +
    "Aadhaar Provided (" + getColLetter(colMap.isAadhaarProvided) + "): " + headers[colMap.isAadhaarProvided] + "\n" +
    "Aadhaar Verified (" + getColLetter(colMap.isAadhaarVerified) + "): " + headers[colMap.isAadhaarVerified] + "\n" +
    "Reason (" + getColLetter(colMap.reason) + "): " + headers[colMap.reason] + "\n" +
    "✨ APAAR Generated (कॉलम " + getColLetter(colMap.isApaarGenerated) + "): " + (colMap.isApaarGenerated !== -1 && colMap.isApaarGenerated !== undefined ? headers[colMap.isApaarGenerated] : "(Not Found)") + "\n" +
    "Documents (" + getColLetter(colMap.documentsAvailable) + "): " + headers[colMap.documentsAvailable],
    ui.ButtonSet.OK
  );
}

/**
 * JSON Response Helper with CORS
 */
function sendJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * टेस्ट फ़ंक्शन - रन करके देखें कि डेटा सही आ रहा है या नहीं
 */
function testFetchData() {
  var result = doGet();
  Logger.log(result.getContent());
}

/**
 * ⚡ 1-क्लिक ऑटो-कॉलम सेटअप फ़ंक्शन (Google Sheets UI मेन्यू से चलाने के लिए)
 */
function autoAddSurveyColumns() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = SHEET_NAME ? (ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0]) : ss.getSheets()[0];
  var res = setupSurveyColumns(sheet);
  var ui = SpreadsheetApp.getUi();
  
  if (res.added && res.added.length > 0) {
    ui.alert(
      "✅ सफलता (Columns Added Successfully)",
      "आपकी शीट में निम्न नए कॉलम सफलतापूर्वक जोड़ दिए गए हैं:\n\n" + res.added.join("\n") + "\n\nअब आप वेब पोर्टल से नया सर्वे डेटा सेव कर सकते हैं।",
      ui.ButtonSet.OK
    );
  } else {
    ui.alert(
      "ℹ️ सूचना (Already Present)",
      "सभी आवश्यक सर्वे कॉलम पहले से ही इस शीट में मौजूद हैं। कोई नया कॉलम जोड़ने की आवश्यकता नहीं है।",
      ui.ButtonSet.OK
    );
  }
}

/**
 * कोर हेल्पर: शीट में नए सर्वे कॉलम जोड़ना और फॉर्मेट करना
 */
function setupSurveyColumns(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return { added: [], totalCols: 0 };

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h).trim(); });
  var colMap = getColumnMapping(headers);

  var newColumns = [
    { key: "studentNameAadhaar", name: "Aadhaar Name" },
    { key: "nameMatchStatus", name: "Name Match Status" },
    { key: "dobMarksheet", name: "DOB Marksheet" },
    { key: "dobAadhaar", name: "DOB Aadhaar" },
    { key: "dobMatchStatus", name: "DOB Match Status" },
    { key: "fatherName", name: "Father Name" },
    { key: "districtName", name: "District Name" },
    { key: "documentsAvailable", name: "Documents Available" },
    { key: "isApaarGenerated", name: "क्या विद्यार्थी की APAAR ID बन गई है?" }
  ];

  var added = [];

  newColumns.forEach(function(item) {
    if (colMap[item.key] === -1 || colMap[item.key] === undefined) {
      lastCol++;
      var cell = sheet.getRange(1, lastCol);
      cell.setValue(item.name);
      cell.setFontWeight("bold");
      cell.setBackground("#E8EEF5"); // Soft professional header tint
      added.push("• " + item.name + " (कॉलम " + lastCol + ")");
      colMap[item.key] = lastCol - 1;
    }
  });

  SpreadsheetApp.flush();
  return { added: added, totalCols: lastCol };
}
