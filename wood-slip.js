/* Wood Receipt: fill the form from a photo of the printed weighbridge (kanta) slip. 08-12-2026
   OCR runs on the phone/PC itself (Tesseract.js, free). The photo is never uploaded or saved.
   The person must check the filled values and press Save. */
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessLoad=null;
function loadTess(){if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(!tessLoad)tessLoad=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=TESS;s.onload=()=>ok(window.Tesseract);s.onerror=()=>{tessLoad=null;bad(new Error('Could not load the slip reader. Check internet and try again.'));};document.head.appendChild(s);});
 return tessLoad;}

/* 26-12-2026: slips are mostly photographed sideways, so the photo is first turned upright.
   Draw the photo turned by `rot` degrees (0/90/180/270 clockwise), long side = `size` px. */
function openPhoto(file){return new Promise((ok,bad)=>{const img=new Image(),url=URL.createObjectURL(file);
 img.onload=()=>{URL.revokeObjectURL(url);ok(img);};img.onerror=()=>{URL.revokeObjectURL(url);bad(new Error('Could not open the photo'));};img.src=url;});}
function drawTurned(img,rot,size){const k=Math.min(1.5,size/Math.max(img.width,img.height)),w=Math.round(img.width*k),h=Math.round(img.height*k),side=rot%180!==0;
 const c=document.createElement('canvas');c.width=side?h:w;c.height=side?w:h;const x=c.getContext('2d',{willReadFrequently:true});
 x.imageSmoothingQuality='high';x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/180);x.drawImage(img,-w/2,-h/2,w,h);x.setTransform(1,0,0,1,0,0);return c;}
/* grey copy for OCR; flat=true also removes shadows by dividing by the local paper brightness */
function greyCopy(src,flat){const w=src.width,h=src.height,c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);
 const d=x.getImageData(0,0,w,h),p=d.data;let bg=null;
 if(flat){const s=document.createElement('canvas');s.width=Math.max(1,Math.round(w/40));s.height=Math.max(1,Math.round(h/40));const sx=s.getContext('2d');sx.imageSmoothingQuality='high';sx.drawImage(src,0,0,s.width,s.height);
  const b=document.createElement('canvas');b.width=w;b.height=h;const bx=b.getContext('2d',{willReadFrequently:true});bx.imageSmoothingQuality='high';bx.drawImage(s,0,0,w,h);bg=bx.getImageData(0,0,w,h).data;}
 const lum=(a,i)=>0.299*a[i]+0.587*a[i+1]+0.114*a[i+2];
 for(let i=0;i<p.length;i+=4){let g=lum(p,i);if(bg)g=Math.max(0,Math.min(255,(g/Math.max(30,lum(bg,i))-0.45)*425));p[i]=p[i+1]=p[i+2]=g;}
 x.putImageData(d,0,0);return c;}
/* pen marks (blue ink) on a printed row: printed text is black, so blue there means a hand correction */
function penOn(src,box){const x0=Math.max(0,box.x0),y0=Math.max(0,box.y0),w=Math.min(src.width,box.x1)-x0,h=Math.min(src.height,box.y1)-y0;if(w<5||h<5)return false;
 const p=src.getContext('2d').getImageData(x0,y0,w,h).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i+2]-p[i]>45&&p[i]<150)n++;return n/(h*h)>0.015;}

const num=s=>{const m=String(s||'').replace(/[Oo]/g,'0').replace(/[lI|]/g,'1').replace(/[Ss](?=\d)/g,'5').match(/\d{3,6}/);return m?Number(m[0]):0;};
/* value after the label: text after the first ":" ";" "©" "|" (OCR reads the colon in different ways) */
const valOf=l=>{const m=String(l||'').match(/^[^:;©|]*?[:;©|]\s*(.*)$/);return (m?m[1]:String(l||'').replace(/^\W*\w+\s+\w+\s*/,'')).trim();};
const words=v=>String(v||'').toUpperCase().replace(/[^A-Z .&\-]/g,' ').replace(/\s+/g,' ').trim().replace(/\s+[A-Z]$/,'');

const LABEL={slip:/[t1il][il1]?[ce]?[kd]?et\s*N[o0]/i,vehicle:/eh[il1]?[cd]*[l1i]?e/i,material:/ater[il1]?a/i,supplier:/[uo]pp[l1i]/i,gross:/G[ro]\w{0,4}\s?W/i,tare:/T[aw]\w{0,2}\s?W/i,net:/(?:^|\W)[NHMW]e[tw]\w?\s?(?:W\w?|t)?\s*[:;]/i};
const LINES=text=>String(text||'').replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
/* how many of the slip's printed labels are readable: tells whether the photo is the right way up */
export const labelScore=text=>{const l=LINES(text);return Object.values(LABEL).filter(re=>l.some(x=>re.test(x))).length;};
const iso=(y,m,d)=>{y=Number(y);m=Number(m);d=Number(d);if(y<100)y+=2000;const t=new Date(Date.UTC(y,m-1,d));return m>=1&&m<=12&&t.getUTCDate()===d&&t.getTime()<=Date.now()+864e5?t.toISOString().slice(0,10):'';};
/* The weight rows print month/day/year (12/20/26); the footer prints day/month/year (20/12/2026). */
const rowDate=(line,foot)=>{const m=String(line||'').match(/Dat\w*\W*(\d{1,2})\W?(\d{2})\W?(\d{2})(?!\d)/i)||String(line||'').match(/(\d{1,2})\/(\d{1,2})\/(\d{2})(?!\d)/);if(!m)return '';
 const md=iso(m[3],m[1],m[2]),dm=iso(m[3],m[2],m[1]);return foot&&dm===foot?dm:md||dm;};

export function parseSlip(text){
 const lines=LINES(text);
 const find=re=>lines.find(l=>re.test(l))||'';
 const out={};
 const five=v=>(v.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').match(/\d{3,8}/)||[''])[0];
 out.slip=five(valOf(find(LABEL.slip)));
 if(!out.slip){/* label smudged: the only "… No : 12345" line that is a plain number */
  const m=lines.filter(l=>!/SY|KRISH/i.test(l)).map(l=>l.match(/[Nn][o0]\s*[:;©|]\s*(\d{4,6})\b/)).find(Boolean);if(m)out.slip=m[1];}
 const plate=v=>{let veh=v.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(veh.length>=6){const d=c=>({O:'0',D:'0',Q:'0',I:'1',L:'1',S:'5',Z:'2',B:'8',G:'6'}[c]||c);veh=veh.slice(0,2)+d(veh[2])+d(veh[3])+veh.slice(4);}
  const vm=veh.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{3,4})/);return vm?`${vm[1]}${vm[2]}${vm[3]} ${vm[4]}`:'';};
 out.vehicle=plate(valOf(find(LABEL.vehicle)));
 if(!out.vehicle){const m=lines.map(l=>l.match(/N[o0]\s*[:;©|]\s*([A-Z]{2}\s?\w{2}\s?[A-Z]{0,3}\s?\d{4})\b/)).find(Boolean);if(m)out.vehicle=plate(m[1]);}
 out.material=words(valOf(find(LABEL.material)));
 out.supplier=words(valOf(find(LABEL.supplier)));
 const wv=l=>l?num(valOf(l).split(/K[gq9ao]|Date/i)[0]):0;
 const gl=find(LABEL.gross),tl=find(LABEL.tare);
 out.gross=wv(gl);out.tare=wv(tl);out.net=wv(find(LABEL.net));
 const fm=String(text||'').match(/(\d{2})\/(\d{2})\/(20\d{2})/);
 out.foot=fm?iso(fm[3],fm[2],fm[1]):'';
 out.date=rowDate(gl,out.foot);out.tareDate=rowDate(tl,out.foot);
 return out;}

/* combine several OCR passes: most common value per field; weights must satisfy Gross - Tare = Net */
export function mergeSlips(list){
 const vote=k=>{const c={};list.forEach(s=>{const v=s[k];if(v)c[v]=(c[v]||0)+1;});const best=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return best?best[0]:'';};
 const out={slip:vote('slip'),vehicle:vote('vehicle'),material:vote('material'),supplier:vote('supplier'),date:vote('date'),tareDate:vote('tareDate'),foot:vote('foot')};
 const seen=k=>list.filter(s=>s[k]&&s[k]===out[k]).length;out.sure={slip:seen('slip')>1,vehicle:seen('vehicle')>1,date:seen('date')>1};
 const G=[...new Set(list.map(s=>s.gross).filter(Boolean))],T=[...new Set(list.map(s=>s.tare).filter(Boolean))],N=[...new Set(list.map(s=>s.net).filter(Boolean))];
 let ok=null;for(const g of G)for(const t of T)for(const n of N)if(g-t===n&&!ok)ok={g,t,n};
 if(!ok){/* one weight misread: rebuild it from the other two */
  for(const t of T)for(const n of N)if(!ok&&G.length===0)ok={g:t+n,t,n,fixed:'gross'};
  if(!ok){const g=Number(vote('gross')),t=Number(vote('tare')),n=Number(vote('net'));
   if(g&&t&&n&&g-t!==n){const diff1=(a,b)=>{a=String(a);b=String(b);return a.length===b.length&&[...a].filter((c,i)=>c!==b[i]).length===1;};
    if(diff1(g,t+n))ok={g:t+n,t,n,fixed:'gross'};else if(diff1(t,g-n))ok={g,t:g-n,n,fixed:'tare'};else if(diff1(n,g-t))ok={g,t,n:g-t,fixed:'net'};else ok={g,t,n,bad:true};}
   else ok={g,t,n};}}
 out.gross=ok.g||0;out.tare=ok.t||0;out.net=ok.n||0;out.fixed=ok.fixed||'';out.bad=!!ok.bad;return out;}
const complete=s=>s.slip&&s.vehicle&&s.supplier&&s.gross&&s.tare&&s.net&&s.gross-s.tare===s.net&&s.date&&s.sure.slip&&s.sure.vehicle&&s.sure.date;

/* 24-12-2026: block duplicate Wood Receipt entries (same kanta slip no, or same vehicle + gross on the same day) and re-use of the same slip photo.
   Only a SHA-256 of the photo is kept in Supabase (wood_slip_photo) — never the photo itself. */
const SB='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',SBK='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
async function sb(fn,body){const r=await fetch(SB+fn,{method:'POST',headers:{apikey:SBK,Authorization:'Bearer '+SBK,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();if(!r.ok)throw Error('check failed');return t?JSON.parse(t):null;}
async function sha(file){const b=await file.arrayBuffer();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const liveWR=x=>x&&x.type==='Wood Receipt'&&!x.portalDeleted&&x.active!==false&&!/deleted|removed/i.test(String(x.status||x.reviewStatus||''));
const slipKey=v=>String(v||'').replace(/\D/g,'').replace(/^0+/,'');
const vehKey=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
async function woodList(opt){let list=[...((opt.reports&&opt.reports())||[])];
 try{const d=new Date();d.setDate(d.getDate()-120);const iso=x=>new Date(x.getTime()-x.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  const s=await opt.api('exportReports',{from:iso(d),to:iso(new Date(Date.now()+864e5)),type:'Wood Receipt',shift:'All',review:'All statuses',includeHistory:false});list=[...(s.reports||[]),...list];}catch(e){}
 const seen=new Set();return list.filter(liveWR).filter(x=>{const k=x.id||JSON.stringify(x);if(seen.has(k))return false;seen.add(k);return true;});}
function findDup(list,form){const g=n=>{const e=form.elements.namedItem(n);return e?e.value:'';};
 const slip=slipKey(g('Kanta Slip No')),veh=vehKey(g('Vehicle Number')),gross=Number(g('Gross Weight (kg)'))||0,date=g('date');
 for(const x of list){const f=x.fields||{};
  if(slip&&slipKey(f['Kanta Slip No'])===slip)return `Kanta slip ${g('Kanta Slip No')} is already entered (${x.date}, ${f['Vehicle Number']||''}, gross ${f['Gross Weight (kg)']||''} kg).`;
  if(veh&&gross&&x.date===date&&vehKey(f['Vehicle Number'])===veh&&Number(f['Gross Weight (kg)'])===gross)return `This trip is already entered: ${f['Vehicle Number']} on ${x.date} with gross ${gross} kg (slip ${f['Kanta Slip No']||'—'}).`;}
 return '';}
export function attachWoodDupGuard(form,opt){if(!form||!opt||!opt.api||form.dataset.dupGuard)return;form.dataset.dupGuard='1';
 const handler=async e=>{if(e.target!==form)return;if(!form.isConnected){document.removeEventListener('submit',handler,true);return;}
  if(form.dataset.dupOk==='1'){form.dataset.dupOk='';return;}
  e.preventDefault();e.stopImmediatePropagation();
  const b=form.querySelector('button[type=submit]'),bt=b&&b.textContent;if(b){b.disabled=true;b.textContent='Checking for duplicate…';}
  let dup='';try{dup=findDup(await woodList(opt),form);}catch(err){}
  if(b){b.disabled=false;b.textContent=bt;}
  if(dup){alert('DUPLICATE — not saved.\n\n'+dup+'\n\nIf this is a correction, open the old entry and use Correct.');return;}
  const rm=form.elements.namedItem('Remarks'),mat=(String(rm&&rm.value||'').match(/Material:\s*([^|]*)/i)||[])[1];
  if(mat&&!/WOOD|FIRE|JANGLI|EMALI|BABUL|CASHEW|SAW ?DUST|HUSK/i.test(mat)&&!confirm('Material on the slip is "'+mat.trim()+'" — this does not look like boiler wood.\nSave it as Wood Receipt anyway?'))return;
  if(form._woodPhoto){sb('wood_photo_add',{p_hash:form._woodPhoto,p_slip:(form.elements.namedItem('Kanta Slip No')||{}).value||''}).catch(()=>{});}
  form.dataset.dupOk='1';setTimeout(()=>{if(b)form.requestSubmit(b);else form.requestSubmit();},0);};
 document.addEventListener('submit',handler,true);}
/* photo already used for a saved entry? */
async function photoUsed(file,form,opt){let h='';try{h=await sha(file);}catch(e){return '';}form._woodPhoto=h;
 let p=null;try{p=await sb('wood_photo_check',{p_hash:h});}catch(e){return '';}if(!p||!p.slip)return '';
 const list=opt&&opt.api?await woodList(opt):[];const k=slipKey(p.slip);
 return list.some(x=>slipKey((x.fields||{})['Kanta Slip No'])===k)?`This same photo was already used for kanta slip ${p.slip} (${p.at}), which is already entered.`:'';}

/* small OCR slips in the supplier name (WOOP for WOOD, a stray word after it): use the name already in the register */
function knownSupplier(v,reports){if(!v)return v;const n={};for(const x of reports||[])if(liveWR(x)){const k=String((x.fields||{}).Supplier||'').trim().toUpperCase();if(k)n[k]=(n[k]||0)+1;}
 const dist=(a,b)=>{let row=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];};
 const near=Object.keys(n).filter(k=>k.length>=8&&(v===k||v.startsWith(k+' ')||dist(v,k)<=2)).sort((a,b)=>n[b]-n[a]);return near[0]||v;}

export function attachWoodSlipScan(form,onChange,opt){
 if(opt)attachWoodDupGuard(form,opt);
 if(!form||form.querySelector('.wood-scan'))return;
 const box=document.createElement('div');box.className='full wood-scan';
 box.innerHTML=`<style>.wood-scan{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1.5px dashed #ea8a2f;border-radius:14px;background:#fff8f1}
 .wood-scan button{align-self:flex-start;border-radius:12px;font-weight:700}.wood-scan small{color:#64748b;font-size:12px}
 .wood-scan .ws-msg{font-size:13px;line-height:1.5}.wood-scan .ws-msg b{color:#9a3f0c}.wood-scan .ws-warn{color:#c0392b;font-weight:700}</style>
 <button type="button" class="ws-btn">📷 Fill from kanta slip photo</button>
 <small>Take a clear, close photo of the printed weighbridge slip. A sideways photo is fine. The values fill in below — check them, add the rate, then Save.</small>
 <input type="file" accept="image/*" capture="environment" hidden><div class="ws-msg"></div>`;
 form.prepend(box);
 const btn=box.querySelector('.ws-btn'),inp=box.querySelector('input'),msg=box.querySelector('.ws-msg');
 const set=(name,val)=>{const el=form.elements.namedItem(name);if(!el)return false;
  if(val===''||val==null||val===0){/* not read: do not keep the value an earlier photo filled in */if(!el.dataset.slipFill||el.value!==el.dataset.slipFill)return false;val='';}
  el.value=String(val);el.dataset.slipFill=el.value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return val!=='';};
 btn.onclick=()=>inp.click();
 inp.onchange=async()=>{const file=inp.files&&inp.files[0];inp.value='';if(!file)return;
  btn.disabled=true;msg.innerHTML='Checking the photo…';
  const used=await photoUsed(file,form,opt);if(used){btn.disabled=false;msg.innerHTML=`<span class="ws-warn">DUPLICATE PHOTO — ${used} Nothing was filled.</span>`;return;}
  msg.innerHTML='Reading the slip… (first time takes up to a minute)';
  let worker=null;
  try{const T=await loadTess();msg.textContent='Reading the slip… (first time takes up to a minute)';worker=await T.createWorker('eng');
   const img=await openPhoto(file),read=async(rot,size,flat)=>{const c=drawTurned(img,rot,size),res=await worker.recognize(greyCopy(c,flat));return{c,text:res.data.text,lines:res.data.lines||[]};};
   /* the slip is wider than tall: a tall photo is nearly always a sideways one, so try that turn first */
   const turns=img.height>img.width?[270,90,0,180]:[0,180,270,90];let rot=turns[0],top=-1;
   for(const t of turns){msg.textContent='Finding which way up the slip is…';const n=labelScore((await read(t,1600,true)).text);if(n>top){top=n;rot=t;}if(n>=4)break;}
   const passes=[[2000,true],[1600,false],[1800,true],[2400,true],[2400,false]],got=[],pen=new Set();let s={};
   for(let i=0;i<passes.length;i++){msg.textContent='Reading the slip… step '+(i+1)+' of '+passes.length;
    const r=await read(rot,passes[i][0],passes[i][1]);got.push(parseSlip(r.text));
    for(const l of r.lines)for(const k of ['material','gross','tare','net'])if(LABEL[k].test(l.text)&&penOn(r.c,l.bbox))pen.add(k);
    s=mergeSlips(got);if(i>=1&&complete(s))break;}
   const filled=[];
   if(set('Kanta Slip No',s.slip))filled.push('Slip '+s.slip);
   if(set('Vehicle Number',s.vehicle))filled.push(s.vehicle);
   /* a value corrected by pen is left empty: the printed number is no longer right and handwriting is not read reliably */
   if(pen.has('net')&&!pen.has('gross'))pen.add('tare');
   for(const k of ['gross','tare','material'])if(pen.has(k))s[k]=k==='material'?'':0;
   s.supplier=knownSupplier(s.supplier,opt&&opt.reports?opt.reports():[]);
   if(set('Supplier',s.supplier))filled.push(s.supplier);
   if(set('Gross Weight (kg)',s.gross))filled.push('Gross '+s.gross);
   if(set('Tare Weight (kg)',s.tare))filled.push('Tare '+s.tare);
   /* date: gross row, else tare row, else footer print date. Never leave today's date standing in for an unread one. */
   const day=s.date||s.tareDate||s.foot,dateEl=form.elements.namedItem('date');
   if(day)set('date',day);else if(dateEl){dateEl.value='';dateEl.dispatchEvent(new Event('input',{bubbles:true}));dateEl.dispatchEvent(new Event('change',{bubbles:true}));}
   {const rm=form.elements.namedItem('Remarks');if(rm){/* replace the material an earlier photo filled in */
     const old=rm.dataset.slipFill;if(old&&rm.value.startsWith(old)){rm.value=rm.value.slice(old.length).replace(/^\s*\|\s*/,'');}rm.dataset.slipFill='';
     if(s.material&&!/Material:/i.test(rm.value)){rm.dataset.slipFill='Material: '+s.material;rm.value=(rm.dataset.slipFill+(rm.value?' | '+rm.value:'')).slice(0,300);}}}
   let warn='';
   const add=t=>{warn+=(warn?' ':'')+t;},penW=pen.has('gross')||pen.has('tare');
   if(penW)add('Weight corrected by pen on this slip — type the '+['gross','tare'].filter(k=>pen.has(k)).join(' and ')+' weight yourself.');
   if(!s.gross&&!pen.has('gross'))add('Gross weight not read — type it.');
   if(!s.tare&&!pen.has('tare'))add('Tare weight not read — type it.');
   if(!penW&&s.gross&&s.tare){
    if(!s.net)add('Net weight not read, so the weights could not be cross-checked. Please check them.');
    else if(s.bad||s.gross-s.tare!==s.net)add(`Check weights: ${s.gross} − ${s.tare} = ${s.gross-s.tare}, but slip shows Net ${s.net}.`);
    else if(s.fixed)add(`${s.fixed[0].toUpperCase()+s.fixed.slice(1)} weight was unclear — worked out from the other two. Please check it.`);}
   if(!s.vehicle)add('Vehicle number not read — type it.');else if(!s.sure.vehicle)add('Vehicle number was unclear — check it.');
   if(!s.slip)add('Slip number not read — type it.');else if(!s.sure.slip)add('Slip number was unclear — check it.');
   if(!day)add('Date not read — enter the date printed on the slip.');
   else if(!s.date)add('Gross date not read — date taken from another place on the slip, check it.');
   else if(s.foot&&s.foot!==s.date)add('Gross date and print date on the slip are different — check the date.');
   if(pen.has('material'))add('Material corrected by pen — type it in Remarks.');
   msg.innerHTML=(filled.length?'Filled: <b>'+filled.join(' · ')+'</b>'+(day?' · Date '+day.split('-').reverse().join('-'):'')+(s.material?' · '+s.material:''):'Could not read the slip. Try a closer, straight photo in good light.')+(warn?`<div class="ws-warn">${warn}</div>`:'')+'<div><small>Please check every value against the slip, enter Rate, then Save.</small></div>';
   if(onChange)onChange();
  }catch(e){msg.innerHTML=`<span class="ws-warn">${String(e.message||e)}</span>`;}
  finally{btn.disabled=false;if(worker)worker.terminate().catch(()=>{});}};
}
