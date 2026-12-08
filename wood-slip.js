/* Wood Receipt: fill the form from a photo of the printed weighbridge (kanta) slip. 08-12-2026
   OCR runs on the phone/PC itself (Tesseract.js, free). The photo is never uploaded or saved.
   The person must check the filled values and press Save. */
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessLoad=null;
function loadTess(){if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(!tessLoad)tessLoad=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=TESS;s.onload=()=>ok(window.Tesseract);s.onerror=()=>{tessLoad=null;bad(new Error('Could not load the slip reader. Check internet and try again.'));};document.head.appendChild(s);});
 return tessLoad;}

/* shrink + grey the photo so OCR is quick and clean */
function prepImage(file){return new Promise((ok,bad)=>{const img=new Image(),url=URL.createObjectURL(file);
 img.onload=()=>{const max=1800,k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
  for(let i=0;i<p.length;i+=4){const g=0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];const v=g>150?255:g<90?0:g;p[i]=p[i+1]=p[i+2]=v;}
  x.putImageData(d,0,0);URL.revokeObjectURL(url);ok(c);};
 img.onerror=()=>{URL.revokeObjectURL(url);bad(new Error('Could not open the photo'));};img.src=url;});}

const num=s=>{const m=String(s||'').replace(/[Oo]/g,'0').replace(/[lI|]/g,'1').replace(/[Ss](?=\d)/g,'5').match(/\d{3,6}/);return m?Number(m[0]):0;};
const after=(t,re)=>{const m=t.match(re);return m?m[1].trim():'';};

export function parseSlip(text){
 const t=String(text||'').replace(/\r/g,'');
 const lines=t.split('\n').map(s=>s.trim()).filter(Boolean);
 const lineWith=re=>lines.find(l=>re.test(l))||'';
 const out={};
 out.slip=(after(t,/T[il1]cket\s*[NH][o0]\.?\s*[:;.\-©|]?\s*([0-9OoIl]{3,8})/i).replace(/[Oo]/g,'0').replace(/[Il]/g,'1'));
 let veh=after(t,/Veh[il1]c[l1i]e\s*[NH][o0]\.?\s*[:;.\-©|]?\s*([A-Za-z0-9 \-]{5,16})/i).toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim();
 const vc=veh.replace(/\s+/g,'');if(vc.length>=6){const d=c=>({O:'0',D:'0',Q:'0',I:'1',L:'1',S:'5',Z:'2',B:'8',G:'6'}[c]||c);veh=vc.slice(0,2)+d(vc[2])+d(vc[3])+vc.slice(4);}
 const vm=veh.replace(/\s+/g,'').match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{3,4})/);
 out.vehicle=vm?`${vm[1]}${vm[2]}${vm[3]} ${vm[4]}`:veh;
 out.material=after(t,/Mater[il1]a[l1]\s*[:;.\-©|]?\s*([A-Za-z][A-Za-z .&\-]{1,40})/i).toUpperCase().replace(/\s+/g,' ').trim();
 out.supplier=after(t,/Supp[l1i]{1,2}er\s*[:;.\-©|]?\s*([A-Za-z][A-Za-z .&\-]{1,50})/i).toUpperCase().replace(/\s+/g,' ').trim();
 const gl=lineWith(/Gro[s5]{1,2}\s*W/i),tl=lineWith(/Tare\s*W/i),nl=lineWith(/[NH]et\s*W/i);
 const wv=l=>num((l.split(/W[t+]\s*[:;.©|]?/i)[1]||l).split(/Date/i)[0]);out.gross=wv(gl);
 out.tare=wv(tl);out.net=wv(nl);
 const dm=t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
 if(dm){let y=Number(dm[3]);if(y<100)y+=2000;const d=Number(dm[1]),m=Number(dm[2]);if(d>=1&&d<=31&&m>=1&&m<=12)out.date=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;}
 return out;}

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
  try{const T=await loadTess();const img=await prepImage(file);
   const res=await T.recognize(img,'eng',{logger:m=>{if(m.status==='recognizing text')msg.textContent='Reading the slip… '+Math.round((m.progress||0)*100)+'%';}});
   const s=parseSlip(res.data.text);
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
   else if(s.tare&&s.net&&s.gross-s.tare!==s.net)warn=`Check weights: ${s.gross} − ${s.tare} = ${s.gross-s.tare}, but slip shows Net ${s.net}.`;
   msg.innerHTML=(filled.length?'Filled: <b>'+filled.join(' · ')+'</b>'+(s.date?' · Date '+s.date.split('-').reverse().join('-'):'')+(s.material?' · '+s.material:''):'Could not read the slip. Try a closer, straight photo in good light.')+(warn?`<div class="ws-warn">${warn}</div>`:'')+'<div><small>Please check every value against the slip, enter Rate, then Save.</small></div>';
   if(onChange)onChange();
  }catch(e){msg.innerHTML=`<span class="ws-warn">${String(e.message||e)}</span>`;}
  finally{btn.disabled=false;}};
}
