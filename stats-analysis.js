/* Statistics view for the Analysis tab (04-12-2026).
 * 1. Distribution: how the selected metric is spread across report rows (e.g. each vehicle's loading time),
 *    with average, median and "unusually high / low" rows (outside Q1−1.5·IQR … Q3+1.5·IQR).
 * 2. Control chart: date-wise values with the average line and a normal band (average ± 2 standard deviations);
 *    days outside the band are red. */
import {buildReportTable} from './report-table.js';

const num=v=>{if(v===null||v===undefined||v===''||/Unavailable|Verify|missing/i.test(String(v)))return null;const s=String(v).replace(/,/g,'');if(/^\d+:\d{2}$/.test(s)){const [h,m]=s.split(':').map(Number);return h+m/60;}return Number.isFinite(Number(s))?Number(s):null;};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v===null||v===undefined||!Number.isFinite(v)?'—':v.toLocaleString('en-IN',{maximumFractionDigits:2});
const LABEL_KEYS=['Vehicle Number','Customer','Machine / Process','Machine','Employee Name','Meter Name','Material Name','Shift'];

export function recordValues(type,entries,{metric,changeover,categoryField='',category='',from='',to=''}={}){
 if(!metric||metric==='Records'||type==='Boiler'||type==='Glue Consumption')return [];
 let list=entries.filter(r=>r.type===type&&(!from||r.date>=from)&&(!to||r.date<=to));
 if(category&&categoryField&&type!=='Water Meter')list=list.filter(r=>String(r.fields?.[categoryField]||'')===category);
 const table=buildReportTable(type,list,{mode:'daily',changeover});
 let rows=table.rows||[];if(category&&type==='Water Meter')rows=rows.filter(r=>String(r.values[categoryField]||'')===category);
 return rows.map(r=>({value:num(r.values[metric]),date:String(r.values.Date||''),label:LABEL_KEYS.map(k=>r.values[k]).filter(Boolean).slice(0,3).join(' · ')})).filter(r=>r.value!==null);
}

const quantile=(s,p)=>{if(!s.length)return null;const i=(s.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo);};
export function describe(values){
 const v=values.filter(x=>Number.isFinite(x)),n=v.length;if(!n)return null;
 const s=[...v].sort((a,b)=>a-b),mean=v.reduce((a,b)=>a+b,0)/n,sd=n>1?Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/(n-1)):0;
 const q1=quantile(s,.25),median=quantile(s,.5),q3=quantile(s,.75),iqr=q3-q1;
 return {n,mean,median,sd,min:s[0],max:s[n-1],q1,q3,high:q3+1.5*iqr,low:q1-1.5*iqr};
}

function histogramSvg(values,d,metric){
 const w=680,h=300,left=55,right=20,top=30,bottom=55,plotW=w-left-right,plotH=h-top-bottom;
 const span=d.max-d.min,bins=span>0?Math.min(12,Math.max(5,Math.ceil(Math.sqrt(d.n)))):1,size=span>0?span/bins:1;
 const counts=Array(bins).fill(0);values.forEach(v=>{counts[Math.min(bins-1,span>0?Math.floor((v-d.min)/size):0)]++;});
 const maxC=Math.max(...counts)||1,x=v=>left+(span>0?(v-d.min)/span:.5)*plotW,y=c=>top+plotH-c/maxC*plotH,bw=plotW/bins;
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;min-width:560px" role="img" aria-label="${esc(metric)} distribution"><rect width="100%" height="100%" fill="white"/>`;
 for(let i=0;i<=4;i++){const c=Math.round(maxC*i/4);svg+=`<line x1="${left}" x2="${w-right}" y1="${y(c)}" y2="${y(c)}" stroke="#e3eaf0"/><text x="${left-8}" y="${y(c)+4}" text-anchor="end" font-size="11" fill="#647789">${c}</text>`;}
 counts.forEach((c,i)=>{const a=d.min+i*size,b=a+size,out=b>d.high||a<d.low;svg+=`<rect x="${left+i*bw+2}" y="${y(c)}" width="${Math.max(1,bw-4)}" height="${top+plotH-y(c)}" rx="3" fill="${out?'#e0533d':'#2f7fd1'}" opacity=".85"><title>${esc(fmt(a)+' – '+fmt(b)+': '+c+' rows')}</title></rect>`;if(c)svg+=`<text x="${left+i*bw+bw/2}" y="${y(c)-5}" text-anchor="middle" font-size="11" fill="#14334b">${c}</text>`;});
 const tick=Math.max(1,Math.ceil(bins/6));for(let i=0;i<=bins;i+=tick)svg+=`<text x="${left+i*bw}" y="${h-32}" text-anchor="middle" font-size="11" fill="#14334b">${esc(fmt(d.min+i*size))}</text>`;
 const line=(v,col,dash,label,dy,leftSide)=>`<line x1="${x(v)}" x2="${x(v)}" y1="${top-6}" y2="${top+plotH}" stroke="${col}" stroke-width="2.5" ${dash?'stroke-dasharray="6 4"':''}/><text x="${x(v)+(leftSide?-5:5)}" y="${top+dy}" text-anchor="${leftSide?'end':'start'}" font-size="12" font-weight="700" fill="${col}" stroke="white" stroke-width="3" paint-order="stroke">${esc(label)}</text>`;
 const medLeft=d.median<=d.mean&&x(d.median)>left+90;
 svg+=line(d.mean,'#e07a10',false,'Average '+fmt(d.mean),4,!medLeft&&x(d.mean)>w-right-110)+line(d.median,'#6a3fb5',true,'Median '+fmt(d.median),medLeft?4:20,medLeft);
 svg+=`<text x="${left+plotW/2}" y="${h-10}" text-anchor="middle" font-size="12" fill="#647789">${esc(metric)} → (bar height = number of rows)</text>`;
 return svg+'</svg>';
}

function controlSvg(days,metric){
 const pts=days.filter(r=>r.value!==null);if(pts.length<3)return '<div class="empty">Control chart needs at least 3 dates with values. Select a wider date range.</div>';
 const d=describe(pts.map(p=>p.value)),ucl=d.mean+2*d.sd,lcl=d.min>=0?Math.max(0,d.mean-2*d.sd):d.mean-2*d.sd;
 const step=days.length>45?16:days.length>20?28:50,left=60,right=110,top=25,bottom=50,w=Math.max(680,left+right+step*days.length),h=300,plotH=h-top-bottom;
 const lo=Math.min(lcl,d.min),hi=Math.max(ucl,d.max),span=hi-lo||1,y=v=>top+(hi-v)/span*plotH,x=i=>left+step*(i+.5);
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(metric)} control chart"><rect width="100%" height="100%" fill="white"/>`;
 for(let i=0;i<=4;i++){const v=lo+span*i/4;svg+=`<line x1="${left}" x2="${w-right}" y1="${y(v)}" y2="${y(v)}" stroke="#eef2f6"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="#647789">${esc(fmt(v))}</text>`;}
 svg+=`<rect x="${left}" y="${y(ucl)}" width="${w-left-right}" height="${y(lcl)-y(ucl)}" fill="#ecf9f2"/>`;
 const hl=(v,col,label,dash)=>`<line x1="${left}" x2="${w-right}" y1="${y(v)}" y2="${y(v)}" stroke="${col}" stroke-width="2" ${dash?'stroke-dasharray="6 4"':''}/><text x="${w-right+6}" y="${y(v)+4}" font-size="11" font-weight="700" fill="${col}">${esc(label+' '+fmt(v))}</text>`;
 svg+=hl(ucl,'#e0533d','Upper',true)+hl(d.mean,'#e07a10','Average',false)+hl(lcl,'#138a5b','Lower',true);
 const every=Math.max(1,Math.ceil(days.length/30));let prev=null;
 days.forEach((r,i)=>{if(i%every===0||i===days.length-1)svg+=`<text x="${x(i)}" y="${h-28}" text-anchor="middle" font-size="10" fill="#14334b">${esc(r.date.slice(8,10)+'/'+r.date.slice(5,7))}</text>`;
  if(r.value===null){prev=null;return;}const xx=x(i),yy=y(r.value),out=r.value>ucl||r.value<lcl;
  if(prev)svg+=`<line x1="${prev[0]}" y1="${prev[1]}" x2="${xx}" y2="${yy}" stroke="#2f7fd1" stroke-width="2"/>`;prev=[xx,yy];
  svg+=`<circle cx="${xx}" cy="${yy}" r="${out?6:4.5}" fill="${out?'#e0533d':'#2f7fd1'}" stroke="white" stroke-width="1.5"><title>${esc(r.date+': '+fmt(r.value))}</title></circle>`;});
 return '<div style="overflow-x:auto;max-width:100%">'+svg+'</svg></div>';
}

export function statsHtml({type,metric,records,days}){
 if(!metric||metric==='Records')return '';
 const vals=records.map(r=>r.value),d=describe(vals);
 const dayVals=days.filter(r=>r.value!==null).map(r=>r.value),dd=describe(dayVals);
 const tile=(k,v,c='')=>`<div class="stat-tile ${c}"><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
 let html=`<div class="card stats-card" style="margin-top:16px"><h2>Statistics · ${esc(metric)}</h2>`;
 if(d&&d.n>=3){
  const high=records.filter(r=>r.value>d.high).sort((a,b)=>b.value-a.value),low=records.filter(r=>r.value<d.low).sort((a,b)=>a.value-b.value);
  html+=`<div class="stat-tiles">${tile('Rows',d.n)}${tile('Average',fmt(d.mean),'avg')}${tile('Median',fmt(d.median),'med')}${tile('Spread (SD)',fmt(d.sd))}${tile('Lowest',fmt(d.min))}${tile('Highest',fmt(d.max))}${tile('Unusual rows',high.length+low.length,high.length+low.length?'bad':'good')}</div>`;
  html+=`<h3>Distribution — how ${esc(metric)} is spread across ${esc(type)} rows</h3><p class="muted">Most rows sit in the tall bars. Red bars are unusual values (above ${esc(fmt(d.high))}${d.low>d.min?' or below '+esc(fmt(d.low)):''}). When Average is far right of Median, a few big values are pulling the average up.</p><div style="overflow-x:auto;max-width:100%">${histogramSvg(vals,d,metric)}</div>`;
  if(high.length||low.length)html+=`<div class="table-wrap excel-report" style="margin-top:10px"><table><thead><tr><th>Date</th><th>Details</th><th>${esc(metric)}</th><th>Flag</th></tr></thead><tbody>${[...high.slice(0,15).map(r=>[r,'Unusually high']),...low.slice(0,5).map(r=>[r,'Unusually low'])].map(([r,f])=>`<tr><td>${esc(r.date)}</td><td>${esc(r.label||'—')}</td><td><b>${esc(fmt(r.value))}</b></td><td>${f}</td></tr>`).join('')}</tbody></table></div>`;
 }else html+='<div class="empty">Distribution needs at least 3 rows with values for this metric.</div>';
 html+=`<h3 style="margin-top:18px">Control chart — is ${esc(metric)} stable day to day?</h3><p class="muted">Each dot = that date’s value (same as the Date-wise chart). Green band = normal range (average ± 2 × spread${dd?`: ${esc(fmt(Math.max(0,dd.mean-2*dd.sd)))} to ${esc(fmt(dd.mean+2*dd.sd))}`:''}). Red dots are days outside the normal range — check what happened that day.</p>${controlSvg(days,metric)}</div>`;
 return html;
}
