// ─── State ───────────────────────────────────────────────────────────────────
let currentDomain = '';

// ─── Boot ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  currentDomain = await getActiveDomain();

  // Render both tabs upfront so DOM nodes always exist
  renderDashboard();
  renderDisabledList();

  // Tab switching — pure visibility toggle, no data re-fetch
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`${btn.dataset.tab}-tab`).classList.add('active');
    });
  });

  // Reset All — double-click to confirm (no browser dialog)
  let resetPhase = 0, resetTimer;
  document.getElementById('reset-all').addEventListener('click', async () => {
    resetPhase++;
    const btn = document.getElementById('reset-all');
    if (resetPhase === 1) {
      btn.textContent = 'Tap Again to Confirm';
      btn.style.cssText = 'background:#dc3545;color:#fff;border-color:#dc3545';
      resetTimer = setTimeout(() => {
        resetPhase = 0;
        btn.textContent = 'Reset All Timers';
        btn.style.cssText = '';
      }, 3000);
    } else {
      clearTimeout(resetTimer);
      resetPhase = 0;
      await chrome.storage.local.set({ domainData: {} });
      btn.textContent = 'Reset All Timers';
      btn.style.cssText = '';
      renderDashboard();
      showToast('All timers have been reset', 'info');
    }
  });

  // + button — disable current domain instantly
  document.getElementById('add-current-btn').addEventListener('click', async () => {
    if (!currentDomain) {
      showToast('No domain detected on this tab', 'error');
      return;
    }

    const { disabledDomains = [] } = await chrome.storage.local.get('disabledDomains');
    if (disabledDomains.includes(currentDomain)) {
      showToast(`${currentDomain} is already in the list`, 'info');
      return;
    }

    // 1. Save to storage
    disabledDomains.push(currentDomain);
    await chrome.storage.local.set({ disabledDomains });

    // 2. Tell the live tab to hide its timer immediately
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    for (const tab of tabs) {
      try { await chrome.tabs.sendMessage(tab.id, { action: 'disableTracking' }); } catch (_) {}
    }

    // 3. Re-render the list so the new entry appears right now
    await renderDisabledList();

    // 4. Show toast confirmation
    showToast(`${currentDomain} added to disabled list`, 'success');
  });
});

// ─── Toast notification ───────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  // Remove any existing toast
  document.querySelectorAll('.popup-toast').forEach(t => t.remove());

  const toast = document.createElement('div');
  toast.className = `popup-toast toast-${type}`;
  toast.textContent = message;

  // Append to body so it floats above everything
  document.body.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('visible'));
  });

  // Animate out and remove
  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 350);
  }, 3000);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function getActiveDomain() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url?.startsWith('http')) return new URL(tab.url).hostname;
  } catch (_) {}
  return '';
}

// ─── Dashboard tab ────────────────────────────────────────────────────────────
async function renderDashboard() {
  const { domainData = {}, disabledDomains = [] } =
    await chrome.storage.local.get(['domainData', 'disabledDomains']);

  const list = Object.keys(domainData)
    .filter(d => !disabledDomains.includes(d))
    .map(d => ({ domain: d, minutes: domainData[d].dailyUsage || 0 }))
    .filter(d => d.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const totalMinutes = list.reduce((s, d) => s + d.minutes, 0);

  document.getElementById('total-time').textContent =
    `${Math.floor(totalMinutes / 60)}:${String(totalMinutes % 60).padStart(2, '0')}`;
  document.getElementById('sites-visited').textContent = list.length;

  const noData = document.getElementById('no-data');
  const chart  = document.getElementById('chart');

  if (list.length === 0) {
    noData.style.display = 'block';
    chart.classList.remove('show');
    return;
  }

  noData.style.display = 'none';
  chart.classList.add('show');
  chart.innerHTML = '';

  const max = list[0].minutes;
  list.forEach((item, i) => {
    const h   = Math.floor(item.minutes / 60);
    const m   = item.minutes % 60;
    const pct = (item.minutes / max) * 100;
    const el  = document.createElement('div');
    el.className = 'chart-item';
    el.style.animationDelay = `${i * 0.05}s`;
    el.innerHTML = `
      <div class="chart-header">
        <div class="domain-name">${item.domain}</div>
        <div class="time-value">${h > 0 ? `${h}h ${m}m` : `${m}m`}</div>
      </div>
      <div class="bar-container">
        <div class="bar-fill" style="width:${pct}%"></div>
      </div>`;
    chart.appendChild(el);
  });
}

// ─── Disabled-domains tab ─────────────────────────────────────────────────────
async function renderDisabledList() {
  const { disabledDomains = [] } = await chrome.storage.local.get('disabledDomains');

  // Update the + button and label
  const domainEl = document.getElementById('current-domain');
  const addBtn   = document.getElementById('add-current-btn');

  if (currentDomain) {
    domainEl.textContent = currentDomain;
    const alreadyDisabled = disabledDomains.includes(currentDomain);
    domainEl.classList.toggle('disabled', alreadyDisabled);
    addBtn.disabled = alreadyDisabled;
    addBtn.classList.toggle('disabled-state', alreadyDisabled);
    addBtn.title = alreadyDisabled ? 'Already in disabled list' : 'Disable extension for this domain';
  } else {
    domainEl.textContent = 'No domain detected';
    addBtn.disabled = true;
    addBtn.style.opacity = '0.4';
  }

  // Render the list
  const noDisabled   = document.getElementById('no-disabled');
  const disabledList = document.getElementById('disabled-list');

  if (disabledDomains.length === 0) {
    noDisabled.style.display = 'block';
    disabledList.style.display = 'none';
    disabledList.innerHTML = '';
    return;
  }

  noDisabled.style.display = 'none';
  disabledList.style.display = 'block';   // ← explicit block, not just a class
  disabledList.innerHTML = '';

  [...disabledDomains].sort().forEach(domain => {
    const row = document.createElement('div');
    row.className = 'disabled-item';
    row.dataset.domain = domain;
    row.innerHTML = `
      <div class="disabled-domain">${domain}</div>
      <button class="btn-enable" data-domain="${domain}">Enable</button>
      <button class="btn-remove" data-domain="${domain}" title="Remove">×</button>`;

    // Enable tracking
    row.querySelector('.btn-enable').addEventListener('click', async () => {
      await removeDomain(domain);
      await notifyTabsOfDomain(domain, 'enableTracking');
      await renderDisabledList();
      showToast(`Tracking enabled for ${domain}`, 'success');
    });

    // Remove from list
    row.querySelector('.btn-remove').addEventListener('click', async () => {
      row.style.opacity = '0.3';
      await removeDomain(domain);
      await notifyTabsOfDomain(domain, 'enableTracking');
      await renderDisabledList();
      showToast(`${domain} removed from disabled list`, 'info');
    });

    disabledList.appendChild(row);
  });
}

// ─── Storage helpers ──────────────────────────────────────────────────────────
async function removeDomain(domain) {
  const { disabledDomains = [] } = await chrome.storage.local.get('disabledDomains');
  const updated = disabledDomains.filter(d => d !== domain);
  await chrome.storage.local.set({ disabledDomains: updated });
}

async function notifyTabsOfDomain(domain, action) {
  // Query ALL tabs then filter by hostname — more reliable than URL glob pattern
  const allTabs = await chrome.tabs.query({});
  const matching = allTabs.filter(tab => {
    try {
      return tab.url && new URL(tab.url).hostname === domain;
    } catch (_) {
      return false;
    }
  });

  for (const tab of matching) {
    try {
      await chrome.tabs.sendMessage(tab.id, { action });
    } catch (_) {}
  }
}
