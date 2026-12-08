/* Wood Receipt: fill the form from a photo of the printed weighbridge (kanta) slip. 08-12-2026
   OCR runs on the phone/PC itself (Tesseract.js, free). The photo is never uploaded or saved.
   The person must check the filled values and press Save. */
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessLoad=null;
function loadTess(){if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(!tessLoad)tessLoad=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=TESS;s.onload=()=>ok(window.Tesseract);s.onerror=()=>{tessLoad=null;bad(new Error('Could not load the slip reader. Check internet and try again.'));};document.head.appendChild(s);});
 return tessLoad;}

/* shrink + grey the photo so OCR is quick and clean */
function prepImage(file,max=1800,th=true){return new Promise((ok,bad)=>{const img=new Image(),url=URL.createObjectURL(file);
 img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
  for(let i=0;i<p.length;i+=4){const g=0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];const v=!th?g:g>150?255:g<90?0:g;p[i]=p[i+1]=p[i+2]=v;}
  x.putImageData(d,0,0);URL.revokeObjectURL(url);ok(c);};
 img.onerror=()=>{URL.revokeObjectURL(url);bad(new Error('Could not open the photo'));};img.src=url;});}

const num=s=>{const m=String(s||'').replace(/[Oo]/g,'0').replace(/[lI|]/g,'1').replace(/[Ss](?=\d)/g,'5').match(/\d{3,6}/);return m?Number(m[0]):0;};
/* value after the label: text after the first ":" ";" "©" "|" (OCR reads the colon in different ways) */
const valOf=l=>{const m=String(l||'').match(/^[^:;©|]*?[:;©|]\s*(.*)$/);return (m?m[1]:String(l||'').replace(/^\W*\w+\s+\w+\s*/,'')).trim();};
const words=v=>String(v||'').toUpperCase().replace(/[^A-Z .&\-]/g,' ').replace(/\s+/g,' ').trim().replace(/\s+[A-Z]$/,'');

export function parseSlip(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
 const find=re=>lines.find(l=>re.test(l))||'';
 const out={};
 out.slip=(valOf(find(/[il1]cket/i)).replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').match(/\d{3,8}/)||[''])[0];
 let veh=valOf(find(/eh[il1]c[l1i]e/i)).toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(veh.length>=6){const d=c=>({O:'0',D:'0',Q:'0',I:'1',L:'1',S:'5',Z:'2',B:'8',G:'6'}[c]||c);veh=veh.slice(0,2)+d(veh[2])+d(veh[3])+veh.slice(4);}
 const vm=veh.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{3,4})/);
 out.vehicle=vm?`${vm[1]}${vm[2]}${vm[3]} ${vm[4]}`:'';
 out.material=words(valOf(find(/ater[il1]a/i)));
 out.supplier=words(valOf(find(/[uo]pp[l1i]/i)));
 const wv=l=>l?num(valOf(l).split(/K[gq9a]|Date/i)[0]):0;
 out.gross=wv(find(/^\W{0,3}Gr[o0]/i));out.tare=wv(find(/Tare/i));out.net=wv(find(/^\W{0,3}[NHM]et\b/i));
 const dm=String(text||'').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
 if(dm){let y=Number(dm[3]);if(y<100)y+=2000;const d=Number(dm[1]),m=Number(dm[2]);if(d>=1&&d<=31&&m>=1&&m<=12)out.date=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;}
 return out;}

/* combine several OCR passes: most common value per field; weights must satisfy Gross - Tare = Net */
export function mergeSlips(list){
 const vote=k=>{const c={};list.forEach(s=>{const v=s[k];if(v)c[v]=(c[v]||0)+1;});const best=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return best?best[0]:'';};
 const out={slip:vote('slip'),vehicle:vote('vehicle'),material:vote('material'),supplier:vote('supplier'),date:vote('date')};
 const G=[...new Set(list.map(s=>s.gross).filter(Boolean))],T=[...new Set(list.map(s=>s.tare).filter(Boolean))],N=[...new Set(list.map(s=>s.net).filter(Boolean))];
 let ok=null;for(const g of G)for(const t of T)for(const n of N)if(g-t===n&&!ok)ok={g,t,n};
 if(!ok){/* one weight misread: rebuild it from the other two */
  for(const t of T)for(const n of N)if(!ok&&G.length===0)ok={g:t+n,t,n,fixed:'gross'};
  if(!ok){const g=Number(vote('gross')),t=Number(vote('tare')),n=Number(vote('net'));
   if(g&&t&&n&&g-t!==n){const diff1=(a,b)=>{a=String(a);b=String(b);return a.length===b.length&&[...a].filter((c,i)=>c!==b[i]).length===1;};
    if(diff1(g,t+n))ok={g:t+n,t,n,fixed:'gross'};else if(diff1(t,g-n))ok={g,t:g-n,n,fixed:'tare'};else if(diff1(n,g-t))ok={g,t,n:g-t,fixed:'net'};else ok={g,t,n,bad:true};}
   else ok={g,t,n};}}
 out.gross=ok.g||0;out.tare=ok.t||0;out.net=ok.n||0;out.fixed=ok.fixed||'';out.bad=!!ok.bad;return out;}
const complete=s=>s.slip&&s.vehicle&&s.supplier&&s.gross&&s.tare&&s.net&&s.gross-s.tare===s.net;

export function attachWoodSlipScan(form,onChange){
 if(!form||form.querySelector('.wood-scan'))return;
 const box=document.createElement('div');box.className='full wood-scan';
 box.innerHTML=`<style>.wood-scan{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1.5px dashed #ea8a2f;border-radius:14px;background:#fff8f1}
 .wood-scan button{align-self:flex-start;border-radius:12px;font-weight:700}.wood-scan small{color:#64748b;font-size:12px}
 .wood-scan .ws-msg{font-size:13px;line-height:1.5}.wood-scan .ws-msg b{color:#9a3f0c}.wood-scan .ws-warn{color:#c0392b;font-weight:700}</style>
 <button type="button" class="ws-btn">📷 Fill from kanta slip photo</button>
 <small>Take a clear, straight photo of the printed weighbridge slip. The values fill in below — check them, add the rate, then Save.</small>
 <input type="file" accept="image/*" capture="environment" hidden><div class="ws-msg"></div>`;
 form.prepend(box);
 const btn=box.querySelector('.ws-btn'),inp=box.querySelector('input'),msg=box.querySelector('.ws-msg');
 const set=(name,val)=>{const el=form.elements.namedItem(name);if(!el||val===''||val==null||val===0)return false;el.value=String(val);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;};
 btn.onclick=()=>inp.click();
 inp.onchange=async()=>{const file=inp.files&&inp.files[0];inp.value='';if(!file)return;
  btn.disabled=true;msg.innerHTML='Reading the slip… (first time takes up to a minute)';
  let worker=null;
  try{const T=await loadTess();msg.textContent='Reading the slip… (first time takes up to a minute)';worker=await T.createWorker('eng');
   const passes=[[1800,true],[1800,false],[1200,false],[2400,false]],got=[];let s={};
   for(let i=0;i<passes.length;i++){msg.textContent='Reading the slip… step '+(i+1)+' of '+passes.length;
    const img=await prepImage(file,passes[i][0],passes[i][1]);const res=await worker.recognize(img);got.push(parseSlip(res.data.text));
    s=mergeSlips(got);if(complete(s)&&i>=1)break;}
   const filled=[];
   if(set('Kanta Slip No',s.slip))filled.push('Slip '+s.slip);
   if(set('Vehicle Number',s.vehicle))filled.push(s.vehicle);
   if(set('Supplier',s.supplier))filled.push(s.supplier);
   if(set('Gross Weight (kg)',s.gross))filled.push('Gross '+s.gross);
   if(set('Tare Weight (kg)',s.tare))filled.push('Tare '+s.tare);
   if(s.date)set('date',s.date);
   if(s.material){const rm=form.elements.namedItem('Remarks');if(rm&&!/Material:/i.test(rm.value)){rm.value=('Material: '+s.material+(rm.value?' | '+rm.value:'')).slice(0,300);}}
   let warn='';
   if(!s.gross)warn='Gross weight not read — type it.';
   else if(s.bad||(s.tare&&s.net&&s.gross-s.tare!==s.net))warn=`Check weights: ${s.gross} − ${s.tare} = ${s.gross-s.tare}, but slip shows Net ${s.net}.`;
   else if(s.fixed)warn=`${s.fixed[0].toUpperCase()+s.fixed.slice(1)} weight was unclear — worked out from the other two. Please check it.`;
   if(!s.vehicle)warn+=(warn?' ':'')+'Vehicle number not read — type it.';
   msg.innerHTML=(filled.length?'Filled: <b>'+filled.join(' · ')+'</b>'+(s.date?' · Date '+s.date.split('-').reverse().join('-'):'')+(s.material?' · '+s.material:''):'Could not read the slip. Try a closer, straight photo in good light.')+(warn?`<div class="ws-warn">${warn}</div>`:'')+'<div><small>Please check every value against the slip, enter Rate, then Save.</small></div>';
   if(onChange)onChange();
  }catch(e){msg.innerHTML=`<span class="ws-warn">${String(e.message||e)}</span>`;}
  finally{btn.disabled=false;if(worker)worker.terminate().catch(()=>{});}};
}
