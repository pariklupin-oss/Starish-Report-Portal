/* Printing Buffer (16-12-2026): boards made on the Boardline that are waiting for Printing
   (the area behind Printing, near the Boardline). Supabase printing_buffer(), read-only.
   Pending = corrugation qty - printing qty per WO. Pallets = "No of Pallets" entered at corrugation (pro-rata),
   else boards / boards-per-pallet (3 ply 350, 5 ply 250). Pallet type from board size (BOM deckle + area per box). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const dt=s=>{if(!s)return '—';const[d,t]=String(s).split(' ');return d.split('-').reverse().join('-')+(t?' '+t:'');};
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,data:null,busy:false,err:'',f:'all',q:'',at:0};
const hrs=s=>{if(!s)return null;const t=new Date(s.replace(' ','T')+':00+05:30').getTime();return (Date.now()-t)/36e5;};
const ageTxt=h=>h==null?'—':h<1?Math.round(h*60)+' min':h<48?h.toFixed(1)+' h':(h/24).toFixed(1)+' days';
const lvl=(p)=>p>=90?'red':p>=70?'amb':'ok';

function rows(){const d=S.data;if(!d)return[];const q=S.q.trim().toLowerCase();
 return (d.jobs||[]).filter(j=>S.f==='all'||(S.f==='old'&&num(j.age_h)>=num(d.cfg?.old_hours||24))||(S.f==='started'&&j.started)||(S.f==='big'&&j.ptype==='Large')||(S.f==='over'&&j.oversize))
  .filter(j=>!q||[j.wo,j.jc,j.customer,j.item,j.model].join(' ').toLowerCase().includes(q));}

function html(){const d=S.data;
 const head=`<div class="bf-top"><h2>Printing Buffer</h2><span class="bf-sub">Boards made on the Boardline and waiting for Printing (area behind Printing, near the Boardline)</span></div>`;
 if(S.err)return head+`<div class="bf-card bf-err">Could not load: ${esc(S.err)} <button type="button" class="bf-btn" id="bfLoad">Try again</button></div>`;
 if(!d)return head+'<div class="bf-card">Loading…</div>';
 const all=d.jobs||[],cap=num(d.cap_sqft),sq=all.reduce((a,j)=>a+num(j.sqft),0),pal=all.reduce((a,j)=>a+num(j.pallets),0),brd=all.reduce((a,j)=>a+num(j.pend_boards),0);
 const pct=cap?Math.round(sq*100/cap):0,L=lvl(pct),oldH=num(d.cfg?.old_hours||24),old=all.filter(j=>num(j.age_h)>=oldH).length;
 const by=t=>all.filter(j=>j.ptype===t).reduce((a,j)=>a+num(j.pallets),0);
 const lp=hrs(d.last_print),stale=lp!=null&&lp>6;
 let h=head+`<div class="bf-fresh ${stale?'warn':''}">Data: last Corrugation entry <b>${esc(dt(d.last_corr))}</b> · last Printing entry <b>${esc(dt(d.last_print))}</b>${stale?' — <b>Printing entries are not up to date. Jobs already printed may still show here.</b>':''} <button type="button" class="bf-btn" id="bfLoad">${S.busy?'Loading…':'⟳ Refresh'}</button></div>
 <div class="bf-kpis">
  <div class="bf-k ${L}"><small>Area used</small><b>${pct}%</b><span>${fmt(sq)} of ${fmt(cap)} sq ft</span></div>
  <div class="bf-k"><small>Jobs waiting for Printing</small><b>${all.length}</b><span>${old} waiting ${oldH}+ hours</span></div>
  <div class="bf-k"><small>Pallets</small><b>${fmt(pal)}</b><span>Large ${by('Large')} · Medium ${by('Medium')} · Small ${by('Small')}</span></div>
  <div class="bf-k"><small>Boards waiting</small><b>${fmt(brd)}</b><span>boards (not boxes)</span></div>
 </div>
 <div class="bf-bar"><div class="bf-fill ${L}" style="width:${Math.min(pct,100)}%"></div></div>
 ${pct>=100?`<div class="bf-card bf-err"><b>Area is full (${pct}%).</b> Boards on the floor need about ${fmt(sq)} sq ft but the area holds about ${fmt(cap)} sq ft. Hold big jobs on the Boardline or clear the oldest jobs first.</div>`:''}
 <div class="bf-bar2"><div class="bf-chips">${[['all','All'],['old','Waiting '+oldH+'+ h'],['big','Large pallets'],['over','Board bigger than pallet'],['started','Printing started']].map(([k,t])=>`<button type="button" data-bff="${k}" class="${S.f===k?'on':''}">${t}</button>`).join('')}</div>
 <input id="bfQ" class="bf-q" placeholder="Search WO / customer / item" value="${esc(S.q)}"><button type="button" class="bf-btn" id="bfCsv">⬇ Excel (CSV)</button></div>`;
 const R=rows();
 h+=`<div class="bf-wrap"><table class="bf-t"><thead><tr><th>#</th><th>WO / JC</th><th>Customer</th><th>Item</th><th>Ply</th><th>Board size (ft)</th><th>Pallet</th><th class="n">Pallets</th><th class="n">Boards waiting</th><th class="n">Area sq ft</th><th>Boardline done</th><th>Waiting</th><th>Printing</th></tr></thead><tbody>`+
 (R.length?R.map((j,i)=>{const a=num(j.age_h),cls=a>=oldH*2?'r-red':a>=oldH?'r-amb':'';
  return `<tr class="${cls}"><td>${i+1}</td><td><b>${esc(j.wo)}</b><small>JC ${esc(j.jc)}</small></td><td>${esc(j.customer)}</td><td>${esc(j.model)}<small>${esc(j.item)}</small></td><td>${esc(j.plies||'—')}</td>
  <td>${j.board_w_ft?esc(j.board_w_ft)+' × '+esc(j.board_l_ft):'—'}${j.oversize?'<small class="bf-red">Board bigger than pallet</small>':''}</td>
  <td><span class="bf-pt pt-${esc(j.ptype)}">${esc(j.ptype)}</span></td><td class="n"><b>${fmt(j.pallets)}</b></td>
  <td class="n">${fmt(j.pend_boards)}<small>${fmt(j.printed)} / ${fmt(j.corr)} boxes printed</small></td><td class="n">${fmt(j.sqft)}</td>
  <td>${esc(dt(j.corr_end))}</td><td class="${a>=oldH?'bf-red':''}">${ageTxt(a)}</td><td>${j.started?'<span class="bf-amb">Started</span>':'Not started'}</td></tr>`;}).join(''):'<tr><td colspan="13" class="bf-empty">No jobs</td></tr>')+`</tbody></table></div>`;
 const ar=(d.cfg?.area_ft||[]).map(a=>`${esc(a.name)} ${a.l} × ${a.w} ft (${Math.round(num(a.use)*100)}% usable)`).join(' + ');
 h+=`<p class="bf-note">How it is worked out: Boards waiting = Corrugation qty − Printing qty for each job (closed jobs and jobs already in Gluing / Stitching / Strapping / OQC are left out). Pallets = "No of Pallets" entered at Corrugation (for the unprinted part); if not entered, boards ÷ boards per pallet (3 ply 350, 5 ply 250). Board size is worked out from BOM (deckle and paper per box), so it is approximate. Pallet type is the smallest pallet the board fits on (Small 5×4, Medium 7×4, Large 10×5 ft, 1 ft overhang allowed). Area per pallet includes 1 ft gap. Area capacity: ${ar} = ${fmt(cap)} sq ft (forklift road of 11 ft not counted).</p>`;
 return h;}

async function load(){if(S.busy)return;S.busy=true;S.err='';draw();
 try{S.data=await rpc('printing_buffer');S.at=Date.now();}catch(e){S.err=e.message;}finally{S.busy=false;draw();}}

function csv(){const R=rows(),h=['WO','JC','Customer','Item code','Item','Ply','Board W ft','Board L ft','Pallet type','Board bigger than pallet','Pallets','Boards waiting','Boxes corrugation','Boxes printed','Area sq ft','Boardline done','Waiting hours','Printing started'];
 const cell=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
 const L=R.map(j=>[j.wo,j.jc,j.customer,j.item,j.model,j.plies,j.board_w_ft,j.board_l_ft,j.ptype,j.oversize?'Yes':'',j.pallets,j.pend_boards,j.corr,j.printed,j.sqft,dt(j.corr_end),j.age_h,j.started?'Yes':'No']);
 const url=URL.createObjectURL(new Blob(['\ufeff'+[h,...L].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='Printing_Buffer_'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}

function draw(){const r=S.root;if(!r||!r.isConnected)return;if(!r.querySelector('[data-print-view]')){
 r.innerHTML='<div style="display:flex;gap:8px;margin:10px 0;flex-wrap:wrap"><button class="bf-btn" data-print>Printing Buffer</button><button class="bf-btn" data-floor>Boardline Floor · Space & Pallets</button></div><div data-print-view></div><div data-floor-view hidden></div>'
 const print=r.querySelector('[data-print-view]'),floor=r.querySelector('[data-floor-view]')
 r.querySelector('[data-print]').onclick=()=>{print.hidden=false;floor.hidden=true}
 r.querySelector('[data-floor]').onclick=()=>{
 print.hidden=true;floor.hidden=false
 if(floor.firstChild)return
 floor.innerHTML='<div data-balance></div><details><summary>Previous local register · separate from automatic balance</summary><div data-legacy></div></details>'
 autoFloor(floor)
 floor.querySelector('[data-legacy]').parentElement.ontoggle=function(){
 if(!this.open||this.querySelector('iframe'))return
 const frame=document.createElement('iframe')
 frame.title='Boardline Floor'
 frame.style.cssText='width:100%;border:0;height:78vh;background:white'
 frame.onload=()=>syncFloor(r)
 frame.srcdoc=FLOOR_PAGE
 floor.querySelector("[data-legacy]").append(frame)
 }
 }
 }
 r.querySelector('[data-print-view]').innerHTML=html();syncFloor(r);const $=s=>r.querySelector(s);
 if($('#bfLoad'))$('#bfLoad').onclick=load;if($('#bfCsv'))$('#bfCsv').onclick=csv;
 r.querySelectorAll('[data-bff]').forEach(b=>b.onclick=()=>{S.f=b.dataset.bff;draw();});
 if($('#bfQ'))$('#bfQ').oninput=e=>{S.q=e.target.value;const pos=e.target.selectionStart;draw();const s=r.querySelector('#bfQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};}

const CSS=`.bf-root{max-width:1500px;color:#1f2d3a}.bf-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.bf-top h2{margin:0}.bf-sub{color:#5d6b74;font-size:13px}
.bf-root .bf-btn,.bf-root .bf-chips button{border:1px solid #d5dde5;background:#fff;color:#1f2d3a;border-radius:10px;padding:7px 12px;font-weight:600;cursor:pointer}
.bf-root .bf-chips button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}.bf-chips{display:flex;flex-wrap:wrap;gap:6px}
.bf-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:10px 0}.bf-err{border-left:4px solid #d32f2f;color:#8e1b1b}
.bf-fresh{font-size:13px;color:#43515a;margin:0 0 10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.bf-fresh.warn{background:#fff3e0;border-left:4px solid #f08c00;padding:8px 12px;border-radius:8px;color:#7a3e00}
.bf-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.bf-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78}
.bf-k small{display:block;color:#5d6b74;font-size:12px}.bf-k b{display:block;font-size:24px;margin:2px 0}.bf-k span{color:#5d6b74;font-size:12.5px}
.bf-k.ok{border-top-color:#2e7d32}.bf-k.amb{border-top-color:#f08c00}.bf-k.amb b{color:#c25e00}.bf-k.red{border-top-color:#d32f2f}.bf-k.red b{color:#c62828}
.bf-bar{height:12px;background:#e8edf1;border-radius:8px;margin:12px 0;overflow:hidden}.bf-fill{height:100%}.bf-fill.ok{background:#43a047}.bf-fill.amb{background:#f08c00}.bf-fill.red{background:#d32f2f}
.bf-bar2{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 10px}.bf-q{flex:1;min-width:200px;padding:8px;border:1px solid #d5dde5;border-radius:8px}
.bf-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.bf-t{width:100%;border-collapse:collapse;font-size:13px}.bf-t th{background:#263238;color:#fff;text-align:left;padding:9px 8px;white-space:nowrap}
.bf-t td{padding:8px;border-bottom:1px solid #edf0f2;vertical-align:top}.bf-t td small{display:block;color:#6b7780;font-size:11.5px}.bf-t .n{text-align:right;white-space:nowrap}
.bf-t tr.r-amb td{background:#fff8ec}.bf-t tr.r-red td{background:#fdecea}.bf-red{color:#c62828!important;font-weight:700}.bf-amb{color:#c25e00;font-weight:700}
.bf-pt{display:inline-block;border-radius:8px;padding:1px 8px;font-size:12px;font-weight:700}.pt-Large{background:#fdecea;color:#c62828}.pt-Medium{background:#fff3e0;color:#c25e00}.pt-Small{background:#e7f6ee;color:#15803d}
.bf-empty{text-align:center;color:#6b7780;padding:20px}.bf-note{color:#5d6b74;font-size:12.5px;margin:10px 2px}`;

export function mountBuffer(el){if(!el)return;S.root=el;el.classList.add('bf-root');
 if(!document.getElementById('bfCss')){const s=document.createElement('style');s.id='bfCss';s.textContent=CSS;document.head.appendChild(s);}
 draw();if(!S.data||Date.now()-S.at>5*60e3)load();}

function syncFloor(root){
 const w=root.querySelector('[data-floor-view] iframe')?.contentWindow
 if(w?.setJobs && w.floorData!==S.data){
 w.setJobs(S.data?.jobs||[])
 w.floorData=S.data
 }
}
const FLOOR_PAGE="<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>Boardline Floor</title>\n<style>body{margin:auto;padding:3%;max-width:1250px;background:#eff4f6;color:#163348;font:15px/1.5 system-ui}section,form,details{background:white;padding:16px;border-radius:12px;margin:14px 0;overflow:auto}h1,h3{margin:0}small{color:#516879}button,input,select{font:inherit;padding:8px;border:1px solid #c9d6db;border-radius:6px;margin:3px;max-width:92%}button{background:#106758;color:white;cursor:pointer}button:disabled{opacity:.4}table{border-collapse:collapse;width:100%;text-align:left;white-space:nowrap}td,th{padding:10px;border-bottom:1px solid #dae4e8}th{background:#e6f0f4}header{background:#12354c;color:white;padding:18px;border-radius:12px}strong{color:#ab411f}label{display:inline-grid;font-size:13px}summary{cursor:pointer;font-weight:bold}</style>\n<header>BOARDLINE &nbsp; / &nbsp; FLOOR CONTROL<h1>Space & pallet register</h1>Single browser · Local entries only · No ERP updates</header>\n<section id=\"stats\"></section>\n<details open><summary>Printing Buffer · Select work order</summary>Verify pallets, boards and arrival before saving. Add Loading and Manual work orders below. <p id=\"pick\">No printing records loaded.</p></details>\n<form id=\"entry\"><h3>Receive pallets / Manual return</h3>\n<label>Work order<input name=\"wo\" required pattern=\"[0-9]{4}/[0-9]{2}/[0-9]{4}\" placeholder=\"2627/12/0114\"></label>\n<label>Next destination<select name=\"route\"><option>2 Color Printer Slotter</option><option>Manual → Printing</option><option>Manual</option><option>Loading via OQC</option><option>Verify route</option></select></label>\n<label>Actual pallets<input name=\"qty\" type=number required min=1 max=9999></label>\n<label>Boards here<input name=\"boards\" type=number required min=1></label>\n<label>Arrival IST<input name=\"at\" type=datetime-local required></label>\n<label>Area per pallet incl. gap (ft²)<input name=\"area\" type=number min=0.01 step=any placeholder=\"Optional\"></label>\n<button>Add batch</button><br><small>Enter only new arrivals. For Manual → Printing, remove each pallet when it leaves. Add it back under Printing only if physically returned here.</small></form>\n<section><h3>Estimated clearance • oldest arrival first</h3>\n<label>Combined active printers, boards/h<input type=number min=0 id=\"printRate\"></label>\n<label>Manual, boards/h<input type=number min=0 id=\"manualRate\"></label>\n<label>Setup per batch, min<input type=number min=0 id=\"setup\" value=0></label>\n<p>Use effective speeds including normal stops. Blank or zero pauses forecast. Times from now assume one shared queue per process and equal loads per pallet. Last pickup frees floor space. Empty pallet availability is separate.</p><div id=\"list\"></div></section>\n<details><summary>Movement history & backup</summary><button id=\"save\">Download JSON</button><button id=\"undo\">Undo last entry</button><div id=\"log\"></div></details>\n<script>\nconst $=id=>document.getElementById(id), f=$('entry').elements,key='starish.floor.v1', clock=()=>new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),ist=()=>new Date(Date.now()+19800000).toISOString().slice(0,16)\nconst safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;')\nlet state=JSON.parse(localStorage.getItem(key)||'{\"rows\":[],\"history\":[]}')\nfunction commit(rows,msg,h=state.history.concat({time:clock(),msg,before:state.rows})){\n if(localStorage.getItem(key)!==null&&localStorage.getItem(key)!==JSON.stringify(state))return alert('Changed in another tab. Reload first.')\n let next={rows,history:h};try{localStorage.setItem(key,JSON.stringify(next))}catch{return alert('Storage unavailable. Entry NOT saved.')}state=next;draw()\n}\nwindow.setJobs=jobs=>{\n const p=$('pick');p.textContent=jobs.length?'':'No printing records loaded. Use manual entry.'\n for(const j of jobs){\n const b=document.createElement('button')\n b.textContent=j.wo+' · '+j.pallets+' pallets / '+j.pend_boards+' boards'\n b.onclick=()=>{\n f.wo.value=j.wo; f.route.selectedIndex=0\n f.at.value=String(j.corr_end||'').replace(' ','T').slice(0,16)\n f.qty.value=j.pallets;f.boards.value=j.pend_boards\n f.area.value=j.pallets&&j.sqft?(j.sqft/j.pallets).toFixed(2):''\n f.qty.focus()\n };p.append(b)\n }\n}\n$('entry').onsubmit=e=>{e.preventDefault();let x={wo:f.wo.value,r:f.route.selectedIndex,n:+f.qty.value,b:+f.boards.value,a:+f.area.value,t:f.at.value}\nif(x.b<x.n||x.t>ist())return alert('Check board count and arrival time.')\nif(state.rows.some(y=>y.wo===x.wo)&&!confirm('Already on floor. Add a separate incoming batch?'))return\ncommit([...state.rows,x].sort((a,b)=>a.t.localeCompare(b.t)),x.wo+' +'+x.n+' pallets / '+x.b+' boards • '+f.route.value);e.target.reset()}\nfunction move(i){\nlet x=state.rows[i], loading=x.r===3\nif(x.r===4){let r=prompt('0 Printing, 1 Manual then Printing, 2 Manual, 3 Loading');if(!/^[0123]$/.test(r))return;return commit(state.rows.map(y=>y===x?{...y,r:+r}:y),x.wo+' route '+f.route.options[r].text)}\nlet n=loading?Number(prompt('Pallets physically transferred after OQC?',1)):1\nif(!Number.isInteger(n)||n<1||n>x.n)return\nlet b=n===x.n?x.b:Number(prompt('Actual boards leaving',Math.round(x.b*n/x.n)))\nif(!Number.isInteger(b)||b<n||b>x.b-x.n+n)return alert('Invalid boards. Nothing saved.')\nlet msg=x.wo+' −'+n+' pallets / '+b+' boards → '+f.route.options[x.r].text\nif(confirm(msg+' • Confirm physical movement?'))commit(state.rows.map(y=>y===x?{...y,n:x.n-n,b:x.b-b}:y).filter(y=>y.n),msg)\n}\nfunction draw(){\nlet rows=state.rows,sum=k=>rows.reduce((s,x)=>s+Number(x[k]),0),area=rows.reduce((s,x)=>s+x.n*x.a,0),q=[0,0],soon=0\nlet html='<table><tr><th>WO / Next</th><th>Pallets</th><th>Boards</th><th>Wait</th><th>First → last pickup</th><th>Physical movement</th></tr>'\nrows.forEach((x,i)=>{\nlet age=(Date.now()-Date.parse(x.t+':00+05:30'))/36e5,j=x.r===0?0:1,v=Number($(j?'manualRate':'printRate').value),eta='Unscheduled'\nif(x.r<3&&v>0){let start=q[j]+Math.max(0,+$('setup').value),run=60*x.b/v; q[j]=start+run;eta=Math.ceil(start)+' → '+Math.ceil(start+run*(x.n-1)/x.n)+' min';soon+=Math.max(0,Math.min(x.n,1+Math.floor((120-start)*x.n/run)))}\nhtml+='<tr><td><b>'+safe(x.wo)+'</b><br>'+f.route.options[x.r].text+'<br><small>'+safe(x.t).replace('T',' ')+'</small></td><td>'+Number(x.n)+'</td><td>'+Number(x.b)+'</td><td>'+(age>=24?'<strong>':'')+age.toFixed(1)+' h'+(age>=24?'</strong>':'')+'</td><td>'+eta+'</td><td><button onclick=\"move('+i+')\">'+(['Printing −1','Manual −1','Manual −1','Shifted to Loading','Set route'][x.r])+'</button></td></tr>'\n})\n$('list').innerHTML=html+'</table>'\n$('stats').innerHTML='<h3>'+new Set(rows.map(x=>x.wo)).size+' confirmed jobs &nbsp; · &nbsp; '+sum('n')+' pallets &nbsp; · &nbsp; '+sum('b')+' boards</h3>'+Array.from(f.route.options,(o,i)=>o.text+' '+rows.filter(x=>x.r===i).reduce((s,x)=>s+Number(x.n),0)).join(' &nbsp; | &nbsp; ')+'<p>Recorded area '+area.toFixed(1)+' / 2,591 ft² · '+(rows.some(x=>!x.a)||!rows.length?'Occupancy incomplete':(area*100/2591).toFixed(1)+'% of capacity')+' · Estimated pickups within 2 h at entered speeds: '+soon+'</p>Only verified entries count. Zero entries does not mean an empty floor.'\n$('log').innerText=state.history.slice().reverse().map(h=>h.time+' IST • '+h.msg).join('\\n')\n}\n$('undo').onclick=()=>{let h=state.history.at(-1);if(h&&confirm('Undo '+h.msg+'?'))commit(h.before,'',state.history.slice(0,-1))}\n$('save').onclick=()=>{let a=document.createElement('a');a.download='floor.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(state)]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}\nfor(let id of ['manualRate','printRate','setup'])$(id).oninput=draw\ndraw();setInterval(draw,60000)\n</script>\n\r\n"

// Completed production entries only. Quantities stay in output units until conversion.
function floorTimes(d){
 const a=String(d['Production Date']||'').split(/[\/\-]/)
 if(a.length!==3)return [NaN,NaN]
 if(a[0].length!==4)a.reverse()
 const time=k=>{const m=/^(\d{1,2}):(\d{2})/.exec(d[k]||'');return m?Date.UTC(+a[0],+a[1]-1,+a[2],+m[1],+m[2])-19800000:NaN}
 const start=time('Start Time'),end=time('End Time')
 return [start,end+(end<start?86400000:0)]
}
function floorRoute(p){
 if(/CORRUGAT|BOARDLINE/i.test(p))return 'Boardline'
 if(/STRAP|BUNDL|QUALITY|OUTWAR|OQC/i.test(p))return 'Auto'
 if(/MANUAL|PUNCH|CREAS|PAST|ROTARY/i.test(p))return 'Manual'
 if(/PRINT|SLOT/i.test(p))return 'Printing'
 if(/LOAD|DISPATCH/i.test(p))return 'Loading'
 return 'Other'
}
function floorModel(raw,refs,moves,now,closed={}){
 const diffs=[]
 const status=x=>String(x.d['ERP Status']||'').trim().toLowerCase()
 const final=s=>/^(closed|completed|complete|finished|cancelled|canceled)$/i.test(String(s||'').trim())
 const sum=(xs,k)=>xs.reduce((n,x)=>n+x[k],0)
 function resolved(xs){
  if(xs.some(x=>final(x.d['Process Status'])||final(status(x))))return true
  if(!xs.length||xs.some(x=>!x.input&&status(x)!=='submitted'))return false
  const plan=Math.max(...xs.map(x=>num(x.d['Plan Qty'])))
  if(plan>0&&sum(xs,'out')>=plan&&!xs.some(x=>status(x)==='partial'))return true
  const last=xs.slice().sort((a,b)=>(a.end||0)-(b.end||0)).pop()
  return status(last)==='submitted'&&xs.every(x=>['submitted','partial'].includes(status(x)))
 }
 const groups=new Map(), seen=new Set(),rows=[],samples={Printing:[],Manual:[]},notes=[]
 for(const rec of raw){
  const d=rec.data,wo=String(d?.['WO No']||'').trim()
  if(!wo||rec.row_id&&seen.has(rec.row_id))continue
  if(rec.row_id)seen.add(rec.row_id)
  const p=d['Process Name']||d['Machine Name']||'',kind=floorRoute(p),[start,end]=floorTimes(d)
  const out=num(d['Production Qty']),input=num(d['Input Qty'])||(out+num(d['Rej Qty']??d['Rejection Qty']))
  const key=JSON.stringify([wo,String(d['JC No']||'').trim()])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push({wo,d,p,kind,start,end,out,input,seq:num(d['Route Sequence'])||({Boardline:1,Printing:2,Manual:3,Other:4,Loading:5}[kind]||6),pal:num(d['No of Pallets']),id:rec.row_id})
 }
 const refMap=new Map(refs.map(j=>[j.wo,j]))
 for(const g of groups.values()){
  const wo=g[0].wo
  const corr=g.filter(x=>x.kind==='Boardline'&&x.out>0).sort((a,b)=>a.end-b.end)
  if(!corr.length)continue
  const ref=refMap.get(wo),base=corr[0].d,ups=num(base.UPS)||(ref?.pend_boards>0?Math.round((ref.corr-ref.printed)/ref.pend_boards):0)
  const stages=g.filter(x=>!['Boardline','Auto'].includes(x.kind)).sort((a,b)=>a.seq-b.seq)
  const dest=String(base.Destination||'').trim()
  let first=stages[0]?.kind||floorRoute(dest)
  if(first==='Other'&&!stages.length&&g.some(x=>x.kind==='Auto'&&/OQC|QUALITY|OUTWAR/i.test(x.p))&&!dest)first='Loading'
  if(!ups||corr.some(x=>num(x.d.UPS)&&num(x.d.UPS)!==ups)){notes.push(wo+' • check UPS');continue}
  for(const x of stages)if(samples[x.kind]&&x.input>0&&x.end<=now&&x.end>=now-604800000&&x.end>x.start)samples[x.kind].push([x.start,x.end,x.input/ups])
  
  const manualPrint=first==='Manual'&&stages.some(x=>x.kind==='Printing')
  const total=corr.reduce((s,x)=>s+x.out,0),pals=corr.reduce((s,x)=>s+x.pal,0)
  const mixed=new Set(corr.map(x=>String(x.d.Destination||'').trim().toLowerCase()).filter(Boolean)).size>1
  if(mixed||first==='Other'||first==='Auto'||first==='Boardline'||(stages.length&&['Loading','Printing','Manual'].includes(floorRoute(dest))&&floorRoute(dest)!==first)){
   notes.push(wo+' • verify route / '+(dest||stages[0]?.p||'unknown'));continue
  }
  const stage=stages.filter(x=>x.kind===first&&x.seq===stages[0]?.seq)
  const woClosed=/^(true|1|closed)$/i.test(String(closed[wo]?.closed))||g.some(x=>final(x.d['WO Status'])||final(x.d['Job Status'])||final(x.d['JC Status']))
  const printStages=stages.filter(x=>x.kind==='Printing')
  const print=printStages.filter(x=>x.seq===printStages[0]?.seq)
  const downstream=stages.some(x=>x.seq>(print[0]?.seq||stage[0]?.seq)&&x.kind!=='Loading'&&resolved(stages.filter(y=>y.seq===x.seq)))
  const after=(source,target)=>target.length&&!target.some(x=>final(x.d['Process Status'])||final(status(x)))&&source.some(x=>x.end>Math.max(...target.map(t=>t.end||0)))
  const finished=woClosed||downstream||(resolved(print)&&!after(corr,print))
  function balance(source,target,route,complete,returned=false){
   let used=sum(target,'input')
   const output=sum(source,'out'),delta=output-used
   if(delta&&(complete||delta<0))diffs.push({wo,route,output,used,delta,reason:woClosed?'WO closed / complete':complete?'Process complete':'Input exceeds output'})
   if(complete)return
   for(const x of source){
    const n=Math.min(used,x.out);used-=n
    add(x,route,x.out-n,returned)
   }
  }
  function add(x,route,units,returned=false){
   if(units<=0)return
   const key=JSON.stringify([wo,x.id||x.end]),boards=Math.ceil(units/ups)
   const factor=returned?pals/total:x.pal/x.out
   let count=factor>0?Math.ceil(units*factor-1e-8):ref?.pallets>0&&ref.pend_boards>0?Math.ceil(boards*ref.pallets/ref.pend_boards):0
   const shifted=route==='Loading'?num(moves[key]):0
   if(shifted>count)notes.push(wo+' • review loading count')
   if(count&&shifted>=count)return
   const left=count-shifted,area=ref?.pallets>0?ref.sqft/ref.pallets*left:0
   rows.push({wo,customer:base.Customer||'',route,returned,key,count,left,boards:shifted?Math.ceil(boards*left/count):boards,end:x.end,area,manualPrint})
  }
  if(first==='Loading'){
   if(!woClosed&&!resolved(stage))for(const x of corr)add(x,first,x.out)
   continue
  }
  balance(corr,stage,first,finished||(resolved(stage)&&!after(corr,stage)))
  if(manualPrint){
   const lastManual=Math.max(...stages.filter(x=>x.kind==='Manual'&&x.seq<print[0].seq).map(x=>x.seq))
   const manual=stages.filter(x=>x.kind==='Manual'&&x.seq===lastManual&&x.out>0).sort((a,b)=>a.end-b.end)
   if(manual.length)balance(manual,print,'Manual → Printing',woClosed||downstream||(finished&&!after(manual,print)),true)
   if(!Number.isFinite(lastManual)||lastManual!==stage[0]?.seq)notes.push(wo+' • verify manual sequence')
  }
 }
 const rates={}
 for(const [k,list] of Object.entries(samples)){
  let until=0,ms=0,n=0
  for(const [a,b,q] of list.sort((a,b)=>a[0]-b[0])){ms+=Math.max(0,b-Math.max(until,a));until=Math.max(until,b);n+=q}
  rates[k]=ms?n*3600000/ms:0
 }
 const queue={Manual:0,Printing:0}
 rows.sort((a,b)=>(a.end||Infinity)-(b.end||Infinity))
 for(const r of rows)if(rates[r.route]){queue[r.route]+=60*r.boards/rates[r.route];r.eta=Math.ceil(queue[r.route])}
 return {rows,rates,notes,diffs}
}
function autoFloor(host){
 const key='starish.floor.loading.v2'
 let raw=null,closed={},stamp='',error='',busy=false
 const body=host.querySelector('[data-balance]')
 function render(){
  let moves={}
  try{moves=JSON.parse(localStorage.getItem(key)||'{}')}catch{error='Local loading data unavailable'}
  const {rows,rates,notes,diffs}=floorModel(raw||[],S.data?.jobs||[],moves,Date.now(),closed)
  const sum=k=>rows.reduce((s,x)=>s+x[k],0),jobs=new Set(rows.map(x=>x.wo)).size
  const by=k=>rows.filter(x=>x.route===k).reduce((s,x)=>s+x.left,0)
  const missing=rows.filter(x=>!x.left).length
  body.innerHTML=`<div class="bf-top"><h2>Boardline Floor</h2><button class="bf-btn" data-update ${busy?'disabled':''}>Refresh</button> ${busy?'Reading Production App…':esc(stamp)}</div>
  ${error?'<div class="bf-err">'+esc(error)+' • Do not rely on this balance.</div>':''}
  <p>${raw?'ERP closure checked on refresh.':''} Partial balance uses saved input including rejection. Running jobs may still appear in full until the operator submits. Loading confirmations apply only in this browser.</p>
  ${!raw?'':`<div style="display:flex;gap:10px;flex-wrap:wrap">${[['Pending jobs',jobs],['Est. pallets',sum('left')+(missing?' + unknown':'')],['Boards',fmt(sum('boards'))],['Known area',fmt(sum('area'))+' ft²'+(rows.some(x=>!x.area)?' · partial':'')]].map(([k,v])=>'<div class="bf-card" style="flex:1;min-width:130px">'+k+'<h2>'+v+'</h2></div>').join('')}</div>
  <p><b>Pallets</b> · Printing ${by('Printing')} · Manual ${by('Manual')} · Loading ${by('Loading')} · Unknown count on ${missing} batches</p>
  <p>7-day active rates from available entries (boards/h) · Printing ${fmt(rates.Printing)||'—'} · Manual ${fmt(rates.Manual)||'—'}. FIFO estimates exclude future stops and setup.</p>
  <div style="overflow:auto"><table class="bf-t" style="white-space:nowrap;width:100%"><thead><tr><th>WO / Customer</th><th>Next</th><th>Boards</th><th>Est. pallets</th><th>Last stage end · IST</th><th>Wait</th><th>Est. finish from now</th><th>Transfer</th></tr></thead><tbody>
  ${rows.map((r,i)=>{const age=(Date.now()-r.end)/36e5;return `<tr class="${age>=24?'r-red':''}"><td>${esc(r.wo)}<small>${esc(r.customer)}</small></td><td>${r.returned?'Manual → Printing (assumed return)':r.route==='Manual'&&r.manualPrint?'Manual → Printing':r.route}</td><td>${fmt(r.boards)}</td><td>${r.left||'—'}</td><td>${r.end?new Date(r.end).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'}</td><td>${age>=0?age.toFixed(1)+' h':'—'}</td><td>${r.eta?r.eta+' min':'—'}</td><td>${r.route==='Loading'&&r.left?'<button class="bf-btn" data-transfer="'+i+'">Shifted to Loading</button>':''}</td></tr>`}).join('')}
  </tbody></table></div>
  <p>Partial jobs use proportional pallet estimates. The last submitted lot closes a stage when all its entries are submitted or partial and no later source lot is waiting. Automatic Strapping, Bundling and OQC do not release stock. Only jobs available in the Production App feed are covered.</p>
  <details style="margin:14px 0;border:1px solid #d5dfe5;padding:12px;background:white"><summary style="cursor:pointer;font-weight:700">Quantity Difference (${diffs.length})</summary>
  <p>Source output minus next input in production units, before UPS conversion. Check the entries before adjusting stock. These differences do not add pallets or area.</p>
  <div style="overflow:auto"><table class="bf-t" style="width:100%"><thead><tr><th>WO</th><th>Next process</th><th>Output</th><th>Input</th><th>Difference</th><th>Reason</th></tr></thead><tbody>
  ${diffs.map(d=>'<tr><td>'+esc(d.wo)+'</td><td>'+esc(d.route)+'</td><td>'+fmt(d.output)+'</td><td>'+fmt(d.used)+'</td><td>'+fmt(d.delta)+'</td><td>'+esc(d.reason)+'</td></tr>').join('')}
  </tbody></table></div></details>
  <details><summary>Review exceptions (${notes.length})</summary>${notes.map(esc).join('<br>')}</details>
  <details><summary>Local loading confirmations</summary>${Object.keys(moves).map((k,i)=>'<p>'+esc(k)+' · '+num(moves[k])+' <button class="bf-btn" data-reset="'+i+'">Undo batch transfers</button></p>').join('')}</details>`}`
  body.querySelector('[data-update]').onclick=refresh
  function save(){try{localStorage.setItem(key,JSON.stringify(moves))}catch{alert('Transfer not saved')}render()}
  body.querySelectorAll('[data-transfer]').forEach(b=>b.onclick=()=>{
   const r=rows[b.dataset.transfer],n=Number(prompt(r.wo+' • Pallets actually shifted to Loading?',1))
   if(Number.isInteger(n)&&n>0&&n<=r.left){moves[r.key]=num(moves[r.key])+n;save()}
  })
  body.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{if(confirm('Undo all local transfers for this batch?')){delete moves[Object.keys(moves)[b.dataset.reset]];save()}})
 }
 async function refresh(){
  if(busy)return
  busy=true;render()
  try{const data=await rpc('pv3_list_jobs');if(!Array.isArray(data)||!data.some(x=>x.data?.['WO No']))throw Error('No usable production records')
   const probe=floorModel(data,S.data?.jobs||[],{},Date.now())
   const ids=[...new Set(probe.rows.map(r=>r.wo))]
   const states={}
   for(let i=0;i<ids.length;i+=80){
    const part=await rpc('pv3_wo_closed_state',{p_wos:ids.slice(i,i+80)})
    if(!part||typeof part!=='object'||Array.isArray(part))throw Error('ERP closure check unavailable')
    Object.assign(states,part)
   }
   closed=states
   raw=data;error='';stamp='Last read '+new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
  }catch(e){raw=null;stamp='';error=e.message}finally{busy=false;render()}
 }
 refresh()
 const timer=setInterval(()=>{if(!host.isConnected)clearInterval(timer);else if(!host.hidden&&!document.hidden)refresh()},180000)
}
