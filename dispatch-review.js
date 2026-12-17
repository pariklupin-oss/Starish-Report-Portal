export function invoiceLines(records,from,to){
 if(!Array.isArray(records))throw Error('Invoice feed unavailable')
 const lines=[],seen=new Set()
 for(const x of records){
 const date=String(x.date||'').slice(0,10),code=String(x.item||'').trim().toUpperCase(),qty=Number(x.qty)
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Check invoice dates')
 if(date<from||date>to)continue
 if(x.cancelled===true||x.canceled===true||/cancel|void|draft/i.test(x.status||''))continue
 if(['PI09999','SA05007'].includes(code)||/freight|unloading/i.test(x.name||''))continue
 const id=x.line_id?JSON.stringify([date,x.inv,x.line_id]):null
 if(id&&seen.has(id))continue
 if(id)seen.add(id)
 lines.push({date,code,qty,inv:String(x.inv||x.invoice_no||''),customer:String(x.customer||''),ok:/^SA\d+$/.test(code)&&qty>0&&Number.isFinite(qty)})
 }
 return lines
}
export async function batches(fetchRows,day,progress,current){
 const end=Date.parse(day+'T00:00:00Z')
 const date=n=>new Date(end-86400000*n).toISOString().slice(0,10)
 let offset=0,width=3,failures=0
 const jobs=[],old=new Map()
 let latest=''
 while(offset<30&&current()){
 const n=Math.min(width,30-offset)
 const from=date(offset+n-1),to=date(offset)
 progress(offset,from,to)
 let result
 try{
 result=await fetchRows(from,to)
 if(!Array.isArray(result?.jobs)&&!Array.isArray(result?.old))throw Error('Unexpected FG response')
 }catch(e){
 if(!/statement timeout|57014/i.test(e.message))throw e
 if(n>1){width=Math.max(1,Math.floor(n/2));continue}
 if(!offset&&failures++===0)continue
 if(!offset)throw Error('FG query timed out even for one day. Use Import review for your saved FG file.')
 break
 }
 if(!current())return
 jobs.unshift(...(result.jobs||[]))
 for(const x of result.old||[])old.set(JSON.stringify([x.customer,x.code]),x)
 if(result.fg_last>latest)latest=result.fg_last
 offset+=n
 if(offset===3&&width===3)width=7
 }
 return {jobs,old:[...old.values()],fg_last:latest,days:offset}
}
// Stock suggestions only. Production planning never adds to current FG.
export function suggestions(d){
 const map=new Map()
 for(const [a,old] of [[d.jobs||[],false],[d.old||[],true]])for(const x of a){
 const customer=String(x.customer||'').trim(),code=String(x.code||'').trim(),qty=Number(old?x.stock:x.fg_now)
 if(!customer||!code||!(qty>0))continue
 const id=JSON.stringify([customer,code].map(s=>s.toUpperCase()))
 if(!map.has(id)||!old)map.set(id,[customer,String(x.model||x.name||''),code,qty,0,id])
 }
 return [...map.values()].sort((a,b)=>a[0].localeCompare(b[0])||a[2].localeCompare(b[2]))
}
export function parseReview(text){
 const m=/const data=(\[.*?\]),\$=id=>/s.exec(text)
 if(!m)throw Error('Select a Dispatch Confirm HTML file.')
 const rows=JSON.parse(m[1])
 if(!rows.length||!rows.every(r=>Array.isArray(r)&&r.slice(0,3).every(x=>typeof x==='string')&&Number.isFinite(r[3])&&r[3]>0&&Number.isInteger(r[5]))||new Set(rows.map(r=>r[5])).size!==rows.length)throw Error('Invalid stock rows')
 return rows
}
export function valid(q,d){return !!d&&((d.s==='Y'&&d.n===q)||(d.s==='P'&&d.n>0&&Number.isInteger(d.n)&&d.n<q&&!!d.r.trim())||(d.s==='H'&&d.n===0&&!!d.r.trim()))}
export function match(x,c,i){return x[0].toLowerCase().includes(c)&&((x[2]+' '+x[1]).toLowerCase().includes(i)||String(x[5])===i)}
export function mount(host,owner,fetchRows,back,fetchDay){
 const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id)
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
 root.innerHTML=`<style>
 :host{display:block;color:#16354b;font:14px system-ui;background:white;padding:14px;border-radius:14px}
 button,input,select{font:inherit;margin:3px;padding:9px;border:1px solid #bdcfd7;border-radius:7px;max-width:100%;background:white;color:#16354b}
 button{cursor:pointer;background:#10675d;color:white;font-weight:600}button:disabled{opacity:.55}
 #back,#clear{background:#edf3f7;color:#16354b}label{display:inline-block;font-weight:600}small{display:block;color:#496476;margin:5px}
 table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:9px;border-bottom:1px solid #d8e4ea}tr:nth-child(even){background:#f2f8f7}th{background:#14334a;color:white;position:sticky;top:0}
 #grid{overflow:auto;max-height:58vh}td input[type=number]{width:85px}#tot{font-size:16px;font-weight:bold;padding:12px 0}#source{background:#fff5df;padding:10px;margin:9px 0}h2{margin:0 0 12px}
 </style>
 <h2><button id="back">← Job Status</button> Dispatch Planning</h2>
 <label>Dispatch date <input type="date" id="day" value="${today}"></label>
 <button id="load">Refresh FG</button><label>Import review <input type="file" id="file" accept=".html"></label>
 <div id="source"></div>
 <label>Customer <input type="search" id="customer" list="names" placeholder="Customer name"></label><datalist id="names"></datalist>
 <label>Item <input type="search" id="item" placeholder="Code, size, name or FG row"></label>
 <button id="clear">Clear filters</button><button id="print">Print review</button><button id="approve">Confirm marked rows</button><button id="csv">Download approved CSV</button>
 <small>Y · full shipment &nbsp; P · partial &nbsp; H · hold. Enter a reason or next date for P/H. Confirm applies across filters. Saved on this browser only, by date. No FG or ERP update.</small>
 <details ${typeof fetchDay==="function"?"open":"hidden"} style="border:1px solid #cadde5;padding:10px;margin:10px 0;border-radius:8px"><summary style="cursor:pointer;font-weight:bold">Actual dispatch · ERP invoices</summary>
<label>Verified FG closing <input type="date" id="closing"></label><button id="invoices">Check invoices</button>
<small>From the day after verified closing through dispatch date. Item totals across customers. Freight excluded. Verify cancellations and returns. No stock deduction.</small>
<div id="istatus"></div><div style="max-height:245px;overflow:auto"><table><thead><tr><th>Date</th><th>Item</th><th>Invoice</th><th>Customer</th><th>Qty</th><th>Review</th></tr></thead><tbody id="ilines"></tbody></table></div></details><div id="tot"></div><div id="grid"><table><thead><tr><th>Ref</th><th>Customer</th><th>Item</th><th>FG</th><th>Y/P/H</th><th>Send qty</th><th>Reason / next date</th></tr></thead><tbody id="rows"></tbody></table></div>`
 let plan,version=0,key,shown=[],day
 $('back').onclick=back
 function save(){try{localStorage.setItem(key,JSON.stringify(plan))}catch{alert('Could not save in this browser. Keep this page open and export the plan.')}}
 let invoiceVersion=0,lines=[]
 function displayInvoices(){
 const body=$('ilines');body.replaceChildren()
 const query=$('item').value.trim().toLowerCase(),customer=$('customer').value.trim().toLowerCase()
 let total=0,todayQty=0,review=0
 for(const x of lines){
 const matched=plan.rows.filter(y=>y[2].trim().toUpperCase()===x.code)
 if(query&&!x.code.toLowerCase().includes(query)&&!matched.some(y=>match(y,'',query)))continue
 if(customer&&!(x.customer||matched.map(y=>y[0]).join(' ')).toLowerCase().includes(customer))continue
 const tr=body.insertRow()
 if(x.ok){total+=x.qty;if(x.date===day)todayQty+=x.qty}else review++
 const check=!x.ok?'Verify code / qty':!matched.length?'Outside FG list':matched.length>1?'Multiple FG rows':'Check lot'
 for(const v of [x.date,x.code,x.inv||'—',x.customer||'—',String(x.qty),check])tr.insertCell().textContent=v
 }
 $('istatus').textContent='Filtered invoice qty '+total.toLocaleString('en-IN')+' · On dispatch date '+todayQty.toLocaleString('en-IN')+' · Excluded for review '+review+' · '+body.rows.length+' lines'
 }
 function resetInvoices(){
 invoiceVersion++;lines=[];$('ilines').replaceChildren();$('istatus').textContent='';$('invoices').disabled=false
 }
 async function checkInvoices(){
 resetInvoices()
 const start=$('closing').value,stop=day<today?day:today
 if(!start||start>=stop){$('istatus').textContent='Choose a verified closing before '+stop;return}
 const count=(Date.parse(stop)-Date.parse(start))/86400000
 if(count>31){$('istatus').textContent='Select a period of up to 31 days.';return}
 const id=invoiceVersion,all=[]
 $('invoices').disabled=true
 try{
 for(let i=1;i<=count;i++){
 const date=new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10)
 $('istatus').textContent='Reading ERP invoices · '+date
 const res=await fetchDay(date)
 if(id!==invoiceVersion||!host.isConnected)return
 all.push(...invoiceLines(res.inv,date,date))
 }
 lines=all;displayInvoices()
 if(!lines.length)$('istatus').textContent='No invoice rows returned. Verify ERP sync before assuming zero.'
 }catch(e){if(id===invoiceVersion)$('istatus').textContent='Invoice check incomplete · '+e.message}
 finally{if(id===invoiceVersion)$('invoices').disabled=false}
 }
 $('invoices').onclick=checkInvoices
 $('closing').onchange=()=>{resetInvoices();localStorage.setItem('starish.cutoff:'+owner+day,$('closing').value)}
 function totals(){
 const checked=plan.rows.filter(x=>valid(x[3],plan.mark[x[5]]))
 $('tot').textContent=shown.length+' shown · '+checked.length+' / '+plan.rows.length+' reviewed · Send qty '+checked.reduce((s,x)=>s+plan.mark[x[5]].n,0)+' · '+(plan.approved?'Confirmed '+plan.approved:'Draft')
 $('csv').disabled=!plan.approved
 }
 function filter(){
 const c=$('customer').value.trim().toLowerCase(),i=$('item').value.trim().toLowerCase()
 shown=[];plan.rows.forEach((x,j)=>{const ok=match(x,c,i);$('rows').rows[j].hidden=!ok;if(ok)shown.push(x)});totals();if(lines.length)displayInvoices()
 }
 function ref(x){return Number.isInteger(x[5])?x[5]:plan.rows.indexOf(x)+1}
 function draw(){
 $('source').textContent=plan.source
 $('names').replaceChildren(...[...new Set(plan.rows.map(x=>x[0]))].map(v=>new Option(v,v)))
 $('rows').replaceChildren()
 for(const x of plan.rows){
 const [c,name,code,q,,id]=x,tr=$('rows').insertRow(),s=document.createElement('select'),n=document.createElement('input'),r=document.createElement('input'),d=plan.mark[id]
 for(const k of ['','Y','P','H'])s.add(new Option(k,k))
 s.value=d?.s||'';n.type='number';n.min=0;n.max=q;n.value=d?.n??'';n.disabled=s.value!=='P';r.value=d?.r||''
 for(const v of [ref(x),c,code+' · '+name,q,s,n,r])tr.insertCell().append(v)
 function edit(){
 n.disabled=s.value!=='P'
 if(s.value!=='P')n.value=s.value==='Y'?q:s.value==='H'?0:''
 if(s.value)plan.mark[id]={s:s.value,n:Number(n.value),r:r.value};else delete plan.mark[id]
 plan.approved='';save();totals()
 }
 s.onchange=()=>{if(s.value==='P')n.value='';edit()};n.oninput=r.oninput=edit
 }
 filter()
 }
 function replace(rows,source){
 if(!rows.length)return alert('No positive FG rows found. Existing review retained.')
 if(Object.keys(plan.mark).length&&!confirm('Replace this date’s review and clear its decisions? Download any approved CSV first.'))return
 plan={rows,source,mark:{}};save();draw()
 }
 async function refresh(){
 const id=++version;$('load').disabled=true
 try{const d=await batches(fetchRows,day,(count,from,to)=>{$('source').textContent='Loading FG · '+count+'/30 days checked · '+from+' to '+to},()=>id===version&&host.isConnected);if(id!==version||!host.isConnected)return
 const rows=suggestions(d);$('source').textContent=plan.source
 if(!rows.length){$('source').textContent='No positive FG returned for '+d.days+' days. '+plan.source;return}
 if(d.days<30&&plan.rows.length){$('source').textContent='FG timed out after '+d.days+' days. Saved review retained. '+plan.source;return}
 replace(rows,(d.days<30?'Timeout · partial results. ':'')+'Plan vs FG · '+d.days+' days ending '+day+' and old FG only. Partial stock list, not the complete FG register. Latest FG entry '+(d.fg_last||'unknown')+'. Checked '+new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST.')
 }catch(e){if(id===version)$('source').textContent='Refresh failed. '+e.message+' · '+plan.source}
 finally{if(id===version)$('load').disabled=false}
 }
 function openDay(){
 version++;$('load').disabled=false;day=$('day').value||today;$('day').value=day
 resetInvoices()
 $('closing').value=localStorage.getItem('starish.cutoff:'+owner+day)||(day==='2026-12-17'?'2026-12-15':'')
 key='starish.dispatch.v1:'+owner+':'+day
 const old=localStorage.getItem(key)
 plan=old?JSON.parse(old):{rows:[],mark:{},source:'No saved review. Load FG or import your HTML review.'};draw()
 if(!old&&day===today)refresh()
 }
 $('day').onchange=openDay;$('load').onclick=refresh
 $('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 const id=++version;$('load').disabled=false
 try{const rows=parseReview(await f.text());if(id===version)replace(rows,'Imported snapshot · '+f.name+' · verify date and stock before confirmation.')}catch(err){alert(err.message)}
 e.target.value=''
 }
 $('customer').oninput=$('item').oninput=filter
 $('clear').onclick=()=>{$('customer').value=$('item').value='';filter()}
 $('approve').onclick=()=>{
 const selected=plan.rows.filter(x=>plan.mark[x[5]])
 if($('load').disabled)return alert('Wait for the FG refresh to finish.')
 if(!selected.length)return alert('Mark rows first.')
 const bad=selected.find(x=>!valid(x[3],plan.mark[x[5]]))
 if(bad)return alert('Check row '+ref(bad)+' · '+bad[2]+'. P requires a smaller quantity. P/H require a reason or date.')
 if(confirm('Confirm '+selected.length+' rows across all filters for '+day+'?')){plan.approved=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});save();totals()}
 }
 const values=x=>{const d=plan.mark[x[5]];return [ref(x),x[0],x[2]+' · '+x[1],x[3],d?.s||'',d?.n??'',d?.r||'']}
 const cols=['Ref','Customer','Item','FG','Y/P/H','Send qty','Reason / next date']
 $('print').onclick=()=>{
 if(!shown.length)return alert('No matching items')
 const w=window.open('','_blank');if(!w)return alert('Allow print pop-ups for this portal.')
 const doc=w.document;doc.title='Dispatch '+day
 const style=doc.createElement('style');style.textContent='@page{size:A4 landscape;margin:10mm}body{font:10pt Arial;color:#14334a}table{width:100%;border-collapse:collapse}td,th{padding:5px;border:1px solid #9aafb9;height:9mm}td:nth-child(7){width:19%}tr{break-inside:avoid}th{background:#eef5f5}'
 doc.head.append(style)
 const title=doc.createElement('h2');title.textContent='STARISH  /  Dispatch review  ·  '+day+'  /  '+shown.length+' lines'
 const table=doc.createElement('table');doc.body.append(title,plan.source,doc.createElement('br'),'Y = full, P = partial, H = hold. Verify oldest eligible stock. Write reason or next date for P/H.',table)
 const hr=table.createTHead().insertRow();for(const col of cols){const th=doc.createElement('th');th.textContent=col;hr.append(th)}
 const body=table.createTBody()
 for(const x of shown){const tr=body.insertRow();values(x).forEach((v,i)=>tr.insertCell().textContent=i===4&&!v?'Y / P / H':v)}
 doc.body.append(doc.createElement('br'),'Dispatch in-charge ___________________    Time __________    Plant Head _____________________');w.print()
 }
 $('csv').onclick=()=>{
 if(!plan.approved)return
 const lines=[['Date',...cols,'Confirmed IST'],...plan.rows.filter(x=>plan.mark[x[5]]).map(x=>[day,...values(x),plan.approved])]
 const csv=lines.map(line=>line.map(v=>'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.download='Dispatch_'+day+'.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 openDay()
}
