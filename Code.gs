const SPREADSHEET_ID = "PASTE_YOUR_GOOGLE_SHEET_ID_HERE";

function doGet(e) {
  const action = String(e.parameter.action || "").toLowerCase();
  const cb = String(e.parameter.callback || "");
  try {
    let result;
    if (action === "bootstrap") result = bootstrap();
    else if (action === "saveinvoice") result = saveInvoice(JSON.parse(e.parameter.data || "{}"));
    else if (action === "savecustomer") result = saveRecord("Customers", JSON.parse(e.parameter.data || "{}"), "CustomerID", "C");
    else if (action === "saveproduct") result = saveRecord("Products", JSON.parse(e.parameter.data || "{}"), "ProductID", "P");
    else throw new Error("Unknown action: " + action);
    return respond({ok:true, ...result}, cb);
  } catch (err) {
    return respond({ok:false, error:err.message}, cb);
  }
}

function respond(obj, callback) {
  const body = JSON.stringify(obj);
  if (callback) return ContentService.createTextOutput(callback + "(" + body + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
function ss() { return SpreadsheetApp.openById(SPREADSHEET_ID); }
function sheetRows(name) {
  const sh = ss().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet tab: ' + name);
  const data = sh.getDataRange().getValues();
  if (!data.length) return [];
  const headers = data[0].map(String);
  return data.slice(1).filter(r => r.some(v => v !== "")).map(r => {
    const o = {};
    headers.forEach((h,i) => o[h] = r[i] instanceof Date ? Utilities.formatDate(r[i], Session.getScriptTimeZone(), "yyyy-MM-dd") : r[i]);
    return o;
  });
}
function ensureHeaders(name, required) {
  const sh = ss().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet tab: ' + name);
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1,1,1,lastCol).getValues()[0].map(String);
  const missing = required.filter(h => headers.indexOf(h) === -1);
  if (missing.length) sh.getRange(1, lastCol+1, 1, missing.length).setValues([missing]);
}
function bootstrap() {
  const settings = {};
  sheetRows("Settings").forEach(r => settings[r.Key] = r.Value);
  const invoices = sheetRows("Invoices");
  return {
    settings,
    customers: sheetRows("Customers").filter(x => String(x.Active).toUpperCase() !== "FALSE"),
    products: sheetRows("Products").filter(x => String(x.Active).toUpperCase() !== "FALSE"),
    invoices: invoices.slice(-100).reverse(),
    nextInvoiceNo: nextInvoiceNo(settings, invoices)
  };
}
function nextInvoiceNo(settings, invoices) {
  const prefix = String(settings.InvoicePrefix || "");
  const fromSetting = Number(settings.NextInvoiceNumber || 1);
  const used = invoices.map(x => {
    const m = String(x.InvoiceNo || "").match(/(\d+)$/);
    return m ? Number(m[1]) : 0;
  });
  return prefix + Math.max(fromSetting, ...used.map(n => n + 1), 1);
}
function saveRecord(tab, data, idField, prefix) {
  const sh = ss().getSheetByName(tab);
  if (!sh) throw new Error("Missing sheet: " + tab);
  const headers = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  let id = String(data[idField] || "");
  if (!id) id = prefix + Utilities.getUuid().replace(/-/g,"").slice(0,8).toUpperCase();
  data[idField] = id;
  const values = sh.getDataRange().getValues();
  const idIndex = headers.indexOf(idField);
  const row = headers.map(h => data[h] === undefined ? "" : data[h]);
  let found = -1;
  for (let i=1;i<values.length;i++) if (String(values[i][idIndex]) === id) { found=i+1; break; }
  if (found > 0) sh.getRange(found,1,1,row.length).setValues([row]);
  else sh.appendRow(row);
  return {id, message: idField + " saved"};
}
function saveInvoice(data) {
  if (!data.invoiceNo || !data.items || !data.items.length) throw new Error("Invoice number and at least one item are required.");
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const invoiceHeaders = [
      "InvoiceNo","Date","SupplierRef","OtherReferences","BuyersOrderNo","BuyersOrderDate",
      "DespatchDocumentNo","DespatchDate","DespatchedThrough","Destination","TermsOfDelivery",
      "CustomerID","CustomerName","CustomerAddress","CustomerState","CustomerStateCode","CustomerGSTIN",
      "BuyerDifferent","BuyerName","BuyerAddress","BuyerState","BuyerStateCode","BuyerGSTIN",
      "TaxableValue","CGST","SGST","IGST","RoundOff","GrandTotal","AmountInWords","TaxAmountInWords","Status","CreatedAt"
    ];
    const itemHeaders = ["InvoiceNo","LineNo","ProductID","Description","HSN","Quantity","Unit","Rate","GSTPercent","TaxableValue","CGST","SGST","IGST","LineTotal"];
    ensureHeaders("Invoices", invoiceHeaders);
    ensureHeaders("Invoice_Items", itemHeaders);
    const invSheet = ss().getSheetByName("Invoices");
    const existing = sheetRows("Invoices");
    if (existing.some(x => String(x.InvoiceNo) === String(data.invoiceNo))) throw new Error("That invoice number already exists.");
    const c = data.customer || {}, b = data.buyer || {}, t = data.totals || {};
    const invoice = {
      InvoiceNo:data.invoiceNo, Date:data.date || "", SupplierRef:data.supplierRef || "",
      OtherReferences:data.otherReferences || "", BuyersOrderNo:data.buyersOrderNo || "",
      BuyersOrderDate:data.buyersOrderDate || "", DespatchDocumentNo:data.despatchDocumentNo || "",
      DespatchDate:data.despatchDate || "", DespatchedThrough:data.despatchedThrough || "",
      Destination:data.destination || "", TermsOfDelivery:data.termsOfDelivery || "",
      CustomerID:c.CustomerID || "", CustomerName:c.Name || "", CustomerAddress:c.Address || "",
      CustomerState:c.State || "", CustomerStateCode:c.StateCode || "", CustomerGSTIN:c.GSTIN || "",
      BuyerDifferent:data.buyerDifferent ? "TRUE" : "FALSE", BuyerName:b.Name || "",
      BuyerAddress:b.Address || "", BuyerState:b.State || "", BuyerStateCode:b.StateCode || "",
      BuyerGSTIN:b.GSTIN || "", TaxableValue:t.taxable || 0, CGST:t.cgst || 0,
      SGST:t.sgst || 0, IGST:t.igst || 0, RoundOff:t.roundOff || 0,
      GrandTotal:t.grandTotal || 0, AmountInWords:data.amountInWords || "",
      TaxAmountInWords:data.taxAmountInWords || "", Status:"Saved", CreatedAt:new Date()
    };
    appendObject(invSheet, invoice);
    const itemSheet = ss().getSheetByName("Invoice_Items");
    data.items.forEach((x,i) => appendObject(itemSheet, {
      InvoiceNo:data.invoiceNo, LineNo:i+1, ProductID:x.ProductID || "",
      Description:x.Name || "", HSN:x.HSN || "", Quantity:x.qty || 0, Unit:x.Unit || "",
      Rate:x.rate || 0, GSTPercent:x.gst || 0, TaxableValue:x.taxable || 0,
      CGST:x.cgst || 0, SGST:x.sgst || 0, IGST:x.igst || 0, LineTotal:x.total || 0
    }));
    const settingsSheet = ss().getSheetByName("Settings");
    const setData = settingsSheet.getDataRange().getValues();
    for (let i=1;i<setData.length;i++) if (String(setData[i][0]) === "NextInvoiceNumber") {
      const current = Number(setData[i][1] || 1);
      const used = Number(String(data.invoiceNo).match(/(\d+)$/)?.[1] || current);
      settingsSheet.getRange(i+1,2).setValue(Math.max(current, used+1));
    }
    return {invoiceNo:data.invoiceNo};
  } finally {
    lock.releaseLock();
  }
}
function appendObject(sh, obj) {
  const headers = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  sh.appendRow(headers.map(h => obj[h] === undefined ? "" : obj[h]));
}
