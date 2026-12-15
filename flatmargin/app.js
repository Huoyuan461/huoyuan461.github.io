/* FlatMargin — Shopify real-profit workbench. All processing is local. */
(function () {
  'use strict';

  function parseCSV(text) {
    var rows = [], row = [], field = '', inQuotes = false, i, c, next;
    text = String(text || '').replace(/^\uFEFF/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i]; next = text[i + 1];
      if (inQuotes) {
        if (c === '"' && next === '"') { field += '"'; i++; }
        else if (c === '"') { inQuotes = false; }
        else { field += c; }
      } else if (c === '"') { inQuotes = true; }
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && next === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else { field += c; }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return { headers: [], rows: [] };
    var headers = rows[0].map(function (h) { return h.trim(); });
    var out = rows.slice(1).filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ''; });
    }).map(function (r) {
      var o = {};
      headers.forEach(function (h, idx) { o[h] = (r[idx] == null ? '' : String(r[idx]).trim()); });
      return o;
    });
    return { headers: headers, rows: out };
  }

  function num(v) {
    if (v == null || v === '') return 0;
    var n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function pick(row, names) {
    for (var i = 0; i < names.length; i++) {
      if (row[names[i]] != null && row[names[i]] !== '') return row[names[i]];
    }
    return '';
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  function computeProfit(data, opts) {
    opts = opts || {};
    var fixedCosts = num(opts.fixedCosts), adSpend = num(opts.adSpend);
    var shipCostPerOrder = num(opts.shippingCostPerOrder);
    var feePercent = opts.feePercent == null ? 2.9 : num(opts.feePercent);
    var feeFixed = opts.feeFixed == null ? 0.30 : num(opts.feeFixed);

    var costBySku = {}, titleBySku = {};
    (data.products || []).forEach(function (p) {
      var sku = pick(p, ['Variant SKU', 'SKU', 'Lineitem sku']);
      if (!sku) return;
      var cost = pick(p, ['Cost per item', 'Variant Cost', 'Cost']);
      if (cost !== '') costBySku[sku] = num(cost);
      var title = pick(p, ['Title', 'Lineitem name']);
      if (title) titleBySku[sku] = title;
    });

    var orders = {}, orderList = [], currentName = '';
    (data.orders || []).forEach(function (r) {
      var name = pick(r, ['Name', 'Order', 'Order ID']) || currentName;
      if (!name) return;
      currentName = name;
      if (!orders[name]) {
        orders[name] = {
          name: name, gross: 0, cogs: 0, missingCostUnits: 0, items: [],
          discount: 0, shippingCharged: 0, taxes: 0, total: 0, refunded: 0,
          date: '', status: ''
        };
        orderList.push(orders[name]);
      }
      var o = orders[name];
      // Order-level fields appear on the first row of each order in Shopify exports.
      if (pick(r, ['Discount Amount']) !== '') o.discount = num(r['Discount Amount']);
      if (pick(r, ['Shipping']) !== '') o.shippingCharged = num(r['Shipping']);
      if (pick(r, ['Taxes']) !== '') o.taxes = num(r['Taxes']);
      if (pick(r, ['Total']) !== '') o.total = num(r['Total']);
      if (pick(r, ['Refunded Amount']) !== '') o.refunded = num(r['Refunded Amount']);
      var d = pick(r, ['Created at', 'Paid at', 'Date']);
      if (d && !o.date) o.date = d;
      var st = pick(r, ['Financial Status']);
      if (st && !o.status) o.status = st;

      var qty = num(pick(r, ['Lineitem quantity', 'Quantity']));
      var price = num(pick(r, ['Lineitem price', 'Price']));
      var sku = pick(r, ['Lineitem sku', 'SKU']);
      var itemName = pick(r, ['Lineitem name', 'Title']) || titleBySku[sku] || sku;
      if (qty > 0 && (itemName || sku)) {
        var lineGross = qty * price;
        var hasCost = sku && costBySku[sku] != null;
        var lineCogs = hasCost ? qty * costBySku[sku] : 0;
        o.gross += lineGross; o.cogs += lineCogs;
        if (!hasCost) o.missingCostUnits += qty;
        o.items.push({ sku: sku, name: itemName, qty: qty, price: price, gross: lineGross, cogs: lineCogs, hasCost: !!hasCost });
      }
    });

    // Transaction fees: real payout fees if provided, else estimate.
    var fees = 0, feesAreActual = false;
    (data.payouts || []).forEach(function (p) {
      var fee = pick(p, ['Fee', 'Fees', 'Transaction Fee']);
      if (fee !== '') { fees += Math.abs(num(fee)); feesAreActual = true; }
    });
    if (!feesAreActual) {
      orderList.forEach(function (o) {
        var base = o.total > 0 ? o.total : (o.gross - o.discount + o.shippingCharged + o.taxes);
        if (base > 0) fees += base * feePercent / 100 + feeFixed;
      });
    }

    var gross = 0, discount = 0, shippingCharged = 0, taxes = 0, refunded = 0, cogs = 0, missingCostUnits = 0, units = 0;
    var productMap = {}, dailyMap = {};
    orderList.forEach(function (o) {
      gross += o.gross; discount += o.discount; shippingCharged += o.shippingCharged;
      taxes += o.taxes; refunded += o.refunded; cogs += o.cogs; missingCostUnits += o.missingCostUnits;
      var feeShare = orderList.length ? fees / orderList.length : 0;
      o.profit = (o.gross - o.discount) + o.shippingCharged - o.refunded - o.cogs - feeShare - shipCostPerOrder;
      var day = (o.date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        if (!dailyMap[day]) dailyMap[day] = { day: day, revenue: 0, orders: 0, profit: 0 };
        dailyMap[day].revenue += o.gross - o.discount;
        dailyMap[day].orders += 1;
        dailyMap[day].profit += o.profit;
      }
      o.items.forEach(function (it) {
        units += it.qty;
        var key = it.sku || it.name;
        if (!productMap[key]) productMap[key] = { sku: it.sku, name: it.name, units: 0, revenue: 0, cogs: 0, hasCost: it.hasCost };
        var pm = productMap[key];
        pm.units += it.qty; pm.revenue += it.gross; pm.cogs += it.cogs;
        if (!it.hasCost) pm.hasCost = false;
      });
    });

    var shippingCost = shipCostPerOrder * orderList.length;
    var netMerchandise = gross - discount;
    var netProfit = netMerchandise + shippingCharged - refunded - cogs - fees - shippingCost - adSpend - fixedCosts;
    var revenueForMargin = netMerchandise + shippingCharged - refunded;

    var products = Object.keys(productMap).map(function (k) {
      var p = productMap[k];
      p.profit = p.revenue - p.cogs;
      p.margin = p.revenue > 0 ? p.profit / p.revenue * 100 : 0;
      return p;
    }).sort(function (a, b) { return b.profit - a.profit; });

    var daily = Object.keys(dailyMap).sort().map(function (k) { return dailyMap[k]; });
    var losingOrders = orderList.filter(function (o) { return o.profit < 0; }).length;
    var warnings = [];
    if (missingCostUnits > 0) warnings.push(missingCostUnits + ' units have no cost on file (missing SKU match or empty Cost per item). Their COGS is counted as $0, so profit is overstated until you fill costs in Shopify and re-export products.');
    if (!feesAreActual) warnings.push('Transaction fees are estimated at ' + feePercent + '% + $' + feeFixed.toFixed(2) + ' per order. Upload your payout transactions CSV for exact fees. PayPal and other third-party gateway fees are not in Shopify payouts and must be added under fixed costs.');
    if (refunded > 0) warnings.push('Refunds are deducted in full. Card fees on refunded orders are usually not returned by the gateway, and restocked items still carry their COGS here — check partial refunds before trusting the last dollar.');
    if (taxes > 0) warnings.push('Sales tax / VAT collected (' + taxes.toFixed(2) + ') is excluded from profit. If you report revenue ex-VAT, that is already how this dashboard treats it.');

    return {
      orderCount: orderList.length, units: units,
      gross: round2(gross), discount: round2(discount), netMerchandise: round2(netMerchandise),
      shippingCharged: round2(shippingCharged), taxes: round2(taxes), refunded: round2(refunded),
      cogs: round2(cogs), fees: round2(fees), feesAreActual: feesAreActual,
      shippingCost: round2(shippingCost), adSpend: round2(adSpend), fixedCosts: round2(fixedCosts),
      netProfit: round2(netProfit),
      margin: revenueForMargin > 0 ? round2(netProfit / revenueForMargin * 100) : 0,
      avgOrderProfit: orderList.length ? round2(netProfit / orderList.length) : 0,
      losingOrders: losingOrders, missingCostUnits: missingCostUnits,
      insights: {
        breakEvenAdSpend: round2(netProfit + adSpend),
        revenuePerAdDollar: adSpend > 0 ? round2(revenueForMargin / adSpend) : null,
        breakEvenRoas: (netProfit + adSpend) > 0 && adSpend > 0 ? round2(revenueForMargin / (netProfit + adSpend)) : null,
        refundRate: gross > 0 ? round2(refunded / gross * 100) : 0,
        discountRate: gross > 0 ? round2(discount / gross * 100) : 0,
        feeRate: revenueForMargin > 0 ? round2(fees / revenueForMargin * 100) : 0
      },
      products: products, daily: daily, orders: orderList, warnings: warnings,
      waterfall: [
        { label: 'Merchandise sales', value: round2(netMerchandise) },
        { label: 'Shipping charged', value: round2(shippingCharged) },
        { label: 'Refunds', value: round2(-refunded) },
        { label: 'Product cost (COGS)', value: round2(-cogs) },
        { label: 'Transaction fees', value: round2(-fees) },
        { label: 'Shipping cost', value: round2(-shippingCost) },
        { label: 'Ad spend', value: round2(-adSpend) },
        { label: 'Fixed costs', value: round2(-fixedCosts) }
      ].filter(function (s) { return s.value !== 0; })
    };
  }

  function sampleData() {
    var catalog = [
      { sku: 'SOAP-LAV', name: 'Lavender Soap Bar', price: 14, cost: 4.2 },
      { sku: 'CANDLE-01', name: 'Cedar Candle', price: 32, cost: 11.5 },
      { sku: 'OIL-ROSE', name: 'Rose Face Oil', price: 48, cost: 16 },
      { sku: 'BATH-SALT', name: 'Bath Salt 500g', price: 22, cost: 9.8 },
      { sku: 'GIFT-SET', name: 'Gift Set Duo', price: 58, cost: 31 },
      { sku: 'BALM-LIP', name: 'Lip Balm Trio', price: 12, cost: 5.6 }
    ];
    var products = catalog.map(function (p) {
      return { 'Title': p.name, 'Variant SKU': p.sku, 'Variant Price': String(p.price), 'Cost per item': String(p.cost) };
    });
    var orders = [], seed = 42;
    function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    for (var i = 0; i < 86; i++) {
      var day = 1 + Math.floor(rnd() * 28);
      var date = '2026-11-' + (day < 10 ? '0' + day : day) + ' 10:24:00 -0500';
      var nItems = rnd() < 0.35 ? 2 : 1, gross = 0, lines = [];
      for (var j = 0; j < nItems; j++) {
        var p = catalog[Math.floor(rnd() * catalog.length)];
        var qty = rnd() < 0.2 ? 2 : 1;
        gross += p.price * qty;
        lines.push({ p: p, qty: qty });
      }
      var discount = rnd() < 0.25 ? Math.round(gross * 0.1 * 100) / 100 : 0;
      var shipping = gross - discount >= 50 ? 0 : 5.95;
      var taxes = Math.round((gross - discount) * 0.06 * 100) / 100;
      var refunded = rnd() < 0.06 ? lines[0].p.price : 0;
      lines.forEach(function (ln, idx) {
        var row = {
          'Name': '#' + (1001 + i), 'Financial Status': refunded ? 'partially_refunded' : 'paid',
          'Created at': date, 'Currency': 'USD',
          'Lineitem quantity': String(ln.qty), 'Lineitem name': ln.p.name,
          'Lineitem price': String(ln.p.price), 'Lineitem sku': ln.p.sku
        };
        if (idx === 0) {
          row['Subtotal'] = String(gross - discount); row['Shipping'] = String(shipping);
          row['Taxes'] = String(taxes); row['Total'] = String(gross - discount + shipping + taxes);
          row['Discount Amount'] = String(discount); row['Refunded Amount'] = String(refunded);
        }
        orders.push(row);
      });
    }
    return { orders: orders, products: products, payouts: [] };
  }

  var api = { parseCSV: parseCSV, computeProfit: computeProfit, sampleData: sampleData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---------- UI ---------- */
  var state = { orders: [], products: [], payouts: [], loaded: {} };
  function $(id) { return document.getElementById(id); }
  function money(n) {
    var sign = n < 0 ? '-' : '';
    return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function currentOpts() {
    return {
      fixedCosts: $('in-fixed').value, adSpend: $('in-ads').value,
      shippingCostPerOrder: $('in-shipcost').value,
      feePercent: $('in-feepercent').value, feeFixed: $('in-feefixed').value
    };
  }

  function render() {
    if (!state.orders.length) return;
    var r = computeProfit(state, currentOpts());
    $('dashboard').classList.remove('hidden');
    $('kpi-profit').textContent = money(r.netProfit);
    $('kpi-profit').className = 'kpi-value ' + (r.netProfit >= 0 ? 'pos' : 'neg');
    $('kpi-margin').textContent = r.margin.toFixed(1) + '%';
    $('kpi-orders').textContent = r.orderCount.toLocaleString();
    $('kpi-avg').textContent = money(r.avgOrderProfit);
    $('kpi-losing').textContent = r.losingOrders + ' of ' + r.orderCount;
    $('kpi-revenue').textContent = money(r.netMerchandise + r.shippingCharged - r.refunded);

    // Waterfall
    var maxAbs = Math.max.apply(null, r.waterfall.map(function (s) { return Math.abs(s.value); }).concat([1]));
    var running = 0;
    $('waterfall').innerHTML = r.waterfall.map(function (s) {
      running += s.value;
      var w = Math.max(2, Math.abs(s.value) / maxAbs * 100);
      return '<div class="wf-row"><span class="wf-label">' + esc(s.label) + '</span>' +
        '<span class="wf-track"><span class="wf-bar ' + (s.value >= 0 ? 'pos' : 'neg') + '" style="width:' + w + '%"></span></span>' +
        '<span class="wf-val">' + money(s.value) + '</span>' +
        '<span class="wf-run">' + money(running) + '</span></div>';
    }).join('') + '<div class="wf-row wf-total"><span class="wf-label">Net profit</span>' +
      '<span class="wf-track"><span class="wf-bar ' + (r.netProfit >= 0 ? 'pos' : 'neg') + '" style="width:' + Math.max(2, Math.abs(r.netProfit) / maxAbs * 100) + '%"></span></span>' +
      '<span class="wf-val">' + money(r.netProfit) + '</span><span class="wf-run"></span></div>';

    // Daily bars
    if (r.daily.length) {
      var maxRev = Math.max.apply(null, r.daily.map(function (d) { return d.revenue; }).concat([1]));
      $('daily').innerHTML = r.daily.map(function (d) {
        var h = Math.max(3, d.revenue / maxRev * 100);
        return '<div class="day" title="' + d.day + ' · ' + money(d.revenue) + ' · ' + d.orders + ' orders"><span style="height:' + h + '%"></span></div>';
      }).join('');
      $('daily-range').textContent = r.daily[0].day + ' → ' + r.daily[r.daily.length - 1].day + ' · merchandise revenue per day';
    }

    // Products
    $('products-body').innerHTML = r.products.map(function (p) {
      return '<tr class="' + (p.profit < 0 ? 'row-neg' : '') + '"><td>' + esc(p.name) + (p.hasCost ? '' : ' <span class="tag">no cost</span>') + '</td>' +
        '<td class="num">' + esc(p.sku || '—') + '</td><td class="num">' + p.units + '</td>' +
        '<td class="num">' + money(p.revenue) + '</td><td class="num">' + money(p.cogs) + '</td>' +
        '<td class="num ' + (p.profit < 0 ? 'neg' : 'pos') + '">' + money(p.profit) + '</td>' +
        '<td class="num">' + (p.hasCost ? p.margin.toFixed(1) + '%' : '—') + '</td></tr>';
    }).join('');

    var ins = r.insights;
    $('insights').innerHTML =
      '<div class="insight"><span>Break-even ad spend</span><b>' + money(ins.breakEvenAdSpend) + '</b><small>Ads could rise to this before profit hits $0 (all else equal).</small></div>' +
      (ins.revenuePerAdDollar != null
        ? '<div class="insight"><span>Revenue per ad $1</span><b>$' + ins.revenuePerAdDollar.toFixed(2) + '</b><small>Break-even is $' + (ins.breakEvenRoas != null ? ins.breakEvenRoas.toFixed(2) : '—') + ' per ad $1.</small></div>'
        : '<div class="insight"><span>Revenue per ad $1</span><b>—</b><small>Add ad spend above to see break-even ROAS.</small></div>') +
      '<div class="insight"><span>Refund rate</span><b>' + ins.refundRate.toFixed(1) + '%</b><small>Refunds as a share of merchandise sales.</small></div>' +
      '<div class="insight"><span>Discount rate</span><b>' + ins.discountRate.toFixed(1) + '%</b><small>Discounts as a share of merchandise sales.</small></div>' +
      '<div class="insight"><span>Fee rate</span><b>' + ins.feeRate.toFixed(1) + '%</b><small>' + (r.feesAreActual ? 'Actual gateway fees' : 'Estimated gateway fees') + ' as a share of revenue kept.</small></div>';

    $('warnings').innerHTML = r.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('');
    $('fee-note').textContent = r.feesAreActual ? 'Fees from your payout file (exact).' : 'Fees estimated — upload payout transactions for exact numbers.';
    state.lastResult = r;
  }

  function bindFile(inputId, key, labelId) {
    $(inputId).addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      file.text().then(function (text) {
        var parsed = parseCSV(text);
        state[key] = parsed.rows;
        state.loaded[key] = file.name + ' · ' + parsed.rows.length + ' rows';
        $(labelId).textContent = state.loaded[key];
        $(labelId).classList.add('loaded');
        render();
      });
    });
  }
  bindFile('file-orders', 'orders', 'label-orders');
  bindFile('file-products', 'products', 'label-products');
  bindFile('file-payouts', 'payouts', 'label-payouts');
  ['in-fixed', 'in-ads', 'in-shipcost', 'in-feepercent', 'in-feefixed'].forEach(function (id) {
    $(id).addEventListener('input', render);
  });
  $('btn-sample').addEventListener('click', function () {
    var s = sampleData();
    state.orders = s.orders; state.products = s.products; state.payouts = s.payouts;
    $('label-orders').textContent = 'Sample store · 86 orders (November)';
    $('label-products').textContent = 'Sample catalog · 6 products with costs';
    $('label-orders').classList.add('loaded'); $('label-products').classList.add('loaded');
    if (!$('in-fixed').value) $('in-fixed').value = 290;
    if (!$('in-ads').value) $('in-ads').value = 180;
    if (!$('in-shipcost').value) $('in-shipcost').value = 6.4;
    render();
    $('dashboard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  if (/[?&]sample=1/.test(location.search)) $('btn-sample').click();
  $('btn-export').addEventListener('click', function () {
    var r = state.lastResult;
    if (!r) return;
    var lines = ['Product,SKU,Units,Revenue,COGS,Gross profit,Margin %'];
    r.products.forEach(function (p) {
      lines.push(['"' + String(p.name).replace(/"/g, '""') + '"', p.sku, p.units, p.revenue.toFixed(2), p.cogs.toFixed(2), p.profit.toFixed(2), p.hasCost ? p.margin.toFixed(1) : ''].join(','));
    });
    lines.push('');
    lines.push('Net profit,' + r.netProfit.toFixed(2));
    lines.push('Margin %,' + r.margin.toFixed(1));
    lines.push('Orders,' + r.orderCount);
    var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flatmargin-profit-report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });
})();
