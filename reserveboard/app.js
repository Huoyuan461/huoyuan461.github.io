"use strict";
/* ReserveBoard — small-landlord CapEx reserve planner + maintenance log.
   Everything runs and stays in this browser tab (localStorage). No uploads. */

const PRESETS = {
  "Roof":            { life: 25, cost: 12000 },
  "HVAC / furnace":  { life: 15, cost: 8500 },
  "Water heater":    { life: 10, cost: 1800 },
  "Appliances":      { life: 12, cost: 3500 },
  "Exterior paint":  { life: 8,  cost: 4500 },
  "Driveway / concrete": { life: 20, cost: 6000 },
  "Plumbing main":   { life: 40, cost: 7000 },
  "Electrical panel":{ life: 30, cost: 2500 },
  "Flooring":        { life: 12, cost: 5000 },
  "Windows":         { life: 25, cost: 9000 },
  "Other":           { life: 10, cost: 2000 }
};

/* ---- pure calculations (unit-tested in Node) ---- */
function systemPlan(sys, nowYear) {
  const age = Math.max(0, nowYear - sys.installed);
  const remainingYears = sys.life - age;
  const overdue = remainingYears <= 0;
  // Sinking fund: spread replacement cost over the months left.
  // Overdue items are due now: count the full cost as this year's need,
  // and show a 12-month catch-up figure instead of dividing by zero.
  const monthsLeft = Math.max(remainingYears * 12, 0);
  const monthly = overdue ? sys.cost / 12 : sys.cost / monthsLeft;
  return { age, remainingYears, overdue, monthly, dueYear: sys.installed + sys.life };
}

function portfolioPlan(state, nowYear) {
  let monthly = 0, rent = 0, overdueCount = 0, overdueCost = 0, next24 = 0;
  const byYear = {};
  for (const p of state.properties) rent += Number(p.rent) || 0;
  for (const s of state.systems) {
    const plan = systemPlan(s, nowYear);
    monthly += plan.monthly;
    if (plan.overdue) { overdueCount++; overdueCost += s.cost; }
    if (plan.dueYear <= nowYear + 2) next24 += s.cost;
    const y = Math.max(plan.dueYear, nowYear);
    byYear[y] = (byYear[y] || 0) + s.cost;
  }
  return {
    monthly, rent,
    pctOfRent: rent > 0 ? monthly / rent : null,
    overdueCount, overdueCost, next24, byYear,
    balance: Number(state.balance) || 0,
    gap24: Math.max(0, next24 - (Number(state.balance) || 0))
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { PRESETS, systemPlan, portfolioPlan };
}

/* ---- browser UI ---- */
if (typeof document !== "undefined") {
  const KEY = "reserveboard-v1";
  const nowYear = new Date().getFullYear();
  let state = load() || { properties: [], systems: [], log: [], balance: 0 };

  const $ = (id) => document.getElementById(id);
  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9);

  function load() {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function sample() {
    state = {
      balance: 4200,
      properties: [
        { id: "p1", name: "Maple St duplex", rent: 2400 },
        { id: "p2", name: "Oak Ave SFH", rent: 1650 },
        { id: "p3", name: "Birch Ct condo", rent: 1300 }
      ],
      systems: [
        { id: uid(), propertyId: "p1", type: "Roof", installed: nowYear - 19, life: 25, cost: 14500 },
        { id: uid(), propertyId: "p1", type: "HVAC / furnace", installed: nowYear - 13, life: 15, cost: 9000 },
        { id: uid(), propertyId: "p1", type: "Water heater", installed: nowYear - 11, life: 10, cost: 1900 },
        { id: uid(), propertyId: "p2", type: "Roof", installed: nowYear - 6, life: 25, cost: 11000 },
        { id: uid(), propertyId: "p2", type: "Appliances", installed: nowYear - 8, life: 12, cost: 3200 },
        { id: uid(), propertyId: "p3", type: "HVAC / furnace", installed: nowYear - 4, life: 15, cost: 7500 },
        { id: uid(), propertyId: "p3", type: "Flooring", installed: nowYear - 9, life: 12, cost: 4800 }
      ],
      log: [
        { id: uid(), date: nowYear + "-01-14", propertyId: "p1", issue: "Kitchen sink leak, replaced trap", contractor: "Rivera Plumbing", cost: 240 },
        { id: uid(), date: (nowYear - 1) + "-11-02", propertyId: "p2", issue: "Furnace igniter replaced", contractor: "HeatPro HVAC", cost: 385 },
        { id: uid(), date: (nowYear - 1) + "-08-19", propertyId: "p1", issue: "Gutter cleaning + downspout repair", contractor: "Rivera Plumbing", cost: 310 }
      ]
    };
    save(); render();
    document.getElementById("board").scrollIntoView({ behavior: "smooth" });
  }

  function propName(id) {
    const p = state.properties.find((x) => x.id === id);
    return p ? p.name : "(deleted property)";
  }

  function render() {
    const plan = portfolioPlan(state, nowYear);
    $("kMonthly").textContent = money(plan.monthly);
    $("kPct").textContent = plan.pctOfRent == null ? "—" : (plan.pctOfRent * 100).toFixed(1) + "%";
    $("kNext24").textContent = money(plan.next24);
    $("kOverdue").textContent = plan.overdueCount;
    $("kBalance").textContent = money(plan.balance);
    $("kGap").textContent = money(plan.gap24);
    $("balanceInput").value = state.balance || "";

    // property selects
    const opts = state.properties.map((p) =>
      `<option value="${p.id}">${esc(p.name)}</option>`).join("");
    $("sysProperty").innerHTML = opts || `<option value="">Add a property first</option>`;
    $("logProperty").innerHTML = opts || `<option value="">Add a property first</option>`;

    // properties list
    $("propList").innerHTML = state.properties.length ? state.properties.map((p) => {
      const mine = state.systems.filter((s) => s.propertyId === p.id);
      const m = mine.reduce((a, s) => a + systemPlan(s, nowYear).monthly, 0);
      return `<div class="row"><div><b>${esc(p.name)}</b>
        <small>rent ${money(p.rent)}/mo · ${mine.length} systems · reserve ${money(m)}/mo</small></div>
        <button class="mini" data-del-prop="${p.id}">Remove</button></div>`;
    }).join("") : `<p class="empty">No properties yet. Add one, or load the sample portfolio.</p>`;

    // systems table, soonest due first
    const rows = [...state.systems]
      .map((s) => ({ s, plan: systemPlan(s, nowYear) }))
      .sort((a, b) => a.plan.dueYear - b.plan.dueYear);
    $("sysBody").innerHTML = rows.length ? rows.map(({ s, plan }) => {
      const badge = plan.overdue ? `<span class="badge blocked">overdue</span>`
        : plan.remainingYears <= 2 ? `<span class="badge fix">due ${plan.dueYear}</span>`
        : `<span class="badge ready">${plan.remainingYears} yrs left</span>`;
      return `<tr><td><b>${esc(s.type)}</b><br><small>${esc(propName(s.propertyId))}</small></td>
        <td>${s.installed}<br><small>age ${plan.age} of ${s.life} yrs</small></td>
        <td>${money(s.cost)}</td><td>${badge}</td>
        <td><b>${money(plan.monthly)}/mo</b>${plan.overdue ? "<br><small>12-mo catch-up</small>" : ""}</td>
        <td><button class="mini" data-del-sys="${s.id}">Remove</button></td></tr>`;
    }).join("") : `<tr><td colspan="6" class="empty">No systems tracked yet — add the roof, HVAC and water heater first; they drive the number.</td></tr>`;

    // 10-year capex bars
    const years = [];
    for (let y = nowYear; y < nowYear + 10; y++) years.push(y);
    const max = Math.max(1, ...years.map((y) => plan.byYear[y] || 0));
    $("bars").innerHTML = years.map((y) => {
      const v = plan.byYear[y] || 0;
      return `<div class="bar-col"><div class="bar-val">${v ? money(v) : ""}</div>
        <div class="bar" style="height:${Math.max(2, (v / max) * 120)}px"></div>
        <div class="bar-year">${y}</div></div>`;
    }).join("");

    // maintenance log + contractor directory
    const log = [...state.log].sort((a, b) => b.date.localeCompare(a.date));
    $("logBody").innerHTML = log.length ? log.map((l) =>
      `<tr><td>${esc(l.date)}</td><td><b>${esc(propName(l.propertyId))}</b><br><small>${esc(l.issue)}</small></td>
       <td>${esc(l.contractor)}</td><td>${money(l.cost)}</td>
       <td><button class="mini" data-del-log="${l.id}">Remove</button></td></tr>`).join("")
      : `<tr><td colspan="5" class="empty">No repairs logged yet. Next 2 a.m. leak, you'll want the plumber's name here.</td></tr>`;

    const byContractor = {};
    for (const l of state.log) {
      if (!l.contractor) continue;
      byContractor[l.contractor] = byContractor[l.contractor] || { jobs: 0, spent: 0, last: "" };
      byContractor[l.contractor].jobs++;
      byContractor[l.contractor].spent += Number(l.cost) || 0;
      if (l.date > byContractor[l.contractor].last) byContractor[l.contractor].last = l.date;
    }
    const names = Object.keys(byContractor).sort();
    $("contractors").innerHTML = names.length ? names.map((n) =>
      `<div class="row"><div><b>${esc(n)}</b>
       <small>${byContractor[n].jobs} jobs · ${money(byContractor[n].spent)} total · last ${esc(byContractor[n].last)}</small></div></div>`).join("")
      : `<p class="empty">Contractors appear here automatically from your repair log.</p>`;

    document.querySelectorAll("[data-del-prop]").forEach((b) => b.onclick = () => {
      state.properties = state.properties.filter((p) => p.id !== b.dataset.delProp);
      state.systems = state.systems.filter((s) => s.propertyId !== b.dataset.delProp);
      save(); render();
    });
    document.querySelectorAll("[data-del-sys]").forEach((b) => b.onclick = () => {
      state.systems = state.systems.filter((s) => s.id !== b.dataset.delSys);
      save(); render();
    });
    document.querySelectorAll("[data-del-log]").forEach((b) => b.onclick = () => {
      state.log = state.log.filter((l) => l.id !== b.dataset.delLog);
      save(); render();
    });
  }

  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const typeSel = $("sysType");
    typeSel.innerHTML = Object.keys(PRESETS).map((t) => `<option>${t}</option>`).join("");
    const applyPreset = () => {
      const p = PRESETS[typeSel.value];
      $("sysLife").value = p.life; $("sysCost").value = p.cost;
    };
    typeSel.onchange = applyPreset; applyPreset();
    $("sysInstalled").value = nowYear - 10;
    $("logDate").value = new Date().toISOString().slice(0, 10);

    $("sampleBtn").onclick = sample;
    $("addProp").onclick = () => {
      const name = $("propName").value.trim();
      if (!name) return;
      state.properties.push({ id: uid(), name, rent: Number($("propRent").value) || 0 });
      $("propName").value = ""; $("propRent").value = "";
      save(); render();
    };
    $("addSys").onclick = () => {
      if (!state.properties.length) return;
      state.systems.push({
        id: uid(), propertyId: $("sysProperty").value, type: typeSel.value,
        installed: Number($("sysInstalled").value) || nowYear,
        life: Math.max(1, Number($("sysLife").value) || 10),
        cost: Math.max(0, Number($("sysCost").value) || 0)
      });
      save(); render();
    };
    $("addLog").onclick = () => {
      if (!state.properties.length || !$("logIssue").value.trim()) return;
      state.log.push({
        id: uid(), date: $("logDate").value, propertyId: $("logProperty").value,
        issue: $("logIssue").value.trim(), contractor: $("logContractor").value.trim(),
        cost: Number($("logCost").value) || 0
      });
      $("logIssue").value = ""; $("logCost").value = "";
      save(); render();
    };
    $("balanceInput").onchange = (e) => {
      state.balance = Number(e.target.value) || 0; save(); render();
    };
    $("exportCsv").onclick = () => {
      const lines = ["Property,System,Installed,Life (yrs),Replacement cost,Due year,Monthly reserve"];
      for (const s of state.systems) {
        const p = systemPlan(s, nowYear);
        lines.push([propName(s.propertyId), s.type, s.installed, s.life, s.cost,
          p.dueYear, p.monthly.toFixed(2)].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
      }
      download("reserve-plan.csv", lines.join("\n"), "text/csv");
    };
    $("exportJson").onclick = () =>
      download("reserveboard-backup.json", JSON.stringify(state, null, 2), "application/json");
    $("importJson").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => {
        const parsed = JSON.parse(t);
        if (parsed && Array.isArray(parsed.properties)) { state = parsed; save(); render(); }
      }).catch(() => alert("That file is not a ReserveBoard backup."));
    };

    render();
    if (new URLSearchParams(location.search).get("sample") === "1" && !state.properties.length) sample();
  });
}
