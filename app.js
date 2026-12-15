const API_URL = "https://script.google.com/macros/s/AKfycbwOs1U_s2vTmpu1hRSv4gCjF2oMnW19-LOuX-5ndLWEeSvmUtVHDWnqLDXg97-5en1E/exec";
let DB={settings:{},customers:[],products:[]}, managerType="";
const $=id=>document.getElementById(id);
const money=n=>Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const val=id=>$(id)?.value||"";
function displayDate(v){if(!v)return "";const d=new Date(v+"T00:00:00");return isNaN(d)?v:d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}).replace(/ /g,"-");}
function setLoading(on,msg="Loading invoice data…"){$("loadingText").textContent=msg;$("loadingOverlay").classList.toggle("hidden",!on)}
function setMessage(msg,error=false){$("message").textContent=msg;$("message").className="small mt-2 "+(error?"text-danger":"text-success")}
function api(action,data={}){
 return new Promise((resolve,reject)=>{
  if(!API_URL||API_URL.includes("PASTE_"))return reject(new Error("Paste your Apps Script Web App URL in app.js first."));
  const callback="invoice_cb_"+Date.now()+"_"+Math.floor(Math.random()*1e6),script=document.createElement("script");
  const cleanup=()=>{clearTimeout(timer);delete window[callback];script.remove()};
  const timer=setTimeout(()=>{cleanup();reject(new Error("Request timed out. Check the Apps Script deployment URL."))},25000);
  window[callback]=r=>{cleanup();r?.ok===false?reject(new Error(r.error||"API error")):resolve(r)};
  const q=new URLSearchParams({action,callback});if(Object.keys(data).length)q.set("data",JSON.stringify(data));
  script.src=API_URL+"?"+q.toString();script.onerror=()=>{cleanup();reject(new Error("Could not connect to Google Sheets API."))};document.body.appendChild(script);
 });
}
async function loadData(){
 setLoading(true,"Connecting to Google Sheets…");
 try{
  DB=await api("bootstrap");populateCustomers();populateProductOptions();
  $("invoiceNo").value=DB.nextInvoiceNo||"1";$("date").value=new Date().toISOString().slice(0,10);
  $("declaration").value=DB.settings.Declaration||"";
  $("bankName").value=DB.settings.BankName||"";$("bankAccount").value=DB.settings.BankAccount||"";$("ifsc").value=DB.settings.IFSC||"";
  $("invoiceNo").addEventListener("input",render);$("date").addEventListener("input",render);
  $("customer").addEventListener("change",()=>{updateCustomerSummary();render()});
  ["supplierRef","otherReferences","buyersOrderNo","buyersOrderDate","despatchDocumentNo","despatchDate","despatchedThrough","destination","termsOfDelivery","buyerName","buyerAddress","buyerState","buyerStateCode","buyerGSTIN","otherCharges","roundOff","declaration","bankName","bankAccount","ifsc"].forEach(id=>$(id).addEventListener("input",render));
  if(!document.querySelector(".item-card"))addItem();
  $("connectionStatus").classList.add("connected");$("connectionStatus").innerHTML='<i class="bi bi-circle-fill me-1"></i>Google Sheets connected';
  render();
 }catch(e){setMessage(e.message,true);$("connectionStatus").textContent="Not connected"}
 finally{setLoading(false)}
}
function populateCustomers(){
 $("customer").innerHTML='<option value="">Select customer</option>'+DB.customers.map(c=>`<option value="${esc(c.CustomerID)}">${esc(c.Name)}</option>`).join("");
}
function populateProductOptions(){
 document.querySelectorAll(".product-select").forEach(sel=>{
  const current=sel.value;sel.innerHTML='<option value="">Choose product</option>'+DB.products.map(p=>`<option value="${esc(p.ProductID)}">${esc(p.Name)}</option>`).join("");sel.value=current;
 });
}
function updateCustomerSummary(){
 const c=getCustomer();$("customerSummary").textContent=c?[c.Address,c.State,c.GSTIN?"GSTIN: "+c.GSTIN:"",c.Contact,c.Phone].filter(Boolean).join(" • "):"Choose a saved customer or add a new one.";
}
function getCustomer(){return DB.customers.find(c=>String(c.CustomerID)===val("customer"))}
function toggleBuyer(){$("buyerFields").classList.toggle("d-none",!$("buyerDifferent").checked);render()}
function addItem(){
 const wrap=document.createElement("div");wrap.className="item-card";
 wrap.innerHTML=`<div class="item-card-head"><strong class="small">Invoice item</strong><button class="btn btn-sm btn-link text-danger p-0" type="button"><i class="bi bi-trash"></i> Remove</button></div>
 <div class="row g-2"><div class="col-12"><label class="form-label">Product / description</label><select class="form-select product-select"><option value="">Choose product</option>${DB.products.map(p=>`<option value="${esc(p.ProductID)}">${esc(p.Name)}</option>`).join("")}</select></div>
 <div class="col-4"><label class="form-label">Quantity</label><input class="form-control qty" type="number" min="0" step="any" value="1"></div>
 <div class="col-4"><label class="form-label">Rate</label><input class="form-control rate" type="number" min="0" step="any" value="0"></div>
 <div class="col-4"><label class="form-label">GST %</label><input class="form-control gst" type="number" min="0" step="any" value="5"></div></div>`;
 const sel=wrap.querySelector(".product-select");
 sel.onchange=()=>{const p=DB.products.find(x=>String(x.ProductID)===sel.value);if(p){wrap.querySelector(".rate").value=p.Rate||0;wrap.querySelector(".gst").value=p.GSTRate||0}render()};
 wrap.querySelectorAll("input").forEach(i=>i.oninput=render);
 wrap.querySelector("button").onclick=()=>{wrap.remove();render()};
 $("items").appendChild(wrap);render();
}
function calculate(){
 const customer=getCustomer(),same=customer&&String(customer.StateCode)===String(DB.settings.SupplierStateCode||"");
 const items=[...document.querySelectorAll(".item-card")].map(el=>{
  const p=DB.products.find(x=>String(x.ProductID)===el.querySelector(".product-select").value);
  if(!p)return null;
  const qty=+el.querySelector(".qty").value||0,rate=+el.querySelector(".rate").value||0,gst=+el.querySelector(".gst").value||0,taxable=qty*rate,tax=taxable*gst/100;
  return {ProductID:p.ProductID,Name:p.Name,HSN:p.HSN||"",Unit:p.Unit||"",qty,rate,gst,taxable,cgst:same?tax/2:0,sgst:same?tax/2:0,igst:customer&&!same?tax:0,total:taxable+tax};
 }).filter(Boolean);
 const sum=k=>items.reduce((a,x)=>a+x[k],0),other=+val("otherCharges")||0,round=+val("roundOff")||0;
 const taxable=sum("taxable"),cgst=sum("cgst"),sgst=sum("sgst"),igst=sum("igst"),before=taxable+cgst+sgst+igst+other;
 const totals={taxable,cgst,sgst,igst,otherCharges:other,roundOff:round,grandTotal:Math.round((before+round)*100)/100};
 return {customer,items,totals,same};
}
function render(){
 if(!DB.settings)return;
 const x=calculate(),t=x.totals,c=x.customer,s=DB.settings;
 const rows=[["Taxable value",t.taxable],...(t.cgst?[["OUTPUT CGST",t.cgst]]:[]),...(t.sgst?[["OUTPUT SGST",t.sgst]]:[]),...(t.igst?[["OUTPUT IGST",t.igst]]:[]),...(t.otherCharges?[["Other charges",t.otherCharges]]:[]),["Round off",t.roundOff],["Grand total",t.grandTotal]];
 $("totals").innerHTML=rows.map((r,i)=>`<div class="total-row ${i===rows.length-1?"grand":""}"><span>${r[0]}</span><strong>₹${money(r[1])}</strong></div>`).join("");
 const buyer=$("buyerDifferent").checked?{Name:val("buyerName"),Address:val("buyerAddress"),State:val("buyerState"),StateCode:val("buyerStateCode"),GSTIN:val("buyerGSTIN")}:c;
 const supplier=[s.SupplierName,s.SupplierAddress,s.SupplierGSTIN?"GSTIN:"+s.SupplierGSTIN:""].filter(Boolean);
 const customerBlock=(title,obj)=>`<div class="customer-block"><div class="meta-label">${title}</div><b>${esc(obj?.Name||"")}</b><div>${esc(obj?.Address||"")}</div><div>${esc(obj?.State?obj.State.toUpperCase()+" CODE "+(obj.StateCode||""):"")}${obj?.Contact?" "+esc(obj.Contact):""}${obj?.Phone?" "+esc(obj.Phone):""}</div><div>GSTIN:${esc(obj?.GSTIN||"")}</div></div>`;
 const referenceCell=(label,id)=>`<div class="ref-cell"><strong>${label}</strong><div class="val">${esc(val(id))||"&nbsp;"}</div></div>`;
 const itemRows=x.items.map(i=>`<tr><td class="text-center">${i.qty} ${esc(i.Unit)}</td><td class="description-cell">${esc(i.Name)}</td><td class="text-center">${esc(i.HSN)}</td><td class="text-center">${i.qty} ${esc(i.Unit)}</td><td class="numeric">${money(i.rate)}</td><td class="text-center">${esc(i.Unit)}</td><td class="numeric">${money(i.taxable)}</td></tr>`).join("");
 const taxLabels=x.same?[["OUTPUT CGST @ "+(x.items[0]?.gst/2||0)+" %",t.cgst],["OUTPUT SGST @ "+(x.items[0]?.gst/2||0)+" %",t.sgst]]:[["OUTPUT IGST",t.igst]];
 const taxLines=taxLabels.filter(r=>r[1]>0).map(r=>`<tr class="tax-row"><td colspan="6" class="text-end"><b>${r[0]}</b></td><td class="numeric">${money(r[1])}</td></tr>`).join("");
 const hsnGroups={};x.items.forEach(i=>{const k=i.HSN||"-";if(!hsnGroups[k])hsnGroups[k]={taxable:0,cgst:0,sgst:0,igst:0,gst:i.gst};hsnGroups[k].taxable+=i.taxable;hsnGroups[k].cgst+=i.cgst;hsnGroups[k].sgst+=i.sgst;hsnGroups[k].igst+=i.igst});
 const hsnRows=Object.entries(hsnGroups).map(([hsn,v])=>`<tr><td>${esc(hsn)}</td><td>${money(v.taxable)}</td><td>${x.same?" "+(v.gst/2).toFixed(2)+"%":""}</td><td>${money(v.cgst)}</td><td>${x.same?" "+(v.gst/2).toFixed(2)+"%":""}</td><td>${money(v.sgst)}</td>${!x.same?`<td>${v.gst.toFixed(2)}%</td><td>${money(v.igst)}</td>`:""}</tr>`).join("");
 const blankRows=1;
 const totalQty=x.items.reduce((a,i)=>a+i.qty,0),totalUnit=x.items[0]?.Unit||"";
 $("invoicePaper").innerHTML=`
 <h2 class="invoice-title">TAX INVOICE/RETAIL INVOICE</h2>
 <div class="head-grid"><div>
  <div class="supplier-block"><b>${esc(s.SupplierName||"")}</b><br>${esc(s.SupplierAddress||"").replace(/, /g,"<br>")}<br>GSTIN:${esc(s.SupplierGSTIN||"")}</div>
  ${customerBlock("Consignee",c)}
  ${customerBlock("Buyer (if other than consignee)",buyer)}
 </div><div class="right-grid">
  ${`<div class="ref-cell"><strong>Invoice No</strong><div class="val">${esc(val("invoiceNo"))}</div></div>`}<div class="ref-cell"><strong>Dated</strong><div class="val">${esc(displayDate(val("date")))}</div></div>
  ${referenceCell("Supplier's Ref.","supplierRef")}${referenceCell("Other Reference(s)","otherReferences")}
  ${referenceCell("Buyer's Order No.","buyersOrderNo")}${`<div class="ref-cell"><strong>Dated</strong><div class="val">${esc(displayDate(val("buyersOrderDate")))||"&nbsp;"}</div></div>`}
  ${referenceCell("Despatch Document No","despatchDocumentNo")}${`<div class="ref-cell"><strong>Dated</strong><div class="val">${esc(displayDate(val("despatchDate")))||"&nbsp;"}</div></div>`}
  ${referenceCell("Despatched through","despatchedThrough")}${referenceCell("Destination","destination")}
  <div class="meta-wide"><span class="meta-label">Terms of Delivery</span>${esc(val("termsOfDelivery"))||"&nbsp;"}</div>
 </div></div>
 <table class="items-table"><colgroup><col style="width:12%"><col style="width:35%"><col style="width:12%"><col style="width:12%"><col style="width:10%"><col style="width:8%"><col style="width:11%"></colgroup>
 <thead><tr><th></th><th></th><th>HSN Code</th><th>Quantity</th><th>Rate</th><th>per</th><th>amount</th></tr></thead>
 <tbody>${itemRows}${Array.from({length:blankRows},()=>'<tr class="blank-space"><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join("")}${taxLines}
 <tr class="total-row"><td></td><td class="text-end"><b>Total</b></td><td></td><td class="text-center">${totalQty || ""}</td><td></td><td class="text-center">${esc(totalUnit)}</td><td class="numeric">${money(t.grandTotal)}</td></tr>
 <div class="amount-words"><div class="d-flex justify-content-between"><span>Amount Chargeable (in words)</span><span>E. &amp; O. E.</span></div><b>${esc(numberWords(t.grandTotal))}</b></div>
 <table class="tax-summary"><thead><tr><th rowspan="2" style="width:18%">HSN</th><th rowspan="2">Taxabal Value</th><th colspan="${x.same?4:2}">${x.same?"Central tax &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; State Tax":"Integrated Tax"}</th></tr><tr>${x.same?'<th>Rate</th><th>Amount</th><th>Rate</th><th>Amount</th>':'<th>Rate</th><th>Amount</th>'}</tr></thead>
 <tbody>${hsnRows}<tr><td class="left">Total</td><td>${money(t.taxable)}</td>${x.same?`<td></td><td>${money(t.cgst)}</td><td></td><td>${money(t.sgst)}</td>`:`<td></td><td>${money(t.igst)}</td>`}</tr></tbody></table>
 <div class="amount-words"><b>Tax Amount (In Words)</b><br>${esc(numberWords(t.cgst+t.sgst+t.igst))}</div>
 <div class="declaration-bank"><div><div class="declaration"><b>Declaration</b><br>${esc(val("declaration"))}</div>
  <div class="bank"><b>Bank<br>Details:-<br><br>A/C No.<br><br>IFS</b><div>${esc(val("bankName"))}<br><br>${esc(val("bankAccount"))}<br><br>${esc(val("ifsc"))}</div></div></div>
  <div class="signature"><div>for ${esc(s.SupplierName||"")}</div><div class="sign-label">Authorised Signatory</div></div>
 </div><div class="invoice-bottom">This is a Computer Generated Invoice</div>`;
}
function numberWords(amount){
 const n=Math.round(Number(amount)||0);if(n===0)return "Zero";
 const ones=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
 function under1000(x){let s="";if(x>=100){s+=ones[Math.floor(x/100)]+" Hundred ";x%=100}if(x>=20){s+=tens[Math.floor(x/10)]+" ";x%=10}if(x>0)s+=ones[x]+" ";return s.trim()}
 let x=n,out="";const units=[[10000000,"Crore"],[100000,"Lakh"],[1000,"Thousand"],[1,""]];
 for(const [v,name] of units){if(x>=v){const q=Math.floor(x/v);out+=under1000(q)+(name?" "+name:"")+" ";x%=v}}
 return out.trim();
}
function printInvoice(){render();window.print()}
function openManager(type){
 managerType=type;
 $("managerTitle").textContent=type==="customer"?"Add customer":"Add product";
 $("managerBody").innerHTML=type==="customer"?`
 <div class="row g-2"><div class="col-12"><label class="form-label">Customer name *</label><input id="mName" class="form-control"></div><div class="col-12"><label class="form-label">Address</label><textarea id="mAddress" class="form-control" rows="2"></textarea></div><div class="col-6"><label class="form-label">State</label><input id="mState" class="form-control"></div><div class="col-6"><label class="form-label">State code</label><input id="mStateCode" class="form-control"></div><div class="col-12"><label class="form-label">GSTIN</label><input id="mGSTIN" class="form-control"></div><div class="col-6"><label class="form-label">Contact person</label><input id="mContact" class="form-control"></div><div class="col-6"><label class="form-label">Phone</label><input id="mPhone" class="form-control"></div></div>`:
 `<div class="row g-2"><div class="col-12"><label class="form-label">Product name *</label><input id="mName" class="form-control"></div><div class="col-6"><label class="form-label">HSN code</label><input id="mHSN" class="form-control"></div><div class="col-6"><label class="form-label">Unit</label><input id="mUnit" class="form-control" placeholder="Box, Pcs, Kg"></div><div class="col-6"><label class="form-label">Rate *</label><input id="mRate" type="number" step="0.01" class="form-control"></div><div class="col-6"><label class="form-label">GST %</label><input id="mGST" type="number" step="0.01" value="5" class="form-control"></div></div>`;
 bootstrap.Modal.getOrCreateInstance($("managerModal")).show();
}
async function saveManagedRecord(){
 const btn=$("managerSave");btn.disabled=true;btn.innerHTML='<span class="spinner-border spinner-border-sm me-2"></span>Saving…';
 try{
  if(managerType==="customer"){
   const data={Name:val("mName").trim(),Address:val("mAddress"),State:val("mState"),StateCode:val("mStateCode"),GSTIN:val("mGSTIN"),Contact:val("mContact"),Phone:val("mPhone"),Active:"TRUE"};
   if(!data.Name)throw new Error("Customer name is required.");
   const r=await api("savecustomer",data);data.CustomerID=r.id;DB.customers.push(data);populateCustomers();$("customer").value=r.id;updateCustomerSummary();
  }else{
   const data={Name:val("mName").trim(),HSN:val("mHSN"),Unit:val("mUnit"),Rate:val("mRate"),GSTRate:val("mGST"),Active:"TRUE"};
   if(!data.Name)throw new Error("Product name is required.");
   const r=await api("saveproduct",data);data.ProductID=r.id;DB.products.push(data);populateProductOptions();
  }
  bootstrap.Modal.getOrCreateInstance($("managerModal")).hide();render();setMessage((managerType==="customer"?"Customer":"Product")+" saved to Google Sheets.");
 }catch(e){alert(e.message)}
 finally{btn.disabled=false;btn.textContent="Save to Google Sheets"}
}
async function saveInvoice(){
 const btn=$("saveBtn");btn.disabled=true;btn.innerHTML='<span class="spinner-border spinner-border-sm me-2"></span>Saving invoice…';
 try{
  const x=calculate();if(!val("invoiceNo").trim())throw new Error("Invoice number is required.");if(!x.customer)throw new Error("Select a customer.");if(!x.items.length)throw new Error("Add at least one product.");
  const b={Name:val("buyerName"),Address:val("buyerAddress"),State:val("buyerState"),StateCode:val("buyerStateCode"),GSTIN:val("buyerGSTIN")};
  const payload={invoiceNo:val("invoiceNo").trim(),date:val("date"),supplierRef:val("supplierRef"),otherReferences:val("otherReferences"),buyersOrderNo:val("buyersOrderNo"),buyersOrderDate:val("buyersOrderDate"),despatchDocumentNo:val("despatchDocumentNo"),despatchDate:val("despatchDate"),despatchedThrough:val("despatchedThrough"),destination:val("destination"),termsOfDelivery:val("termsOfDelivery"),customer:x.customer,buyerDifferent:$("buyerDifferent").checked,buyer:b,items:x.items,totals:x.totals,amountInWords:numberWords(x.totals.grandTotal),taxAmountInWords:numberWords(x.totals.cgst+x.totals.sgst+x.totals.igst)};
  const r=await api("saveinvoice",payload);setMessage("Invoice "+r.invoiceNo+" saved to Google Sheets. You can now print / save as PDF.");await loadData();
 }catch(e){setMessage(e.message,true)}
 finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-cloud-check me-2"></i>Save invoice'}
}
loadData();
