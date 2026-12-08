// ============================================
// STORAGE
// ============================================


const STORAGE_KEY = "peringatan_ubat_data_v3";
const HISTORY_KEY = "peringatan_ubat_history_v1";


let medicines = [];
let medicationHistory = [];
let deferredPrompt = null;
let activeAlarm = null;
let toastTimer = null;


// ============================================
// STORAGE
// ============================================

function loadData() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        const parsed = data ? JSON.parse(data) : [];

        medicines = Array.isArray(parsed)
            ? parsed.map(med => ({
                ...med,

                // Kekalkan waktu V1 dan sediakan format V2
                times: Array.isArray(med.times)
                    ? med.times
                    : (med.time ? [med.time] : []),

                notifiedDates: med.notifiedDates || {}
            }))
            : [];

        const historyData = localStorage.getItem(HISTORY_KEY);
        const parsedHistory = historyData
            ? JSON.parse(historyData)
            : [];

        medicationHistory = Array.isArray(parsedHistory)
            ? parsedHistory
            : [];

    } catch (error) {
        console.error("Gagal membaca data:", error);
        medicines = [];
        medicationHistory = [];
    }
}

function saveData() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(medicines)
    );
}

function saveHistory() {
    localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(medicationHistory)
    );
}

// ============================================
// CLOCK
// ============================================

function updateClock() {
    const now = new Date();

    const clock = document.getElementById("liveClock");
    const date = document.getElementById("liveDate");

    if (clock) {
        clock.textContent = now.toLocaleTimeString(
            "ms-MY",
            {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: true
            }
        );
    }

    if (date) {
        date.textContent = now.toLocaleDateString(
            "ms-MY",
            {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric"
            }
        );
    }
}

setInterval(updateClock, 1000);
updateClock();


// ============================================
// TODAY
// ============================================

function today() {
    const d = new Date();

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// ============================================
// RENDER MEDICINES
// ============================================



// ============================================
// RENDER MEDICINES - KAD RINGKAS
// ============================================

function renderMedicines() {

    const container = document.getElementById("medicineList");
    const empty = document.getElementById("emptyState");
    const searchInput = document.getElementById("searchInput");
    const filterInput = document.getElementById("filterStatus");

    if (!container || !empty || !searchInput || !filterInput) return;

    renderMedicationStatistics();

    const search = searchInput.value.toLowerCase().trim();
    const filter = filterInput.value;
    const todayDate = today();

    function getMedicineTimes(med) {
        return Array.isArray(med.times)
            ? med.times
            : (med.time ? [med.time] : []);
    }

    function isMedicineTaken(med) {

        const times = getMedicineTimes(med);

        if (times.length === 0) {
            return false;
        }

        return times.every(time =>
            getDoseStatus(med, todayDate, time) === "taken"
        );
    }

    let list = medicines.filter(med => {

        const nameMatch = String(med.name || "")
            .toLowerCase()
            .includes(search);

        const taken = isMedicineTaken(med);

        if (filter === "taken") return nameMatch && taken;
        if (filter === "pending") return nameMatch && !taken;

        return nameMatch;
    });

    list.sort((a, b) =>
        (a.times?.[0] || a.time || "")
            .localeCompare(b.times?.[0] || b.time || "")
    );

    document.getElementById("statTotal").textContent = medicines.length;

    const takenCount = medicines.filter(isMedicineTaken).length;

    document.getElementById("statTaken").textContent = takenCount;
    document.getElementById("statPending").textContent =
        medicines.length - takenCount;

    if (list.length === 0) {
        container.innerHTML = "";
        empty.classList.remove("hidden");
        return;
    }

    empty.classList.add("hidden");

    container.innerHTML = list.map(med => {

    const times = Array.isArray(med.times)
        ? med.times
        : (med.time ? [med.time] : []);

    const taken = isMedicineTaken(med);

        const timeRows = times.length > 0
            ? times.map(time => {
                const doseTaken =
                    getDoseStatus(med, todayDate, time) === "taken";

                return `
                    <div class="dose-row">
                        <div class="dose-info">
                            <strong>⏰ ${formatTime(time)}</strong>
                            <div class="status">
                                ${doseTaken ? "✓ Sudah Diambil" : "⏳ Belum Diambil"}
                            </div>
                        </div>

                        <button
                            class="take-btn ${doseTaken ? "undo" : ""}"
                            onclick="toggleDoseTaken('${escapeHtml(med.id)}','${escapeHtml(time)}')">
                            ${doseTaken ? "↩ Batal" : "✓ Tanda Diambil"}
                        </button>
                    </div>
                `;
            }).join("")
            : "";

        return `
            <div
                class="medicine medicine-summary"
                onclick="openMedicineDetails('${escapeHtml(med.id)}')"
                role="button"
                tabindex="0">

                <div class="med-head">

                    <div class="med-name">
                        💊 ${escapeHtml(med.name)}
                    </div>

                    <span class="medicine-status ${taken ? "status-taken" : "status-pending"}">
                        ${taken ? "✓ Selesai Diambil" : "⏰ Belum Diambil"}
                    </span>

                </div>

                <div class="medicine-card-hint">
                    Tekan untuk lihat butiran ubat
                </div>

            </div>
        `;

    }).join("");
}



// ============================================
// PAPAR / TUTUP PANEL SEJARAH UBAT
// ============================================

function toggleMedicationHistory() {

    const panel = document.getElementById("historyPanel");
    const button = document.getElementById("historyToggleButton");

    if (!panel || !button) return;

    const willOpen = panel.classList.contains("hidden");

    panel.classList.toggle("hidden");

    if (willOpen) {
        populateHistoryMedicineOptions();
        button.textContent = "📁 Tutup Sejarah";
    } else {
        button.textContent = "📂 Papar Sejarah";
    }
}


// ============================================
// SENARAI PILIHAN NAMA UBAT
// ============================================

function populateHistoryMedicineOptions() {

    const select = document.getElementById("searchHistoryInput");

    if (!select) return;

    const currentValue = select.value || "all";

    const names = [...new Set([
        ...medicines.map(med => med.name),
        ...medicationHistory.map(item => item.medicineName)
    ])]
    .filter(name => String(name || "").trim() !== "")
    .sort((a, b) => a.localeCompare(b));

    select.innerHTML = '<option value="all">Semua Ubat</option>';

    names.forEach(name => {

        const option = document.createElement("option");

        option.value = name;
        option.textContent = name;

        select.appendChild(option);

    });

    if ([...select.options].some(option => option.value === currentValue)) {
        select.value = currentValue;
    }
}


// ============================================
// RENDER MEDICATION HISTORY
// ============================================

function renderMedicationHistory() {

    const container = document.getElementById("medicationHistoryList");

    if (!container) return;

    const searchInput = document.getElementById("searchHistoryInput");

    const selectedMedicine = searchInput
        ? searchInput.value
        : "all";

    const dateInput = document.getElementById("filterHistoryDate");

    const selectedDate = dateInput
        ? dateInput.value
        : "";

    const filteredHistory = medicationHistory.filter(item => {

        const nameMatch =
            selectedMedicine === "all" ||
            String(item.medicineName || "").toLowerCase() ===
            selectedMedicine.toLowerCase();

        const dateMatch =
            !selectedDate || item.date === selectedDate;

        return nameMatch && dateMatch;

    });

    if (filteredHistory.length === 0) {

        container.innerHTML = `
            <div class="history-empty">
                Tiada rekod sejarah untuk pilihan ini.
            </div>
        `;

        return;
    }

    const history = [...filteredHistory].sort((a, b) =>
        new Date(b.takenAt) - new Date(a.takenAt)
    );

    container.innerHTML = history.map(item => {

        const dateText = new Date(
            item.date + "T00:00:00"
        ).toLocaleDateString("ms-MY", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });

        const timeText = new Date(
            item.takenAt
        ).toLocaleTimeString("ms-MY", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });

        const scheduledText =
            item.scheduledTime === "PRN"
                ? "Mengikut Keperluan (PRN)"
                : formatTime(item.scheduledTime);

        return `
            <div class="history-item">

                <div class="history-item-header">
                    <strong>
                        💊 ${escapeHtml(item.medicineName)}
                    </strong>

                    <span class="history-status">
                        ✓ Sudah Diambil
                    </span>
                </div>

                <div class="history-details">

                    <div>
                        Dos: ${escapeHtml(item.dosage)}
                    </div>

                    <div>
                        Tarikh: ${dateText}
                    </div>

                    <div>
                        Waktu Dijadualkan: ${scheduledText}
                    </div>

                    <div>
                        Waktu Sebenar: ${timeText}
                    </div>

                </div>

                <div class="history-delete-action">

                    <button
                        type="button"
                        class="delete-history-btn"
                        onclick="deleteMedicationHistory('${item.id}')">
                        🗑️ Padam Rekod
                    </button>

                </div>

            </div>
        `;

    }).join("");
}

// ============================================
// DASHBOARD STATISTIK PENGAMBILAN UBAT
// ============================================

function renderMedicationStatistics() {

    const currentDate = today();

    const totalMedicine = medicines.length;

    let takenToday = 0;
    let pendingToday = 0;

    medicines.forEach(med => {

        const times = Array.isArray(med.times)
            ? med.times
            : (med.time ? [med.time] : []);

        times.forEach(time => {

            const status = getDoseStatus(
                med,
                currentDate,
                time
            );

            if (status === "taken") {
                takenToday++;
            } else {
                pendingToday++;
            }

        });

    });

    const totalScheduled = takenToday + pendingToday;

    const compliance = totalScheduled > 0
        ? Math.round((takenToday / totalScheduled) * 100)
        : 0;

    document.getElementById("statTotalMedicine").textContent =
        totalMedicine;

    document.getElementById("statTakenToday").textContent =
        takenToday;

    document.getElementById("statPendingToday").textContent =
        pendingToday;

    document.getElementById("statCompliance").textContent =
        compliance + "%";

    renderMonthlyMedicationReport();
}

// ============================================
// MEDICATION CHART - WEEKLY / MONTHLY / YEARLY
// ============================================


function openMedicationChart(period) {

    const modal = document.getElementById("medicationChartModal");
    const title = document.getElementById("medicationChartTitle");
    const picker = document.getElementById("monthlyChartPicker");
    const monthInput = document.getElementById("medicationChartMonth");

    if (!modal || !title) return;

    const now = new Date();

    if (period === "weekly") {
        title.textContent = "📊 Statistik Mingguan";
    } else if (period === "monthly") {
        title.textContent = "📊 Statistik Bulanan";
    } else if (period === "yearly") {
        title.textContent = "📊 Statistik Tahunan - " + now.getFullYear();
    }

    // Papar pemilih bulan untuk Monthly sahaja
    if (picker) {
        picker.style.display = period === "monthly" ? "block" : "none";
    }

    // Tetapkan bulan semasa apabila popup Monthly dibuka
    if (period === "monthly" && monthInput) {
        monthInput.value =
            now.getFullYear() + "-" +
            String(now.getMonth() + 1).padStart(2, "0");
    }

    renderMedicationChart(period);

    modal.classList.remove("hidden");
}



function closeMedicationChart() {

    const modal = document.getElementById("medicationChartModal");

    if (modal) {
        modal.classList.add("hidden");
    }
}


function renderMedicationChart(period) {

    const container = document.getElementById("medicationChartContent");

    if (!container) return;

    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);

    const currentYear = todayDate.getFullYear();
    const currentMonth = todayDate.getMonth();
    const currentDay = todayDate.getDate();

    function countDoses(date) {

        const dateKey = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        let taken = 0;
        let pending = 0;

        medicines.forEach(med => {

            const times = Array.isArray(med.times)
                ? med.times
                : (med.time ? [med.time] : []);

            times.forEach(time => {

                const status = getDoseStatus(med, dateKey, time);

                if (status === "taken") {
                    taken++;
                } else {
                    pending++;
                }

            });

        });

        return { taken, pending };
    }


    const chartData = [];


    // WEEKLY: 7 hari termasuk hari ini
    if (period === "weekly") {

        for (let i = 6; i >= 0; i--) {

            const date = new Date(todayDate);
            date.setDate(date.getDate() - i);

            const counts = countDoses(date);

            chartData.push({
                label: date.toLocaleDateString("ms-MY", {
                    weekday: "short",
                    day: "numeric"
                }),
                ...counts
            });

        }

    }


 
    // MONTHLY: Mengikut bulan dan tahun yang dipilih
    else if (period === "monthly") {

        const monthInput = document.getElementById("medicationChartMonth");

        const selectedValue = monthInput && monthInput.value
            ? monthInput.value
            : `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;

        const [selectedYear, selectedMonth] = selectedValue
            .split("-")
            .map(Number);

        const daysInMonth = new Date(
            selectedYear,
            selectedMonth,
            0
        ).getDate();

        const lastDay =
            selectedYear === currentYear &&
            selectedMonth === currentMonth + 1
                ? currentDay
                : daysInMonth;

        for (let day = 1; day <= lastDay; day++) {

            const date = new Date(
                selectedYear,
                selectedMonth - 1,
                day
            );

            const counts = countDoses(date);

            chartData.push({
                label: String(day),
                ...counts
            });

        }

    }



    // YEARLY: Januari hingga bulan semasa
    else if (period === "yearly") {

        for (let month = 0; month <= currentMonth; month++) {

            const daysInMonth = new Date(
                currentYear,
                month + 1,
                0
            ).getDate();

            const lastDay = month === currentMonth
                ? currentDay
                : daysInMonth;

            let taken = 0;
            let pending = 0;

            for (let day = 1; day <= lastDay; day++) {

                const date = new Date(currentYear, month, day);
                const counts = countDoses(date);

                taken += counts.taken;
                pending += counts.pending;

            }

            chartData.push({
                label: new Date(currentYear, month, 1)
                    .toLocaleDateString("ms-MY", { month: "short" }),
                taken,
                pending
            });

        }

    }


    if (chartData.length === 0) {

        container.innerHTML = `
            <div class="history-empty">
                Tiada data statistik untuk dipaparkan.
            </div>
        `;

        return;
    }


    container.innerHTML = chartData.map(item => {

        const total = item.taken + item.pending;

        const takenWidth = total > 0
            ? (item.taken / total) * 100
            : 0;

        const pendingWidth = total > 0
            ? (item.pending / total) * 100
            : 0;

        return `
            <div class="weekly-chart-row">

                <div class="weekly-chart-label">
                    ${item.label}
                </div>

                <div class="weekly-chart-bars">

                    <div
                        class="weekly-bar weekly-bar-taken"
                        style="width: ${takenWidth}%">
                    </div>

                    <div
                        class="weekly-bar weekly-bar-pending"
                        style="width: ${pendingWidth}%">
                    </div>

                </div>

                <div class="weekly-chart-values">
                    <span>✓ Diambil: ${item.taken}</span>
                    <span>⏰ Belum: ${item.pending}</span>
                </div>

            </div>
        `;

    }).join("");

}


// ============================================
// LAPORAN PEMATUHAN UBAT BULANAN
// ============================================

function renderMonthlyMedicationReport() {

    const dateInput = document.getElementById(
        "monthlyReportDate"
    );

    const takenElement = document.getElementById(
        "monthlyTaken"
    );

    const pendingElement = document.getElementById(
        "monthlyPending"
    );

    const complianceElement = document.getElementById(
        "monthlyCompliance"
    );

    if (
        !dateInput ||
        !takenElement ||
        !pendingElement ||
        !complianceElement
    ) return;

    // Tetapkan bulan semasa jika belum dipilih
    if (!dateInput.value) {
        dateInput.value = today().slice(0, 7);
    }

    const selectedMonth = dateInput.value;

    const [year, month] = selectedMonth
        .split("-")
        .map(Number);

    if (!year || !month) return;

    const daysInMonth = new Date(
        year,
        month,
        0
    ).getDate();

    const currentDate = today();

    let taken = 0;
    let pending = 0;

    medicines.forEach(med => {

        const times = Array.isArray(med.times)
            ? med.times
            : (med.time ? [med.time] : []);

        times.forEach(time => {

            for (
                let day = 1;
                day <= daysInMonth;
                day++
            ) {

                const dateKey = [
                    year,
                    String(month).padStart(2, "0"),
                    String(day).padStart(2, "0")
                ].join("-");

                // Jangan kira tarikh masa hadapan
                if (dateKey > currentDate) continue;

                const status = getDoseStatus(
                    med,
                    dateKey,
                    time
                );

                if (status === "taken") {
                    taken++;
                } else {
                    pending++;
                }

            }

        });

    });

    const total = taken + pending;

    const compliance = total > 0
        ? Math.round((taken / total) * 100)
        : 0;

    takenElement.textContent = taken;
    pendingElement.textContent = pending;
    complianceElement.textContent = compliance + "%";

}

// ============================================
// EKSPORT LAPORAN BULANAN KE PDF
// ============================================

function exportMonthlyReportPDF() {

    const dateInput = document.getElementById(
        "monthlyReportDate"
    );

    const taken = document.getElementById(
        "monthlyTaken"
    ).textContent;

    const pending = document.getElementById(
        "monthlyPending"
    ).textContent;

    const compliance = document.getElementById(
        "monthlyCompliance"
    ).textContent;

    if (!dateInput || !dateInput.value) {
        alert("Sila pilih bulan laporan terlebih dahulu.");
        return;
    }

    const [year, month] = dateInput.value
        .split("-")
        .map(Number);

    const monthName = new Date(
        year,
        month - 1,
        1
    ).toLocaleDateString("ms-MY", {
        month: "long",
        year: "numeric"
    });

    const reportWindow = window.open("", "_blank");

    if (!reportWindow) {
        alert(
            "Pop-up disekat. Sila benarkan pop-up untuk aplikasi ini."
        );
        return;
    }

    const reportHTML = `
        <!DOCTYPE html>
        <html lang="ms">
        <head>
            <meta charset="UTF-8">
            <title>Laporan Pematuhan Ubat</title>

            <style>
                body {
                    font-family: Arial, sans-serif;
                    color: #1e293b;
                    padding: 35px;
                    max-width: 800px;
                    margin: auto;
                }

                h1 {
                    text-align: center;
                    font-size: 24px;
                    margin-bottom: 8px;
                }

                .subtitle {
                    text-align: center;
                    color: #64748b;
                    margin-bottom: 35px;
                }

                .report-month {
                    font-size: 18px;
                    font-weight: bold;
                    margin-bottom: 20px;
                }

                .report-card {
                    padding: 20px;
                    margin-bottom: 15px;
                    border: 1px solid #cbd5e1;
                    border-radius: 10px;
                }

                .report-label {
                    color: #64748b;
                    font-size: 14px;
                    margin-bottom: 8px;
                }

                .report-value {
                    font-size: 28px;
                    font-weight: bold;
                }

                .footer {
                    margin-top: 40px;
                    padding-top: 15px;
                    border-top: 1px solid #cbd5e1;
                    color: #64748b;
                    font-size: 12px;
                    text-align: center;
                }

                @media print {
                    body {
                        padding: 15px;
                    }
                }
            </style>
        </head>

        <body>

            <h1>LAPORAN PEMATUHAN UBAT</h1>

            <div class="subtitle">
                Peringatan Ubat Anda
            </div>

            <div class="report-month">
                Bulan: ${monthName}
            </div>

            <div class="report-card">
                <div class="report-label">
                    Dos Sudah Diambil
                </div>
                <div class="report-value">
                    ${taken}
                </div>
            </div>

            <div class="report-card">
                <div class="report-label">
                    Dos Belum Diambil
                </div>
                <div class="report-value">
                    ${pending}
                </div>
            </div>

            <div class="report-card">
                <div class="report-label">
                    Pematuhan Bulanan
                </div>
                <div class="report-value">
                    ${compliance}
                </div>
            </div>

            <div class="footer">
                Laporan dijana pada:
                ${new Date().toLocaleString("ms-MY")}
                <br><br>
                Laporan ini berdasarkan rekod aplikasi.
            </div>

            <script>
                window.onload = function() {
                    window.print();
                };
            <\/script>

        </body>
        </html>
    `;

    reportWindow.document.open();
    reportWindow.document.write(reportHTML);
    reportWindow.document.close();

}


// ============================================
// PADAM SEMUA SEJARAH PENGAMBILAN UBAT
// ============================================

function clearMedicationHistory() {

    if (!medicationHistory.length) {
        alert("Tiada rekod sejarah untuk dipadam.");
        return;
    }

    const confirmDelete = confirm(
        "Adakah anda pasti mahu memadam SEMUA sejarah pengambilan ubat?"
    );

    if (!confirmDelete) return;

    medicationHistory = [];

    saveHistory();

    renderMedicationHistory();

    alert("Semua sejarah pengambilan ubat telah dipadam.");
}
// ============================================
// PADAM SATU REKOD SEJARAH UBAT
// ============================================

function deleteMedicationHistory(id) {

    const confirmDelete = confirm(
        "Adakah anda pasti mahu memadam rekod sejarah ini?"
    );

    if (!confirmDelete) return;

    medicationHistory = medicationHistory.filter(
        item => item.id !== id
    );

    saveHistory();

    renderMedicationHistory();

    alert("Rekod sejarah berjaya dipadam.");
}
// ============================================
// EKSPORT SEJARAH UBAT KE FAIL CSV
// ============================================

function exportMedicationHistory() {

    if (!medicationHistory.length) {
        alert("Tiada sejarah pengambilan ubat untuk dieksport.");
        return;
    }

    const headers = [
        "Nama Ubat",
        "Dos",
        "Tarikh",
        "Waktu Dijadualkan",
        "Waktu Sebenar",
        "Status"
    ];

    const rows = medicationHistory.map(item => [
        item.medicineName || "",
        item.dosage || "",
        item.date || "",
        item.scheduledTime === "PRN"
            ? "Mengikut Keperluan (PRN)"
            : item.scheduledTime || "",
        item.takenAt
            ? new Date(item.takenAt).toLocaleString("ms-MY")
            : "",
        "Sudah Diambil"
    ]);

    const escapeCSV = value =>
        '"' + String(value).replace(/"/g, '""') + '"';

    const csvContent = [
        headers,
        ...rows
    ].map(row =>
        row.map(escapeCSV).join(",")
    ).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csvContent],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "sejarah-pengambilan-ubat.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    alert("Fail CSV berjaya dieksport.");
}


// ============================================
// DYNAMIC DOSE TIME FIELDS
// ============================================

function updateDoseTimeFields(existingTimes = []) {

    const frequency = document.getElementById("inputFrequency").value;
    const container = document.getElementById("doseTimesContainer");
    const fields = document.getElementById("doseTimeFields");

    if (!container || !fields) return;

    let count = 1;

    if (frequency === "2 Kali Sehari") count = 2;
    if (frequency === "3 Kali Sehari") count = 3;

    container.classList.remove("hidden");

    const labels = [
        "Waktu Pertama",
        "Waktu Kedua",
        "Waktu Ketiga"
    ];

    fields.innerHTML = Array.from({ length: count }, (_, index) => `
        <div class="form-group">
            <label class="form-label">${labels[index]} *</label>
            <input
                class="dose-time-input"
                type="time"
                value="${escapeHtml(existingTimes[index] || "")}"
                required>
        </div>
    `).join("");
}


// ============================================
// DAPATKAN WAKTU PENGAMBILAN
// ============================================

function getDoseTimes() {

    return Array.from(
        document.querySelectorAll(".dose-time-input")
    )
    .map(input => input.value)
    .filter(Boolean);
}

// ============================================
// ADD MEDICINE
// ============================================


function openAddModal() {
    document.getElementById("modalTitle").textContent =
        "💊 Tambah Ubat Baru";

    document.getElementById("medForm").reset();
    document.getElementById("medId").value = "";

    updateDoseTimeFields();

    document.getElementById("medModal")
        .classList.remove("hidden");
}



// ============================================
// EDIT MEDICINE
// ============================================



// ============================================
// POPUP BUTIRAN UBAT
// ============================================

function openMedicineDetails(id) {

    const med = medicines.find(m => m.id === id);

    if (!med) return;

    const modal = document.getElementById("medicineDetailsModal");
    const content = document.getElementById("medicineDetailsContent");

    if (!modal || !content) return;

    modal.dataset.medicineId = med.id;

    const times = Array.isArray(med.times)
        ? med.times
        : (med.time ? [med.time] : []);

    const todayDate = today();

    const timeRows = times.length > 0
        ? times.map(time => {

            const doseTaken =
                getDoseStatus(med, todayDate, time) === "taken";

            return `
                <div class="dose-row">

                    <div class="dose-info">
                        <strong>⏰ ${formatTime(time)}</strong>

                        <div class="status">
                            ${doseTaken ? "✓ Sudah Diambil" : "⏳ Belum Diambil"}
                        </div>
                    </div>

                    <button
                        type="button"
                        class="take-btn ${doseTaken ? "undo" : ""}"
                        onclick="handleDetailsDose('${escapeHtml(med.id)}','${escapeHtml(time)}')">
                        ${doseTaken ? "↩ Batal" : "✓ Tanda Diambil"}
                    </button>

                </div>
            `;

        }).join("")
        : `
            <p>Tiada waktu pengambilan ditetapkan.</p>
        `;

    content.innerHTML = `

        <div class="details">

            <div>
                💊 Nama Ubat:
                <strong>${escapeHtml(med.name)}</strong>
            </div>

            <div>
                Dos:
                <strong>${escapeHtml(med.dosage)}</strong>
            </div>

            <div>
                Kekerapan:
                <strong>${escapeHtml(med.frequency || "-")}</strong>
            </div>

            <div>
                Arahan:
                ${escapeHtml(med.instruction || "Tiada Arahan Khas")}
            </div>

        </div>

        <hr>

        <h3>⏰ Masa Pengambilan</h3>

        <div class="dose-list">
            ${timeRows}
        </div>
    `;

    modal.classList.remove("hidden");
}


// ============================================
// TUTUP POPUP BUTIRAN UBAT
// ============================================

function closeMedicineDetails() {

    const modal = document.getElementById("medicineDetailsModal");

    if (!modal) return;

    modal.classList.add("hidden");
}



// ============================================
// KEMASKINI DOS DARI POPUP
// ============================================

function handleDetailsDose(id, time) {

    toggleDoseTaken(id, time);

    const modal = document.getElementById("medicineDetailsModal");

    if (modal) {
        modal.classList.add("hidden");
    }
}



// ============================================
// EDIT UBAT DARI POPUP
// ============================================

function editMedicineFromDetails() {

    const modal = document.getElementById("medicineDetailsModal");

    if (!modal) return;

    const id = modal.dataset.medicineId;

    closeMedicineDetails();

    openEditModal(id);
}


// ============================================
// PADAM UBAT DARI POPUP
// ============================================

function deleteMedicineFromDetails() {

    const modal = document.getElementById("medicineDetailsModal");

    if (!modal) return;

    const id = modal.dataset.medicineId;

    closeMedicineDetails();

    deleteMedicine(id);
}

function openEditModal(id) {
    const med = medicines.find(m => m.id === id);

    if (!med) return;

    document.getElementById("modalTitle").textContent =
        "✎ Kemaskini Rekod Ubat";

    document.getElementById("medId").value = med.id;
    document.getElementById("inputName").value = med.name;
    document.getElementById("inputDosage").value = med.dosage;
    document.getElementById("inputFrequency").value = med.frequency;
    document.getElementById("inputInstruction").value =
        med.instruction || "Tiada Arahan Khas";

    const existingTimes = Array.isArray(med.times)
        ? med.times
        : (med.time ? [med.time] : []);

    updateDoseTimeFields(existingTimes);

    document.getElementById("medModal")
        .classList.remove("hidden");
}

function closeModal() {
    document.getElementById("medModal")
        .classList.add("hidden");
}

// ============================================
// FORM SUBMIT
// ============================================

function handleFormSubmit(event) {
    event.preventDefault();

    const id = document.getElementById("medId").value;
    const name = document.getElementById("inputName").value.trim();
    const dosage = document.getElementById("inputDosage").value.trim();
    const frequency = document.getElementById("inputFrequency").value;
    const instruction = document.getElementById("inputInstruction").value;

    const times = getDoseTimes();

    if (!name || !dosage) return;

    const requiredCount =
        frequency === "2 Kali Sehari" ? 2 :
        frequency === "3 Kali Sehari" ? 3 : 1;

    if (times.length !== requiredCount) {
        showToast("Sila lengkapkan semua waktu pengambilan.");
        return;
    }

    if (id) {
        const index = medicines.findIndex(m => m.id === id);

        if (index !== -1) {
            medicines[index] = {
                ...medicines[index],
                name,
                dosage,
                frequency,
                instruction,
                times,
                time: times[0] || ""
            };
        }

    } else {
        medicines.push({
            id: "med_" + Date.now(),
            name,
            dosage,
            frequency,
            instruction,
            times,
            time: times[0] || "",
            lastTakenDate: null,
            notifiedDates: {}
        });
    }

    saveData();
    renderMedicines();
    closeModal();

    showToast("Rekod ubat berjaya disimpan.");
}

// ============================================
// DOSE STATUS V2
// ============================================


function getDoseStatus(med, date, time) {
    if (!med.doseStatus) {
        med.doseStatus = {};
    }

    const key = `${date}_${time}`;

    if (med.doseStatus[key]) {
        return med.doseStatus[key];
    }

    // Keserasian dengan rekod V1
    if (
        med.lastTakenDate === date &&
        med.time === time &&
        (!med.times || med.times.length <= 1)
    ) {
        return "taken";
    }

    return "pending";
}

function toggleDoseTaken(id, time) {
    const med = medicines.find(m => m.id === id);

    if (!med) return;

    if (!med.doseStatus) {
        med.doseStatus = {};
    }

    const date = today();
    const key = `${date}_${time}`;

    const currentStatus = getDoseStatus(med, date, time);

    if (currentStatus === "taken") {

        med.doseStatus[key] = "pending";

        // Batalkan rekod sejarah dos ini
        medicationHistory = medicationHistory.filter(h =>
            !(
                h.medicineId === med.id &&
                h.date === date &&
                h.scheduledTime === time
            )
        );

        saveHistory();

        showToast("Status dos dan rekod sejarah dibatalkan.");

    } else {

        med.doseStatus[key] = "taken";

        medicationHistory.push({
            id: "history_" + Date.now(),
            medicineId: med.id,
            medicineName: med.name,
            dosage: med.dosage,
            date: date,
            scheduledTime: time,
            takenAt: new Date().toISOString(),
            status: "taken"
        });

        saveHistory();

        showToast("Dos ubat ditandakan sudah diambil.");
    }

    saveData();
    renderMedicines();
}



// ============================================
// DELETE MEDICINE
// ============================================

function deleteMedicine(id) {
    const med = medicines.find(m => m.id === id);

    if (!med) return;

    if (confirm(`Padam rekod "${med.name}"?`)) {
        medicines = medicines.filter(m => m.id !== id);

        saveData();
        renderMedicines();

        showToast("Rekod ubat dipadam.");
    }
}




// ============================================
// ALARM CHECK V2
// ============================================

function checkAlarms() {
    const now = new Date();

    const currentMinutes =
        now.getHours() * 60 + now.getMinutes();

    const todayDate = today();

    medicines.forEach(med => {

        const times = Array.isArray(med.times)
            ? med.times
            : (med.time ? [med.time] : []);

        times.forEach(time => {

            if (!time) return;

            if (
                getDoseStatus(med, todayDate, time) === "taken"
            ) return;

            const parts = time.split(":");

            const medMinutes =
                Number(parts[0]) * 60 +
                Number(parts[1]);

            const diff = medMinutes - currentMinutes;

            if (diff >= 0 && diff <= 5) {

                if (!med.notifiedDates) {
                    med.notifiedDates = {};
                }

                const key = todayDate + "_" + time;

                if (!med.notifiedDates[key]) {

                    med.notifiedDates[key] = true;

                    saveData();

                    showAlarm(med, diff, time);
                }
            }
        });
    });
}

setInterval(checkAlarms, 10000);

// ============================================
// SHOW ALARM
// ============================================


function showAlarm(med, diff, time) {
    activeAlarm = med.id;

    const formattedTime = formatTime(time);

    let message = diff > 0
        ? `💊 ${med.name} — ${formattedTime}, ${diff} minit lagi`
        : `🚨 Masa ambil ${med.name} (${formattedTime}) sekarang!`;

    showToast(message);

    sendMedicineNotification(med, diff, time);
}



// ============================================
// NOTIFICATION PERMISSION
// ============================================

async function requestNotifications() {
    if (!("Notification" in window)) {
        showToast("Browser ini tidak menyokong notifikasi.");
        return;
    }

    try {
        const permission = await Notification.requestPermission();

        if (permission === "granted") {
            showToast("Notifikasi berjaya diaktifkan.");
        } else {
            showToast("Notifikasi belum dibenarkan.");
        }

    } catch (error) {
        console.error("Ralat notifikasi:", error);
    }
}



// ============================================
// SEND MEDICINE NOTIFICATION
// ============================================

function sendMedicineNotification(med, diffMin, time) {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.ready.then(registration => {

        const formattedTime = formatTime(time);

        const title = diffMin > 0
            ? `Peringatan Ubat: ${med.name}`
            : `Masa Ambil Ubat: ${med.name}`;

        const body = diffMin > 0
            ? `Dos: ${med.dosage} • ${formattedTime} • ${diffMin} minit lagi`
            : `Dos: ${med.dosage} • Waktu ${formattedTime} sekarang`;

        if (registration.active) {
            registration.active.postMessage({
                type: "MEDICINE_NOTIFICATION",
                title: title,
                body: body,
                medicineId: med.id,
                scheduledTime: time,
                tag: `medicine-${med.id}-${today()}-${time}`
            });
        }

    }).catch(error => {
        console.error("Gagal menghantar notifikasi PWA:", error);
    });
}

// ============================================
// TEST NOTIFICATION
// ============================================




// ============================================
// MANUAL INSTALL INSTRUCTIONS
// ============================================

function showInstallInstructions() {
    const ua = navigator.userAgent.toLowerCase();

    const ios = /iphone|ipad|ipod/.test(ua);

    const macSafari =
        /macintosh/.test(ua) &&
        /safari/.test(ua) &&
        !/chrome|crios|edgios/.test(ua);

    if (ios) {
        alert(
`📱 CARA INSTALL

1. Tekan Share / Kongsi
2. Pilih "Add to Home Screen"
3. Tekan "Add"

Kemudian buka aplikasi melalui ikon Peringatan Ubat di Home Screen.`
        );

        return;
    }

    if (macSafari) {
        alert(
`💻 CARA INSTALL

Pada Safari pilih:

File → Add to Dock

Kemudian buka aplikasi melalui Dock.`
        );

        return;
    }

    alert(
`📲 CARA INSTALL

Jika browser menyokong PWA:

1. Tekan Install / Pasang
2. Pilih Install App
3. Sahkan pemasangan

Jika pilihan Install belum muncul, cuba buka semula halaman selepas beberapa saat.`
    );
}


// ============================================
// TOAST
// ============================================

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;

    toast.classList.remove("hidden");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.add("hidden");
    }, 3000);
}


// ============================================
// ESCAPE HTML
// ============================================

function escapeHtml(value) {
    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


// ============================================
// FORMAT TIME
// ============================================

function formatTime(time) {
    if (!time) return "";

    const parts = time.split(":");

    let hour = Number(parts[0]);

    const minute = parts[1];

    const period = hour >= 12 ? "PM" : "AM";

    hour = hour % 12 || 12;

    return (
        String(hour).padStart(2, "0") +
        ":" +
        minute +
        " " +
        period
    );
}


// ============================================
// PWA INSTALL UX V2
// ============================================

(function () {
    let deferredInstallPrompt = null;

    const banner = document.getElementById("pwaInstallBanner");
    const installButton = document.getElementById("pwaInstallButton");
    const howButton = document.getElementById("pwaHowButton");
    const closeButton = document.getElementById("pwaCloseButton");
    const instructions = document.getElementById("pwaInstallInstructions");

    const androidInstructions =
        document.getElementById("pwaAndroidInstructions");

    const iosInstructions =
        document.getElementById("pwaIOSInstructions");

    const macInstructions =
        document.getElementById("pwaMacInstructions");

    if (!banner) return;


    // DETECT STANDALONE

    function isAppStandalone() {
        return (
            window.matchMedia("(display-mode: standalone)").matches ||
            window.navigator.standalone === true
        );
    }


    // DETECT DEVICE

    const ua = navigator.userAgent || "";

    const isIOS =
        /iPad|iPhone|iPod/.test(ua) ||
        (
            navigator.platform === "MacIntel" &&
            navigator.maxTouchPoints > 1
        );

    const isMacSafari =
        /Macintosh/.test(ua) &&
        /Safari/.test(ua) &&
        !/Chrome|CriOS|Edg/.test(ua);


    // SHOW BANNER

    function showBanner() {
        if (isAppStandalone()) return;

        if (localStorage.getItem("pwaInstallDismissed") === "true") {
            return;
        }

        banner.classList.add("show");
    }


    // CLOSE BANNER

    if (closeButton) {
        closeButton.addEventListener("click", function () {
            banner.classList.remove("show");

            localStorage.setItem(
                "pwaInstallDismissed",
                "true"
            );
        });
    }


    // HOW TO INSTALL

    if (howButton && instructions) {
        howButton.addEventListener("click", function () {
            instructions.style.display =
                instructions.style.display === "block"
                    ? "none"
                    : "block";
        });
    }


    // CHROME / EDGE INSTALL EVENT

    window.addEventListener("beforeinstallprompt", function (event) {
        event.preventDefault();

        deferredInstallPrompt = event;

        if (installButton) {
            installButton.style.display = "block";
        }

        if (androidInstructions) {
            androidInstructions.style.display = "block";
        }

        if (iosInstructions) {
            iosInstructions.style.display = "none";
        }

        if (macInstructions) {
            macInstructions.style.display = "none";
        }

        showBanner();
    });


    // INSTALL BUTTON

    if (installButton) {
        installButton.addEventListener("click", async function () {
            if (deferredInstallPrompt) {
                deferredInstallPrompt.prompt();

                try {
                    const result =
                        await deferredInstallPrompt.userChoice;

                    deferredInstallPrompt = null;

                    if (result.outcome === "accepted") {
                        banner.classList.remove("show");

                        localStorage.removeItem(
                            "pwaInstallDismissed"
                        );
                    }

                } catch (error) {
                    console.error("PWA install error:", error);
                }

                return;
            }


            // iOS

            if (isIOS) {
                if (androidInstructions) {
                    androidInstructions.style.display = "none";
                }

                if (iosInstructions) {
                    iosInstructions.style.display = "block";
                }

                if (macInstructions) {
                    macInstructions.style.display = "none";
                }

                if (instructions) {
                    instructions.style.display = "block";
                }

                return;
            }


            // macOS SAFARI

            if (isMacSafari) {
                if (androidInstructions) {
                    androidInstructions.style.display = "none";
                }

                if (iosInstructions) {
                    iosInstructions.style.display = "none";
                }

                if (macInstructions) {
                    macInstructions.style.display = "block";
                }

                if (instructions) {
                    instructions.style.display = "block";
                }

                return;
            }

            showInstallInstructions();
        });
    }


    // iOS

    if (isIOS && !isAppStandalone()) {
        if (installButton) {
            installButton.style.display = "block";
        }

        if (androidInstructions) {
            androidInstructions.style.display = "none";
        }

        if (iosInstructions) {
            iosInstructions.style.display = "block";
        }

        if (macInstructions) {
            macInstructions.style.display = "none";
        }

        showBanner();
    }


    // macOS SAFARI

    if (isMacSafari && !isAppStandalone()) {
        if (installButton) {
            installButton.style.display = "block";
        }

        if (androidInstructions) {
            androidInstructions.style.display = "none";
        }

        if (iosInstructions) {
            iosInstructions.style.display = "none";
        }

        if (macInstructions) {
            macInstructions.style.display = "block";
        }

        showBanner();
    }
// DEFAULT BROWSER INSTALL BANNER

if (!isAppStandalone() && !isIOS && !isMacSafari) {

    if (installButton) {
        installButton.style.display = "block";
    }

    if (androidInstructions) {
        androidInstructions.style.display = "block";
    }

    if (iosInstructions) {
        iosInstructions.style.display = "none";
    }

    if (macInstructions) {
        macInstructions.style.display = "none";
    }

    showBanner();
}

    // APP INrequestNotificationsTALLED

    window.addEventListener("appinstalled", function () {
        banner.classList.remove("show");

        localStorage.setItem(
            "pwaInstalled",
            "true"
        );
    });


    // HIDE IF ALREADY INSTALLED

    if (isAppStandalone()) {
        banner.classList.remove("show");
    }

})();


// ============================================
// RECEIVE NOTIFICATION ACTION
// ============================================

if ("serviceWorker" in navigator) {

    navigator.serviceWorker.addEventListener("message", event => {

        const data = event.data;

        if (!data || data.type !== "MEDICINE_NOTIFICATION_CLICK") {
            return;
        }

        if (data.action !== "taken") return;

        if (data.scheduledTime) {

            toggleDoseTaken(
                data.medicineId,
                data.scheduledTime
            );

        }

    });

}


// ============================================
// SERVICE WORKER
// ============================================

if ("serviceWorker" in navigator) {
    window.addEventListener("load", async function () {
        try {
            const registration =
                await navigator.serviceWorker.register("./sw.js");

            console.log(
                "PWA Service Worker aktif:",
                registration.scope
            );

            registration.update();


            // AUTO UPDATE CHECK

            registration.addEventListener("updatefound", function () {
                const newWorker = registration.installing;

                if (!newWorker) return;

                newWorker.addEventListener("statechange", function () {
                    if (
                        newWorker.state === "installed" &&
                        navigator.serviceWorker.controller
                    ) {
                        newWorker.postMessage({
                            type: "SKIP_WAITING"
                        });
                    }
                });
            });

        } catch (error) {
            console.error(
                "Service Worker gagal:",
                error
            );
        }
    });
}


// ============================================
// INITIALIZE APPLICATION
// ============================================

loadData();

renderMedicines();

setTimeout(checkAlarms, 1500);


// ============================================
// BACKUP DATA UBAT
// ============================================

function backupData() {

    const backup = {
    appName: "Peringatan Ubat Anda",
    backupVersion: 1,
    backupDate: new Date().toISOString(),
    medicines: medicines,
    medicationHistory: medicationHistory
};

    const jsonData = JSON.stringify(backup, null, 2);

    const blob = new Blob([jsonData], {
        type: "application/json"
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "backup-peringatan-ubat-" +
        new Date().toISOString().slice(0, 10) + ".json";

    document.body.appendChild(link);
    link.click();

    localStorage.setItem(
    "perubatan_last_backup_date_v1",
    new Date().toISOString()
);

updateBackupReminder();
updateBackupStatus();

    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    alert("Backup data berjaya dimuat turun!");
}


// ============================================
// RESTORE DATA UBAT - PROTECTED VERSION
// ============================================

function restoreData(event) {

    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = function(e) {

        try {

            const backup = JSON.parse(e.target.result);

            // SEMAK STRUKTUR DAN VERSI BACKUP
if (
    !backup ||
    backup.appName !== "Peringatan Ubat Anda" ||
    !Array.isArray(backup.medicines) ||
    !Array.isArray(backup.medicationHistory)
) {
    throw new Error("Struktur fail backup tidak sah.");
}

// SEMAK VERSI BACKUP
if (
    backup.backupVersion !== undefined &&
    backup.backupVersion !== 1
) {
    throw new Error(
        "Versi backup tidak disokong oleh aplikasi ini."
    );
}

            // SEMAK SETIAP REKOD UBAT
            const validMedicines = backup.medicines.every(med =>
                med &&
                typeof med === "object" &&
                !Array.isArray(med) &&
                med.id !== undefined &&
                typeof med.name === "string" &&
                (
                    Array.isArray(med.times) ||
                    typeof med.time === "string" ||
                    med.frequency === "Mengikut Keperluan (PRN)"
                )
            );

            if (!validMedicines) {
                throw new Error("Rekod ubat dalam fail backup tidak sah.");
            }

            // SEMAK SEJARAH PENGAMBILAN
            const validHistory = backup.medicationHistory.every(item =>
                item &&
                typeof item === "object" &&
                !Array.isArray(item) &&
                item.id !== undefined
            );

            if (!validHistory) {
                throw new Error("Rekod sejarah dalam fail backup tidak sah.");
            }

            // TARIKH BACKUP
const backupDate = backup.backupDate
    ? new Date(backup.backupDate)
    : null;

const backupDateText =
    backupDate && !Number.isNaN(backupDate.getTime())
        ? backupDate.toLocaleString("ms-MY")
        : "Tidak diketahui";

// PENGESAHAN SEBELUM RESTORE
const confirmation = confirm(
    "Fail backup disahkan sah.\n\n" +
    "Tarikh backup: " + backupDateText +
    "\nJumlah ubat: " + backup.medicines.length +
    "\nJumlah sejarah: " + backup.medicationHistory.length +
    "\n\nRestore akan menggantikan semua data semasa. Teruskan?"
);

if (!confirmation) return;

            // SIMPAN DATA ASAL UNTUK PERLINDUNGAN
            const oldMedicines = medicines;
            const oldHistory = medicationHistory;

            try {

                medicines = backup.medicines;
                medicationHistory = backup.medicationHistory;

                saveData();
                saveHistory();

                renderMedicines();

                alert("Data berjaya dipulihkan!");

            } catch (error) {

                medicines = oldMedicines;
                medicationHistory = oldHistory;

                saveData();
                saveHistory();

                renderMedicines();

                throw error;
            }

        } catch (error) {

            alert("Restore gagal: " + error.message);

            console.error("Restore error:", error);

        } finally {

            event.target.value = "";

        }

    };

    reader.onerror = function() {

        alert("Fail backup gagal dibaca.");

        event.target.value = "";

    };

    reader.readAsText(file);

}
// ============================================
// AUTO BACKUP REMINDER
// ============================================

function updateBackupReminder() {

    const reminder = document.getElementById("backupReminder");
    const reminderText = document.getElementById("backupReminderText");

    if (!reminder || !reminderText) return;

    const lastBackup = localStorage.getItem(
        "perubatan_last_backup_date_v1"
    );

    // BELUM PERNAH BUAT BACKUP
    if (!lastBackup) {

        reminder.classList.remove("hidden");

        reminderText.textContent =
            "Anda belum pernah membuat backup. Sila backup data ubat anda.";

        return;
    }

    const backupDate = new Date(lastBackup);

    // TARIKH BACKUP TIDAK SAH
    if (Number.isNaN(backupDate.getTime())) {

        reminder.classList.remove("hidden");

        reminderText.textContent =
            "Tarikh backup tidak sah. Sila buat backup baharu.";

        return;
    }

    const daysSinceBackup = Math.floor(
        (Date.now() - backupDate.getTime()) /
        (1000 * 60 * 60 * 24)
    );

    // BACKUP SUDAH 7 HARI ATAU LEBIH
    if (daysSinceBackup >= 7) {

        reminder.classList.remove("hidden");

        reminderText.textContent =
            "Backup terakhir sudah " + daysSinceBackup +
            " hari. Sila buat backup terkini.";

    } else {

        reminder.classList.add("hidden");

    }
}

// PAPARKAN PERINGATAN
updateBackupReminder();
// ============================================
// PAPAR STATUS BACKUP TERAKHIR
// ============================================

function updateBackupStatus() {

    const status = document.getElementById("backupStatus");

    if (!status) return;

    const lastBackup = localStorage.getItem(
        "perubatan_last_backup_date_v1"
    );

    if (!lastBackup) {

        status.textContent = "💾 Belum ada rekod backup.";

        return;
    }

    const backupDate = new Date(lastBackup);

    if (Number.isNaN(backupDate.getTime())) {

        status.textContent = "⚠️ Tarikh backup tidak sah.";

        return;
    }

    const formattedDate = backupDate.toLocaleString("ms-MY", {
        dateStyle: "long",
        timeStyle: "short"
    });

    status.textContent =
        "💾 Backup terakhir: " + formattedDate;
}

// PAPARKAN STATUS BACKUP
updateBackupStatus();