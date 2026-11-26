const STORAGE_KEY = "peringatan_ubat_data_v3";
const DISMISS_KEY = "peringatan_ubat_install_dismissed";

let medicines = [];
let deferredPrompt = null;
let activeAlarm = null;
let toastTimer = null;


// ============================================
// STORAGE
// ============================================

function loadData() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        medicines = data ? JSON.parse(data) : [];
    } catch (error) {
        medicines = [];
        console.error("Gagal membaca data:", error);
    }
}

function saveData() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(medicines)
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

function renderMedicines() {
    const container = document.getElementById("medicineList");
    const empty = document.getElementById("emptyState");
    const searchInput = document.getElementById("searchInput");
    const filterInput = document.getElementById("filterStatus");

    if (!container || !empty || !searchInput || !filterInput) {
        return;
    }

    const search = searchInput.value.toLowerCase().trim();
    const filter = filterInput.value;
    const todayDate = today();

    let list = medicines.filter(med => {
        const nameMatch = String(med.name || "")
            .toLowerCase()
            .includes(search);

        const taken = med.lastTakenDate === todayDate;

        if (filter === "taken") {
            return nameMatch && taken;
        }

        if (filter === "pending") {
            return nameMatch && !taken;
        }

        return nameMatch;
    });

    list.sort((a, b) => (a.time || "").localeCompare(b.time || ""));

    const takenCount = medicines.filter(
        m => m.lastTakenDate === todayDate
    ).length;

    document.getElementById("statTotal").textContent = medicines.length;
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
        const taken = med.lastTakenDate === todayDate;

        return `
<div class="medicine ${taken ? "taken" : ""}">

    <div class="med-head">

        <div>
            <div class="med-name">
                ${escapeHtml(med.name)}
            </div>

            <div class="badge">
                ${escapeHtml(med.frequency)}
            </div>
        </div>

        <div class="status">
            ${taken ? "✓ Sudah Diambil" : "⏰ Belum Diambil"}
        </div>

    </div>

    <div class="details">

        <div>
            💊 Dos:
            <strong>${escapeHtml(med.dosage)}</strong>
        </div>

        <div>
            ⏰ Waktu:
            <strong class="time">${formatTime(med.time)}</strong>
        </div>

        <div>
            ℹ️ Arahan:
            ${escapeHtml(med.instruction || "Tiada Arahan Khas")}
        </div>

    </div>

    <div class="actions">

        <button
            class="take-btn ${taken ? "undo" : ""}"
            onclick="toggleTaken('${med.id}')">

            ${taken ? "↩ Batal Status" : "✓ Tanda Diambil"}

        </button>

        <button
            class="icon-btn"
            title="Edit"
            onclick="openEditModal('${med.id}')">
            ✎
        </button>

        <button
            class="icon-btn"
            title="Padam"
            onclick="deleteMedicine('${med.id}')">
            🗑
        </button>

    </div>

</div>
`;
    }).join("");
}


// ============================================
// ADD MEDICINE
// ============================================

function openAddModal() {
    document.getElementById("modalTitle").textContent =
        "💊 Tambah Ubat Baru";

    document.getElementById("medForm").reset();
    document.getElementById("medId").value = "";

    document.getElementById("medModal")
        .classList.remove("hidden");
}


// ============================================
// EDIT MEDICINE
// ============================================

function openEditModal(id) {
    const med = medicines.find(m => m.id === id);

    if (!med) return;

    document.getElementById("modalTitle").textContent =
        "✎ Kemaskini Rekod Ubat";

    document.getElementById("medId").value = med.id;
    document.getElementById("inputName").value = med.name;
    document.getElementById("inputDosage").value = med.dosage;
    document.getElementById("inputTime").value = med.time;
    document.getElementById("inputFrequency").value = med.frequency;
    document.getElementById("inputInstruction").value =
        med.instruction || "Tiada Arahan Khas";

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

    const name = document.getElementById("inputName")
        .value.trim();

    const dosage = document.getElementById("inputDosage")
        .value.trim();

    const time = document.getElementById("inputTime").value;

    const frequency = document.getElementById("inputFrequency").value;

    const instruction =
        document.getElementById("inputInstruction").value;

    if (!name || !dosage || !time) return;

    if (id) {
        const index = medicines.findIndex(m => m.id === id);

        if (index !== -1) {
            medicines[index] = {
                ...medicines[index],
                name,
                dosage,
                time,
                frequency,
                instruction
            };
        }

    } else {
        medicines.push({
            id: "med_" + Date.now(),
            name,
            dosage,
            time,
            frequency,
            instruction,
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
// TOGGLE TAKEN
// ============================================

function toggleTaken(id) {
    const med = medicines.find(m => m.id === id);

    if (!med) return;

    const current = today();

    if (med.lastTakenDate === current) {
        med.lastTakenDate = null;

        showToast("Status pengambilan dibatalkan.");

    } else {
        med.lastTakenDate = current;

        showToast("Ubat ditandakan sudah diambil.");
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
// ALARM CHECK
// ============================================

function checkAlarms() {
    const now = new Date();

    const currentMinutes =
        now.getHours() * 60 + now.getMinutes();

    const todayDate = today();

    medicines.forEach(med => {
        if (med.lastTakenDate === todayDate) return;
        if (!med.time) return;

        const parts = med.time.split(":");

        const medMinutes =
            Number(parts[0]) * 60 +
            Number(parts[1]);

        const diff = medMinutes - currentMinutes;

        if (diff >= 0 && diff <= 5) {
            if (!med.notifiedDates) {
                med.notifiedDates = {};
            }

            const key = todayDate + "_" + med.time;

            if (!med.notifiedDates[key]) {
                med.notifiedDates[key] = true;

                saveData();
                showAlarm(med, diff);
            }
        }
    });
}

setInterval(checkAlarms, 10000);


// ============================================
// SHOW ALARM
// ============================================

function showAlarm(med, diff) {
    activeAlarm = med.id;

    let message = diff > 0
        ? `💊 ${med.name} — ${diff} minit lagi`
        : `🚨 Masa ambil ${med.name} sekarang!`;

    showToast(message);

    sendMedicineNotification(med, diff);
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

function sendMedicineNotification(med, diffMin) {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.ready.then(registration => {
        const title = diffMin > 0
            ? `Peringatan Ubat: ${med.name}`
            : `Masa Ambil Ubat: ${med.name}`;

        const body = diffMin > 0
            ? `Dos: ${med.dosage} • ${diffMin} minit lagi`
            : `Dos: ${med.dosage} • Waktu pengambilan sekarang`;

        if (registration.active) {
            registration.active.postMessage({
                type: "MEDICINE_NOTIFICATION",
                title: title,
                body: body,
                medicineId: med.id,
                tag: `medicine-${med.id}-${new Date().toISOString().split("T")[0]}-${med.time}`
            });
        }

    }).catch(error => {
        console.error("Gagal menghantar notifikasi PWA:", error);
    });
}


// ============================================
// TEST NOTIFICATION
// ============================================

function testMedicineNotification() {
    if (!("Notification" in window)) {
        showToast("Browser tidak menyokong notifikasi.");
        return;
    }

    if (Notification.permission !== "granted") {
        showToast("Sila aktifkan notifikasi dahulu.");
        requestNotifications();
        return;
    }

    const testMedicine = {
        id: "test-notification",
        name: "Ujian Peringatan Ubat",
        dosage: "1 biji",
        time: "Sekarang"
    };

    sendMedicineNotification(testMedicine, 5);

    showToast("Notifikasi ujian telah dihantar 🔔");
}


// ============================================
// TEST BUTTON
// ============================================

window.addEventListener("load", function () {
    const testButton = document.createElement("button");

    testButton.innerHTML = "🔔 Test Notifikasi";

    testButton.onclick = testMedicineNotification;

    testButton.style.position = "fixed";
    testButton.style.bottom = "20px";
    testButton.style.left = "20px";
    testButton.style.zIndex = "99999";
    testButton.style.padding = "12px 16px";
    testButton.style.border = "none";
    testButton.style.borderRadius = "12px";
    testButton.style.background = "#7f1d1d";
    testButton.style.color = "white";
    testButton.style.fontSize = "14px";
    testButton.style.fontWeight = "600";
    testButton.style.boxShadow = "0 4px 12px rgba(0,0,0,0.25)";

    document.body.appendChild(testButton);
});


// ============================================
// PWA INSTALL - OLD BANNER
// ============================================

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();

    deferredPrompt = event;

    showInstallBanner();
});


function isStandalone() {
    return (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true
    );
}


function showInstallBanner() {
    if (isStandalone()) return;

    if (localStorage.getItem(DISMISS_KEY) === "true") return;

    const banner = document.getElementById("installBanner");

    if (banner) {
        banner.classList.remove("hidden");
    }
}


function hideInstallBanner() {
    const banner = document.getElementById("installBanner");

    if (banner) {
        banner.classList.add("hidden");
    }
}


async function installPWA() {
    if (!deferredPrompt) {
        showInstallInstructions();
        return;
    }

    deferredPrompt.prompt();

    try {
        await deferredPrompt.userChoice;
    } catch (error) {
        console.error("PWA install error:", error);
    }

    deferredPrompt = null;

    hideInstallBanner();
}


window.addEventListener("appinstalled", () => {
    hideInstallBanner();

    localStorage.removeItem(DISMISS_KEY);

    showToast("Peringatan Ubat telah dipasang!");
});


function dismissInstallBanner() {
    localStorage.setItem(DISMISS_KEY, "true");

    hideInstallBanner();
}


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


    // APP INSTALLED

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


// Tunjuk install banner lama jika belum dipasang

setTimeout(function () {
    if (!isStandalone()) {
        showInstallBanner();
    }
}, 1500);
