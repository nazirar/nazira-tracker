const SUPABASE_URL = "https://atqovwnyunjxfiwtusgdh.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_jPFeKowTb8YeUCK30YvMVQ_6YFkFBJS";
const ROW_ID = "nazira_main";

const STORAGE_KEY = "nazira_tracker_v1";

const MONTHS_PKL = [
  { key: "2026-11", label: "November 2026", year: 2026, monthIndex: 10 },
  { key: "2026-12", label: "Desember 2026", year: 2026, monthIndex: 11 },
  { key: "2027-01", label: "Januari 2027", year: 2027, monthIndex: 0 },
  { key: "2027-02", label: "Februari 2027", year: 2027, monthIndex: 1 },
  { key: "2027-03", label: "Maret 2027", year: 2027, monthIndex: 2 },
  { key: "2027-04", label: "April 2027", year: 2027, monthIndex: 3 },
];

const DEFAULT_STATE = {
  transactions: [],
  wishlist: [],
  budget: {
    monthlyIncome: 1300000,
    jajan: 100000,
    minuman: 75000,
    kuota: 50000,
    nongkrong: 100000,
  },
};

let state = loadLocalState();
let currentMonthIdx = 0;
let selectedDateStr = "2026-11-27";
let modalTxType = "expense";

function parseRupiahInput(rawVal) {
  const digitsOnly = String(rawVal || "").replace(/\D/g, "");
  return Number(digitsOnly) || 0;
}

function formatNumberDots(num) {
  const n = Number(num) || 0;
  if (!n) return "";
  return new Intl.NumberFormat("id-ID").format(n);
}

function attachRupiahFormatter(inputEl) {
  if (!inputEl) return;
  inputEl.addEventListener("input", () => {
    const num = parseRupiahInput(inputEl.value);
    inputEl.value = formatNumberDots(num);
  });
}

[
  "txAmount",
  "wishTarget",
  "monthlyIncomeInput",
  "limitJajanInput",
  "limitMinumanInput",
  "limitKuotaInput",
  "limitNongkrongInput",
].forEach((id) => attachRupiahFormatter(document.getElementById(id)));

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : DEFAULT_STATE.transactions,
      wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : DEFAULT_STATE.wishlist,
      budget: { ...DEFAULT_STATE.budget, ...(parsed.budget || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

async function loadStateFromCloud() {
  if (!SUPABASE_URL.startsWith("http")) return;
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/tracker_state?id=eq.${ROW_ID}&select=data`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );
    const rows = await res.json();
    if (rows && rows[0] && rows[0].data) {
      state = {
        transactions: rows[0].data.transactions || [],
        wishlist: rows[0].data.wishlist || [],
        budget: { ...DEFAULT_STATE.budget, ...(rows[0].data.budget || {}) },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      syncBudgetForm();
      renderAll();
    }
  } catch (err) {
    console.error("Gagal ambil data dari Supabase:", err);
  }
}

async function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (!SUPABASE_URL.startsWith("http")) return;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/tracker_state?id=eq.${ROW_ID}`, {
      method: "PATCH",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        data: state,
        updated_at: new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.error("Gagal simpan ke Supabase:", err);
  }
}

function formatRp(num) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(num) || 0);
}

// Navigasi 5 Tab
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetTab = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${targetTab}`).classList.add("active");
    renderAll();
  });
});

// Modal "+"
const txModal = document.getElementById("txModal");
const fabBtn = document.getElementById("fabBtn");
const closeModalBtn = document.getElementById("closeModalBtn");
const typeExpenseBtn = document.getElementById("typeExpenseBtn");
const typeIncomeBtn = document.getElementById("typeIncomeBtn");
const txForm = document.getElementById("txForm");

function setModalType(type) {
  modalTxType = type;
  typeExpenseBtn.classList.toggle("active", type === "expense");
  typeIncomeBtn.classList.toggle("active", type === "income");
  document.getElementById("txCategory").value =
    type === "expense" ? "Jajan" : "Uang Tambahan";
}

function openTxModal(type = "expense", dateOverride = null) {
  setModalType(type);
  document.getElementById("txAmount").value = "";
  document.getElementById("txNote").value = "";
  document.getElementById("txDate").value = dateOverride || selectedDateStr || "2026-11-27";
  txModal.classList.remove("hidden");
  document.getElementById("txAmount").focus();
}

fabBtn.addEventListener("click", () => openTxModal("expense"));
closeModalBtn.addEventListener("click", () => txModal.classList.add("hidden"));
txModal.addEventListener("click", (e) => {
  if (e.target === txModal) txModal.classList.add("hidden");
});
typeExpenseBtn.addEventListener("click", () => setModalType("expense"));
typeIncomeBtn.addEventListener("click", () => setModalType("income"));

txForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = parseRupiahInput(document.getElementById("txAmount").value);
  const category = document.getElementById("txCategory").value.trim();
  const tx_date = document.getElementById("txDate").value;
  const note = document.getElementById("txNote").value.trim() || "-";

  if (!amount || amount <= 0 || !category || !tx_date) return;

  state.transactions.unshift({
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: modalTxType,
    amount,
    category,
    note,
    tx_date,
  });

  saveState();
  txModal.classList.add("hidden");
  renderAll();
});

function deleteTransaction(id) {
  state.transactions = state.transactions.filter((t) => t.id !== id);
  saveState();
  renderAll();
}

// Kalender Nov 2026 - Apr 2027
const monthSelect = document.getElementById("monthSelect");
MONTHS_PKL.forEach((m, idx) => {
  const opt = document.createElement("option");
  opt.value = idx;
  opt.textContent = m.label;
  monthSelect.appendChild(opt);
});

monthSelect.addEventListener("change", (e) => {
  currentMonthIdx = Number(e.target.value);
  const m = MONTHS_PKL[currentMonthIdx];
  selectedDateStr = `${m.key}-01`;
  renderCalendar();
});

document.getElementById("prevMonthBtn").addEventListener("click", () => {
  currentMonthIdx = (currentMonthIdx - 1 + MONTHS_PKL.length) % MONTHS_PKL.length;
  monthSelect.value = currentMonthIdx;
  selectedDateStr = `${MONTHS_PKL[currentMonthIdx].key}-01`;
  renderCalendar();
});

document.getElementById("nextMonthBtn").addEventListener("click", () => {
  currentMonthIdx = (currentMonthIdx + 1) % MONTHS_PKL.length;
  monthSelect.value = currentMonthIdx;
  selectedDateStr = `${MONTHS_PKL[currentMonthIdx].key}-01`;
  renderCalendar();
});

function renderCalendar() {
  monthSelect.value = currentMonthIdx;
  const m = MONTHS_PKL[currentMonthIdx];
  const grid = document.getElementById("calendarGrid");
  const summary = document.getElementById("monthSummary");
  grid.innerHTML = "";

  const monthTx = state.transactions.filter((t) => t.tx_date.startsWith(m.key));
  const monthIncome = monthTx
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);
  const monthExpense = monthTx
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  summary.innerHTML = `
    <span><strong>${m.label}:</strong></span>
    <span class="text-green">Pemasukan: ${formatRp(monthIncome)}</span>
    <span class="text-burgundy">Pengeluaran: ${formatRp(monthExpense)}</span>
    <span>Selisih: <strong>${formatRp(monthIncome - monthExpense)}</strong></span>
  `;

  const firstDay = new Date(m.year, m.monthIndex, 1).getDay();
  const daysInMonth = new Date(m.year, m.monthIndex + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "cal-day empty";
    grid.appendChild(emptyDiv);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, "0");
    const dateStr = `${m.key}-${dayStr}`;
    const dayTx = monthTx.filter((t) => t.tx_date === dateStr);
    const dayInc = dayTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const dayExp = dayTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cal-day ${selectedDateStr === dateStr ? "selected" : ""}`;
    btn.innerHTML = `
      <span class="cal-day-num">${day}</span>
      <div>
        ${dayInc > 0 ? `<div class="cal-inc">+${formatRp(dayInc)}</div>` : ""}
        ${dayExp > 0 ? `<div class="cal-exp">-${formatRp(dayExp)}</div>` : ""}
      </div>
    `;
    btn.addEventListener("click", () => {
      selectedDateStr = dateStr;
      renderCalendar();
    });
    grid.appendChild(btn);
  }

  renderDayDetail();
}

function renderDayDetail() {
  const detailBox = document.getElementById("dayDetail");
  const dayTx = state.transactions.filter((t) => t.tx_date === selectedDateStr);

  if (dayTx.length === 0) {
    detailBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span>Tanggal <strong>${selectedDateStr}</strong>: belum ada catatan transaksi.</span>
        <button type="button" class="btn-soft" onclick="openTxModal('expense', '${selectedDateStr}')">+ Catat di tanggal ini</button>
      </div>
    `;
    return;
  }

  const itemsHtml = dayTx
    .map(
      (t) => `
      <div style="display:flex;justify-content:space-between;margin-top:6px;">
        <span>${t.category} (${t.note})</span>
        <strong class="${t.type === "income" ? "text-green" : "text-burgundy"}">
          ${t.type === "income" ? "+" : "-"}${formatRp(t.amount)}
        </strong>
      </div>
    `
    )
    .join("");

  detailBox.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <strong>Rincian Tanggal ${selectedDateStr}</strong>
      <button type="button" class="btn-soft" onclick="openTxModal('expense', '${selectedDateStr}')">+ Tambah di tanggal ini</button>
    </div>
    ${itemsHtml}
  `;
}

// Wishlist Dinamis
document.getElementById("wishlistForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("wishTitle").value.trim();
  const target = parseRupiahInput(document.getElementById("wishTarget").value);
  if (!title || !target || target <= 0) return;

  state.wishlist.push({
    id: `w-${Date.now()}`,
    title,
    target,
    saved: 0,
  });

  saveState();
  e.target.reset();
  renderWishlist();
});

function addWishSaving(id) {
  const input = prompt("Masukkan nominal tabungan untuk item ini (Rp):", "50.000");
  if (!input) return;
  const addAmt = parseRupiahInput(input);
  if (!addAmt || addAmt <= 0) return;

  state.wishlist = state.wishlist.map((item) => {
    if (item.id !== id) return item;
    return { ...item, saved: Math.min(item.target, item.saved + addAmt) };
  });

  saveState();
  renderWishlist();
}

function deleteWish(id) {
  state.wishlist = state.wishlist.filter((w) => w.id !== id);
  saveState();
  renderWishlist();
}

function renderWishlist() {
  const grid = document.getElementById("wishlistGrid");
  if (state.wishlist.length === 0) {
    grid.innerHTML = `<p class="muted">Belum ada wishlist. Yuk tambahkan impian pertamamu!</p>`;
    return;
  }

  grid.innerHTML = state.wishlist
    .map((item) => {
      const pct = Math.min(100, Math.round((item.saved / item.target) * 100));
      return `
        <div class="wish-card">
          <strong>${item.title}</strong>
          <div class="tx-meta">${formatRp(item.saved)} / ${formatRp(item.target)} (${pct}%)</div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="wish-actions">
            <button type="button" class="btn-primary" onclick="addWishSaving('${item.id}')">+ Nabung</button>
            <button type="button" class="btn-soft" onclick="deleteWish('${item.id}')">Hapus</button>
          </div>
        </div>
      `;
    })
    .join("");
}

// Anggaran & CSV
function syncBudgetForm() {
  document.getElementById("monthlyIncomeInput").value = formatNumberDots(state.budget.monthlyIncome);
  document.getElementById("limitJajanInput").value = formatNumberDots(state.budget.jajan);
  document.getElementById("limitMinumanInput").value = formatNumberDots(state.budget.minuman);
  document.getElementById("limitKuotaInput").value = formatNumberDots(state.budget.kuota);
  document.getElementById("limitNongkrongInput").value = formatNumberDots(state.budget.nongkrong);
}

document.getElementById("budgetForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.budget = {
    monthlyIncome: parseRupiahInput(document.getElementById("monthlyIncomeInput").value),
    jajan: parseRupiahInput(document.getElementById("limitJajanInput").value),
    minuman: parseRupiahInput(document.getElementById("limitMinumanInput").value),
    kuota: parseRupiahInput(document.getElementById("limitKuotaInput").value),
    nongkrong: parseRupiahInput(document.getElementById("limitNongkrongInput").value),
  };
  saveState();
  syncBudgetForm();
  renderBudgetProgress();
  alert("Anggaran berhasil disimpan!");
});

function renderBudgetProgress() {
  const box = document.getElementById("budgetProgressList");
  const categories = [
    { key: "jajan", label: "Jajan", limit: state.budget.jajan },
    { key: "minuman", label: "Minuman", limit: state.budget.minuman },
    { key: "kuota", label: "Kuota", limit: state.budget.kuota },
    { key: "nongkrong", label: "Nongkrong", limit: state.budget.nongkrong },
  ];

  box.innerHTML = categories
    .map((c) => {
      const spent = state.transactions
        .filter((t) => t.type === "expense" && t.category.toLowerCase().includes(c.key))
        .reduce((s, t) => s + t.amount, 0);
      const pct = c.limit > 0 ? Math.min(100, Math.round((spent / c.limit) * 100)) : 0;
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13px;">
            <strong>${c.label}</strong>
            <span>${formatRp(spent)} / ${formatRp(c.limit)} (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const header = ["Tanggal", "Tipe", "Kategori", "Nominal", "Catatan"];
  const rows = state.transactions.map((t) => [
    t.tx_date,
    t.type === "income" ? "Pemasukan" : "Pengeluaran",
    `"${t.category.replace(/"/g, '""')}"`,
    t.amount,
    `"${t.note.replace(/"/g, '""')}"`,
  ]);
  const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nazira-tracker-laporan.csv";
  a.click();
  URL.revokeObjectURL(url);
});

function renderTxList(containerId, list) {
  const el = document.getElementById(containerId);
  if (list.length === 0) {
    el.innerHTML = `<p class="muted">Belum ada catatan di bagian ini.</p>`;
    return;
  }

  el.innerHTML = list
    .map(
      (t) => `
      <div class="tx-item">
        <div>
          <strong>${t.category}</strong>
          <div class="tx-meta">${t.note} · ${t.tx_date}</div>
        </div>
        <div class="tx-right">
          <strong class="${t.type === "income" ? "text-green" : "text-burgundy"}">
            ${t.type === "income" ? "+" : "-"}${formatRp(t.amount)}
          </strong>
          <button type="button" class="btn-soft" onclick="deleteTransaction('${t.id}')">Hapus</button>
        </div>
      </div>
    `
    )
    .join("");
}

function renderSummary() {
  const totalInc = state.transactions
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const totalExp = state.transactions
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const saldo = totalInc - totalExp;

  document.getElementById("totalPemasukan").textContent = formatRp(totalInc);
  document.getElementById("totalPengeluaran").textContent = formatRp(totalExp);
  document.getElementById("sisaTabungan").textContent = formatRp(saldo);
  document.getElementById("saldoTersedia").textContent = formatRp(saldo);
}

function renderAll() {
  renderSummary();
  renderCalendar();
  renderTxList("recentList", state.transactions.slice(0, 6));
  renderTxList(
    "incomeList",
    state.transactions.filter((t) => t.type === "income")
  );
  renderTxList(
    "expenseList",
    state.transactions.filter((t) => t.type === "expense")
  );
  renderWishlist();
  renderBudgetProgress();
}

syncBudgetForm();
renderAll();
loadStateFromCloud();
