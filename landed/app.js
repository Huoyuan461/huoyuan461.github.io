/* Landed — payout-rail cost audit for cross-currency freelancers. All processing is local. */
(function () {
  'use strict';

  function parseCSV(text) {
    var rows = [], row = [], field = '', inQ = false, i, c, n;
    text = String(text || '').replace(/^\uFEFF/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i]; n = text[i + 1];
      if (inQ) {
        if (c === '"' && n === '"') { field += '"'; i++; }
        else if (c === '"') inQ = false; else field += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && n === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return { headers: [], rows: [] };
    var headers = rows[0].map(function (h) { return h.trim(); });
    return { headers: headers, rows: rows.slice(1).filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ''; });
    }).map(function (r) {
      var o = {}; headers.forEach(function (h, j) { o[h] = (r[j] == null ? '' : String(r[j]).trim()); }); return o;
    }) };
  }
  function num(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v).trim().replace(/[^\d.,\-]/g, '');
    // 1,234.56 -> 1234.56 ; 1.234,56 -> 1234.56
    if (/,\d{1,2}$/.test(s) && s.indexOf('.') < s.lastIndexOf(',')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    var x = parseFloat(s); return isFinite(x) ? x : 0;
  }
  function r2(x) { return Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }

  /*
    Identity (home currency), when a payment-day mid-market rate is given:
      received = booked + fxMovement - visibleFees - conversionCost - bankCharge
      booked = amount * invoiceRate
      fxMovement = amount * (midRate - invoiceRate)
      visibleFees = feesForeign * midRate
      conversionCost = (amount - feesForeign) * midRate - bankCharge - received   (the hidden spread)
    Without a mid rate, conversion cost cannot be separated from rate movement:
    we use the effective rate you actually got and label the slice "FX + spread combined".
  */
  function computeRow(r) {
    var A = num(r.amount), r0 = num(r.invoiceRate), F = num(r.feesForeign),
        rm = num(r.midRate), bank = num(r.bankCharge), got = num(r.received);
    if (!(A > 0 && r0 > 0 && got >= 0 && r.received !== '' && r.received != null)) return null;
    var booked = A * r0, hasMid = rm > 0, fx, fees, conv, eff;
    eff = (A - F) > 0 ? (got + bank) / (A - F) : 0;
    if (hasMid) {
      fx = A * (rm - r0); fees = F * rm; conv = (A - F) * rm - bank - got;
    } else {
      fx = A * (eff - r0); fees = F * eff; conv = null;
    }
    var leakage = booked - got; // can be negative when FX moved your way
    return {
      src: r, booked: r2(booked), received: r2(got), fx: r2(fx), fees: r2(fees),
      conversion: conv == null ? null : r2(conv), bank: r2(bank),
      leakage: r2(leakage), leakagePct: booked ? leakage / booked * 100 : 0,
      effectiveRate: eff, hasMid: hasMid,
      controllable: r2(fees + (conv || 0) + bank), // what the rail cost you, FX excluded
      controllablePct: booked ? (fees + (conv || 0) + bank) / (booked + fx) * 100 : 0,
      days: daysBetween(r.invoiceDate, r.receivedDate)
    };
  }
  function daysBetween(a, b) {
    var x = Date.parse(a), y = Date.parse(b);
    return (isFinite(x) && isFinite(y)) ? Math.round((y - x) / 86400000) : null;
  }
  function groupBy(rows, keyFn) {
    var m = {}, order = [];
    rows.forEach(function (c) {
      var k = keyFn(c) || '—';
      if (!m[k]) { m[k] = { key: k, n: 0, booked: 0, received: 0, fx: 0, fees: 0, conversion: 0, bank: 0, leakage: 0, controllable: 0, base: 0, daysSum: 0, daysN: 0, noMid: 0 }; order.push(k); }
      var g = m[k]; g.n++; g.booked += c.booked; g.received += c.received; g.fx += c.fx;
      g.fees += c.fees; g.conversion += (c.conversion || 0); g.bank += c.bank;
      g.leakage += c.leakage; g.controllable += c.controllable; g.base += c.booked + c.fx;
      if (!c.hasMid) g.noMid++;
      if (c.days != null) { g.daysSum += c.days; g.daysN++; }
    });
    return order.map(function (k) {
      var g = m[k];
      g.leakagePct = g.booked ? g.leakage / g.booked * 100 : 0;
      g.controllablePct = g.base ? g.controllable / g.base * 100 : 0;
      g.avgDays = g.daysN ? g.daysSum / g.daysN : null;
      return g;
    });
  }
  function summarize(input) {
    var rows = input.map(computeRow).filter(Boolean);
    var t = groupBy(rows, function () { return 'all'; })[0] ||
      { n: 0, booked: 0, received: 0, fx: 0, fees: 0, conversion: 0, bank: 0, leakage: 0, controllable: 0, base: 0, leakagePct: 0, controllablePct: 0, noMid: 0 };
    var rails = groupBy(rows, function (c) { return c.src.rail; })
      .sort(function (a, b) { return a.controllablePct - b.controllablePct; });
    var clients = groupBy(rows, function (c) { return c.src.client; })
      .sort(function (a, b) { return b.booked - a.booked; });
    var months = groupBy(rows, function (c) { return String(c.src.receivedDate || c.src.invoiceDate || '').slice(0, 7); })
      .sort(function (a, b) { return a.key < b.key ? -1 : 1; });
    return { rows: rows, total: t, rails: rails, clients: clients, months: months };
  }
  /* What to invoice so `target` (home) actually lands, given a rail's observed
     controllable cost % and the rate you expect on payment day. */
  function grossUp(target, expectedRate, costPct) {
    if (!(target > 0 && expectedRate > 0 && costPct < 100)) return null;
    var naive = target / expectedRate;
    var needed = Math.ceil(target / (expectedRate * (1 - costPct / 100)) * 100) / 100; // round up, never short
    return { naive: r2(naive), needed: r2(needed), extra: r2(needed - naive), extraPct: naive ? (needed / naive - 1) * 100 : 0 };
  }

  /* ---------- Import: our template, Wise statement, PayPal activity ---------- */
  function pick(o, names) {
    var keys = Object.keys(o), i, j;
    for (i = 0; i < names.length; i++) for (j = 0; j < keys.length; j++)
      if (keys[j].toLowerCase().replace(/[^a-z]/g, '') === names[i]) return o[keys[j]];
    return '';
  }
  function isoDate(s) {
    s = String(s || '').trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) { // Wise is DD-MM-YYYY; PayPal US is MM/DD/YYYY — caller flips when needed
      var d = +m[1], mo = +m[2];
      if (mo > 12 && d <= 12) { var t = d; d = mo; mo = t; }
      return m[3] + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    }
    return '';
  }
  function importCSV(text) {
    var p = parseCSV(text), H = p.headers.join('|').toLowerCase();
    if (H.indexOf('transferwise id') > -1 || H.indexOf('total fees') > -1) {
      // Wise: one balance per file. Conversion rows carry both legs; receipts carry Payer Name.
      var drafts = [];
      p.rows.forEach(function (o) {
        var amt = num(o['Amount']), fee = Math.abs(num(o['Total fees'])),
            exTo = o['Exchange To'] || '', exAmt = num(o['Exchange To Amount']),
            rate = num(o['Exchange Rate']), payer = o['Payer Name'] || '';
        if (amt < 0 && exTo && exAmt > 0) {
          drafts.push({ client: '(Wise conversion — name the client)', rail: 'Wise', currency: o['Currency'] || '',
            amount: Math.abs(amt) + fee, invoiceDate: '', invoiceRate: '', feesForeign: fee,
            midRate: '', bankCharge: 0, received: exAmt, receivedDate: isoDate(o['Date']),
            note: 'Wise rate ' + rate + ' · fill invoice amount/rate if the client paid more than you converted' });
        } else if (amt > 0 && payer) {
          drafts.push({ client: payer, rail: 'Wise', currency: o['Currency'] || '', amount: amt,
            invoiceDate: '', invoiceRate: '', feesForeign: fee, midRate: '', bankCharge: 0,
            received: '', receivedDate: isoDate(o['Date']), note: 'Received into Wise balance — add what landed in your bank' });
        }
      });
      return { kind: 'Wise statement', rows: drafts };
    }
    if (H.indexOf('transaction id') > -1 && H.indexOf('gross') > -1) {
      var out = [];
      p.rows.forEach(function (o) {
        var gross = num(o['Gross']), fee = Math.abs(num(o['Fee'])), type = o['Type'] || '';
        if (gross > 0 && !/conversion|withdrawal|deposit|hold|reversal/i.test(type)) {
          out.push({ client: o['Name'] || '(PayPal payer)', rail: 'PayPal', currency: o['Currency'] || '',
            amount: gross, invoiceDate: '', invoiceRate: '', feesForeign: fee, midRate: '',
            bankCharge: 0, received: '', receivedDate: isoDate(o['Date']),
            note: 'PayPal net ' + (o['Net'] || '') + ' ' + (o['Currency'] || '') + ' — add what landed after conversion' });
        }
      });
      return { kind: 'PayPal activity report', rows: out };
    }
    return { kind: 'invoice list', rows: p.rows.map(function (o) {
      return {
        client: pick(o, ['client', 'payer', 'name', 'customer']),
        rail: pick(o, ['rail', 'provider', 'platform', 'method', 'paidvia']) || 'Other',
        currency: pick(o, ['currency', 'ccy', 'invoicecurrency']) || 'USD',
        amount: pick(o, ['amount', 'invoiceamount', 'invoiced', 'gross']),
        invoiceDate: isoDate(pick(o, ['invoicedate', 'issued', 'date'])),
        invoiceRate: pick(o, ['invoicerate', 'rateoninvoicedate', 'bookedrate', 'rate']),
        feesForeign: pick(o, ['fees', 'feesforeign', 'platformfee', 'providerfees']) || 0,
        midRate: pick(o, ['midrate', 'midmarketrate', 'rateonpaymentdate', 'marketrate']),
        bankCharge: pick(o, ['bankcharge', 'bankcharges', 'bankfee']) || 0,
        received: pick(o, ['received', 'landed', 'amountreceived', 'netreceived']),
        receivedDate: isoDate(pick(o, ['receiveddate', 'paymentdate', 'paiddate', 'landeddate'])),
        note: pick(o, ['note', 'notes'])
      };
    }) };
  }

  var SAMPLE = [
    { client:'Northwind Studio', rail:'PayPal', currency:'USD', amount:2400, invoiceDate:'2026-09-03', invoiceRate:88.10, feesForeign:108.36, midRate:88.55, bankCharge:0, received:196420, receivedDate:'2026-09-24' },
    { client:'Northwind Studio', rail:'PayPal', currency:'USD', amount:2400, invoiceDate:'2026-10-02', invoiceRate:88.70, feesForeign:108.36, midRate:88.20, bankCharge:0, received:195050, receivedDate:'2026-10-27' },
    { client:'Helios GmbH', rail:'Wise', currency:'EUR', amount:1800, invoiceDate:'2026-09-10', invoiceRate:103.40, feesForeign:9.72, midRate:104.10, bankCharge:0, received:186210, receivedDate:'2026-09-29' },
    { client:'Helios GmbH', rail:'Wise', currency:'EUR', amount:1800, invoiceDate:'2026-10-09', invoiceRate:104.60, feesForeign:9.72, midRate:103.90, bankCharge:0, received:185840, receivedDate:'2026-10-30' },
    { client:'Cedar Health', rail:'Deel', currency:'USD', amount:3200, invoiceDate:'2026-09-15', invoiceRate:88.30, feesForeign:29, midRate:88.90, bankCharge:450, received:278900, receivedDate:'2026-10-06' },
    { client:'Cedar Health', rail:'Deel', currency:'USD', amount:3200, invoiceDate:'2026-10-14', invoiceRate:88.15, feesForeign:29, midRate:89.05, bankCharge:450, received:279600, receivedDate:'2026-11-04' },
    { client:'Atlas Legal', rail:'Payoneer', currency:'USD', amount:950, invoiceDate:'2026-10-20', invoiceRate:88.40, feesForeign:14.25, midRate:88.95, bankCharge:0, received:82035, receivedDate:'2026-11-12' },
    { client:'Northwind Studio', rail:'Wise', currency:'USD', amount:2400, invoiceDate:'2026-11-03', invoiceRate:89.00, feesForeign:13.20, midRate:89.30, bankCharge:0, received:212900, receivedDate:'2026-11-25' }
  ];

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseCSV: parseCSV, num: num, computeRow: computeRow, summarize: summarize, grossUp: grossUp, importCSV: importCSV, SAMPLE: SAMPLE };
    return;
  }

  /* ---------- UI ---------- */
  var state = { rows: [], home: 'INR' };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
  function money(x, ccy) {
    if (x == null || !isFinite(x)) return '—';
    try { return new Intl.NumberFormat('en-US', { style:'currency', currency: ccy || state.home, maximumFractionDigits: Math.abs(x) >= 1000 ? 0 : 2 }).format(x); }
    catch (e) { return (ccy || state.home) + ' ' + x.toFixed(2); }
  }
  function pct(x) { return (x >= 0 ? '' : '−') + Math.abs(x).toFixed(1) + '%'; }
  var FIELDS = [
    ['client','Client','text','w-client'], ['rail','Paid via','text','w-rail'],
    ['currency','Ccy','text','w-ccy'], ['amount','Invoiced','number','w-num'],
    ['invoiceDate','Invoice date','date','w-date'], ['invoiceRate','Rate then','number','w-rate'],
    ['feesForeign','Visible fees','number','w-num'], ['midRate','Mid rate, paid day','number','w-rate'],
    ['bankCharge','Bank charge','number','w-num'], ['received','Actually landed','number','w-num'],
    ['receivedDate','Landed date','date','w-date']
  ];

  function renderRows() {
    var tb = $('rows-body');
    if (!state.rows.length) { tb.innerHTML = '<tr><td colspan="12" class="empty">No invoices yet. Load the sample, import a CSV, or add a row.</td></tr>'; return; }
    tb.innerHTML = state.rows.map(function (r, i) {
      return '<tr>' + FIELDS.map(function (f) {
        return '<td class="' + f[3] + '"><input data-i="' + i + '" data-k="' + f[0] + '" type="' + f[2] + '" step="any" value="' + esc(r[f[0]]) + '" aria-label="' + f[1] + '"></td>';
      }).join('') + '<td><button class="x" data-del="' + i + '" title="Remove row" aria-label="Remove row">×</button></td></tr>' +
        (r.note ? '<tr class="note-row"><td colspan="12">' + esc(r.note) + '</td></tr>' : '');
    }).join('');
    tb.querySelectorAll('input').forEach(function (el) {
      el.addEventListener('input', function () { state.rows[+el.dataset.i][el.dataset.k] = el.value; renderDashboard(); });
    });
    tb.querySelectorAll('[data-del]').forEach(function (el) {
      el.addEventListener('click', function () { state.rows.splice(+el.dataset.del, 1); renderRows(); renderDashboard(); });
    });
  }

  function renderDashboard() {
    var s = summarize(state.rows), t = s.total;
    $('dashboard').classList.toggle('hidden', !s.rows.length);
    if (!s.rows.length) return;
    $('kpi-booked').textContent = money(t.booked);
    $('kpi-got').textContent = money(t.received);
    $('kpi-leak').textContent = money(t.leakage);
    $('kpi-leak').className = 'kpi-value ' + (t.leakage > 0 ? 'neg' : 'pos');
    $('kpi-leakpct').textContent = pct(t.leakagePct) + ' of invoiced';
    $('kpi-fx').textContent = (t.fx >= 0 ? '+' : '') + money(t.fx);
    $('kpi-rail').textContent = money(t.controllable);
    $('kpi-n').textContent = t.n + (t.n === 1 ? ' invoice' : ' invoices');

    // Decomposition
    var parts = [
      ['Invoiced, at invoice-day rates', t.booked, 'base'],
      ['Exchange-rate movement', t.fx, t.fx >= 0 ? 'pos' : 'neg'],
      ['Visible fees (platform + provider)', -t.fees, 'neg'],
      ['Hidden conversion spread', -t.conversion, 'neg'],
      ['Bank charges', -t.bank, 'neg']
    ];
    var max = Math.max.apply(null, parts.map(function (p) { return Math.abs(p[1]); }).concat([1]));
    $('waterfall').innerHTML = parts.map(function (p) {
      return '<div class="wf-row"><span class="wf-label">' + p[0] + '</span>' +
        '<span class="wf-val">' + (p[1] < 0 ? '−' : '') + money(Math.abs(p[1])) + '</span>' +
        '<span class="wf-track"><span class="wf-bar ' + p[2] + '" style="width:' + Math.max(1, Math.abs(p[1]) / max * 100) + '%"></span></span></div>';
    }).join('') + '<div class="wf-row wf-total"><span class="wf-label">Actually landed</span><span class="wf-val">' + money(t.received) + '</span></div>' +
      (t.noMid ? '<p class="note">' + t.noMid + ' row(s) have no payment-day mid rate, so their spread is folded into “exchange-rate movement”. Add the mid rate to separate what the market did from what the converter kept.</p>' : '');

    // Rails
    var worst = s.rails[s.rails.length - 1], best = s.rails[0];
    $('rails-body').innerHTML = s.rails.map(function (g) {
      return '<tr' + (g === worst && s.rails.length > 1 ? ' class="row-neg"' : '') + '><td><b>' + esc(g.key) + '</b>' +
        (g === best && s.rails.length > 1 ? ' <span class="tag good">cheapest</span>' : '') +
        (g === worst && s.rails.length > 1 ? ' <span class="tag">priciest</span>' : '') + '</td>' +
        '<td class="num">' + g.n + '</td><td class="num">' + money(g.received) + '</td>' +
        '<td class="num">' + money(g.fees) + '</td><td class="num">' + money(g.conversion) + '</td>' +
        '<td class="num"><b>' + pct(g.controllablePct) + '</b></td>' +
        '<td class="num">' + (g.avgDays == null ? '—' : g.avgDays.toFixed(0) + 'd') + '</td></tr>';
    }).join('');
    if (s.rails.length > 1 && worst.base > 0) {
      var saving = (worst.controllablePct - best.controllablePct) / 100 * worst.base;
      $('rail-verdict').textContent = saving > 0
        ? 'Moving the ' + worst.key + ' invoices to ' + best.key + ' terms would have kept about ' + money(saving) +
          ' more over this period — before any difference in how fast each one pays, which the last column shows.'
        : '';
    } else $('rail-verdict').textContent = '';

    // Months: booked vs received
    var mmax = Math.max.apply(null, s.months.map(function (g) { return Math.max(g.booked, g.received); }).concat([1]));
    $('months').innerHTML = s.months.map(function (g) {
      return '<div class="mo"><div class="mo-bars">' +
        '<span class="mo-b booked" style="height:' + (g.booked / mmax * 100) + '%" title="Invoiced ' + esc(money(g.booked)) + '"></span>' +
        '<span class="mo-b got" style="height:' + (g.received / mmax * 100) + '%" title="Landed ' + esc(money(g.received)) + '"></span></div>' +
        '<div class="mo-k">' + esc(g.key) + '</div><div class="mo-p">' + pct(g.leakagePct) + '</div></div>';
    }).join('');

    // Detail, worst first
    $('detail-body').innerHTML = s.rows.slice().sort(function (a, b) { return b.leakagePct - a.leakagePct; }).map(function (c) {
      var r = c.src;
      return '<tr' + (c.leakagePct >= 8 ? ' class="row-neg"' : '') + '><td><b>' + esc(r.client) + '</b><div class="sub2">' + esc(r.rail) + ' · ' + esc(r.receivedDate || '') + '</div></td>' +
        '<td class="num">' + money(num(r.amount), r.currency || 'USD') + '</td>' +
        '<td class="num">' + money(c.booked) + '</td>' +
        '<td class="num ' + (c.fx >= 0 ? 'pos' : 'neg') + '">' + (c.fx >= 0 ? '+' : '−') + money(Math.abs(c.fx)) + '</td>' +
        '<td class="num">−' + money(c.fees) + '</td>' +
        '<td class="num">' + (c.conversion == null ? '<span class="sub2">in FX</span>' : '−' + money(c.conversion)) + '</td>' +
        '<td class="num"><b>' + money(c.received) + '</b></td>' +
        '<td class="num ' + (c.leakage > 0 ? 'neg' : 'pos') + '">' + pct(c.leakagePct) + '</td>' +
        '<td class="num">' + c.effectiveRate.toFixed(3) + '</td></tr>';
    }).join('');

    $('clients-body').innerHTML = s.clients.map(function (g) {
      return '<tr><td><b>' + esc(g.key) + '</b></td><td class="num">' + g.n + '</td><td class="num">' + money(g.booked) +
        '</td><td class="num">' + money(g.received) + '</td><td class="num">' + pct(g.leakagePct) +
        '</td><td class="num">' + (g.avgDays == null ? '—' : g.avgDays.toFixed(0) + 'd') + '</td></tr>';
    }).join('');

    // Gross-up rail options, keep selection
    var sel = $('gu-rail'), prev = sel.value;
    sel.innerHTML = s.rails.map(function (g) {
      return '<option value="' + esc(g.key) + '" data-cost="' + g.controllablePct + '">' + esc(g.key) + ' — cost you ' + pct(g.controllablePct) + ' so far</option>';
    }).join('');
    if (prev && s.rails.some(function (g) { return g.key === prev; })) sel.value = prev;
    renderGrossUp();
    state.summary = s;
  }
  function renderGrossUp() {
    var sel = $('gu-rail'); if (!sel.options.length) return;
    var cost = num(sel.options[sel.selectedIndex].dataset.cost);
    var g = grossUp(num($('gu-target').value), num($('gu-rate').value), cost);
    $('gu-out').innerHTML = g
      ? 'Invoice <b>' + money(g.needed, $('gu-ccy').value || 'USD') + '</b> to land ' + money(num($('gu-target').value)) +
        '.<div class="sub2">Naive division says ' + money(g.naive, $('gu-ccy').value || 'USD') + ' — you need ' +
        money(g.extra, $('gu-ccy').value || 'USD') + ' (' + pct(g.extraPct) + ') more, based on what ' + esc(sel.value) +
        ' actually took from your invoices above, not its advertised fee.</div>'
      : '<span class="sub2">Enter what you want to land and the rate you expect.</span>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('btn-sample').addEventListener('click', function () {
      state.rows = JSON.parse(JSON.stringify(SAMPLE)); state.home = 'INR'; $('home').value = 'INR';
      renderRows(); renderDashboard(); $('dashboard').scrollIntoView({ behavior: 'smooth' });
    });
    $('btn-add').addEventListener('click', function () {
      state.rows.push({ client:'', rail:'Wise', currency:'USD', amount:'', invoiceDate:'', invoiceRate:'', feesForeign:0, midRate:'', bankCharge:0, received:'', receivedDate:'' });
      renderRows();
    });
    $('home').addEventListener('input', function (e) { state.home = e.target.value.toUpperCase() || 'INR'; renderDashboard(); });
    ['gu-target','gu-rate','gu-ccy','gu-rail'].forEach(function (id) { $(id).addEventListener('input', renderGrossUp); });
    $('file').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (text) {
        var r = importCSV(text);
        state.rows = state.rows.concat(r.rows); renderRows(); renderDashboard();
        $('import-note').textContent = r.rows.length
          ? 'Read ' + r.rows.length + ' row(s) from your ' + r.kind + '. Rows missing an invoice rate or a landed amount are waiting in the table — fill those two numbers and they join the audit.'
          : 'That file had no rows I could recognise. The template below always works.';
      });
    });
    $('btn-template').addEventListener('click', function () {
      download('landed-template.csv',
        'client,rail,currency,amount,invoiceDate,invoiceRate,fees,midRate,bankCharge,received,receivedDate\n' +
        'Northwind Studio,PayPal,USD,2400,2026-09-03,88.10,108.36,88.55,0,196420,2026-09-24\n');
    });
    $('btn-export').addEventListener('click', function () {
      var s = state.summary; if (!s) return;
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      var lines = [['client','rail','currency','invoiced','invoice_date','invoice_rate','booked_home','fx_movement','visible_fees_home','conversion_spread_home','bank_charge','received_home','received_date','leakage','leakage_pct','effective_rate','days_to_land'].join(',')];
      s.rows.forEach(function (c) {
        lines.push([q(c.src.client), q(c.src.rail), c.src.currency, c.src.amount, c.src.invoiceDate, c.src.invoiceRate,
          c.booked, c.fx, c.fees, c.conversion == null ? '' : c.conversion, c.bank, c.received, c.src.receivedDate,
          c.leakage, c.leakagePct.toFixed(2), c.effectiveRate.toFixed(6), c.days == null ? '' : c.days].join(','));
      });
      download('landed-reconciliation.csv', lines.join('\n') + '\n');
    });
    function download(name, text) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    }
    renderRows();
    if (/[?&]sample=1/.test(location.search)) {
      state.rows = JSON.parse(JSON.stringify(SAMPLE)); renderRows(); renderDashboard();
    }
  });
})();
