# Updated Invoice Generator

## Files
- index.html — Bootstrap responsive interface
- style.css — screen layout + A4 invoice print layout
- app.js — live preview, loading state, add customer/product, save invoice
- Code.gs — Google Apps Script API

## Setup
1. Keep your existing Google Sheet tabs: Settings, Customers, Products, Invoices, Invoice_Items.
2. Open the actual Google Sheet (not AppSheet) → Extensions → Apps Script.
3. Replace the old Code.gs with this Code.gs. Put your spreadsheet ID in SPREADSHEET_ID.
4. Save → Deploy → Manage deployments → Edit (pencil) → New version → Deploy.
   If this is the first deployment: Deploy → New deployment → Web app; Execute as Me; access Anyone.
5. Copy the /exec URL and paste it into API_URL in app.js.
6. Upload index.html, style.css and app.js to the GitHub Pages repository.

## Sheet compatibility
The Apps Script automatically adds any missing invoice columns to the right side of the Invoices and Invoice_Items tabs. Existing columns/data are retained.
Customers sheet must have: CustomerID, Name, Address, State, StateCode, GSTIN, Contact, Phone, Active.
Products sheet must have: ProductID, Name, HSN, Unit, Rate, GSTRate, Active.
Settings sheet uses Key and Value columns and existing supplier/bank/declaration settings.

## What changed
- Loading overlay and button loading states.
- Add customer and product directly from the webpage; saved to Google Sheets.
- Customer/product records are available in the invoice selectors.
- All reference/despatch/order fields from the supplied invoice are present and optional.
- Separate consignee and optional different buyer.
- A4 invoice preview includes original sections: references, dispatch information, buyer, item table, GST, round-off, total, amount in words, HSN tax summary, tax words, declaration, bank details and signature.
- Bootstrap responsive editor for mobile; print hides editor and prints the A4 invoice.

## Important
The Apps Script web app is intentionally public as requested. Anyone with the endpoint can read data and write records. Do not store sensitive data. This is a close HTML/CSS recreation of the supplied one-page PDF layout; browser print engines and font metrics may cause small differences from the original Excel-generated PDF. For genuinely pixel-identical output, the original Excel workbook/template (not only a PDF export) is needed.
