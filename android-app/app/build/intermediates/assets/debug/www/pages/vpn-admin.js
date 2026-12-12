'use strict';

document.addEventListener('DOMContentLoaded', async () => {
  const tbody = document.getElementById('servers-tbody');
  const searchInput = document.getElementById('server-search');
  const btnRefresh = document.getElementById('btn-refresh');
  const btnAddServer = document.getElementById('btn-add-server');
  const btnCopyDeploy = document.getElementById('btn-copy-deploy');

  // Stats elements
  const statTotal = document.getElementById('stat-total-servers');
  const statOnline = document.getElementById('stat-online-servers');
  const statAwaiting = document.getElementById('stat-awaiting-servers');
  const statActive = document.getElementById('stat-active-sessions');
  const backendBadge = document.getElementById('backend-status-badge');

  // Modal elements
  const modal = document.getElementById('server-modal');
  const modalTitle = document.getElementById('modal-title');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const btnCancelModal = document.getElementById('btn-cancel-modal');
  const btnSaveServer = document.getElementById('btn-save-server');
  const formMsg = document.getElementById('modal-form-message');

  const editId = document.getElementById('edit-server-id');
  const inputName = document.getElementById('server-name');
  const inputCountry = document.getElementById('server-country');
  const inputCity = document.getElementById('server-city');
  const inputEndpoint = document.getElementById('server-endpoint');
  const inputPort = document.getElementById('server-port');
  const inputPubkey = document.getElementById('server-pubkey');
  const inputDns = document.getElementById('server-dns');
  const inputMaxSessions = document.getElementById('server-max-sessions');

  let serversData = [];

  // Helper API caller
  async function apiCall(endpoint, method = 'GET', body = null) {
    if (window.noraAPI) {
      if (endpoint === '/api/servers' && method === 'GET') {
        const res = await window.noraAPI.listVpnServers();
        return res;
      }
      if (endpoint === '/api/admin/servers' && method === 'GET') {
        return await window.noraAPI.adminVpnGetServers();
      }
      if (endpoint.startsWith('/api/servers/') && endpoint.endsWith('/health')) {
        const id = endpoint.split('/')[3];
        return await window.noraAPI.adminVpnCheckHealth(id);
      }
      if (endpoint.startsWith('/api/admin/servers/') && method === 'PUT') {
        const id = endpoint.replace('/api/admin/servers/', '');
        return await window.noraAPI.adminVpnUpdateServer(id, body);
      }
      if (endpoint === '/api/admin/servers' && method === 'POST') {
        return await window.noraAPI.adminVpnAddServer(body);
      }
      if (endpoint.startsWith('/api/admin/servers/') && method === 'DELETE') {
        const id = endpoint.replace('/api/admin/servers/', '');
        return await window.noraAPI.adminVpnDeleteServer(id);
      }
    }

    // Direct HTTP fallback
    const res = await fetch(`http://127.0.0.1:4000${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    return await res.json();
  }

  async function loadServers() {
    try {
      backendBadge.textContent = '● Backend Online';
      backendBadge.style.color = '#10b981';

      const res = await apiCall('/api/servers');
      serversData = res.servers || [];

      renderTable(serversData);
      updateStats(serversData);
    } catch (err) {
      console.error('Failed to load servers:', err);
      backendBadge.textContent = '○ Backend Connecting...';
      backendBadge.style.color = '#f59e0b';
    }
  }

  function updateStats(servers) {
    statTotal.textContent = servers.length;
    const online = servers.filter(s => s.status === 'online').length;
    const awaiting = servers.filter(s => s.status === 'awaiting_configuration').length;
    statOnline.textContent = online;
    statAwaiting.textContent = awaiting;

    let activeSessions = 0;
    servers.forEach(s => {
      if (s.capacity && s.capacity.activeSessions) {
        activeSessions += s.capacity.activeSessions;
      }
    });
    statActive.textContent = activeSessions;
  }

  function renderTable(servers) {
    tbody.innerHTML = '';
    const filter = (searchInput.value || '').toLowerCase().trim();

    const filtered = servers.filter(s => 
      s.name.toLowerCase().includes(filter) ||
      s.country.toLowerCase().includes(filter) ||
      s.city.toLowerCase().includes(filter)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 30px;">No VPN servers match your search.</td></tr>`;
      return;
    }

    filtered.forEach(s => {
      const tr = document.createElement('tr');

      // Status Badge class
      let badgeClass = 'status-awaiting';
      let badgeLabel = 'Awaiting Config';
      if (s.status === 'online') {
        badgeClass = 'status-online';
        badgeLabel = 'Online';
      } else if (s.status === 'configured') {
        badgeClass = 'status-configured';
        badgeLabel = 'Configured';
      } else if (s.status === 'offline') {
        badgeClass = 'status-offline';
        badgeLabel = 'Offline';
      }

      const endpointStr = s.endpoint ? `${s.endpoint}:${s.port}` : '<span style="color:var(--text-muted)">Not configured</span>';
      const keyStr = s.publicKey ? `<span class="key-mono" title="${s.publicKey}">${s.publicKey.slice(0, 16)}...</span>` : '<span style="color:var(--text-muted)">None</span>';
      const pingStr = s.health && s.health.pingMs !== null ? `${s.health.pingMs} ms` : (s.status === 'offline' ? 'Failed' : '—');
      const capacityStr = `${(s.capacity && s.capacity.activeSessions) || 0} / ${(s.capacity && s.capacity.maxSessions) || 500}`;

      tr.innerHTML = `
        <td>
          <div class="location-cell">
            <span class="flag-icon">${s.flag || '🌐'}</span>
            <div>
              <strong>${s.name}</strong>
              <div style="font-size: 11px; color: var(--text-muted);">${s.city}, ${s.country}</div>
            </div>
          </div>
        </td>
        <td><span class="status-badge ${badgeClass}">${badgeLabel}</span></td>
        <td>${endpointStr}</td>
        <td>${keyStr}</td>
        <td><span id="ping-${s.id}">${pingStr}</span></td>
        <td>${capacityStr}</td>
        <td>
          <div class="actions-cell">
            <button class="btn-action btn-ping" data-id="${s.id}">⚡ Ping</button>
            <button class="btn-action btn-edit" data-id="${s.id}">⚙ Configure</button>
          </div>
        </td>
      `;

      tbody.appendChild(tr);
    });

    // Attach listeners
    document.querySelectorAll('.btn-ping').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.target.getAttribute('data-id');
        const pingElem = document.getElementById(`ping-${id}`);
        if (pingElem) pingElem.textContent = 'Testing...';
        try {
          const res = await apiCall(`/api/servers/${id}/health`, 'POST');
          if (res.health && res.health.online) {
            pingElem.textContent = `${res.health.pingMs} ms`;
          } else {
            pingElem.textContent = 'Offline';
          }
          await loadServers();
        } catch {
          if (pingElem) pingElem.textContent = 'Err';
        }
      });
    });

    document.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-id');
        openEditModal(id);
      });
    });
  }

  function openEditModal(id) {
    const s = serversData.find(srv => srv.id === id);
    if (!s) return;

    editId.value = s.id;
    modalTitle.textContent = `Configure Node: ${s.name}`;
    inputName.value = s.name;
    inputCountry.value = s.country;
    inputCity.value = s.city;
    inputEndpoint.value = s.endpoint || '';
    inputPort.value = s.port || 51820;
    inputPubkey.value = s.publicKey || '';
    inputDns.value = s.dns || '1.1.1.1, 1.0.0.1';
    inputMaxSessions.value = (s.capacity && s.capacity.maxSessions) || 500;
    formMsg.textContent = '';

    modal.style.display = 'flex';
  }

  function openAddModal() {
    editId.value = '';
    modalTitle.textContent = 'Add New WireGuard VPN Server';
    inputName.value = '';
    inputCountry.value = '';
    inputCity.value = '';
    inputEndpoint.value = '';
    inputPort.value = 51820;
    inputPubkey.value = '';
    inputDns.value = '1.1.1.1, 1.0.0.1';
    inputMaxSessions.value = 500;
    formMsg.textContent = '';

    modal.style.display = 'flex';
  }

  function closeModal() {
    modal.style.display = 'none';
  }

  btnCloseModal.addEventListener('click', closeModal);
  btnCancelModal.addEventListener('click', closeModal);
  btnAddServer.addEventListener('click', openAddModal);

  btnSaveServer.addEventListener('click', async () => {
    formMsg.style.color = 'var(--text-muted)';
    formMsg.textContent = 'Saving...';

    const payload = {
      name: inputName.value.trim(),
      country: inputCountry.value.trim(),
      city: inputCity.value.trim(),
      endpoint: inputEndpoint.value.trim() || null,
      port: parseInt(inputPort.value, 10) || 51820,
      publicKey: inputPubkey.value.trim() || null,
      dns: inputDns.value.trim(),
      maxSessions: parseInt(inputMaxSessions.value, 10) || 500
    };

    if (!payload.name || !payload.country || !payload.city) {
      formMsg.style.color = 'var(--danger)';
      formMsg.textContent = 'Name, Country and City are required.';
      return;
    }

    try {
      const id = editId.value;
      if (id) {
        await apiCall(`/api/admin/servers/${id}`, 'PUT', payload);
      } else {
        await apiCall('/api/admin/servers', 'POST', payload);
      }
      closeModal();
      await loadServers();
    } catch (err) {
      formMsg.style.color = 'var(--danger)';
      formMsg.textContent = `Save failed: ${err.message}`;
    }
  });

  searchInput.addEventListener('input', () => renderTable(serversData));
  btnRefresh.addEventListener('click', loadServers);

  btnCopyDeploy.addEventListener('click', () => {
    const cmd = 'curl -sSL https://raw.githubusercontent.com/nora-browser/vpn/main/vpn-server-setup.sh | sudo bash';
    navigator.clipboard.writeText(cmd).then(() => {
      btnCopyDeploy.textContent = 'Copied!';
      setTimeout(() => { btnCopyDeploy.textContent = 'Copy Command'; }, 2000);
    });
  });

  // Initial Load
  loadServers();
});
