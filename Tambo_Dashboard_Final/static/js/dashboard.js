let currentCanal = "all";
let showAllTopProducts = false;
let cachedTopProducts = [];
let cachedStoreTable = [];

let trendChartInstance = null;
let paymentChartInstance = null;
let clientChartInstance = null;
let filtersInitialized = false;

document.addEventListener("DOMContentLoaded", () => {
    lucide.createIcons();
    fetchDashboardData();
});

function setCanal(canal) {
    currentCanal = canal;
    document.querySelectorAll(".canal-btn").forEach(btn => {
        btn.classList.remove("active");
        btn.classList.add("text-slate-600");
    });
    const activeBtn = document.getElementById(`canal-${canal}`);
    if (activeBtn) {
        activeBtn.classList.add("active");
        activeBtn.classList.remove("text-slate-600");
    }
    applyFilters();
}

function applyFilters() {
    return fetchDashboardData();
}

async function syncDashboard() {
    if (await applyFilters()) {
        triggerSyncToast();
    }
}

function getFilterQueryString() {
    const periodo = document.getElementById("filter-periodo").value;
    const tienda = document.getElementById("filter-tienda").value;
    const categoria = document.getElementById("filter-categoria").value;

    const params = new URLSearchParams({
        periodo: periodo,
        tienda: tienda,
        categoria: categoria,
        canal: currentCanal
    });
    return params.toString();
}

function downloadStyledExcel() {
    const qs = getFilterQueryString();
    window.location.href = `/api/export_excel?${qs}`;
}

async function fetchDashboardData() {
    const qs = getFilterQueryString();

    try {
        const res = await fetch(`/api/dashboard?${qs}`);
        if (!res.ok) {
            throw new Error(`La solicitud falló (${res.status})`);
        }
        const data = await res.json();

        // Verificar si el usuario ya colocó `tambo_datamart.db`
        const alertBox = document.getElementById("missing-db-alert");
        const errorBox = document.getElementById("dashboard-error-alert");
        const statusText = document.getElementById("sidebar-status-text");
        const syncTime = document.getElementById("sidebar-sync-time");
        const dbDot = document.getElementById("sidebar-db-dot");
        const statusDot = document.getElementById("sidebar-status-dot");
        const headerDbLabel = document.getElementById("header-db-label");

        errorBox.classList.add("hidden");
        if (data.db_status && !data.db_status.connected) {
            alertBox.classList.remove("hidden");
            statusText.textContent = "Esperando base .db";
            syncTime.textContent = "Coloca tambo_datamart.db";
            dbDot.className = "w-2 h-2 rounded-full bg-amber-400";
            statusDot.className = "w-2.5 h-2.5 rounded-full bg-amber-400";
        } else {
            alertBox.classList.add("hidden");
            statusText.textContent = "Datos actualizados";
            syncTime.textContent = data.db_status ? data.db_status.filename : "tambo_datamart.db";
            headerDbLabel.textContent = `Última consulta: ${new Date().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`;
            dbDot.className = "w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]";
            statusDot.className = "w-2.5 h-2.5 rounded-full bg-emerald-400";

            if (!filtersInitialized && data.kpis.transacciones > 0) {
                populateFilterDropdowns(data.filtros_disponibles);
                filtersInitialized = true;
            }
        }

        updateKPIs(data.kpis);
        renderTrendChart(data.tendencia_mensual);
        cachedTopProducts = data.top_productos || [];
        renderTopProducts();
        renderPaymentDonut(data.metodos_pago, data.kpis.transacciones);
        renderClientDonut(data.segmentacion_clientes);
        cachedStoreTable = data.tiendas_rendimiento || [];
        renderStoreTable(cachedStoreTable);
        renderETLSchema(data.etl_info);
        lucide.createIcons();
        return true;
    } catch (err) {
        console.error("Error cargando datos del Data Mart:", err);
        const errorBox = document.getElementById("dashboard-error-alert");
        const statusText = document.getElementById("sidebar-status-text");
        const syncTime = document.getElementById("sidebar-sync-time");
        const dbDot = document.getElementById("sidebar-db-dot");
        const statusDot = document.getElementById("sidebar-status-dot");
        errorBox.textContent = "No se pudieron cargar los datos. Revisa la conexión y vuelve a sincronizar.";
        errorBox.classList.remove("hidden");
        statusText.textContent = "Error al cargar los datos";
        syncTime.textContent = "Vuelve a sincronizar";
        dbDot.className = "w-2 h-2 rounded-full bg-rose-400";
        statusDot.className = "w-2.5 h-2.5 rounded-full bg-rose-400";
        return false;
    }
}

function populateFilterDropdowns(filtros) {
    const tiendaSelect = document.getElementById("filter-tienda");
    const catSelect = document.getElementById("filter-categoria");

    tiendaSelect.innerHTML = '<option value="all">Todas las tiendas</option>';
    catSelect.innerHTML = '<option value="all">Todas las categorías</option>';

    if (filtros.distritos && filtros.distritos.length > 0) {
        const optGroupDist = document.createElement("optgroup");
        optGroupDist.label = "Por Distrito";
        filtros.distritos.forEach(d => {
            const opt = document.createElement("option");
            opt.value = d;
            opt.textContent = `Distrito: ${d}`;
            optGroupDist.appendChild(opt);
        });
        tiendaSelect.appendChild(optGroupDist);
    }

    if (filtros.tiendas && filtros.tiendas.length > 0) {
        const optGroupStore = document.createElement("optgroup");
        optGroupStore.label = "Por Local Tambo+";
        filtros.tiendas.forEach(t => {
            const opt = document.createElement("option");
            opt.value = t;
            opt.textContent = t;
            optGroupStore.appendChild(opt);
        });
        tiendaSelect.appendChild(optGroupStore);
    }

    if (filtros.categorias && filtros.categorias.length > 0) {
        filtros.categorias.forEach(c => {
            const opt = document.createElement("option");
            opt.value = c;
            opt.textContent = c;
            catSelect.appendChild(opt);
        });
    }
}

function formatSoles(amount) {
    return "S/. " + Number(amount).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function updateKPIs(kpis) {
    document.getElementById("kpi-ingresos").textContent = formatSoles(kpis.ingresos_totales);
    document.getElementById("chart-total-label").textContent = formatSoles(kpis.ingresos_totales);
    document.getElementById("kpi-unidades").textContent = Number(kpis.unidades_vendidas).toLocaleString("en-US");
    document.getElementById("kpi-tx-sub").textContent = `unidades / ${Number(kpis.transacciones).toLocaleString("en-US")} ventas`;
    document.getElementById("kpi-ticket").textContent = formatSoles(kpis.ticket_promedio);
    document.getElementById("kpi-categoria").textContent = kpis.categoria_principal;
    document.getElementById("kpi-categoria-pct").textContent = `${kpis.categoria_pct}% de las ventas`;
}

function renderTrendChart(tendencia) {
    const ctx = document.getElementById("trendChart").getContext("2d");
    if (trendChartInstance) {
        trendChartInstance.destroy();
    }

    const d2025 = tendencia.data_2025;
    const d2026 = tendencia.data_2026;
    const dTotal = tendencia.data_total;

    trendChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
            labels: tendencia.labels,
            datasets: [
                {
                    type: "line",
                    label: "Tendencia Global (S/.)",
                    data: dTotal,
                    borderColor: "#5B1456",
                    backgroundColor: "#FFFFFF",
                    borderWidth: 2.2,
                    pointBackgroundColor: "#FFFFFF",
                    pointBorderColor: "#5B1456",
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    tension: 0.3,
                    order: 1
                },
                {
                    type: "bar",
                    label: "2025",
                    data: d2025,
                    backgroundColor: "#DCC3E2",
                    hoverBackgroundColor: "#C59FD0",
                    borderRadius: 6,
                    barPercentage: 0.65,
                    categoryPercentage: 0.7,
                    order: 2
                },
                {
                    type: "bar",
                    label: "2026",
                    data: d2026,
                    backgroundColor: "#FFCC00",
                    hoverBackgroundColor: "#F59E0B",
                    borderRadius: 6,
                    barPercentage: 0.65,
                    categoryPercentage: 0.7,
                    order: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#3D0C3A",
                    titleFont: { family: "Plus Jakarta Sans", size: 12, weight: "bold" },
                    bodyFont: { family: "Plus Jakarta Sans", size: 11 },
                    padding: 10,
                    cornerRadius: 10,
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: S/. ${Number(context.raw).toFixed(2)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: "#94A3B8", font: { family: "Plus Jakarta Sans", size: 10, weight: "600" } }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false, dash: [4, 4] },
                    grid: { color: "#F1F5F9" },
                    ticks: {
                        color: "#94A3B8",
                        font: { family: "Plus Jakarta Sans", size: 10, weight: "600" },
                        callback: function(value) {
                            if (value >= 1000) return "S/. " + (value / 1000).toFixed(1) + "K";
                            return "S/. " + value;
                        }
                    }
                }
            }
        }
    });
}

function toggleTopProductsModal() {
    showAllTopProducts = !showAllTopProducts;
    document.getElementById("btn-ver-detalle-text").textContent = showAllTopProducts ? "Ver Top 5" : "Ver detalle";
    renderTopProducts();
}

function renderTopProducts() {
    const container = document.getElementById("top-productos-container");
    container.innerHTML = "";
    const items = showAllTopProducts ? cachedTopProducts.slice(0, 10) : cachedTopProducts.slice(0, 5);
    const maxVal = items.length > 0 ? items[0].importe : 1;

    items.forEach((item, index) => {
        const pct = Math.max(12, Math.round((item.importe / maxVal) * 100));
        const numStr = String(index + 1).padStart(2, "0");
        const row = document.createElement("div");
        row.className = "flex items-center gap-3";
        row.innerHTML = `
            <span class="text-[11px] font-bold text-slate-400 w-5 shrink-0">${numStr}</span>
            <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between text-xs mb-1.5">
                    <span class="font-semibold text-slate-700 truncate">${item.producto}</span>
                    <span class="font-extrabold text-slate-900 ml-2 shrink-0">${formatSoles(item.importe)}</span>
                </div>
                <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-[#5B1456] to-[#9333EA] transition-all duration-500" style="width: ${pct}%"></div>
                </div>
            </div>
        `;
        container.appendChild(row);
    });
}

function renderPaymentDonut(pagos, totalTx) {
    document.getElementById("donut-ventas-count").textContent = Number(totalTx).toLocaleString("en-US");
    const colors = ["#6B1D65", "#FFCC00", "#10B981"];
    const labels = pagos.map(p => p.metodo);
    const values = pagos.map(p => p.cantidad);

    const ctx = document.getElementById("paymentChart").getContext("2d");
    if (paymentChartInstance) paymentChartInstance.destroy();

    paymentChartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: labels,
            datasets: [{ data: values, backgroundColor: colors, borderWidth: 0, cutout: "74%" }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } }
        }
    });

    const legendEl = document.getElementById("payment-legend");
    legendEl.innerHTML = "";
    pagos.forEach((p, i) => {
        legendEl.innerHTML += `
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-1.5 truncate">
                    <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${colors[i % colors.length]}"></span>
                    <span class="text-slate-500 truncate">${p.metodo}</span>
                </div>
                <span class="font-extrabold text-slate-800 ml-1">${p.porcentaje}%</span>
            </div>
        `;
    });
}

function renderClientDonut(segData) {
    document.getElementById("donut-clientes-count").textContent = Number(segData.total_clientes).toLocaleString("en-US");
    const colors = ["#5B1456", "#FFCC00", "#F43F5E"];
    const segs = segData.segmentos || [];

    const ctx = document.getElementById("clientChart").getContext("2d");
    if (clientChartInstance) clientChartInstance.destroy();

    clientChartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: segs.map(s => s.tipo),
            datasets: [{ data: segs.map(s => s.cantidad), backgroundColor: colors, borderWidth: 0, cutout: "74%" }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } }
        }
    });

    const legendEl = document.getElementById("client-legend");
    legendEl.innerHTML = "";
    segs.forEach((s, i) => {
        legendEl.innerHTML += `
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-1.5 truncate">
                    <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${colors[i % colors.length]}"></span>
                    <span class="text-slate-500 truncate">${s.tipo}</span>
                </div>
                <span class="font-extrabold text-slate-800 ml-1">${s.porcentaje}%</span>
            </div>
        `;
    });
}

function renderStoreTable(stores) {
    const tbody = document.getElementById("tiendas-tbody");
    tbody.innerHTML = "";

    stores.forEach((st, idx) => {
        const tr = document.createElement("tr");
        tr.className = "hover:bg-slate-50/80 transition";
        tr.innerHTML = `
            <td class="py-3.5 px-3 font-bold text-slate-800 flex items-center gap-2.5">
                <span class="w-7 h-7 rounded-lg bg-purple-100/70 text-tambo-dark font-extrabold text-[11px] flex items-center justify-center shrink-0">
                    T${idx + 1}
                </span>
                <span>${st.tienda}</span>
            </td>
            <td class="py-3.5 px-3 text-slate-500 font-medium">${st.distrito}</td>
            <td class="py-3.5 px-3 font-extrabold text-slate-900">${formatSoles(st.ingresos)}</td>
            <td class="py-3.5 px-3 font-semibold text-slate-700">${st.unidades} uds.</td>
            <td class="py-3.5 px-3 text-slate-600 font-medium">${formatSoles(st.ticket_promedio)}</td>
            <td class="py-3.5 px-3 font-semibold text-slate-700">${Number(st.transacciones).toLocaleString("es-PE")}</td>
        `;
        tbody.appendChild(tr);
    });
}

function filterStoreTable() {
    const q = document.getElementById("search-tienda-input").value.toLowerCase().trim();
    if (!q) {
        renderStoreTable(cachedStoreTable);
        return;
    }
    const filtered = cachedStoreTable.filter(
        st => st.tienda.toLowerCase().includes(q) || st.distrito.toLowerCase().includes(q)
    );
    renderStoreTable(filtered);
}

function renderETLSchema(etlInfo) {
    if (!etlInfo) return;
    document.getElementById("etl-db-name").textContent = etlInfo.db_name || "tambo_datamart.db";
    const grid = document.getElementById("etl-schema-grid");
    grid.innerHTML = "";
    (etlInfo.objetos_esquema || []).forEach(obj => {
        const isView = obj.tipo === "VIEW" || obj.nombre.startsWith("vw_");
        grid.innerHTML += `
            <div class="p-3.5 rounded-xl border ${isView ? 'border-purple-200 bg-purple-50/40' : 'border-slate-200 bg-slate-50/60'} flex flex-col justify-between">
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${isView ? 'bg-purple-200 text-purple-900' : 'bg-slate-200 text-slate-700'}">${obj.tipo}</span>
                    <span class="text-xs font-extrabold text-emerald-600">${obj.registros} filas</span>
                </div>
                <p class="text-xs font-bold text-slate-800 truncate mt-1">${obj.nombre}</p>
            </div>
        `;
    });
}

function switchTab(tab) {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    const activeNav = document.getElementById(`nav-${tab}`);
    if (activeNav) activeNav.classList.add("active");

    const titleEl = document.getElementById("header-title");
    const subEl = document.getElementById("header-subtitle");
    const etlSection = document.getElementById("etl-panel-section");
    const mainGrid = document.getElementById("main-dashboard-grid");
    const storesSection = document.getElementById("stores-table-section");

    if (tab === "etl") {
        subEl.textContent = "SINCRONIZACIÓN Y PIPELINE";
        titleEl.textContent = "Centro de sincronización ETL";
        etlSection.classList.remove("hidden");
        mainGrid.classList.remove("hidden");
        storesSection.classList.remove("hidden");
    } else if (tab === "tiendas") {
        subEl.textContent = "OPERACIONES EN LIMA Y CALLAO";
        titleEl.textContent = "Red de tiendas y locales Tambo+";
        etlSection.classList.add("hidden");
        mainGrid.classList.add("hidden");
        storesSection.classList.remove("hidden");
    } else if (tab === "rotacion") {
        subEl.textContent = "CATÁLOGO COMERCIAL";
        titleEl.textContent = "Rotación de productos y categorías";
        etlSection.classList.add("hidden");
        mainGrid.classList.remove("hidden");
        showAllTopProducts = true;
        renderTopProducts();
    } else if (tab === "clientes") {
        subEl.textContent = "PERFILAMIENTO DEMOGRÁFICO";
        titleEl.textContent = "Análisis y segmentación de clientes";
        etlSection.classList.add("hidden");
        mainGrid.classList.remove("hidden");
    } else {
        subEl.textContent = "Bienvenida de nuevo, Carla";
        titleEl.textContent = "Panel de inteligencia comercial";
        etlSection.classList.add("hidden");
        mainGrid.classList.remove("hidden");
        storesSection.classList.remove("hidden");
    }
}

let toastTimeout = null;
function triggerSyncToast(customMsg) {
    const toast = document.getElementById("etl-toast");
    const msg = document.getElementById("etl-toast-msg");
    if (customMsg) {
        msg.innerHTML = customMsg;
    } else {
        msg.innerHTML = 'Sincronizado con <strong class="text-tambo-yellow">tambo_datamart.db</strong> con éxito.';
    }
    toast.classList.remove("opacity-0", "pointer-events-none", "translate-y-3");
    toast.classList.add("opacity-100", "translate-y-0");
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(hideToast, 4500);
}

function hideToast() {
    const toast = document.getElementById("etl-toast");
    toast.classList.add("opacity-0", "pointer-events-none", "translate-y-3");
    toast.classList.remove("opacity-100", "translate-y-0");
}
