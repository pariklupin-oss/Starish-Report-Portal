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
function productionPlans(records,day,fg){
 if(!Array.isArray(records)||!records.some(r=>r?.data?.['WO No']))throw Error('Production App unavailable')
 const clean=v=>String(v??'').trim(),upper=v=>clean(v).toUpperCase()
 const dateOf=v=>{
  let m=clean(v).match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/)
  if(!m)return ''
  let [a,b,c]=m.slice(1);if(a.length<4)[a,c]=[c,a]
  const iso=[a.length===2?'20'+a:a,b.padStart(2,'0'),c.padStart(2,'0')].join('-')
  return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:''
 }
 const start=new Date(Date.parse(day)-29*86400000).toISOString().slice(0,10)
 const byWO=new Map(),groups=new Map()
 for(const j of fg.jobs||[]){
  const w=upper(j.wo);if(!w)continue
  if(!byWO.has(w))byWO.set(w,[])
  byWO.get(w).push(j)
 }
 for(const rec of records){
  const d=rec?.data||{},wo=upper(d['WO No']),jc=clean(d['JC No']),code=upper(d['Item Code']),model=clean(d['Model Name'])
  if(!wo&&!jc)continue
  const key=JSON.stringify([wo,jc,code,code?null:model.toUpperCase()])
  const board=/BOARDLINE|CORRUGAT/i.test(d['Process Name']||d['Machine Name']||'')
  const date=dateOf(d['Plan Date'])||dateOf(d.Date)
  const rank=(board?8:0)+(date?4:0)+(d['Plan Qty']?2:0)+(d.Customer?1:0)
  let j=groups.get(key)
  if(!j||rank>j.rank)groups.set(key,{wo,jc,code,model,rank,date,customer:clean(d.Customer),plan:Number(clean(d['Plan Qty']).replace(/,/g,'')),actual:dateOf(d['Production Date'])||j?.actual})
  else if(!j.actual&&board)j.actual=dateOf(d['Production Date'])
 }
 const used=new Set(),jobs=[]
 for(const j of groups.values()){
  const refs=(byWO.get(j.wo)||[]).filter(x=>!j.code||!x.code||upper(x.code)===j.code)
  const ref=refs.find(x=>upper(x.model)===upper(j.model))||(refs.length===1?refs[0]:null)
  const planned=j.date||dateOf(ref?.date),date=planned||j.actual
  if(date&&(date<start||date>day))continue
  if(!date&&!ref){
   const m=j.wo.match(/^(\d\d)\d\d\/(\d\d)\//)
   if(!m)continue
   const month=String(2000+Number(m[1])+(Number(m[2])<4?1:0))+'-'+m[2]
   if(month<start.slice(0,7)||month>day.slice(0,7))continue
  }
  if(ref)used.add(ref)
  jobs.push({wo:j.wo,jc:j.jc||ref?.jc,customer:ref?.customer||j.customer,model:j.model||ref?.model,code:j.code||ref?.code,plan:j.plan||ref?.plan,date,fg_now:ref?.fg_now,origin:planned?'App':date?'App · production date':'App · date missing'})
 }
 return {...fg,jobs:[...jobs,...(fg.jobs||[]).filter(x=>!used.has(x))],appCount:jobs.length}
}
export function suggestions(d){
 const map=new Map(),seen=new Set()
 for(const [list,old] of [[d.jobs||[],false],[d.old||[],true]])for(const x of list){
  const customer=String(x.customer||'').trim(),code=String(x.code||'').trim().toUpperCase(),name=String(x.model||x.name||'').trim()
  const qty=Number(old?x.stock:x.fg_now),wo=String(x.wo||'').trim(),jc=String(x.jc||'').trim(),date=String(x.date||'').slice(0,10)
  if(old&&!(qty>0))continue
  if(!customer&&!code&&!name&&!wo&&!jc)continue
  const id=JSON.stringify([customer.toUpperCase().replace(/\s+/g,' '),code&&!/^(NIL|NA|N\/A|-)$/.test(code)?code:[code,name,wo||jc]])
  let r=map.get(id)
  if(!r){r=[customer||'Check customer',name,code||'No code',0,0,id,[],false];map.set(id,r)}
  if(!r[1])r[1]=name
  if(!old){
   const key=JSON.stringify([id,wo,jc,date,name,x.plan])
   if(!seen.has(key)){
    seen.add(key)
    r[6].push({date,jc,wo,qty:Number(x.plan)||0,name,origin:x.origin||"Plan vs FG"})
   }
   if(x.fg_now!=null&&x.fg_now!==''&&Number.isFinite(qty)){r[3]=Math.max(0,qty);r[7]=true}
  }else if(!r[7]){r[3]=qty;r[7]=true}
 }
 return [...map.values()].sort((a,b)=>a[0].localeCompare(b[0])||a[2].localeCompare(b[2]))
}
function planLabel(x){
 return (x[6]||[]).map(p=>[p.origin,p.date,p.jc?'JC '+p.jc:'',p.wo,'Plan '+(p.qty||'—'),p.name!==x[1]?p.name:''].filter(Boolean).join(' · ')).join(' | ')
}
function itemLabel(x){
 return x[2]+' · '+x[1]+(x[6]?.length?' | '+planLabel(x):'')+(x[3]>0?'':' | Verify FG before dispatch')
}
export function parseReview(text){
 const m=/const data=(\[.*?\]),\$=id=>/s.exec(text)
 if(!m)throw Error('Select a Dispatch Confirm HTML file.')
 const rows=JSON.parse(m[1])
 if(!rows.length||!rows.every(r=>Array.isArray(r)&&r.slice(0,3).every(x=>typeof x==='string')&&Number.isFinite(r[3])&&r[3]>0&&Number.isInteger(r[5]))||new Set(rows.map(r=>r[5])).size!==rows.length)throw Error('Invalid stock rows')
 return rows
}
export function valid(q,d){return !!d&&((d.s==='Y'&&q>0&&d.n===q)||(d.s==='P'&&d.n>0&&Number.isInteger(d.n)&&d.n<q&&!!d.r.trim())||(d.s==='H'&&d.n===0&&!!d.r.trim()))}
export function match(x,c,i){
 const norm=v=>String(v).toLowerCase().replace(/[\s.]*[×*x]\s*/g,'x').replace(/\s+/g,'')
 const q=norm(i),customer=norm(x[0]),search=norm(c)
 return (customer.includes(search)||customer===search.replace(/packages$/,''))&&
  (norm(x[2]+' '+x[1]+' '+planLabel(x)).includes(q)||(x[6]||[]).some(p=>norm(p.wo).includes(q)||p.jc===q)||String(x[5])===i)
}
export function mount(host,owner,fetchRows,back,fetchDay,fetchProduction){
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
 <h2><button id="back">← Job Status</button> Dispatch Planning</h2><details id="difference" style="padding:12px;border:1px solid #b8d6cb;background:#f1faf6;margin-bottom:12px"></details>
 <label>Dispatch date <input type="date" id="day" value="${today}"></label>
 <button id="load">Refresh Plan + FG</button><label>Import review <input type="file" id="file" accept=".html"></label>
 <div id="source"></div>
 <label>Show <select id="scope"><option value="">All plans + FG</option><option value="app">Production App only</option><option value="plan">Production plans</option><option value="stock">Positive FG</option><option value="old">FG without plan</option><option value="check">Plan awaiting FG</option></select></label>
 <label>Plan date <select id="planDate"><option value="">All dates</option></select></label>
 <small>Plan qty is separate from FG. Tick planned items for review. Verify stock before release.</small><br>
 <label>Customer <input type="search" id="customer" list="names" placeholder="Customer name"></label><datalist id="names"></datalist>
 <label>Item <input type="search" id="item" placeholder="JC, WO, code, size or name"></label>
 <button id="clear">Clear filters</button><button id="print">Print selected</button><button id="pdf">Download PDF</button><button id="approve">Confirm marked rows</button><button id="csv">Download approved CSV</button>
 <small>Tick Print across customers. Y/P/H automatically ticks the row. Untick to omit it. Filters do not change print selection. Y · full FG shipment &nbsp; P · partial &nbsp; H · hold. Enter a reason or next date for P/H. Confirm applies across filters. Saved on this browser only, by date. No FG or ERP update.</small>
 <details ${typeof fetchDay==="function"?"open":"hidden"} style="border:1px solid #cadde5;padding:10px;margin:10px 0;border-radius:8px"><summary style="cursor:pointer;font-weight:bold">Actual dispatch · ERP invoices</summary>
<label>Verified FG closing <input type="date" id="closing"></label><button id="invoices">Check invoices</button>
<small>From the day after verified closing through dispatch date. Item totals across customers. Freight excluded. Verify cancellations and returns. No stock deduction.</small>
<div id="istatus"></div><div style="max-height:245px;overflow:auto"><table><thead><tr><th>Date</th><th>Item</th><th>Invoice</th><th>Customer</th><th>Qty</th><th>Review</th></tr></thead><tbody id="ilines"></tbody></table></div></details><div id="tot"></div><div id="grid"><table><thead><tr><th>Print</th><th>Ref</th><th>Customer</th><th>Item / Production plan</th><th>FG</th><th>Y/P/H</th><th>Send qty</th><th>Reason / next date</th></tr></thead><tbody id="rows"></tbody></table></div>`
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
 function printRows(){return plan.rows.filter(x=>plan.printFlags?.[x[5]]??!!plan.mark[x[5]]?.s)}
 function totals(){
 const count=printRows().length
 $('print').textContent='Print selected ('+count+')'
 $('print').disabled=!count;$('pdf').disabled=!count
 const checked=plan.rows.filter(x=>valid(x[3],plan.mark[x[5]]))
 $('tot').textContent=shown.length+' shown · '+checked.length+' / '+plan.rows.length+' reviewed · Send qty '+checked.reduce((s,x)=>s+plan.mark[x[5]].n,0)+' · '+(plan.approved?'Confirmed '+plan.approved:'Draft')
 $('csv').disabled=!plan.approved
 }
 function filter(){
 const c=$('customer').value.trim().toLowerCase(),i=$('item').value.trim().toLowerCase()
 shown=[];plan.rows.forEach((x,j)=>{const scope=$('scope').value,date=$('planDate').value,has=!!x[6]?.length
 const ok=match(x,c,i)&&(!date||x[6]?.some(p=>p.date===date))&&(!scope||(scope==='app'&&x[6]?.some(p=>p.origin?.startsWith('App')&&(!date||p.date===date)))||(scope==='plan'&&has)||(scope==='old'&&!has&&x[3]>0)||(scope==='stock'&&x[3]>0)||(scope==='check'&&has&&!x[3]));$('rows').rows[j].hidden=!ok;if(ok)shown.push(x)});totals();if(lines.length)displayInvoices()
 }
 function ref(x){return Number.isInteger(x[5])?x[5]:plan.rows.indexOf(x)+1}
 function draw(){
 $('source').textContent=plan.source
 const dates=[...new Set(plan.rows.flatMap(x=>(x[6]||[]).map(p=>p.date).filter(Boolean)))].sort().reverse()
 $('planDate').replaceChildren(new Option('All dates',''),...dates.map(v=>new Option(v,v)))
 $('scope').value=''
 $('names').replaceChildren(...[...new Set(plan.rows.map(x=>x[0]))].map(v=>new Option(v,v)))
 $('rows').replaceChildren()
 for(const x of plan.rows){
 const [c,name,code,q,,id]=x,tr=$('rows').insertRow(),s=document.createElement('select'),n=document.createElement('input'),r=document.createElement('input'),d=plan.mark[id]
 for(const k of (q>0?['','Y','P','H']:['','H']))s.add(new Option(k,k))
 s.value=d?.s||'';n.type='number';n.min=0;n.max=q;n.value=d?.n??'';n.disabled=s.value!=='P';r.value=d?.r||''
 const tick=document.createElement('input')
 tick.type='checkbox';tick.checked=plan.printFlags?.[id]??!!d?.s
 tick.setAttribute('aria-label','Print '+c+' '+code+' row '+ref(x))
 function remember(){plan.printFlags??={};plan.printFlags[id]=tick.checked}
 tick.onchange=()=>{remember();save();totals()}
 for(const v of [tick,ref(x),c,itemLabel(x),x[7]===false?'Unknown':String(q),s,n,r])tr.insertCell().append(v)
 function edit(){
 n.disabled=s.value!=='P'
 if(s.value!=='P')n.value=s.value==='Y'?q:s.value==='H'?0:''
 if(s.value)plan.mark[id]={s:s.value,n:Number(n.value),r:r.value};else delete plan.mark[id]
 plan.approved='';save();totals()
 }
 s.onchange=()=>{tick.checked=!!s.value;remember();if(s.value==='P')n.value='';edit()};n.oninput=r.oninput=edit
 }
 filter()
 }
 function replace(rows,source){
 if(!rows.length)return alert('No plan or FG rows found. Existing review retained.')
 if((Object.keys(plan.mark).length||printRows().length)&&!confirm('Replace this date’s review and clear its decisions and print selections? Download any approved CSV first.'))return
 plan={rows,source,mark:{}};save();draw()
 }
 async function refresh(){
 const id=++version;$('load').disabled=true
 try{let d=await batches(fetchRows,day,(count,from,to)=>{$('source').textContent='Loading FG · '+count+'/30 days checked · '+from+' to '+to},()=>id===version&&host.isConnected).catch(err=>{if(!fetchProduction||plan.rows.length)throw err;return {jobs:[],old:[],days:0}});if(id!==version||!host.isConnected)return
 let status='Plan vs FG only. '
 if(fetchProduction){
  $('source').textContent='Checking Production App job cards…'
  try{
   d=productionPlans(await fetchProduction(),day,d)
   status='Production App · '+d.appCount+' job cards + Plan vs FG. '
  }catch{
   if(id!==version||!host.isConnected)return
   if(plan.rows.length){$('source').textContent='Production App unavailable. Saved list retained. Retry Refresh Plan + FG.';return}
   status='Production App unavailable. Plan vs FG only. Retry refresh. '
  }
  if(id!==version||!host.isConnected)return
 }
 const rows=suggestions(d);$('source').textContent=plan.source
 if(!rows.length){$('source').textContent='No plans or FG returned for '+d.days+' days. '+plan.source;return}
 if(d.days<30&&plan.rows.length){$('source').textContent='FG timed out after '+d.days+' days. Saved review retained. '+plan.source;return}
 replace(rows,status+(!d.days?'FG unavailable · verify before dispatch. ':d.days<30?'Partial FG results. ':'')+'Production window · 30 days ending '+day+' + old FG. Includes zero-FG plans. Plan qty is not added to stock. Latest FG entry '+(d.fg_last||'unknown')+'. Checked '+new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST.')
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
 if((!old&&day===today)||(old&&!plan.approved&&!Object.keys(plan.mark).length&&!printRows().length&&day===today&&!plan.source.includes('Production App ·')&&!plan.source.startsWith('Imported')))refresh()
 }
 $('scope').onchange=$('planDate').onchange=filter
 $('day').onchange=openDay;$('load').onclick=refresh
 $('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 const id=++version;$('load').disabled=false
 try{const rows=parseReview(await f.text());if(id===version)replace(rows,'Imported snapshot · '+f.name+' · verify date and stock before confirmation.')}catch(err){alert(err.message)}
 e.target.value=''
 }
 $('customer').oninput=$('item').oninput=filter
 $('clear').onclick=()=>{$('scope').value=$('planDate').value='';$('customer').value=$('item').value='';filter()}
 $('approve').onclick=()=>{
 const selected=plan.rows.filter(x=>plan.mark[x[5]])
 if($('load').disabled)return alert('Wait for the FG refresh to finish.')
 if(!selected.length)return alert('Mark rows first.')
 const bad=selected.find(x=>!valid(x[3],plan.mark[x[5]]))
 if(bad)return alert('Check row '+ref(bad)+' · '+bad[2]+'. P requires a smaller quantity. P/H require a reason or date.')
 if(confirm('Confirm '+selected.length+' rows across all filters for '+day+'?')){plan.approved=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});save();totals()}
 }
 const values=x=>{const d=plan.mark[x[5]];return [ref(x),x[0],itemLabel(x),x[7]===false?'Unknown':x[3],d?.s||'',d?.n??'',d?.r||'']}
 const cols=['Ref','Customer','Item','FG','Y/P/H','Send qty','Reason / next date']
 $('pdf').onclick=()=>{
 const chosen=printRows()
 if(!chosen.length)return
 try{
 const status=plan.approved&&chosen.every(x=>plan.mark[x[5]])?'Confirmed rows · '+plan.approved:'Draft for review'
 const blob=dispatchPDF(day,cols,chosen.map(values),status)
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Dispatch_Plan_'+day+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch(e){alert('PDF export failed: '+e.message+'. Use Print selected and Save as PDF.')}
 }
 $('print').onclick=()=>{
 const chosen=printRows();if(!chosen.length)return alert('Tick at least one item to print.')
 const w=window.open('','_blank');if(!w)return alert('Allow print pop-ups for this portal.')
 const doc=w.document;doc.title='Dispatch '+day
 const style=doc.createElement('style');style.textContent='@page{size:A4 landscape;margin:10mm}body{font:10pt Arial;color:#14334a}table{width:100%;border-collapse:collapse}td,th{padding:5px;border:1px solid #9aafb9;height:9mm}td:nth-child(7){width:19%}tr{break-inside:avoid}th{background:#eef5f5}'
 doc.head.append(style)
 const title=doc.createElement('h2');title.textContent='STARISH  /  Dispatch review  ·  '+day+'  /  '+chosen.length+' lines'
 const table=doc.createElement('table');doc.body.append(title,plan.source,doc.createElement('br'),'Y = full, P = partial, H = hold. Verify oldest eligible stock. Write reason or next date for P/H.',table)
 const hr=table.createTHead().insertRow();for(const col of cols){const th=doc.createElement('th');th.textContent=col;hr.append(th)}
 const body=table.createTBody()
 for(const x of chosen){const tr=body.insertRow();values(x).forEach((v,i)=>tr.insertCell().textContent=i===4&&!v?'Y / P / H':v)}
 doc.body.append(doc.createElement('br'),'Dispatch in-charge ___________________    Time __________    Plant Head _____________________');w.print()
 }
 $('csv').onclick=()=>{
 if(!plan.approved)return
 const lines=[['Date',...cols,'Confirmed IST'],...plan.rows.filter(x=>plan.mark[x[5]]).map(x=>[day,...values(x),plan.approved])]
 const csv=lines.map(line=>line.map(v=>'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.download='Dispatch_'+day+'.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 differencePanel(root,today)
 openDay()
}

// Local reconciliation only. Never post customer files or mutate stock.
export function readCSV(text){
 const rows=[];let row=[],field='',quoted=false
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 for(let i=0;i<=text.length;i++){
 const c=text[i]??'\n'
 if(c==='"'&&quoted&&text[i+1]==='"'){field+='"';i++}
 else if(c==='"'&&(quoted||!field))quoted=!quoted
 else if(!quoted&&(c===','||c==='\n')){row.push(field.trim());field='';if(c==='\n'){rows.push(row);row=[]}}
 else field+=c
 }
 if(quoted)throw Error('Check CSV quotation marks.')
 return rows
}
function isoDay(v){
 const s=String(v||'').trim()
 if(/^\d{4}-\d\d-\d\d$/.test(s))return s
 const m=/^(\d{1,2})[- /]([A-Za-z]+|\d{1,2})[- /](\d{2,4})$/.exec(s)
 if(!m)return ''
 const month=Number(m[2])||'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].slice(0,3).toLowerCase())+1
 return m[3].padStart(4,'20')+'-'+String(month).padStart(2,'0')+'-'+m[1].padStart(2,'0')
}
export function compareFG(fg,inv,date){
 const n=v=>Number(String(v||'0').replaceAll(',','')),map=new Map(),issues=[],seen=new Set()
 let col=-1,day=''
 if(!fg[1]||!/^invoice no/i.test(inv[0]?.[1]||''))throw Error('Use the monthly FG sheet and Dispatch CSV with headers.')
 fg[1].forEach((v,i)=>{day=isoDay(fg[0][i])||day;if(day===date&&/^disp(atch)?$/i.test(v))col=i})
 if(col<0)throw Error('No DISP column for '+date+'. Check the FG month.')
 function add(code,customer,name,q,no,row){
 let key=code.toUpperCase().trim()
 if(!key||/^(NIL|NA|N\/A|-)$/.test(key)){key='Missing code · '+(no||'FG '+row);issues.push(key)}
 if(!Number.isFinite(q)||q<0){issues.push('Check '+(no||'FG row '+row)+' / '+key+' / '+q);return}
 if(!map.has(key))map.set(key,{code:key,customers:new Set(),items:new Set(),fg:0,erp:0,nos:new Set(),refs:[]})
 const r=map.get(key);r.customers.add(customer);r.items.add(name)
 if(no){r.erp+=q;r.nos.add(no)}else{r.fg+=q;r.refs.push(row)}
 }
 fg.slice(2).forEach((r,i)=>{if(!r[col]||/^total/i.test(r[3]||'')||n(r[col])===0)return;add(r[3]||'',r[1],r[2],n(r[col]),'',i+3)})
 const status=inv[0].findIndex(v=>/^(invoice )?status$/i.test(v))
 for(const r of inv.slice(1)){
 if(isoDay(r[0])!==date||/cancel|void|draft/i.test(r[status]||''))continue
 const no=r[1],codes=(r[7]||'').split(','),items=(r[6]||'').split(';').map(v=>/^(.*?)\s+x\s*([\d,.]+)\s*$/i.exec(v))
 if(!no||seen.has(no)) {issues.push('Missing or repeated invoice '+no);continue}
 seen.add(no)
 if(items.length!==codes.length||items.some(x=>!x)||items.reduce((s,x)=>s+n(x[2]),0)!==n(r[8])){issues.push('Check item split on '+no);continue}
 items.forEach((x,i)=>{if(!/freight|unloading/i.test(x[1])&&!/^(PI09999|SA05007)$/i.test(codes[i].trim()))add(codes[i],r[2],x[1].trim(),n(x[2]),no)})
 }
 if(!seen.size)issues.push('No invoice records for this date. Check sync.')
 if(status<0)issues.push('No invoice status column. Verify cancellations separately.')
 const rows=Array.from(map.values(),r=>[r.code,r.fg,r.erp,r.erp-r.fg,r.code.startsWith('Missing code')?'Check code':!r.fg?'Invoice only':!r.erp?'FG only':r.erp!==r.fg?'Qty mismatch':'Matched',[...r.customers].join(' / '),[...r.nos].join(', '),r.refs.join(', '),[...r.items].join(' / ')]).sort((a,b)=>Math.abs(b[3])-Math.abs(a[3]))
 return {rows,issues,count:seen.size}
}
function differencePanel(root,today){
 const wrap=root.getElementById('difference')
 wrap.innerHTML=`<summary style="cursor:pointer;font-weight:700">FG vs Invoice Difference</summary>
 <p>Select a date to compare FG dispatch with ERP invoices by item code and download mismatches.</p>
 <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
 <label>Report date <input type="date" required></label>
 <a target="_blank" rel="noopener noreferrer" style="background:#096b62;color:white;padding:11px 16px;border-radius:7px;font-weight:600;text-decoration:none">Open report ↗</a>
 <button type="button">Copy report link</button></div>
 <p role="status"></p><input readonly hidden aria-label="Report link" style="width:95%">
 <small>Opens in a new tab. Choose the Production Google account. If Edge uses another account, copy the link into the Production Chrome profile. Delayed FG entries can cause temporary differences.</small>`
 const date=wrap.querySelector('input[type=date]'),link=wrap.querySelector('a'),copy=wrap.querySelector('button'),msg=wrap.querySelector('[role=status]'),fallback=wrap.querySelector('[readonly]')
 function update(){
  fallback.hidden=true
  fallback.value=''
  copy.disabled=!date.value||!date.validity.valid
  msg.textContent=copy.disabled?'Select a valid report date.':''
  link.style.opacity=copy.disabled?'0.5':'1'
  if(copy.disabled)link.removeAttribute('href')
  else link.href='https://script.google.com/macros/s/AKfycbwUf46ru6T6bCuuw_LYaA774N1FtB9JZuXY_q65Be49lcsw8qJB4kTrqtkLzpwG9OQ8mg/exec?date='+encodeURIComponent(date.value)
 }
 date.value=today
 date.oninput=date.onchange=update
 update()
 copy.onclick=async()=>{
  const href=link.href
  if(copy.disabled)return
  try{await navigator.clipboard.writeText(href);if(link.href===href)msg.textContent='Link copied. Paste it into the Production Chrome profile.'}
  catch{fallback.value=link.href;fallback.hidden=false;fallback.select();msg.textContent='Copy the selected link with Ctrl+C.'}
 }
}

// A4 landscape. Render using browser fonts so local scripts and symbols survive export.
export function dispatchPDF(day,cols,rows,stamp){
 const canvas=document.createElement('canvas');canvas.width=2526;canvas.height=1785
 const ctx=canvas.getContext('2d');ctx.scale(3,3)
 const navy='#15354a',green='#086a62',edges=[26,67,194,437,497,555,619,816]
 function font(size,bold=false){ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif'}
 function label(s,x,y,color=navy){ctx.fillStyle=color;ctx.fillText(String(s),x,y)}
 function wrap(value,width){
 let line='',lines=[]
 for(const word of String(value).split(/\s+/)){
 if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line=''}
 if(line)line+=' '
 for(const char of word){if(ctx.measureText(line+char).width>width){lines.push(line);line=''}line+=char}
 }
 lines.push(line);return lines
 }
 const pages=[[]];let used=0
 font(9)
 for(const row of rows){
 const cells=row.map((v,i)=>wrap(i===4&&!v?'Y / P / H':v,edges[i+1]-edges[i]-12))
 const height=Math.max(31,12+11*Math.max(...cells.map(c=>c.length)))
 if(height>434)throw Error('Please shorten the note for row '+row[0])
 if(used+height>434){pages.push([]);used=0}
 pages.at(-1).push({cells,height});used+=height
 }
 let bytes=0;const parts=[],offsets=[0],enc=new TextEncoder()
 function add(v){const b=typeof v==='string'?enc.encode(v):v;parts.push(b);bytes+=b.length}
 function obj(id){offsets[id]=bytes;add(id+' 0 obj\n')}
 add('%PDF-1.4\n');obj(1);add('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
 obj(2);add('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n')
 pages.forEach((page,i)=>{
 ctx.fillStyle='white';ctx.fillRect(0,0,842,595)
 font(10,true);label('STARISH   /   DISPATCH PLANNING',26,24,green);label('PAGE '+(i+1)+' / '+pages.length,741,24)
 font(18,true);label('Dispatch plan  |  '+day,26,47)
 font(10,true);label(rows.length+' selected   |   Send qty '+rows.reduce((a,r)=>a+Number(r[5]),0).toLocaleString('en-IN'),570,47)
 font(9);label('Y = Full     P = Partial     H = Hold      |      Verify stock and oldest eligible lot before loading.',26,65)
 label(stamp,570,65,green)
 ctx.fillStyle=navy;ctx.fillRect(26,76,790,24);font(9,true)
 cols.forEach((col,j)=>label(j===4?'Y / P / H':col,edges[j]+6,91,'white'))
 let y=100;font(9);ctx.strokeStyle='#b6cbd1';ctx.lineWidth=0.45
 page.forEach(({cells,height},index)=>{
 ctx.fillStyle=index%2?'#eff6f7':'white';ctx.fillRect(26,y,790,height)
 cells.forEach((lines,j)=>{ctx.strokeRect(edges[j],y,edges[j+1]-edges[j],height);lines.forEach((line,k)=>label(line,edges[j]+6,y+15+11*k))})
 y+=height
 })
 font(10,true);label('Dispatch in-charge _________________________       Time ______________       Plant Head _________________________',26,565)
 const base=3+i*3
 obj(base);add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Sheet '+(base+2)+' 0 R >> >> /Contents '+(base+1)+' 0 R >>\nendobj\n')
 const stream='q 842 0 0 595 0 0 cm /Sheet Do Q\n'
 obj(base+1);add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream\nendobj\n')
 const img=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',0.94).split(',')[1]),c=>c.charCodeAt(0))
 obj(base+2);add('<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width 2526 /Height 1785 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n');add(img);add('\nendstream\nendobj\n')
 })
 const pos=bytes;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
 offsets.slice(1).forEach(x=>add(String(x).padStart(10,'0')+' 00000 n \n'))
 add('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+pos+'\n%%EOF\n')
 return new Blob(parts,{type:'application/pdf'})
}
