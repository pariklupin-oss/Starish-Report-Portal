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

function draw(){const r=S.root;if(!r||!r.isConnected)return;r.innerHTML=html();const $=s=>r.querySelector(s);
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
