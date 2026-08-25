/**
 * ApexSales - Enterprise Real-Time Analytics Dashboard
 * Connected to Supabase REST API (Project Ref: bfusywzxtbpxuznwidjz)
 */

const SUPABASE_URL = 'https://bfusywzxtbpxuznwidjz.supabase.co/rest/v1/';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJmdXN5d3p4dGJweHV6bndpZGp6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MTM2MjgsImV4cCI6MjA5OTA4OTYyOH0.YqFPVgoJsvDHuZYLNltcMb5-Z8We2E6yaacMOHClLeA';

const headers = {
  'apikey': ANON_KEY,
  'Authorization': `Bearer ${ANON_KEY}`,
  'Accept': 'application/json',
  'Accept-Profile': 'public'
};

// Application State
const state = {
  rawOrders: [],
  rawProducts: [],
  rawUsers: [],
  joinedOrders: [],
  filteredOrders: [],
  
  // Lookup Maps
  productMap: new Map(),
  userMap: new Map(),
  
  // Table State
  currentPage: 1,
  rowsPerPage: 25,
  sortColumn: 'order_date_time',
  sortDirection: 'desc',
  searchQuery: '',
  
  // Preferred Date Filters
  presetMode: 'all',     // 'all', '2026-05', '2026-04', etc.
  startDate: '',         // YYYY-MM-DD
  endDate: '',           // YYYY-MM-DD

  // Dropdown Filters
  categoryFilter: 'all',
  repFilter: 'all',
  destFilter: 'all',
  
  // View Toggle for Chart
  chartMode: 'monthly', // 'monthly' or 'daily'
  
  // Charts Instances
  charts: {}
};

// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) {
    lucide.createIcons();
  }

  setupEventListeners();
  await loadData();
});

// Setup UI Event Listeners
function setupEventListeners() {
  // Sidebar Navigation Links (Overview, Sales Analytics, Rep Leaderboard, Product Performance, Orders Explorer)
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();

      // Update active menu state
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');

      const targetId = item.getAttribute('href');
      const targetElement = document.querySelector(targetId);

      if (targetElement) {
        // Smooth scroll to target section
        targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Add visual glowing border highlight
        targetElement.classList.add('section-highlight');
        setTimeout(() => {
          targetElement.classList.remove('section-highlight');
        }, 1600);
      }
    });
  });

  // Preset Date Buttons
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      const preset = btn.dataset.preset;
      state.presetMode = preset;
      
      if (preset === 'all') {
        state.startDate = '';
        state.endDate = '';
        document.getElementById('start-date-input').value = '';
        document.getElementById('end-date-input').value = '';
      } else {
        // Month preset YYYY-MM
        state.startDate = `${preset}-01`;
        const year = parseInt(preset.split('-')[0]);
        const month = parseInt(preset.split('-')[1]);
        const lastDay = new Date(year, month, 0).getDate();
        state.endDate = `${preset}-${lastDay < 10 ? '0' + lastDay : lastDay}`;
        
        document.getElementById('start-date-input').value = state.startDate;
        document.getElementById('end-date-input').value = state.endDate;
      }
      
      applyFilters();
    });
  });

  // Apply Date Filter Button
  document.getElementById('btn-apply-date-filter').addEventListener('click', () => {
    const startVal = document.getElementById('start-date-input').value;
    const endVal = document.getElementById('end-date-input').value;

    state.startDate = startVal;
    state.endDate = endVal;
    state.presetMode = 'custom';

    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
    applyFilters();
  });

  // Reset Date Filter Button
  document.getElementById('btn-reset-date-filter').addEventListener('click', () => {
    state.startDate = '';
    state.endDate = '';
    state.presetMode = 'all';

    document.getElementById('start-date-input').value = '';
    document.getElementById('end-date-input').value = '';

    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('.preset-btn[data-preset="all"]').classList.add('active');

    applyFilters();
  });

  // Category, Rep, Destination Filters
  document.getElementById('filter-category').addEventListener('change', (e) => {
    state.categoryFilter = e.target.value;
    applyFilters();
  });

  document.getElementById('filter-rep').addEventListener('change', (e) => {
    state.repFilter = e.target.value;
    applyFilters();
  });

  document.getElementById('filter-dest').addEventListener('change', (e) => {
    state.destFilter = e.target.value;
    applyFilters();
  });

  document.getElementById('table-search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    state.currentPage = 1;
    applyFilters();
  });

  // Chart Mode Toggle
  document.getElementById('btn-chart-monthly').addEventListener('click', () => {
    state.chartMode = 'monthly';
    document.getElementById('btn-chart-monthly').classList.add('active');
    document.getElementById('btn-chart-daily').classList.remove('active');
    updateCharts();
  });

  document.getElementById('btn-chart-daily').addEventListener('click', () => {
    state.chartMode = 'daily';
    document.getElementById('btn-chart-daily').classList.add('active');
    document.getElementById('btn-chart-monthly').classList.remove('active');
    updateCharts();
  });

  // Header Actions
  document.getElementById('btn-refresh').addEventListener('click', () => loadData());
  document.getElementById('btn-export-csv').addEventListener('click', exportToCSV);
  document.getElementById('btn-new-order').addEventListener('click', openNewOrderModal);

  // Pagination Controls
  document.getElementById('rows-per-page').addEventListener('change', (e) => {
    state.rowsPerPage = parseInt(e.target.value);
    state.currentPage = 1;
    renderTable();
  });

  document.getElementById('prev-page').addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      renderTable();
    }
  });

  document.getElementById('next-page').addEventListener('click', () => {
    const maxPage = Math.ceil(state.filteredOrders.length / state.rowsPerPage);
    if (state.currentPage < maxPage) {
      state.currentPage++;
      renderTable();
    }
  });

  // Sorting Headers
  document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (state.sortColumn === col) {
        state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortColumn = col;
        state.sortDirection = 'desc';
      }
      applyFilters();
    });
  });

  // Modals
  document.getElementById('modal-close-btn').addEventListener('click', closeDetailsModal);
  document.getElementById('modal-dismiss-btn').addEventListener('click', closeDetailsModal);
  document.getElementById('modal-new-close-btn').addEventListener('click', closeNewOrderModal);
  document.getElementById('modal-new-cancel-btn').addEventListener('click', closeNewOrderModal);
  document.getElementById('new-order-form').addEventListener('submit', handleNewOrderSubmit);

  document.getElementById('modal-print-btn').addEventListener('click', () => {
    window.print();
  });
}

// Fetch Table Records from Supabase API
async function fetchSupabaseTable(table) {
  let allRecords = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const response = await fetch(`${SUPABASE_URL}${table}?select=*&limit=${limit}&offset=${offset}`, { headers });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${table}: ${response.statusText}`);
    }
    const data = await response.json();
    allRecords = allRecords.concat(data);
    if (data.length < limit) break;
    offset += limit;
  }
  return allRecords;
}

// Load Data Function
async function loadData() {
  const refreshBtn = document.getElementById('btn-refresh');
  refreshBtn.classList.add('loading');
  refreshBtn.querySelector('span').textContent = 'Syncing...';

  try {
    const [orders, products, users] = await Promise.all([
      fetchSupabaseTable('orders'),
      fetchSupabaseTable('products'),
      fetchSupabaseTable('users')
    ]);

    state.rawOrders = orders;
    state.rawProducts = products;
    state.rawUsers = users;

    state.productMap.clear();
    products.forEach(p => state.productMap.set(p.prod_id, p));

    state.userMap.clear();
    users.forEach(u => state.userMap.set(u.user_id, u));

    const totalRecords = orders.length + products.length + users.length;
    document.getElementById('db-total-records').textContent = `${totalRecords.toLocaleString()} rows`;

    processJoinedOrders();
    populateFilterDropdowns();
    applyFilters();

  } catch (err) {
    console.error('Error loading Supabase data:', err);
    alert('Failed to connect to Supabase: ' + err.message);
  } finally {
    refreshBtn.classList.remove('loading');
    refreshBtn.querySelector('span').textContent = 'Sync Live';
  }
}

// Process Data Joins
function processJoinedOrders() {
  state.joinedOrders = state.rawOrders.map(order => {
    const product = state.productMap.get(order.product_id) || {};
    const customer = state.userMap.get(order.user_id) || {};
    const rep = state.userMap.get(order.created_by) || {};

    const pname = product.productName || 'Unknown Package';
    
    let category = 'Other';
    if (pname.toLowerCase().includes('esim')) {
      category = 'eSIM';
    } else if (pname.toLowerCase().includes('plastic sim')) {
      category = 'Plastic SIM';
    }

    const amount = Number(order.amount) || 0;
    const discount = Number(order.discount_amount) || 0;
    const netAmount = amount - discount;

    return {
      ...order,
      amount,
      discount_amount: discount,
      net_amount: netAmount,
      product_name: pname,
      product_category: category,
      product_details: product,
      user_name: customer.name ? customer.name.trim() : `Customer #${order.user_id}`,
      user_details: customer,
      rep_name: rep.name ? rep.name.trim() : `Rep #${order.created_by}`,
      rep_details: rep,
      destinations: product.coverageDestinations ? product.coverageDestinations.split(',').map(d => d.trim()) : []
    };
  });
}

// Populate Filter Dropdowns
function populateFilterDropdowns() {
  const repSelect = document.getElementById('filter-rep');
  const formRepSelect = document.getElementById('form-rep-id');
  
  repSelect.innerHTML = '<option value="all">All Sales Reps</option>';
  formRepSelect.innerHTML = '<option value="">Select Sales Rep...</option>';

  const reps = new Map();
  state.joinedOrders.forEach(o => {
    if (o.created_by && o.rep_name) {
      reps.set(o.created_by, o.rep_name);
    }
  });

  Array.from(reps.entries()).sort((a,b) => a[1].localeCompare(b[1])).forEach(([id, name]) => {
    repSelect.innerHTML += `<option value="${id}">${name}</option>`;
    formRepSelect.innerHTML += `<option value="${id}">${name}</option>`;
  });

  const destSelect = document.getElementById('filter-dest');
  destSelect.innerHTML = '<option value="all">All Destinations</option>';

  const destSet = new Set();
  state.joinedOrders.forEach(o => {
    o.destinations.forEach(d => { if (d) destSet.add(d); });
  });

  Array.from(destSet).sort().forEach(dest => {
    destSelect.innerHTML += `<option value="${dest}">${dest}</option>`;
  });

  const formUserSelect = document.getElementById('form-user-id');
  formUserSelect.innerHTML = '<option value="">Select Customer...</option>';
  state.rawUsers.slice(0, 100).forEach(u => {
    formUserSelect.innerHTML += `<option value="${u.user_id}">${u.name.trim()} (#${u.user_id})</option>`;
  });

  const formProdSelect = document.getElementById('form-product-id');
  formProdSelect.innerHTML = '<option value="">Select Product SIM Package...</option>';
  state.rawProducts.slice(0, 100).forEach(p => {
    formProdSelect.innerHTML += `<option value="${p.prod_id}">${p.productName} ($${p.amount})</option>`;
  });
  
  document.getElementById('form-date').value = new Date().toISOString().split('T')[0];
}

// Apply Filters including Custom / Preferred Date Filter
function applyFilters() {
  let list = [...state.joinedOrders];

  // Preferred Date Filter Logic
  const startDate = state.startDate;
  const endDate = state.endDate;
  const activeBadge = document.getElementById('active-date-display');

  if (startDate && endDate) {
    if (startDate === endDate) {
      list = list.filter(o => o.order_date_time === startDate);
      activeBadge.textContent = `Showing Sales for ${startDate}`;
    } else {
      list = list.filter(o => o.order_date_time >= startDate && o.order_date_time <= endDate);
      activeBadge.textContent = `Showing Sales from ${startDate} to ${endDate}`;
    }
  } else if (startDate && !endDate) {
    list = list.filter(o => o.order_date_time === startDate);
    activeBadge.textContent = `Showing Sales for ${startDate}`;
  } else if (!startDate && endDate) {
    list = list.filter(o => o.order_date_time <= endDate);
    activeBadge.textContent = `Showing Sales up to ${endDate}`;
  } else {
    activeBadge.textContent = `Showing All Sales (2026-01-01 to 2026-05-31)`;
  }

  // Category Filter
  if (state.categoryFilter !== 'all') {
    list = list.filter(o => o.product_category === state.categoryFilter);
  }

  // Sales Rep Filter
  if (state.repFilter !== 'all') {
    list = list.filter(o => String(o.created_by) === String(state.repFilter));
  }

  // Destination Filter
  if (state.destFilter !== 'all') {
    list = list.filter(o => o.destinations.includes(state.destFilter));
  }

  // Search Filter
  if (state.searchQuery) {
    const q = state.searchQuery;
    list = list.filter(o => 
      String(o.order_no).includes(q) ||
      o.user_name.toLowerCase().includes(q) ||
      o.product_name.toLowerCase().includes(q) ||
      o.rep_name.toLowerCase().includes(q)
    );
  }

  // Sorting
  list.sort((a, b) => {
    let valA = a[state.sortColumn];
    let valB = b[state.sortColumn];

    if (typeof valA === 'string') {
      valA = valA.toLowerCase();
      valB = valB.toLowerCase();
    }

    if (valA < valB) return state.sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return state.sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  state.filteredOrders = list;

  // Update Components
  updateKPIs();
  updateCharts();
  renderTable();
}

// Update Top KPI Cards
function updateKPIs() {
  const list = state.filteredOrders;
  const grossRev = list.reduce((sum, o) => sum + o.amount, 0);
  const totalDisc = list.reduce((sum, o) => sum + o.discount_amount, 0);
  const netRev = grossRev - totalDisc;
  const totalOrders = list.length;
  const aov = totalOrders > 0 ? grossRev / totalOrders : 0;
  const discountRate = grossRev > 0 ? (totalDisc / grossRev) * 100 : 0;

  const repTotals = {};
  list.forEach(o => {
    repTotals[o.rep_name] = (repTotals[o.rep_name] || 0) + o.amount;
  });
  let topRepName = 'N/A';
  let topRepVal = 0;
  Object.entries(repTotals).forEach(([rep, total]) => {
    if (total > topRepVal) {
      topRepVal = total;
      topRepName = rep;
    }
  });

  document.getElementById('kpi-gross-revenue').textContent = formatCurrency(grossRev);
  document.getElementById('kpi-net-revenue').textContent = formatCurrency(netRev);
  document.getElementById('kpi-total-orders').textContent = totalOrders.toLocaleString();
  document.getElementById('kpi-aov').textContent = formatCurrency(aov);
  document.getElementById('kpi-discounts').textContent = formatCurrency(totalDisc);
  document.getElementById('kpi-discount-rate').textContent = `${discountRate.toFixed(2)}% Discount Rate`;
  document.getElementById('kpi-top-rep').textContent = topRepName;
  document.getElementById('kpi-top-rep-val').textContent = `${formatCurrency(topRepVal)} Revenue`;
}

// Render Charts
function updateCharts() {
  const list = state.filteredOrders;

  // Chart 1: Revenue Trend
  const trendData = {};
  list.forEach(o => {
    const key = state.chartMode === 'monthly' 
      ? o.order_date_time.substring(0, 7) // YYYY-MM
      : o.order_date_time;               // YYYY-MM-DD
    trendData[key] = (trendData[key] || 0) + o.amount;
  });

  const trendLabels = Object.keys(trendData).sort();
  const trendValues = trendLabels.map(k => trendData[k]);

  renderRevenueChart(trendLabels, trendValues);

  // Chart 2: Product Breakdown
  const catData = { 'eSIM': 0, 'Plastic SIM': 0, 'Other': 0 };
  list.forEach(o => {
    catData[o.product_category] = (catData[o.product_category] || 0) + o.amount;
  });
  renderProductTypeChart(Object.keys(catData), Object.values(catData));

  // Chart 3: Top Destinations
  const destData = {};
  list.forEach(o => {
    if (o.destinations.length > 0) {
      const share = o.amount / o.destinations.length;
      o.destinations.forEach(d => {
        destData[d] = (destData[d] || 0) + share;
      });
    }
  });

  const sortedDests = Object.entries(destData).sort((a,b) => b[1] - a[1]).slice(0, 6);
  renderDestinationsChart(sortedDests.map(x => x[0]), sortedDests.map(x => x[1]));

  // Chart 4: Sales Team Leaderboard
  const repRev = {};
  const repCount = {};
  list.forEach(o => {
    repRev[o.rep_name] = (repRev[o.rep_name] || 0) + o.amount;
    repCount[o.rep_name] = (repCount[o.rep_name] || 0) + 1;
  });

  const sortedReps = Object.entries(repRev).sort((a,b) => b[1] - a[1]).slice(0, 8);
  renderLeaderboardChart(
    sortedReps.map(x => x[0]), 
    sortedReps.map(x => x[1]),
    sortedReps.map(x => repCount[x[0]])
  );
}

// Chart 1: Line / Area Chart
function renderRevenueChart(labels, values) {
  const ctx = document.getElementById('revenueTrendChart').getContext('2d');
  
  if (state.charts.revenue) {
    state.charts.revenue.destroy();
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(6, 182, 212, 0.4)');
  gradient.addColorStop(1, 'rgba(6, 182, 212, 0.0)');

  state.charts.revenue = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.length > 0 ? labels : ['No Data'],
      datasets: [{
        label: 'Gross Revenue ($)',
        data: values.length > 0 ? values : [0],
        borderColor: '#06B6D4',
        borderWidth: 3,
        backgroundColor: gradient,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#22D3EE',
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` Revenue: $${ctx.raw.toLocaleString(undefined, {minimumFractionDigits:2})}`
          }
        }
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#9CA3AF' } },
        y: { 
          grid: { color: 'rgba(255,255,255,0.05)' }, 
          ticks: { 
            color: '#9CA3AF',
            callback: (val) => `$${val >= 1000 ? (val/1000).toFixed(0) + 'k' : val}` 
          } 
        }
      }
    }
  });
}

// Chart 2: Doughnut Chart
function renderProductTypeChart(labels, values) {
  const ctx = document.getElementById('productTypeChart').getContext('2d');
  
  if (state.charts.product) {
    state.charts.product.destroy();
  }

  state.charts.product = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: ['#06B6D4', '#8B5CF6', '#F59E0B'],
        borderColor: '#111827',
        borderWidth: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#9CA3AF', font: { family: 'Outfit' } } },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: $${ctx.raw.toLocaleString(undefined, {minimumFractionDigits:2})}`
          }
        }
      },
      cutout: '70%'
    }
  });
}

// Chart 3: Horizontal Bar Chart
function renderDestinationsChart(labels, values) {
  const ctx = document.getElementById('destinationsChart').getContext('2d');
  
  if (state.charts.dest) {
    state.charts.dest.destroy();
  }

  state.charts.dest = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.length > 0 ? labels : ['None'],
      datasets: [{
        label: 'Revenue ($)',
        data: values.length > 0 ? values : [0],
        backgroundColor: 'rgba(16, 185, 129, 0.75)',
        borderColor: '#10B981',
        borderWidth: 1,
        borderRadius: 8
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#9CA3AF' } },
        y: { grid: { display: false }, ticks: { color: '#F9FAFB', font: { weight: 'bold' } } }
      }
    }
  });
}

// Chart 4: Rep Leaderboard Dual Bar
function renderLeaderboardChart(labels, revenue, orderCounts) {
  const ctx = document.getElementById('repLeaderboardChart').getContext('2d');
  
  if (state.charts.rep) {
    state.charts.rep.destroy();
  }

  state.charts.rep = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.length > 0 ? labels : ['None'],
      datasets: [
        {
          label: 'Revenue ($)',
          data: revenue.length > 0 ? revenue : [0],
          backgroundColor: '#3B82F6',
          borderRadius: 6,
          yAxisID: 'y'
        },
        {
          label: 'Orders Count',
          data: orderCounts.length > 0 ? orderCounts : [0],
          backgroundColor: '#F59E0B',
          borderRadius: 6,
          yAxisID: 'y1'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top', labels: { color: '#9CA3AF' } }
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#9CA3AF' } },
        y: { 
          type: 'linear', 
          position: 'left',
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#3B82F6', callback: (val) => `$${val >= 1000 ? val/1000 + 'k' : val}` }
        },
        y1: { 
          type: 'linear', 
          position: 'right',
          grid: { display: false },
          ticks: { color: '#F59E0B' }
        }
      }
    }
  });
}

// Render Orders Table
function renderTable() {
  const tbody = document.getElementById('orders-table-body');
  const total = state.filteredOrders.length;
  
  const startIdx = (state.currentPage - 1) * state.rowsPerPage;
  const endIdx = Math.min(startIdx + state.rowsPerPage, total);
  const currentRows = state.filteredOrders.slice(startIdx, endIdx);

  tbody.innerHTML = '';

  if (currentRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="padding: 2.5rem; color: #9CA3AF; font-size:1rem;">No matching sales found for the selected date range. Try clearing or picking another date.</td></tr>`;
  } else {
    currentRows.forEach(order => {
      const pillClass = order.product_category === 'eSIM' ? 'pill-esim' : order.product_category === 'Plastic SIM' ? 'pill-plastic' : 'pill-other';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-weight: 700; color: var(--cyan);">#${order.order_no}</td>
        <td>${order.order_date_time}</td>
        <td>${escapeHtml(order.user_name)}</td>
        <td style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(order.product_name)}">
          ${escapeHtml(order.product_name)}
        </td>
        <td><span class="pill ${pillClass}">${order.product_category}</span></td>
        <td>${escapeHtml(order.rep_name)}</td>
        <td class="text-right" style="font-weight:600;">$${order.amount.toFixed(2)}</td>
        <td class="text-right" style="color: var(--amber);">$${order.discount_amount.toFixed(2)}</td>
        <td class="text-right" style="font-weight: 700; color: var(--emerald);">$${order.net_amount.toFixed(2)}</td>
        <td class="text-center">
          <button class="btn-sm btn-secondary btn-view-detail" data-order-no="${order.order_no}">View</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    document.querySelectorAll('.btn-view-detail').forEach(btn => {
      btn.addEventListener('click', () => {
        const orderNo = Number(btn.dataset.orderNo);
        openDetailsModal(orderNo);
      });
    });
  }

  document.getElementById('page-start').textContent = total === 0 ? 0 : startIdx + 1;
  document.getElementById('page-end').textContent = endIdx;
  document.getElementById('total-rows').textContent = total.toLocaleString();
  document.getElementById('current-page-display').textContent = `Page ${state.currentPage} of ${Math.max(1, Math.ceil(total / state.rowsPerPage))}`;

  document.getElementById('prev-page').disabled = state.currentPage <= 1;
  document.getElementById('next-page').disabled = endIdx >= total;
}

// Open Order Details Modal
function openDetailsModal(orderNo) {
  const order = state.joinedOrders.find(o => o.order_no === orderNo);
  if (!order) return;

  document.getElementById('modal-order-id').textContent = `Invoice & Details: Order #${order.order_no}`;

  const p = order.product_details || {};
  const modalBody = document.getElementById('modal-order-body');

  modalBody.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem; background: rgba(0,0,0,0.3); padding: 1rem; border-radius: 12px; border: 1px solid var(--border-subtle);">
      <div>
        <div style="font-size:0.75rem; color: var(--text-muted); text-transform:uppercase;">Customer</div>
        <div style="font-weight:700; font-size:1rem; color: var(--cyan);">${escapeHtml(order.user_name)}</div>
        <div style="font-size:0.8rem; color: var(--text-secondary);">User ID: ${order.user_id}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; color: var(--text-muted); text-transform:uppercase;">Sales Representative</div>
        <div style="font-weight:700; font-size:1rem; color: var(--purple);">${escapeHtml(order.rep_name)}</div>
        <div style="font-size:0.8rem; color: var(--text-secondary);">Rep ID: ${order.created_by}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; color: var(--text-muted); text-transform:uppercase;">Order Date</div>
        <div style="font-weight:600;">${order.order_date_time}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; color: var(--text-muted); text-transform:uppercase;">Package Type</div>
        <div style="font-weight:600;">${order.product_category}</div>
      </div>
    </div>

    <div style="margin-bottom: 1.25rem;">
      <h4 style="font-size: 0.9rem; font-weight:700; margin-bottom:0.5rem; color: var(--text-secondary);">Product Specifications</h4>
      <div style="background: rgba(255,255,255,0.03); padding: 0.85rem; border-radius: 10px; font-size:0.85rem;">
        <div><strong>Name:</strong> ${escapeHtml(order.product_name)}</div>
        <div style="margin-top:0.3rem;"><strong>Add-on ID:</strong> <code>${p.addOnId || 'N/A'}</code></div>
        <div style="margin-top:0.3rem;"><strong>Validity:</strong> ${p.validity ? p.validity + ' Days' : 'N/A'}</div>
        <div style="margin-top:0.3rem;"><strong>Coverage Destinations:</strong> ${order.destinations.join(', ') || 'Global'}</div>
      </div>
    </div>

    <div style="border-top: 1px solid var(--border-subtle); padding-top: 1rem;">
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
        <span>Gross Amount:</span>
        <span style="font-weight:600;">$${order.amount.toFixed(2)}</span>
      </div>
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem; color: var(--amber);">
        <span>Promotional Discount:</span>
        <span>-$${order.discount_amount.toFixed(2)}</span>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:1.1rem; font-weight:700; color: var(--emerald); border-top:1px dashed var(--border-subtle); padding-top:0.5rem; margin-top:0.5rem;">
        <span>Net Total:</span>
        <span>$${order.net_amount.toFixed(2)}</span>
      </div>
    </div>
  `;

  document.getElementById('modal-order-details').classList.add('active');
}

function closeDetailsModal() {
  document.getElementById('modal-order-details').classList.remove('active');
}

function openNewOrderModal() {
  document.getElementById('modal-new-transaction').classList.add('active');
}

function closeNewOrderModal() {
  document.getElementById('modal-new-transaction').classList.remove('active');
}

function handleNewOrderSubmit(e) {
  e.preventDefault();

  const userId = Number(document.getElementById('form-user-id').value);
  const repId = Number(document.getElementById('form-rep-id').value);
  const productId = Number(document.getElementById('form-product-id').value);
  const amount = Number(document.getElementById('form-amount').value);
  const discount = Number(document.getElementById('form-discount').value) || 0;
  const date = document.getElementById('form-date').value;

  const maxOrderNo = state.rawOrders.reduce((max, o) => Math.max(max, o.order_no), 3800);
  const newOrderNo = maxOrderNo + 1;

  const newOrder = {
    order_no: newOrderNo,
    order_date_time: date,
    user_id: userId,
    product_id: productId,
    amount: amount,
    discount_amount: discount,
    created_by: repId
  };

  state.rawOrders.unshift(newOrder);
  processJoinedOrders();
  applyFilters();

  closeNewOrderModal();
  document.getElementById('new-order-form').reset();
  alert(`Transaction Order #${newOrderNo} created successfully! Dashboard updated.`);
}

function exportToCSV() {
  const data = state.filteredOrders;
  if (data.length === 0) {
    alert('No data available to export.');
    return;
  }

  const headers = ['Order No', 'Date', 'Customer ID', 'Customer Name', 'Product ID', 'Product Name', 'Category', 'Sales Rep ID', 'Sales Rep Name', 'Gross Amount', 'Discount Amount', 'Net Amount'];
  
  const csvRows = [headers.join(',')];

  data.forEach(o => {
    const row = [
      o.order_no,
      `"${o.order_date_time}"`,
      o.user_id,
      `"${o.user_name.replace(/"/g, '""')}"`,
      o.product_id,
      `"${o.product_name.replace(/"/g, '""')}"`,
      `"${o.product_category}"`,
      o.created_by,
      `"${o.rep_name.replace(/"/g, '""')}"`,
      o.amount.toFixed(2),
      o.discount_amount.toFixed(2),
      o.net_amount.toFixed(2)
    ];
    csvRows.push(row.join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', `ApexSales_Export_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function formatCurrency(val) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
