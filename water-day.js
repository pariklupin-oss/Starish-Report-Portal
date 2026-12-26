/* Water Meter reading day (26-12-2026).
 * The meters are read every morning. That reading closes YESTERDAY and opens TODAY, but the entry is saved with
 * today's date. So an entry dated D holds the water used on D-1. This moves it to the day the water was used, for
 * display only: the saved entry, its date and its readings are never changed.
 * This practice started with the entries dated 06-10-2026; older entries already carry the day of use. */
export const WATER_DAY_FROM='2026-10-06';
const START_ROW='2026-10-05'; // first morning: opening = closing (no usage), would collide with the moved 06-10 entry
const isWater=r=>r&&r.type==='Water Meter';
export const addDays=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const waterUseDate=date=>date>=WATER_DAY_FROM?addDays(date,-1):date;
// The entry for the last day of the range is saved on the next morning, so that date is read too (never a future date).
export function waterExtraDate(to,today){const next=addDays(to,1);return next>=WATER_DAY_FROM&&next<=today?next:'';}
export function waterByUseDay(reports,extra,from,to){
 const seen=new Set(),out=[];
 for(const r of [...(reports||[]),...(extra||[]).filter(isWater)]){
  if(!isWater(r)){out.push(r);continue;}
  if(r.id&&seen.has(r.id))continue;if(r.id)seen.add(r.id);
  const read=r.readingDate||r.date,f=r.fields||{};
  if(read===START_ROW&&String(f['Opening Reading'])===String(f['Closing Reading']))continue;
  const date=waterUseDate(read);if(date<from||date>to)continue;
  out.push({...r,date,readingDate:read});
 }
 return out;
}
