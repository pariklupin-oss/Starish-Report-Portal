import {reportInputs} from './report-inputs.js';
import { stageMetrics } from './stage-report.js';
import { stageDisplayFields } from './stage-format.js?v=95';
export const REPORT_NAMES = ['Boardline Production', 'Printing Production', 'Folder Gluer Production', 'Auto Stitching Production', 'Manual Production', 'Water Meter', 'Maintenance Timesheet', 'Loading Timesheet', 'Daily Dispatch', 'DG Operation', 'Diesel Consumption', 'Boiler', 'Wood Receipt', 'Glue Consumption', 'Glue Kitchen Stock', 'Waste Bundle', 'Boiler Hourly Log', 'Boiler Water Tests', 'Stage Report', 'Employee Task', 'Sales Return'];
export const WOOD_STEAM_PER_KG = 3.0; // Plant boiler log 07-12-2026: ~3.0 kg steam per kg wood
export const fieldNames = (n) => n === 'Wood Receipt' ? ['Kanta Slip No', 'Vehicle Number', 'Supplier', 'Gross Weight (kg)', 'Tare Weight (kg)', 'Net Weight (kg)', 'Rate (Rs/quintal)', 'Amount (Rs)', 'Moisture (%)'] : n === 'Boardline Production' ? ['Tonnage (kg)', 'Metres', 'Start Time', 'End Time', 'Breakdown Minutes', 'Breakdown Reason'] : n.includes('Production') ? ['Machine / Process', 'Number of Jobs', 'Actual Quantity', 'Colour Changes', 'Start Time', 'End Time', 'Breakdown Minutes', 'Breakdown Reason'] : n === 'Sales Return' ? ['Customer', 'Item Code', 'Local Name', 'Item Name', 'Return Qty', 'Reason', 'Ref No', 'Remark', 'Operator'] : n === 'Water Meter' ? ['Meter Name', 'Opening Reading', 'Closing Reading', 'Reading Multiplier'] : n === 'Maintenance Timesheet' ? ['Employee Name', 'Machine', 'Work Description', 'Start Time', 'End Time', 'Status', 'Reason'] : n === 'Loading Timesheet' ? ['Employee Name', 'Vehicle Number', 'Customer', 'Start Time', 'End Time', 'Vehicle Feet', 'Helper Count', 'Source Total Hours', 'Report Check'] : n === 'Daily Dispatch' ? ['Vehicle Number', 'Customer', 'Invoice Number', 'Products', 'Quantity', 'Amount (Rs)', 'Weighbridge Net Kg'] : n === 'DG Operation' ? ['Duration (HH:MM)', 'Diesel Consumption (litres)'] : n === 'Diesel Consumption' ? ['Opening Cans', 'Opening Barrels', 'Received Cans', 'Received Barrels', 'Issued Cans', 'Issued Barrels', 'Receiver Name', 'Used For'] : n === 'Waste Bundle' ? ['Opening Bundles', 'In Bundles', 'Out Bundles'] : n === 'Glue Kitchen Stock' ? ['Material Name', 'Stock Unit', 'Opening Stock', 'Received Quantity', 'Issued Quantity', 'Starch per Bag (kg)', 'Starch per Batch (kg)'] : n === 'Boiler Hourly Log' ? ['Operator', 'Log Time', 'Steam Pressure (bar)', 'Feed Water Temperature (C)', 'Flue Gas T1 (C)', 'Flue Gas T2 (C)', 'Water Meter Reading', 'Fuel Meter Reading', 'Steam Meter Reading', 'Water Meter Unit', 'Fuel Meter Unit', 'Steam Meter Unit', 'Calculated Water (litres)', 'Calculated Fuel (kg)', 'Calculated Steam (kg)', 'Reading Day Offset'] : n === 'Boiler Water Tests' ? ['Operator', 'Test Time', 'Water Sample', 'TDS (ppm)', 'pH', 'Hardness (ppm)'] : ['Operator', 'Time Slot', 'Water Consumption (litres)', 'Fuel Consumption (kg)', 'Steam Consumption (kg)'];
export function inputType(k) { return /^(Start Time|End Time|Log Time)$/.test(k) ? 'time' : k === 'Duration (HH:MM)' ? 'text' : /TDS|^pH$|Cans|Barrels|Quantity|Minutes|Reading|Litres|Litres|litres|Bundles|Stock$|Issued Quantity|Received Quantity|Tonnage|Metres|Number of Jobs|Colour Changes|Amount|Qty|Kg|Helper Count|Total Hours|Rate \(Rs\/quintal\)|Moisture \(%\)|\(kg\)|\(m3\)|\(tonnes\)|\(bar\)|\(C\)/.test(k) ? 'number' : 'text'; }
export function number(f, k) { const raw = f[k]; if(raw===undefined||raw===null||String(raw).trim()==='')return null; const value=Number(String(raw).replace(/,/g,'')); return Number.isFinite(value)?value:null; }
export function hours(start, end) { if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(start || '') || end !== undefined && !/^\d{1,2}:\d{2}(:\d{2})?$/.test(end || ''))
    return null; const val = (v) => { const a = v.split(':').map(Number); return a[0] + a[1] / 60 + (a[2] || 0) / 3600; }; if (end === undefined)
    return val(start); const a = val(start), b = val(end); return b >= a ? b - a : b - a + 24; }
export function derived(r) {
    const f = r.fields, n = (k) => number(f, k), out = {};
    const fmt = (v) => Number.isFinite(v) ? v.toFixed(2) : 'Unavailable';
    if (r.type === 'Diesel Consumption' || r.type === 'Waste Bundle' || r.type === 'Glue Kitchen Stock') {
        const keys = r.type === 'Diesel Consumption' ? ['Opening Litres', 'Received Litres', 'Issued Litres'] : r.type === 'Waste Bundle' ? ['Opening Bundles', 'In Bundles', 'Out Bundles'] : ['Opening Stock', 'Received Quantity', 'Issued Quantity'];
        const a = keys.map(n);
        out[r.type === 'Waste Bundle' ? 'Closing Bundles' : r.type === 'Diesel Consumption' ? 'Closing Litres' : 'Closing Stock'] = a.some(v => v === null) ? 'Missing stock data' : fmt(a[0] + a[1] - a[2]);
    }
    if (r.type === 'Wood Receipt') {
        const g = n('Gross Weight (kg)'), t = n('Tare Weight (kg)'), net = g !== null && t ? g - t : null;
        out['Net Weight (kg)'] = net === null ? 'Tare pending' : fmt(net);
        out['Steam estimate (kg)'] = net === null ? '' : fmt(net * WOOD_STEAM_PER_KG);
    }
    if (r.type === 'DG Operation') {
        const h = hours(f['Duration (HH:MM)']);
        const fuel = n('Diesel Consumption (litres)');
        out['Duration (hours)'] = h === null ? 'Invalid duration' : fmt(h);
        out['Rate (litres/hour)'] = h && fuel !== null ? fmt(fuel / h) : 'Unavailable';
    }
    if (r.type === 'Water Meter') {
        // All Water Meter registers are entered as six digits: one count is 10 litres.
        // Apply the same conversion to historical records without changing their raw readings.
        const a = n('Opening Reading'), b = n('Closing Reading'), m = 10;
        out['Reading Multiplier'] = String(m);
        out['Consumption (litres)'] = a !== null && b !== null && m !== null ? fmt((b - a) * m) : 'Missing readings or multiplier';
    }
    if (r.type.includes('Production') || r.type.includes('Timesheet')) {
        const h = hours(f['Start Time'], f['End Time']);
        const bd = n('Breakdown Minutes') ?? 0;
        const run = h === null ? null : h - bd / 60;
        out['Elapsed Hours'] = h === null ? 'Invalid / missing time' : fmt(h);
        if (r.type.includes('Production')) {
            out['Running Hours'] = run === null || run < 0 ? 'Unavailable' : fmt(run);
            const qty = n(r.type === 'Boardline Production' ? 'Metres' : 'Actual Quantity');
            out[r.type === 'Boardline Production' ? 'Speed (metres/hour)' : 'Speed (units/hour)'] = run && run > 0 && qty !== null ? fmt(qty / run) : 'Unavailable';
        }
    }
    if (r.type === 'Stage Report') Object.assign(out, stageDisplayFields(f));
    return out;
}
export function glueDays(entries, changeover) { const dates = [...new Set(entries.filter(r => r.type === 'Glue Kitchen Stock' && /maize starch/i.test(r.fields['Material Name'] || '')).map(r => r.date))].sort().reverse(); return dates.map(date => { const stocks = entries.filter(r => r.date === date && r.type === 'Glue Kitchen Stock' && /maize starch/i.test(r.fields['Material Name'] || '')); const board = reportInputs('Boardline Production',entries).filter(r => r.date === date); const total = (rows, key) => rows.reduce((a, r) => a + (number(r.fields, key) || 0), 0); let starch = 0, batches = 0, batchKnown = true, starchKnown = true; for (const r of stocks) {
    const issued = number(r.fields, 'Issued Quantity');
    const bag = number(r.fields, 'Starch per Bag (kg)');
    const size = number(r.fields, 'Starch per Batch (kg)') ?? (changeover ? (date < changeover ? 200 : 150) : null);
    const unit = String(r.fields['Stock Unit'] || '').trim().toLowerCase();
    const kg = issued === null ? null : unit === 'kg' ? issued : unit === 'bags' && bag !== null ? issued * bag : null;
    if (kg !== null && kg >= 0)
        starch += kg;
    else
        starchKnown = false;
    if (kg === null || kg < 0 || !(size > 0))
        batchKnown = false;
    else
        batches += kg / size;
} const kg = total(board, 'Tonnage (kg)'); const missingShifts = ['DAY', 'NIGHT'].filter(sh => !board.some(r => r.shift.toUpperCase() === sh)); const complete = board.length > 0 && missingShifts.length < 2 && board.every(r => number(r.fields, 'Tonnage (kg)') !== null); return { date, starch, starchKnown, batches: batchKnown ? batches : null, tonnes: kg / 1000, consumption: complete && starchKnown && kg > 0 ? starch / (kg / 1000) : null, missingShifts }; }); }
export const MATERIALS = ['Modified - Cold Pasting (PCM300-30)', 'Caustic Soda', 'Maize Starch', 'BORAX', 'CP/88/LV CHEMICAL', 'XLR8(50 KG S)', 'H2R (35 KGS CAN)'];
export const METERS = ['MAIN', 'PRINTING', 'BOARDLINE', 'GLUE', 'CANTEEN', 'LABOUR', 'BOILER'];
export const DEPARTMENTS = { Security: ['Water Meter', 'DG Operation', 'Diesel Consumption'], 'Glue Kitchen': ['Glue Kitchen Stock', 'Glue Consumption'], Boiler: ['Boiler', 'Wood Receipt', 'Boiler Hourly Log', 'Boiler Water Tests'], Maintenance: ['Maintenance Timesheet'], 'Loading & Dispatch': ['Loading Timesheet', 'Daily Dispatch', 'Waste Bundle'], Production: ['Boardline Production', 'Printing Production', 'Folder Gluer Production', 'Auto Stitching Production', 'Manual Production'] };

/** One weighted ratio, from the same matched days in the numerator and denominator. */
export function glueKpis(days, basis='Boardline') {
 const matched=days.filter(d=>d.starchKnown!==false&&Number.isFinite(d.starch)&&d.starch>=0&&Number.isFinite(d.tonnes)&&d.tonnes>0&&Number.isFinite(basis==='Reel'?d.glue:d.consumption));
 const kg=matched.reduce((n,d)=>n+d.starch,0),tonnes=matched.reduce((n,d)=>n+d.tonnes,0);
 const recorded=days.reduce((n,d)=>n+(Number.isFinite(d.starch)?d.starch:0),0),unknown=days.filter(d=>d.starchKnown===false).length;
 const unmatched=days.filter(d=>!matched.includes(d)),unmatchedKg=unmatched.reduce((n,d)=>n+(d.starchKnown!==false&&Number.isFinite(d.starch)?d.starch:0),0);
 const fmt=(v,d=0)=>Number(v).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
 const batchKnown=days.length>0&&days.every(d=>Number.isFinite(d.batches)),batches=days.reduce((n,d)=>n+(d.batches||0),0);
 const partial=basis==='Boardline'?matched.filter(d=>d.missingShifts?.length===1).length:0;
 return [
 {label:'Glue consumption',value:tonnes>0?fmt(kg/tonnes,2):'Not available',unit:'kg/ton',primary:true,hint:tonnes>0?fmt(kg)+' kg starch ÷ '+fmt(tonnes,3)+' '+basis.toLowerCase()+' tonnes. Weighted across matched days.':'Matching starch and '+basis.toLowerCase()+' tonnes are required.',tone:tonnes>0?'normal':'attention'},
 {label:'Starch issued',value:days.length?fmt(recorded):'Not available',unit:'kg',hint:unknown?unknown+' day(s) have incomplete starch data; amount shown is only the recorded quantity.':'Recorded maize starch issued for all report days.',tone:unknown?'attention':'normal'},
 {label:'Matched '+basis.toLowerCase()+' tonnage',value:matched.length?fmt(tonnes,3):'Not available',unit:'tonnes',hint:fmt(kg)+' kg matched starch; excludes days without a valid ratio.'},
 {label:'Batches',value:batchKnown?fmt(batches,2):'Not available',unit:'equivalents',hint:'Based on each entry’s batch size; uses the configured date changeover when absent.'},
 {label:'Matched days',value:matched.length+' / '+days.length,unit:'days',hint:(unmatched.length?unmatched.length+' day(s) excluded from kg/ton.':'All recorded starch days matched.')+(partial?' '+partial+' day(s) have only one Boardline shift; verify coverage.':''),tone:unmatched.length||partial?'attention':'normal'},
 {label:'Unmatched starch',value:fmt(unmatchedKg),unit:'kg',hint:unknown?unknown+' day(s) also need starch verification; unmatched quantity may be incomplete.':'Recorded starch on excluded days; not used in kg/ton.',tone:unmatched.length?'attention':'normal'}
 ];
}


// Boiler water = BOILER meter consumption from the Water Meter report (same period).
export function boilerMeterWater(entries) {
    const vals = reportInputs('Water Meter', entries).filter(r => String(r.fields['Meter Name'] || '').trim().toUpperCase() === 'BOILER').map(r => Number(derived(r)['Consumption (litres)']));
    const ok = vals.filter(v => Number.isFinite(v) && v >= 0);
    return { readings: vals.length, valid: ok.length, litres: ok.reduce((a, b) => a + b, 0) };
}

export function summary(type, entries, changeover = '2026-09-10') {
    const rows = reportInputs(type,entries);
    const sum = (key) => { const values=rows.map(r=>number(r.fields,key));return values.every(v=>v!==null)?values.reduce((a,b)=>a+b,0):NaN; };
    const fmt = (n, d = 0) => Number.isFinite(n)?n.toLocaleString('en-IN', { maximumFractionDigits: d }):'Not available';
    const out = [];
    const add = (label, value) => out.push({ label, value: String(value) });
    if (type === 'Sales Return') { add('Returned quantity', fmt(sum('Return Qty'))); add('Return entries', rows.length); add('Customers', new Set(rows.map(r => String(r.fields.Customer || '').trim()).filter(Boolean)).size); add('Items', new Set(rows.map(r => String(r.fields['Item Code'] || r.fields['Item Name'] || '').trim()).filter(Boolean)).size); }
    else if (type === 'Glue Consumption') return glueKpis(glueDays(entries, changeover), 'Boardline');
    if (type === 'Stage Report')
        return stageMetrics(rows);
    if (!rows.length && type === 'Boiler') { const w = boilerMeterWater(entries); if (w.valid) { add('Water (litres)', fmt(w.litres)); return out; } }
    if (!rows.length)
        return [{ label: 'Submission', value: 'Report pending' }];
    if (type === 'Boardline Production') {
        add('Production (tonnes)', fmt(sum('Tonnage (kg)') / 1000, 3));
        add('Output (metres)', fmt(sum('Metres')));
        add('Breakdown (hours)', fmt(sum('Breakdown Minutes') / 60, 2));
    }
    else if (type.includes('Production')) {
        add('Quantity', fmt(sum('Actual Quantity')));
        add('Jobs', fmt(sum('Number of Jobs')));
        add('Breakdown (hours)', fmt(sum('Breakdown Minutes') / 60, 2));
    }
    else if (type === 'Boiler') {
        { const w = boilerMeterWater(entries); add('Water (litres)', w.valid ? fmt(w.litres) + (w.valid < w.readings ? '; ' + (w.readings - w.valid) + ' meter readings invalid' : '') : fmt(sum('Water Consumption (litres)'))); }
        add('Fuel (kg)', fmt(sum('Fuel Consumption (kg)')));
        add('Steam (kg)', fmt(sum('Steam Consumption (kg)')));
    }
    else if (type === 'Wood Receipt') {
        const net = rows.map(r => { const g = number(r.fields, 'Gross Weight (kg)'), t = number(r.fields, 'Tare Weight (kg)'); return g !== null && t ? g - t : null; });
        const done = net.filter(v => v !== null), kg = done.reduce((a, b) => a + b, 0);
        const amt = rows.reduce((a, r) => a + (number(r.fields, 'Amount (Rs)') || 0), 0);
        const ratedKg = rows.reduce((a, r, i) => a + (net[i] !== null && number(r.fields, 'Amount (Rs)') ? net[i] : 0), 0);
        add('Trips', rows.length);
        add('Net wood (kg)', fmt(kg));
        add('Net wood (tonnes)', fmt(kg / 1000, 3));
        if (amt > 0) { add('Amount (Rs)', fmt(amt, 2)); if (ratedKg > 0) add('Avg rate (Rs/quintal)', fmt(amt / (ratedKg / 100), 2)); }
        add('Steam estimate (kg)', fmt(kg * WOOD_STEAM_PER_KG));
        if (done.length < rows.length) add('Tare pending (trips)', rows.length - done.length);
    }
    else if (type === 'DG Operation') {
        const hrs = rows.map(r => hours(r.fields['Duration (HH:MM)'])).map(h => h === null ? NaN : h);
        const h = hrs.filter(Number.isFinite).reduce((a, b) => a + b, 0), fuel = sum('Diesel Consumption (litres)');
        add('Running (hours)', hrs.every(Number.isFinite)?fmt(h, 2):'Not available');
        add('Diesel (litres)', fmt(fuel, 2));
        add('Rate (litres/hour)', h>0&&hrs.every(Number.isFinite) ? fmt(fuel / h, 2) : 'Unavailable');
        if (hrs.some(v => !Number.isFinite(v)))
            add('Invalid durations', hrs.filter(v => !Number.isFinite(v)).length);
    }
    else if (type === 'Water Meter') {
        const days = [...new Set(rows.map(r => r.date))];
        const meters = [...new Set(rows.map(r => (r.fields['Meter Name'] || '').toUpperCase()))].sort((a,b)=>(METERS.includes(a)?METERS.indexOf(a):999)-(METERS.includes(b)?METERS.indexOf(b):999));
        for (const meter of meters) {
            let value = 0, missing = 0;
            for (const day of days) {
                const raw = (m) => { const rr = rows.filter(r => r.date === day && (r.fields['Meter Name'] || '').toUpperCase() === m); if (!rr.length)
                    return null; const vals = rr.map(r => Number(derived(r)['Consumption (litres)'])); return vals.every(v => Number.isFinite(v) && v >= 0) ? vals.reduce((a, b) => a + b, 0) : null; };
                const current = raw(meter), downstream = meter === 'BOARDLINE' ? raw('PRINTING') : meter === 'GLUE' ? raw('BOARDLINE') : 0;
                const area = current === null || downstream === null || current < downstream ? null : current - downstream;
                if (area === null)
                    missing++;
                else
                    value += area;
            }
            add(meter + ' area (litres)', missing===days.length?'Not available':missing ? fmt(value) + '; ' + missing + ' days unavailable' : fmt(value));
            const validDays = days.length - missing;
            add(meter + ' average (litres/day)', validDays ? fmt(value / validDays, 2) + ' (' + validDays + ' valid days)' : 'Unavailable');
        }
    }
    else if (type.includes('Timesheet')) {
        const hs = rows.map(r => Number(derived(r)['Elapsed Hours']));
        add('Recorded hours', fmt(hs.filter(Number.isFinite).reduce((a, b) => a + b, 0), 2));
        add('Jobs / entries', rows.length);
        if(type==='Maintenance Timesheet'){add('Completed jobs',rows.filter(r=>/^(complete|completed|closed|done|resolved)$/i.test(String(r.fields.Status||'').trim())).length);add('Employees',new Set(rows.map(r=>String(r.fields['Employee Name']||'').trim()).filter(Boolean)).size);}
        else add('Vehicles',new Set(rows.map(r=>String(r.fields['Vehicle Number']||'').trim()).filter(Boolean)).size);
        if (hs.some(v => !Number.isFinite(v)))
            add('Invalid times', hs.filter(v => !Number.isFinite(v)).length);
    }
    else if (type === 'Diesel Consumption') {
        // 07-12-2026: show the opening too, so Opening + Received - Issued = Latest closing is visible
        const first = [...rows].sort((a, b) => a.date.localeCompare(b.date) || String(a.at||'').localeCompare(String(b.at||'')))[0];
        const op = first ? number(first.fields, 'Opening Litres') : null;
        add('Opening (litres)', op === null ? 'Missing' : fmt(op, 2));
        add('Received (litres)', fmt(sum('Received Litres'), 2));
        add('Issued (litres)', fmt(sum('Issued Litres'), 2));
        const last = [...rows].sort((a, b) => b.date.localeCompare(a.date) || String(b.at||'').localeCompare(String(a.at||'')))[0];
        add('Latest closing (litres)', derived(last)['Closing Litres']);
        const cl = Number(derived(last)['Closing Litres']), calc = op === null ? NaN : op + sum('Received Litres') - sum('Issued Litres');
        if (Number.isFinite(cl) && Number.isFinite(calc) && Math.abs(calc - cl) > 0.5) add('Stock mismatch (litres)', fmt(cl - calc, 2));
    }
    else if (type === 'Waste Bundle') {
        const first = [...rows].sort((a, b) => a.date.localeCompare(b.date) || String(a.at||'').localeCompare(String(b.at||'')))[0];
        const op = first ? number(first.fields, 'Opening Bundles') : null;
        add('Opening bundles', op === null ? 'Missing' : fmt(op));
        add('Bundles in', fmt(sum('In Bundles')));
        add('Bundles out', fmt(sum('Out Bundles')));
        const last = [...rows].sort((a, b) => b.date.localeCompare(a.date) || String(b.at||'').localeCompare(String(a.at||'')))[0];
        add('Latest closing', derived(last)['Closing Bundles']);
        const cl = Number(derived(last)['Closing Bundles']), calc = op === null ? NaN : op + sum('In Bundles') - sum('Out Bundles');
        if (Number.isFinite(cl) && Number.isFinite(calc) && Math.abs(calc - cl) > 0.5) add('Stock mismatch (bundles)', fmt(cl - calc));
    }
    else if (type === 'Daily Dispatch') {
        add('Invoices', rows.length);
        add('Quantity', fmt(sum('Quantity')));
        add('Amount (Rs)', fmt(sum('Amount (Rs)'), 2));
        add('Vehicles', new Set(rows.map(r => String(r.fields['Vehicle Number'] || r.fields.Vehicle || '').trim().toUpperCase()).filter(Boolean)).size);
        add('Customers',new Set(rows.map(r=>String(r.fields.Customer||'').trim().toUpperCase()).filter(Boolean)).size);
    }
    else if (type === 'Glue Kitchen Stock') {
        add('Material entries', rows.length);
        add('Materials', new Set(rows.map(r => r.fields['Material Name']).filter(Boolean)).size);
        add('Stock records needing check',rows.filter(r=>{const value=Number(derived(r)['Closing Stock']);return !Number.isFinite(value)||value<0;}).length);
    }
    else {
        add('Saved records', rows.length);
        add('Recorded dates', new Set(rows.map(r => r.date)).size);
    }
    add('Awaiting review', rows.filter((r) => r.status !== 'Approved').length);
    return out;
}
