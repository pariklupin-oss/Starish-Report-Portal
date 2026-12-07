// PDF for the stage-wise pending report (Production Reports > Pending). 07-12-2026
// Landscape A4, all columns on one page width, rows wrap, header repeats on every page.
// data = {title, subtitle, filters, columns:[{key,label,w,align}], sections:[{title, rows}], summary:{columns, rows}, generated}
// Each section (process / stage) starts on its own page.
export async function createPendingPdf(data, regularBytes, boldBytes) {
 const {PDFDocument, rgb} = globalThis.PDFLib, doc = await PDFDocument.create();
 doc.registerFontkit(globalThis.fontkit);
 const font = await doc.embedFont(regularBytes, {subset: true}), bold = await doc.embedFont(boldBytes, {subset: true});
 const W = 841.89, H = 595.28, M = 22, FS = 7.6, LH = 9.6, PAD = 3.5;
 const NAVY = rgb(.11, .16, .24), HEAD = rgb(.98, .89, .80), ZEBRA = rgb(.985, .965, .94), TODAY = rgb(1, .93, .84), LINE = rgb(.78, .74, .68), INK = rgb(.1, .1, .1), MUTED = rgb(.4, .4, .4);
 const text = v => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
 const pages = [];
 let page, y, pageTitle = data.title;

 function wrap(v, width, f) {
  const words = text(v).split(' '), out = []; let line = '';
  const push = w => { // split a single word that is wider than the cell
   let part = '';
   for (const c of w) { if (f.widthOfTextAtSize(part + c, FS) > width && part) { out.push(part); part = c; } else part += c; }
   return part;
  };
  for (const w of words) {
   const t = line ? line + ' ' + w : w;
   if (f.widthOfTextAtSize(t, FS) <= width) line = t;
   else { if (line) out.push(line); line = f.widthOfTextAtSize(w, FS) > width ? push(w) : w; }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
 }

 function table(cols, rows, opts = {}) {
  const total = cols.reduce((s, c) => s + c.w, 0), widths = cols.map(c => (W - 2 * M) * c.w / total);
  const drawRow = (row, kind) => {
   const f = kind === 'head' ? bold : font;
   const lines = cols.map((c, i) => wrap(kind === 'head' ? c.label : row[c.key], widths[i] - 2 * PAD, f));
   const h = Math.max(...lines.map(l => l.length)) * LH + 2 * PAD;
   if (kind !== 'head' && y - h < 34) { newPage(); drawRow(null, 'head'); }
   let x = M;
   const fill = kind === 'head' ? HEAD : row._today ? TODAY : row._zebra ? ZEBRA : rgb(1, 1, 1);
   cols.forEach((c, i) => {
    page.drawRectangle({x, y: y - h, width: widths[i], height: h, color: fill, borderColor: LINE, borderWidth: .4});
    lines[i].forEach((ln, j) => {
     const tw = f.widthOfTextAtSize(ln, FS), tx = c.align === 'right' && kind !== 'head' ? x + widths[i] - PAD - tw : x + PAD;
     page.drawText(ln, {x: tx, y: y - PAD - FS - j * LH + 1.5, size: FS, font: (kind !== 'head' && c.bold) ? bold : f, color: INK});
    });
    x += widths[i];
   });
   y -= h;
  };
  if (opts.title) { if (y < 90) newPage(); page.drawText(text(opts.title), {x: M, y: y - 12, size: 10.5, font: bold, color: NAVY}); y -= 18; }
  drawRow(null, 'head');
  if (!rows.length) drawRow({[cols[0].key]: 'No pending jobs'}, 'row');
  rows.forEach((r, i) => drawRow(Object.assign({_zebra: i % 2 === 1}, r), 'row'));
  y -= 12;
 }

 function newPage() {
  page = doc.addPage([W, H]); pages.push(page);
  page.drawRectangle({x: 0, y: H - 46, width: W, height: 46, color: NAVY});
  page.drawText('STARISH AUTOPAC PVT. LTD.', {x: M, y: H - 20, size: 9, font: bold, color: rgb(.98, .75, .55)});
  page.drawText(text(pageTitle), {x: M, y: H - 37, size: 14, font: bold, color: rgb(1, 1, 1)});
  const g = 'Generated: ' + text(data.generated), gw = font.widthOfTextAtSize(g, 8);
  page.drawText(g, {x: W - M - gw, y: H - 20, size: 8, font, color: rgb(.85, .88, .92)});
  y = H - 58;
  const sub = [data.subtitle, data.filters].filter(Boolean).map(text).join('   |   ');
  if (sub) { page.drawText(sub, {x: M, y: y - 8, size: 8, font, color: MUTED}); y -= 16; }
 }

 const sections = data.sections || [{title: data.title, rows: data.rows || []}];
 if (data.summary) { pageTitle = data.title; newPage(); table(data.summary.columns, data.summary.rows, {title: 'Stage summary'}); }
 for (const sec of sections) { pageTitle = sec.title; newPage(); table(data.columns, sec.rows); }
 pages.forEach((p, i) => {
  const s = 'Highlighted rows = arrived today (previous process completed today).   Page ' + (i + 1) + ' of ' + pages.length;
  p.drawText(s, {x: M, y: 16, size: 7.5, font, color: MUTED});
 });
 doc.setTitle(text(data.title));
 return doc.save();
}
