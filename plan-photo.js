/* Read a photo / screenshot of the daily PRD Planning sheet (27-12-2026).
   Reading runs on the phone or PC itself (Tesseract.js, free); the photo is never uploaded or saved.
   JC number, qty, cut, CL, ups and mtrs are cross-checked with each other and with ERP; doubtful rows are marked for the person to check. */
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessLoad=null;
function loadTess(){if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(!tessLoad)tessLoad=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=TESS;s.onload=()=>ok(window.Tesseract);s.onerror=()=>{tessLoad=null;bad(new Error('Could not load the photo reader. Check internet and try again.'));};document.head.appendChild(s);});
 return tessLoad;}
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0;};
const digits=t=>String(t).replace(/[|\[\]{}()'"‘’“”;:_~*]/g,'').replace(/[Oo]/g,'0').replace(/^[lI](?=\d)/,'1');
const intOf=t=>{const s=digits(t).replace(/[.,]$/,'');return /^\d{1,3}([.,]\d{3})+$/.test(s)||/^\d{1,5}$/.test(s)?Number(s.replace(/[.,]/g,'')):null;};
const FLUTE=/^(B|C|E|BC|CB|BE|EB|CBC|BCB|BB|CC)$/;

/* words: [{t,x0,y0,x1,y1}] -> {date, rows:[{jc,flute,deckle,ups,cl,cut,box,mtrs,loading,joint}]} */
export function parsePlan(words){
 const W=words.map(w=>({...w,t:String(w.t||'').trim(),yc:(w.y0+w.y1)/2,xc:(w.x0+w.x1)/2})).filter(w=>w.t);if(!W.length)return {date:'',rows:[]};
 const maxX=Math.max(...W.map(w=>w.x1));
 const dm=W.map(w=>w.t.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})/)).find(Boolean),date=dm?`${dm[3]}-${dm[2].padStart(2,'0')}-${dm[1].padStart(2,'0')}`:'';
 // JC column: the tightest vertical line of 2-4 digit numbers in the left part, wider numbers than the Sl No column
 const cand=W.filter(w=>w.xc<maxX*.2&&/^\d{2,4}$/.test(digits(w.t))),h=med(W.map(w=>w.y1-w.y0))||20;
 let best=[];for(const c of cand){const g=cand.filter(w=>Math.abs(w.xc-c.xc)<h*1.1);const s=g=>g.length+g.filter(w=>digits(w.t).length>=3).length*2;if(s(g)>s(best))best=g;}
 // 02-01-2027: new month JC numbers start at 1 (JC 2, 3 ... 9) — after the JC column is found, also take its 1-digit numbers
 if(best.length){const cx=med(best.map(w=>w.xc)),rx=med(best.map(w=>w.x1));
  best=W.filter(w=>w.xc<maxX*.2&&/^\d{1,4}$/.test(digits(w.t))&&(Math.abs(w.xc-cx)<h*1.1||Math.abs(w.x1-rx)<h*.8));}
 const jc=best.sort((a,b)=>a.yc-b.yc),seen=new Set(),J=jc.filter(w=>{const k=digits(w.t);if(seen.has(k))return false;seen.add(k);return true;});
 if(!J.length)return {date,rows:[]};
 const pitch=med(J.slice(1).map((w,i)=>w.yc-J[i].yc))||h*2,right=Math.max(...J.map(w=>w.x1));
 const line=J.map(j=>W.filter(w=>w.x0>right&&Math.abs(w.yc-j.yc)<Math.min(pitch*.42,h*1.1)).sort((a,b)=>a.x0-b.x0));
 // Number columns, all right aligned: Deckle, (Ups), CL, Cut, Order qty, Weight/box, Kg, Mtrs. The Weight column (0.83) is the anchor.
 // Single letters and digits (Ups, flute B/C) are often not read; Ups is worked out from order qty / cut.
 const clean=t=>t.replace(/[^A-Za-z]/g,'').toUpperCase(),isNum=t=>/\d/.test(t)&&/^[\d.,|\[\]();:'’‘lIOo_-]+$/.test(t);
 const nums=line.flatMap((l,i)=>l.filter(w=>w.x0>maxX*.3&&isNum(w.t)).map(w=>({...w,i})));
 const cols=[];for(const w of [...nums].sort((a,b)=>a.x1-b.x1)){const c=cols[cols.length-1];if(c&&w.x1-c.x<h*.95){c.w.push(w);c.x=med(c.w.map(z=>z.x1));}else cols.push({x:w.x1,w:[w]});}
 const main=cols.filter(c=>new Set(c.w.map(w=>w.i)).size>=Math.max(2,J.length*.4)),M={};
 const wi=main.findIndex(c=>c.w.filter(w=>/^\D?\d[.,]\d\d\D?$/.test(w.t)).length>=c.w.length*.6);
 if(wi>=4){[M.cl,M.cut,M.box]=main.slice(wi-3,wi);M.mtrs=main[wi+2];M.deckle=main.slice(0,wi-3).find(c=>{const v=med(c.w.map(w=>intOf(w.t)||0));return v>=70&&v<=200;});M.ups=main.slice(0,wi-3).find(c=>{const v=med(c.w.map(w=>intOf(w.t)||99));return v<=6&&(!M.deckle||c.x>M.deckle.x);});}
 const rows=J.map((j,i)=>{const r={jc:String(Number(digits(j.t))),flute:'',joint:'',loading:false};
  const f=line[i].filter(w=>w.x0>maxX*.3&&(!M.deckle||w.x1<M.deckle.x)&&FLUTE.test(clean(w.t))&&!/\d/.test(w.t)).slice(-1)[0];if(f)r.flute=clean(f.t);
  for(const k of ['deckle','ups','cl','cut','box','mtrs']){if(!M[k])continue;const w=M[k].w.filter(w=>w.i===i).sort((a,b)=>Math.abs(a.x1-M[k].x)-Math.abs(b.x1-M[k].x))[0];if(w)r[k]=intOf(w.t);}
  const tail=W.filter(w=>w.x0>maxX*.68&&w.yc>j.yc-pitch*.72&&w.yc<j.yc+pitch*.35).map(w=>w.t.replace(/[^A-Za-z]/g,''));
  r.loading=tail.some(t=>/^l?[o0]ad[il1]ng$/i.test(t)||/oading/i.test(t));
  const JT=/(stitching|glue|rotary|slotting|pasting|creasing|printing|punch|manual|loading)/i;r.joint=[...new Set(tail.map(t=>(t.match(JT)||[])[1]).filter(Boolean).map(t=>t[0].toUpperCase()+t.slice(1).toLowerCase()))].join(' ');
  return r;});
 return {date,rows};}

/* Cross-check one row. erp = {qty,ups,cl,deckle} from the job card. mtrs = cut x CL / 1000, order qty = cut x ups. */
export function checkRow(r,erp){
 const n=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v),e=erp||{},o={...r};['deckle','ups','cl','cut','box','mtrs'].forEach(k=>o[k]=n(o[k]));
 const near=(a,b,t)=>a!==null&&b!==null&&Math.abs(a-b)<=t;
 const mOk=x=>near(x.mtrs,x.cut===null||x.cl===null?null:x.cut*x.cl/1000,1.6),bOk=x=>near(x.box,x.cut===null||x.ups===null?null:x.cut*x.ups,Math.max(2,x.ups||0));
 if(o.cut&&o.box){const u=Math.round(o.box/o.cut);if(u>=1&&u<=8&&Math.abs(o.cut*u-o.box)<=u)o.ups=u;}
 const set=(k,v)=>{if(v!==null&&v!==undefined&&Number.isFinite(v)&&v>0){const x={...o,[k]:v};return x;}return null;};
 const unread=['cl','cut','box','mtrs'].some(k=>!o[k]);
 if(!(mOk(o)&&bOk(o))&&unread){ // a number was not read: rebuild it from the others. If all were read but do not agree, keep them and ask the person.
  const t=[];
  if(o.ups===null||o.ups>9||o.ups<1){for(const u of [o.box&&o.cut?Math.round(o.box/o.cut):null,n(e.ups)])t.push(set('ups',u));}
  t.push(set('mtrs',o.cut&&o.cl?Math.round(o.cut*o.cl/1000):null),set('cl',n(e.cl)),set('cl',o.mtrs&&o.cut?Math.round(o.mtrs*1000/o.cut/5)*5:null),set('box',o.cut&&o.ups?o.cut*o.ups:null),set('box',n(e.qty)),
   set('cut',o.box&&o.ups?Math.round(o.box/o.ups):null),set('cut',o.mtrs&&o.cl?Math.round(o.mtrs*1000/o.cl):null),set('ups',o.box&&o.cut?Math.round(o.box/o.cut):null));
  const good=t.filter(Boolean).find(x=>mOk(x)&&bOk(x)&&x.ups<=8);if(good)Object.assign(o,good);}
 o.ok=mOk(o)&&bOk(o)&&!!erp;
 if(!o.box&&n(e.qty))o.box=n(e.qty);if(!o.ups&&n(e.ups))o.ups=n(e.ups);if(!o.cl&&n(e.cl))o.cl=n(e.cl);if(!o.cut&&o.box&&o.ups)o.cut=Math.round(o.box/o.ups);if(!o.mtrs&&o.cut&&o.cl)o.mtrs=Math.round(o.cut*o.cl/1000);
 if((o.deckle===null||o.deckle<60||o.deckle>200))o.deckle=n(e.deckle);
 o.why=!erp?'JC not found in ERP for this month':!o.ok?'Check qty, cut and mtrs':'';
 return o;}

function openPhoto(file){return new Promise((ok,bad)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(u);ok(img);};img.onerror=()=>{URL.revokeObjectURL(u);bad(new Error('Could not open the photo. Use a JPG or PNG image.'));};img.src=u;});}
export async function readPlanPhoto(file,progress=()=>{}){
 const img=await openPhoto(file);if(Math.max(img.width,img.height)<900)throw Error('The photo is too small to read. Send the original image, not a small preview.');
 progress('Loading the photo reader…');const T=await loadTess();
 const out=[];const worker=await T.createWorker('eng',1,{logger:m=>{if(m.status==='recognizing text')progress('Reading the photo… '+Math.round(m.progress*100)+'%');}});
 try{await worker.setParameters({tessedit_pageseg_mode:'11'});
  // the usual WhatsApp size (about 1600 px) reads best at 2x
  for(const size of [3200,2600]){const k=size/Math.max(img.width,img.height),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);const x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
   const d=x.getImageData(0,0,c.width,c.height),p=d.data;for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=.299*p[i]+.587*p[i+1]+.114*p[i+2];x.putImageData(d,0,0);
   const {data}=await worker.recognize(c);const words=(data.words||(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(q=>q.lines.flatMap(l=>l.words)))).map(w=>({t:w.text,x0:w.bbox.x0,y0:w.bbox.y0,x1:w.bbox.x1,y1:w.bbox.y1}));
   const r=parsePlan(words);out.push(r);
   if(r.rows.length>=5&&r.rows.every(z=>agree(z)&&z.deckle))break;}
 }finally{await worker.terminate();}
 return mergeReads(out);}
/* the sheet's own arithmetic: mtrs = cut x CL / 1000 */
const agree=r=>!!(r.box&&r.cut&&r.cl&&r.mtrs)&&Math.abs(r.cut*r.cl/1000-r.mtrs)<=1.6;
/* second reading fills what the first one missed, and replaces numbers that do not agree with each other */
export function mergeReads(list){const a=[...list].sort((x,y)=>y.rows.length-x.rows.length)[0]||{date:'',rows:[]};
 for(const b of list){if(b===a)continue;if(!a.date)a.date=b.date;for(const r of a.rows){const s=b.rows.find(z=>z.jc===r.jc);if(!s)continue;if(!agree(r)&&agree(s))for(const k of ['deckle','ups','cl','cut','box','mtrs'])if(s[k])r[k]=s[k];for(const k of ['flute','deckle','ups','cl','cut','box','mtrs','joint'])if(!r[k]&&s[k])r[k]=s[k];r.loading=r.loading||s.loading;}}
 return a;}
