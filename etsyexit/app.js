'use strict';
/* EtsyExit Audit — Etsy listings CSV -> migration audit + Shopify/Woo import CSVs. All local. */

function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim().toUpperCase());
  return rows.slice(1).filter(r => r.some(v => v.trim() !== '')).map(r => {
    const o = {}; head.forEach((h, i) => o[h] = (r[i] || '').trim()); return o;
  });
}

function splitList(s) {
  if (!s) return [];
  return s.split(/[|,]/).map(x => x.trim()).filter(Boolean);
}
function slugify(t) {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'product';
}
function escHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function descToHtml(d) {
  if (!d) return '';
  if (/<[a-z][\s\S]*>/i.test(d)) return d;
  return d.split(/\n\s*\n/).map(p => '<p>' + escHtml(p.trim()).replace(/\n/g, '<br>') + '</p>').join('');
}

function normalizeListing(r, idx) {
  const images = [];
  for (let i = 1; i <= 10; i++) { const v = r['IMAGE' + i]; if (v) images.push(v); }
  const variations = [];
  for (let i = 1; i <= 3; i++) {
    const name = r['VARIATION ' + i + ' NAME'] || r['VARIATION' + i + ' NAME'] || '';
    const values = splitList(r['VARIATION ' + i + ' VALUES'] || r['VARIATION' + i + ' VALUES'] || '');
    if (name && values.length) variations.push({ name, values });
  }
  const skus = splitList(r['SKU'] || '');
  return {
    idx, title: r['TITLE'] || '', description: r['DESCRIPTION'] || '',
    price: parseFloat(String(r['PRICE'] || '').replace(/[^0-9.]/g, '')),
    currency: (r['CURRENCY_CODE'] || '').toUpperCase(),
    quantity: parseInt(r['QUANTITY'], 10),
    tags: splitList(r['TAGS']).map(t => t.replace(/_/g, ' ')),
    materials: splitList(r['MATERIALS']).map(t => t.replace(/_/g, ' ')),
    images, variations, skus
  };
}

function auditListings(listings) {
  const seenTitles = {}, seenSkus = {};
  const currencies = new Set(listings.map(l => l.currency).filter(Boolean));
  listings.forEach(l => {
    l.issues = []; l.handle = slugify(l.title);
    const add = (level, msg) => l.issues.push({ level, msg });
    if (!l.title) add('block', 'No title — row will be skipped on import');
    if (l.title.length > 140) add('warn', 'Title is ' + l.title.length + ' chars (Etsy keyword-stuffed?) — shorten for your own store');
    if (seenTitles[l.handle]) add('warn', 'Duplicate title — handle will get a -2 suffix; check it is not a duplicate listing');
    seenTitles[l.handle] = true;
    if (!isFinite(l.price) || l.price <= 0) add('block', 'Missing or zero price — imports as $0.00 if you do not fix it');
    if (!isFinite(l.quantity)) add('warn', 'No quantity in export — stock will import blank');
    else if (l.quantity === 0) add('warn', 'Quantity is 0 — will import sold out');
    if (!l.images.length) add('block', 'No images in export — product imports with no photos');
    else if (l.images.length < 3) add('warn', 'Only ' + l.images.length + ' image(s) — Etsy export caps at 10; check for more on the listing');
    if (!l.description) add('warn', 'No description');
    else if (l.description.length < 120) add('warn', 'Very short description (' + l.description.length + ' chars)');
    if (/etsy/i.test(l.description)) add('warn', 'Description mentions Etsy — rewrite before publishing on your own store');
    if (!l.tags.length) add('warn', 'No tags — you lose your Etsy search keywords');
    if (l.variations.length) {
      const combos = l.variations.reduce((a, v) => a * v.values.length, 1);
      add('warn', combos + ' variant combinations will be created, all at the listing price — Etsy does not export per-variant prices, stock or which combos you switched off. Verify every variant price before publishing');
      if (l.variations.length > 2) add('warn', 'More than 2 variation types — check option structure after import');
    }
    if (!l.skus.length) add('warn', 'No SKU — inventory tracking will be guesswork');
    l.skus.forEach(s => { if (seenSkus[s]) add('warn', 'SKU "' + s + '" also used on another listing'); seenSkus[s] = true; });
    l.status = l.issues.some(i => i.level === 'block') ? 'blocked'
      : l.issues.length ? 'fix' : 'ready';
  });
  // unique handles
  const used = {};
  listings.forEach(l => {
    let h = l.handle, n = 2;
    while (used[h]) h = l.handle + '-' + (n++);
    l.handle = h; used[h] = true;
  });
  const summary = {
    total: listings.length,
    ready: listings.filter(l => l.status === 'ready').length,
    fix: listings.filter(l => l.status === 'fix').length,
    blocked: listings.filter(l => l.status === 'blocked').length,
    images: listings.reduce((a, l) => a + l.images.length, 0),
    variants: listings.reduce((a, l) => a + (l.variations.length ? l.variations.reduce((x, v) => x * v.values.length, 1) : 1), 0),
    currencies: [...currencies]
  };
  const globalNotes = [
    'Etsy export only includes currently-for-sale listings — drafts, sold-out and expired listings are NOT in this file. Re-create or re-activate them on Etsy first if you want them moved.',
    'Reviews, favourites, sales history, customers and orders do not migrate. Screenshot your best reviews before you leave; ask repeat buyers to join your own list while you still can.',
    'Personalisation boxes, shipping profiles, processing times and digital-download files are not in the export — rebuild them on the new store.',
    'Etsy listing URLs will die when you close. Put your new store link in your Etsy shop announcement and about section before closing, and keep the shop open (vacation mode) as a signpost if Etsy allows.'
  ];
  if (currencies.size > 1) globalNotes.unshift('Multiple currencies in file (' + [...currencies].join(', ') + ') — prices are copied as-is with no conversion. Set the new store currency first.');
  return { listings, summary, globalNotes };
}

function csvCell(v) {
  v = String(v == null ? '' : v);
  return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
function toCSV(headers, rows) {
  return [headers.join(',')].concat(rows.map(r => headers.map(h => csvCell(r[h])).join(','))).join('\n');
}

function shopifyCSV(listings) {
  const headers = ['Handle','Title','Body (HTML)','Vendor','Type','Tags','Published',
    'Option1 Name','Option1 Value','Option2 Name','Option2 Value','Option3 Name','Option3 Value',
    'Variant SKU','Variant Inventory Tracker','Variant Inventory Qty','Variant Inventory Policy',
    'Variant Fulfillment Service','Variant Price','Variant Requires Shipping','Variant Taxable',
    'Image Src','Image Position','Image Alt Text','Status'];
  const rows = [];
  listings.filter(l => l.title && isFinite(l.price) && l.price > 0).forEach(l => {
    const combos = [[]];
    l.variations.forEach(v => {
      const next = [];
      combos.forEach(c => v.values.forEach(val => next.push(c.concat([val]))));
      combos.length = 0; combos.push(...next);
    });
    const hasVar = l.variations.length > 0;
    const rowCount = Math.max(combos.length, l.images.length, 1);
    for (let i = 0; i < rowCount; i++) {
      const r = {}; headers.forEach(h => r[h] = '');
      r['Handle'] = l.handle;
      if (i === 0) {
        r['Title'] = l.title;
        r['Body (HTML)'] = descToHtml(l.description);
        r['Tags'] = l.tags.concat(l.materials).join(', ');
        r['Published'] = 'FALSE';
        r['Status'] = 'draft';
      }
      if (i < combos.length) {
        if (hasVar) {
          l.variations.forEach((v, vi) => {
            r['Option' + (vi + 1) + ' Name'] = v.name;
            r['Option' + (vi + 1) + ' Value'] = combos[i][vi];
          });
        } else { r['Option1 Name'] = 'Title'; r['Option1 Value'] = 'Default Title'; }
        r['Variant SKU'] = l.skus[i] || (combos.length === 1 ? (l.skus[0] || '') : '');
        r['Variant Inventory Tracker'] = 'shopify';
        r['Variant Inventory Qty'] = isFinite(l.quantity) ? l.quantity : '';
        r['Variant Inventory Policy'] = 'deny';
        r['Variant Fulfillment Service'] = 'manual';
        r['Variant Price'] = l.price.toFixed(2);
        r['Variant Requires Shipping'] = 'TRUE';
        r['Variant Taxable'] = 'TRUE';
      }
      if (i < l.images.length) {
        r['Image Src'] = l.images[i];
        r['Image Position'] = i + 1;
        r['Image Alt Text'] = l.title;
      }
      rows.push(r);
    }
  });
  return toCSV(headers, rows);
}

function wooCSV(listings) {
  const headers = ['Type','SKU','Name','Published','Regular price','Stock','Description','Tags','Images','Attribute 1 name','Attribute 1 value(s)','Attribute 2 name','Attribute 2 value(s)'];
  const rows = listings.filter(l => l.title && isFinite(l.price) && l.price > 0).map(l => ({
    'Type': l.variations.length ? 'variable' : 'simple',
    'SKU': l.skus[0] || '', 'Name': l.title, 'Published': '0',
    'Regular price': l.price.toFixed(2),
    'Stock': isFinite(l.quantity) ? l.quantity : '',
    'Description': descToHtml(l.description),
    'Tags': l.tags.concat(l.materials).join(', '),
    'Images': l.images.join(', '),
    'Attribute 1 name': l.variations[0] ? l.variations[0].name : '',
    'Attribute 1 value(s)': l.variations[0] ? l.variations[0].values.join(' | ') : '',
    'Attribute 2 name': l.variations[1] ? l.variations[1].name : '',
    'Attribute 2 value(s)': l.variations[1] ? l.variations[1].values.join(' | ') : ''
  }));
  return toCSV(headers, rows);
}

function checklistCSV(result) {
  const headers = ['Listing','Status','Issue level','What to fix'];
  const rows = [];
  result.listings.forEach(l => {
    if (!l.issues.length) rows.push({ Listing: l.title, Status: 'ready', 'Issue level': '', 'What to fix': 'Nothing — imports clean' });
    l.issues.forEach(i => rows.push({ Listing: l.title, Status: l.status, 'Issue level': i.level, 'What to fix': i.msg }));
  });
  result.globalNotes.forEach(n => rows.push({ Listing: '(whole shop)', Status: '', 'Issue level': 'note', 'What to fix': n }));
  return toCSV(headers, rows);
}

function sampleListings() {
  const img = n => 'https://i.etsystatic.com/example/il_' + n + '.jpg';
  const raw = [
    { TITLE: 'Personalised Name Necklace Gold Plated Gift for Her', DESCRIPTION: 'A dainty personalised name necklace, handmade to order.\n\nPlease leave the name in the personalisation box. Ships in a gift box.\n\nFind us on Etsy for more designs!', PRICE: '39.99', CURRENCY_CODE: 'GBP', QUANTITY: '25', TAGS: 'name necklace|personalised gift|gold necklace', MATERIALS: 'gold plated brass', IMAGE1: img(1), IMAGE2: img(2), IMAGE3: img(3), IMAGE4: img(4), SKU: 'NECK-NAME-G', 'VARIATION 1 NAME': 'Chain length', 'VARIATION 1 VALUES': '14 inch,16 inch,18 inch', 'VARIATION 2 NAME': 'Finish', 'VARIATION 2 VALUES': 'Gold,Silver,Rose gold' },
    { TITLE: 'Handmade Ceramic Mug Speckled Stoneware 350ml', DESCRIPTION: 'Wheel-thrown stoneware mug with a speckled glaze. Each one is slightly different, which is the point. Dishwasher and microwave safe, holds about 350ml.', PRICE: '28.00', CURRENCY_CODE: 'GBP', QUANTITY: '12', TAGS: 'ceramic mug|stoneware|handmade pottery', MATERIALS: 'stoneware clay', IMAGE1: img(5), IMAGE2: img(6), IMAGE3: img(7), SKU: 'MUG-SPECK-350' },
    { TITLE: 'Vintage Brass Candle Holder Pair', DESCRIPTION: 'Pair of vintage brass candle holders.', PRICE: '', CURRENCY_CODE: 'GBP', QUANTITY: '1', TAGS: '', MATERIALS: 'brass', SKU: '' },
    { TITLE: 'Handmade Ceramic Mug Speckled Stoneware 350ml', DESCRIPTION: 'Second listing of the same mug for a different keyword.', PRICE: '28.00', CURRENCY_CODE: 'GBP', QUANTITY: '0', TAGS: 'mug gift', MATERIALS: 'stoneware clay', IMAGE1: img(8), SKU: 'MUG-SPECK-350' },
    { TITLE: 'Linen Tote Bag Market Shopper Natural', DESCRIPTION: 'Heavyweight natural linen tote with inside pocket. Folds flat, carries a full market shop. Printed with water-based inks in our studio.', PRICE: '24.50', CURRENCY_CODE: 'GBP', QUANTITY: '40', TAGS: 'linen tote|market bag|shopper', MATERIALS: 'linen', IMAGE1: img(9), IMAGE2: img(10), IMAGE3: img(11), IMAGE4: img(12), IMAGE5: img(13), SKU: 'TOTE-LIN-NAT' }
  ];
  return raw.map(normalizeListing);
}

/* ---------- browser UI ---------- */
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let last = null;

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function render(result) {
    last = result;
    const s = result.summary;
    $('dash').style.display = 'block';
    $('kpis').innerHTML =
      kpi('Listings in file', s.total) +
      kpi('Ready to import', s.ready) +
      kpi('Need fixes', s.fix) +
      kpi('Blocked', s.blocked) +
      kpi('Variants created', s.variants) +
      kpi('Images carried', s.images);
    $('notes').innerHTML = result.globalNotes.map(n => '<li>' + esc(n) + '</li>').join('');
    $('rows').innerHTML = result.listings.map(l =>
      '<tr><td><b>' + esc(l.title || '(no title)') + '</b><br><small>' + esc(l.handle) + ' · ' +
      (isFinite(l.price) ? l.currency + ' ' + l.price.toFixed(2) : 'no price') + ' · ' +
      l.images.length + ' images</small></td>' +
      '<td><span class="badge ' + l.status + '">' + l.status + '</span></td>' +
      '<td>' + (l.issues.length
        ? '<ul class="issues">' + l.issues.map(i => '<li class="' + i.level + '">' + esc(i.msg) + '</li>').join('') + '</ul>'
        : '<span class="ok">Imports clean</span>') + '</td></tr>').join('');
    $('dash').scrollIntoView({ behavior: 'smooth' });
  }
  function kpi(label, v) {
    return '<div class="kpi"><span>' + label + '</span><b>' + v + '</b></div>';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const file = $('file');
    file.addEventListener('change', () => {
      const f = file.files[0]; if (!f) return;
      f.text().then(t => {
        const rows = parseCSV(t);
        if (!rows.length || !('TITLE' in rows[0])) {
          $('err').textContent = 'That does not look like an Etsy listings CSV (no TITLE column). Export via Shop Manager → Settings → Options → Download Data → Currently for Sale Listings.';
          return;
        }
        $('err').textContent = '';
        render(auditListings(rows.map(normalizeListing)));
      });
    });
    $('sample').addEventListener('click', () => render(auditListings(sampleListings())));
    $('dl-shopify').addEventListener('click', () => last && download('shopify-import.csv', shopifyCSV(last.listings)));
    $('dl-woo').addEventListener('click', () => last && download('woocommerce-import.csv', wooCSV(last.listings)));
    $('dl-check').addEventListener('click', () => last && download('migration-checklist.csv', checklistCSV(last)));
    if (new URLSearchParams(location.search).get('sample') === '1') render(auditListings(sampleListings()));
  });
}

if (typeof module !== 'undefined') {
  module.exports = { parseCSV, normalizeListing, auditListings, shopifyCSV, wooCSV, checklistCSV, sampleListings };
}
