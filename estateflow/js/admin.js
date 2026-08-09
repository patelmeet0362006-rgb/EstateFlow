// ============================================
// ESTATEFLOW — Admin Panel Logic
// ============================================

let adminProperties = [];
let adminSellRequests = [];
let adminTab = 'pending';

async function loadAdminData() {
  await loadAdminStats();
  await loadAdminProperties(adminTab);

  // Monitor Firebase auth state to ensure database reads/writes are authorized
  if (typeof auth !== 'undefined') {
    auth.onAuthStateChanged(async (user) => {
      const authInfoSpan = document.getElementById('adminAuthInfo');
      if (authInfoSpan) {
        if (user) {
          try {
            const snap = await db.collection('users').doc(user.uid).get();
            const data = snap.data();
            const role = data?.role || 'buyer';
            authInfoSpan.innerHTML = `Firebase Auth: <strong>${user.email}</strong> (Role: <span style="text-transform: capitalize; color: var(--ef-gold); font-weight: 600;">${role}</span>)`;
          } catch (e) {
            authInfoSpan.innerHTML = `Firebase Auth: <strong>${user.email}</strong> (Error loading role)`;
          }
        } else {
          authInfoSpan.innerHTML = `Firebase Auth: <strong style="color:var(--ef-danger);">Not logged in</strong> (Firestore may deny access)`;
        }
      }
    });
  }
}

async function fetchWithTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms))
  ]);
}

async function loadAdminStats() {
  let firestoreProps = [];
  let usersCount = 0;
  
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('properties').get(), 8000);
      firestoreProps = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      const usersSnap = await fetchWithTimeout(db.collection('users').get(), 8000);
      usersCount = usersSnap.size;
    }
  } catch (e) {
    console.log('Stats Firestore error:', e.message);
  }

  const allProps = firestoreProps;

  // Split based on main admin properties vs user sell requests
  const adminProps = allProps.filter(p => !p.ownerName);
  const userSellReqs = allProps.filter(p => p.ownerName);

  const pendingAdmin = adminProps.filter(p => p.status === 'pending');
  const pendingSellReqs = userSellReqs.filter(p => p.status === 'pending');

  document.getElementById('statTotal').textContent = adminProps.length;
  document.getElementById('statPending').textContent = pendingAdmin.length;
  document.getElementById('statUsers').textContent = usersCount;
  document.getElementById('statSellReq').textContent = pendingSellReqs.length;

  updateSellReqBadge(pendingSellReqs.length);
}

async function loadAdminProperties(tab) {
  adminTab = tab;
  const tbody = document.getElementById('adminTableBody');
  const title = document.getElementById('adminTableTitle');
  if (!tbody) return;

  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  const titles = { pending: 'Pending Approvals', approved: 'Approved Properties', all: 'All Properties' };
  if (title) title.textContent = titles[tab] || 'Properties';

  tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:40px;">Loading...</td></tr>';

  let firestoreProps = [];
  try {
    if (typeof db !== 'undefined') {
      let snap;
      if (tab === 'all') {
        snap = await fetchWithTimeout(db.collection('properties').get(), 8000);
      } else {
        snap = await fetchWithTimeout(db.collection('properties').where('status', '==', tab).get(), 8000);
      }
      firestoreProps = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    }
  } catch (e) {
    console.error('loadAdminProperties Firestore error:', e);
  }

  let props = firestoreProps.filter(p => !p.ownerName); // STRICTLY Admin-added properties (no ownerName)

  props.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  adminProperties = props;
  renderAdminTable();
  // Ensure main property table is visible and others hidden
  const mainWrap = document.getElementById('mainTableWrap');
  const sellWrap = document.getElementById('sellRequestsWrap');
  const usersWrap = document.getElementById('usersWrap');
  const paymentsWrap = document.getElementById('paymentsWrap');
  if (mainWrap) mainWrap.style.display = 'block';
  if (sellWrap) sellWrap.style.display = 'none';
  if (usersWrap) usersWrap.style.display = 'none';
  if (paymentsWrap) paymentsWrap.style.display = 'none';
}

function getDemoAdminProperties() {
  return [];
}

function renderAdminTable() {
  const tbody = document.getElementById('adminTableBody');
  if (!tbody) return;

  if (adminProperties.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--ef-text-secondary);">No properties found in this category</td></tr>`;
    return;
  }

  tbody.innerHTML = adminProperties.map((p, idx) => {
    const date = p.createdAt?.toDate ? p.createdAt.toDate().toLocaleDateString() : (p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'Just now');
    const statusClass = p.status === 'approved' ? 'ef-tag-approved' : p.status === 'pending' ? 'ef-tag-pending' : 'ef-tag-rejected';
    return `
      <tr>
        <td>#${p.id.slice(-4)}</td>
        <td style="font-weight:600;color:var(--ef-text-primary);">${p.title}</td>
        <td>${p.location}</td>
        <td>${formatCurrency(p.price)}${p.type==='rent'?'/mo':''}</td>
        <td style="text-transform:capitalize;">${p.type}</td>
        <td><span class="ef-card-tag ${statusClass}">${p.status}</span></td>
        <td>${p.agent || '—'}</td>
        <td>
          <div class="admin-actions">
            ${p.status === 'pending' ? `<button onclick="approveProperty('${p.id}', ${idx})" title="Approve">✅</button>` : ''}
            ${p.status === 'pending' ? `<button onclick="rejectProperty('${p.id}', ${idx})" title="Reject">❌</button>` : ''}
            <button onclick="editProperty('${p.id}', ${idx})" title="Edit">✏️</button>
            <button onclick="deleteProperty('${p.id}', ${idx})" title="Delete">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function approveProperty(id, idx) {
  try {
    if (typeof db !== 'undefined') {
      await db.collection('properties').doc(id).update({
        status: 'approved',
        approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
        approvedBy: (typeof currentUser !== 'undefined' && currentUser) ? currentUser.uid : 'admin'
      });
      showToast('Property approved!', 'success');
    } else {
      throw new Error('Database is not connected');
    }
  } catch (e) {
    showToast('Failed to approve: ' + e.message, 'error');
    throw e;
  }
  
  if (idx !== -1 && adminProperties[idx]) {
    adminProperties[idx].status = 'approved';
    renderAdminTable();
  }
  loadAdminStats();
}

async function rejectProperty(id, idx) {
  try {
    if (typeof db !== 'undefined') {
      await db.collection('properties').doc(id).update({ 
        status: 'rejected', 
        rejectedAt: firebase.firestore.FieldValue.serverTimestamp() 
      });
      showToast('Property rejected', 'warning');
    } else {
      throw new Error('Database is not connected');
    }
  } catch (e) {
    showToast('Failed to reject: ' + e.message, 'error');
    throw e;
  }

  if (idx !== -1 && adminProperties[idx]) {
    adminProperties[idx].status = 'rejected';
    renderAdminTable();
  }
  loadAdminStats();
}

function editProperty(id, idx) {
  const p = adminProperties[idx];
  document.getElementById('editId').value = id;
  document.getElementById('editTitle').value = p.title;
  document.getElementById('editLocation').value = p.location;
  document.getElementById('editPrice').value = p.price;
  document.getElementById('editType').value = p.type;
  document.getElementById('editStatus').value = p.status;
  document.getElementById('editBedrooms').value = p.bedrooms || 2;
  document.getElementById('editBathrooms').value = p.bathrooms || 2;
  document.getElementById('editArea').value = p.area || 1000;
  document.getElementById('editAgent').value = p.agent || '';
  document.getElementById('editImage').value = p.image || '';
  document.getElementById('editModal').style.display = 'flex';
}

async function saveEdit() {
  const id = document.getElementById('editId').value;
  const data = {
    title: document.getElementById('editTitle').value,
    location: document.getElementById('editLocation').value,
    price: parseInt(document.getElementById('editPrice').value) || 0,
    type: document.getElementById('editType').value,
    status: document.getElementById('editStatus').value,
    bedrooms: parseInt(document.getElementById('editBedrooms').value) || 0,
    bathrooms: parseInt(document.getElementById('editBathrooms').value) || 0,
    area: parseInt(document.getElementById('editArea').value) || 0,
    agent: document.getElementById('editAgent').value,
    image: document.getElementById('editImage').value
  };

  try {
    if (typeof db !== 'undefined') {
      await db.collection('properties').doc(id).update({
        ...data,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      showToast('Property updated!', 'success');
    } else {
      throw new Error('Database is not connected');
    }
  } catch (e) {
    showToast('Failed to update property: ' + e.message, 'error');
    throw e;
  }

  closeEditModal();
  loadAdminProperties(adminTab);
}

function closeEditModal() {
  document.getElementById('editModal').style.display = 'none';
}

async function deleteProperty(id, idx) {
  if (!confirm('Are you sure you want to delete this property?')) return;
  try {
    if (typeof db !== 'undefined') {
      await db.collection('properties').doc(id).delete();
      showToast('Property deleted', 'success');
    } else {
      throw new Error('Database is not connected');
    }
  } catch (e) {
    showToast('Failed to delete property: ' + e.message, 'error');
    throw e;
  }

  if (idx !== -1 && adminProperties[idx]) {
    adminProperties.splice(idx, 1);
    renderAdminTable();
  }
  loadAdminStats();
}

// Add Property from Admin
async function addAdminProperty(e) {
  e.preventDefault();
  const adminUid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.uid : 'admin';
  const imgUrl = document.getElementById('addImageFinal').value || document.getElementById('addImage').value || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=600&h=400&fit=crop';
  
  const data = {
    title: document.getElementById('addTitle').value,
    location: document.getElementById('addLocation').value,
    price: parseInt(document.getElementById('addPrice').value) || 0,
    type: document.getElementById('addType').value,
    bedrooms: parseInt(document.getElementById('addBedrooms').value) || 0,
    bathrooms: parseInt(document.getElementById('addBathrooms').value) || 0,
    area: parseInt(document.getElementById('addArea').value) || 0,
    agent: document.getElementById('addAgent').value,
    image: imgUrl,
    status: 'approved',
    description: document.getElementById('addDescription').value || '',
    submittedBy: adminUid,
    approvedBy: adminUid
  };

  try {
    if (typeof db === 'undefined') throw new Error('Firebase not ready');
    await db.collection('properties').add({
      ...data,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      approvedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    showToast('Property added successfully!', 'success');
  } catch (err) {
    console.error('Firebase save failed:', err);
    showToast('Save failed: ' + err.message, 'error');
  }

  // Reset form and clear image hidden/preview
  e.target.reset();
  if (document.getElementById('addImageFinal')) document.getElementById('addImageFinal').value = '';
  if (document.getElementById('adminImgPreview')) document.getElementById('adminImgPreview').innerHTML = '';
  
  // Switch to 'approved' tab so the newly added approved property is visible immediately
  loadAdminProperties('approved');
  loadAdminStats();
}

// ============================================
// SELL PROPERTY REQUESTS — Separate Section
// ============================================

function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    // Play a pleasant 3-tone chime
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.15);
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    console.log('Sound not supported');
  }
}

function updateSellReqBadge(pendingCount) {
  const badge = document.getElementById('sellReqBadge');
  if (badge) {
    if (pendingCount > 0) {
      badge.textContent = pendingCount;
      badge.style.display = 'inline';
      // Play notification sound for new sell requests
      playNotificationSound();
    } else {
      badge.style.display = 'none';
    }
  }
}

async function showSellRequests() {
  // Hide main table and others, show sell requests
  document.getElementById('mainTableWrap').style.display = 'none';
  document.getElementById('sellRequestsWrap').style.display = 'block';
  if (document.getElementById('usersWrap')) document.getElementById('usersWrap').style.display = 'none';
  if (document.getElementById('paymentsWrap')) document.getElementById('paymentsWrap').style.display = 'none';

  document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('sellReqTabBtn').classList.add('active');

  const tbody = document.getElementById('sellReqTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:40px;">Loading...</td></tr>';
  }

  let firestoreProps = [];
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('properties').get(), 8000);
      firestoreProps = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    }
  } catch (e) {
    console.error('showSellRequests Firestore error:', e);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--ef-danger);">⚠️ Error fetching sell requests: ${e.message}. (Ensure you are logged in as admin to Firebase)</td></tr>`;
    }
    return;
  }

  adminSellRequests = firestoreProps.filter(p => p.ownerName);

  // Sort newest first
  adminSellRequests.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  renderSellReqTable(adminSellRequests);
}

function renderSellReqTable(sellReqs) {
  const tbody = document.getElementById('sellReqTableBody');
  if (!tbody) return;

  if (sellReqs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--ef-text-secondary);">No sell requests from users yet</td></tr>';
    return;
  }

  tbody.innerHTML = sellReqs.map((p, idx) => {
    const date = p.createdAt?.toDate ? p.createdAt.toDate().toLocaleDateString() : (p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'Just now');
    const statusClass = p.status === 'approved' ? 'ef-tag-approved' : p.status === 'pending' ? 'ef-tag-pending' : 'ef-tag-rejected';
    return `
      <tr>
        <td>#${(p.id || '').slice(-4)}</td>
        <td style="font-weight:600;color:var(--ef-text-primary);">${p.title}</td>
        <td><strong>${p.ownerName || '—'}</strong></td>
        <td><a href="tel:${p.mobile}" style="color:var(--ef-gold);font-weight:600;">${p.mobile || '—'}</a></td>
        <td>${p.location}</td>
        <td>${formatCurrency(p.price)}${p.type==='rent'?'/mo':''}</td>
        <td style="text-transform:capitalize;">${p.type}</td>
        <td><span class="ef-card-tag ${statusClass}">${p.status}</span></td>
        <td>
          <div class="admin-actions">
            <button onclick="viewSellRequestDetail('${p.id}')" title="View Details">👁️</button>
            ${p.status === 'pending' ? `<button onclick="approveProperty('${p.id}', -1).then(showSellRequests);" title="Approve">✅</button>` : ''}
            ${p.status === 'pending' ? `<button onclick="rejectProperty('${p.id}', -1).then(showSellRequests);" title="Reject">❌</button>` : ''}
            <button onclick="deleteProperty('${p.id}', -1).then(showSellRequests);" title="Delete">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function viewSellRequestDetail(id) {
  const p = adminSellRequests.find(sr => sr.id === id);
  if (!p) { showToast('Property not found', 'error'); return; }

  const date = p.createdAt?.toDate ? p.createdAt.toDate().toLocaleString() : (p.createdAt ? new Date(p.createdAt).toLocaleString() : 'Unknown');
  const content = document.getElementById('sellDetailContent');
  content.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div style="grid-column:1/-1;text-align:center;">
        <img src="${p.image || ''}" alt="Property" style="max-width:100%;max-height:250px;object-fit:cover;border-radius:12px;border:1px solid var(--ef-border);" onerror="this.style.display='none'">
      </div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">PROPERTY TITLE</strong><div style="font-size:16px;font-weight:600;">${p.title}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">LOCATION</strong><div style="font-size:16px;">${p.location}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">OWNER NAME</strong><div style="font-size:16px;font-weight:600;color:var(--ef-gold);">${p.ownerName || '—'}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">MOBILE NUMBER</strong><div style="font-size:16px;font-weight:600;"><a href="tel:${p.mobile}" style="color:var(--ef-gold);">📞 ${p.mobile || '—'}</a></div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">PRICE</strong><div style="font-size:16px;font-weight:600;">${formatCurrency(p.price)}${p.type==='rent'?'/mo':''}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">TYPE</strong><div style="font-size:16px;text-transform:capitalize;">${p.type}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">BEDROOMS</strong><div style="font-size:16px;">${p.bedrooms || '—'} BHK</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">BATHROOMS</strong><div style="font-size:16px;">${p.bathrooms || '—'}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">AREA</strong><div style="font-size:16px;">${p.area || '—'} sqft</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">AGENT</strong><div style="font-size:16px;">${p.agent || '—'}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">STATUS</strong><div style="font-size:16px;text-transform:capitalize;">${p.status}</div></div>
      <div><strong style="color:var(--ef-text-secondary);font-size:12px;">SUBMITTED</strong><div style="font-size:16px;">${date}</div></div>
      <div style="grid-column:1/-1;"><strong style="color:var(--ef-text-secondary);font-size:12px;">DESCRIPTION</strong><div style="font-size:14px;line-height:1.6;margin-top:4px;">${p.description || 'No description provided.'}</div></div>
      <div style="grid-column:1/-1;"><strong style="color:var(--ef-text-secondary);font-size:12px;">SUBMITTED BY</strong><div style="font-size:14px;">${p.submittedByEmail || p.submittedBy || '—'}</div></div>
    </div>
  `;

  // Wire up approve/reject buttons
  document.getElementById('sellDetailApproveBtn').onclick = function() {
    document.getElementById('sellDetailModal').style.display = 'none';
    approveProperty(id, -1).then(showSellRequests);
  };
  document.getElementById('sellDetailRejectBtn').onclick = function() {
    document.getElementById('sellDetailModal').style.display = 'none';
    rejectProperty(id, -1).then(showSellRequests);
  };
  document.getElementById('sellDetailModal').style.display = 'flex';
}

// ============================================
// REGISTERED USERS — Section
// ============================================

async function showUsersSection() {
  document.getElementById('mainTableWrap').style.display = 'none';
  document.getElementById('sellRequestsWrap').style.display = 'none';
  if (document.getElementById('paymentsWrap')) document.getElementById('paymentsWrap').style.display = 'none';
  if (document.getElementById('usersWrap')) document.getElementById('usersWrap').style.display = 'block';

  document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
  const btn = document.getElementById('usersTabBtn');
  if (btn) btn.classList.add('active');

  const tbody = document.getElementById('usersTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:40px;">Loading...</td></tr>';
  }

  let users = [];
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('users').get(), 8000);
      users = snap.docs.map(d => ({ ...d.data(), uid: d.id }));
    }
  } catch (e) {
    console.error('showUsersSection Firestore error:', e);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center;padding:40px;color:var(--ef-danger);">
            <div style="font-weight:600;margin-bottom:8px;font-size:16px;">⚠️ Firebase Permission Error</div>
            <div style="font-size:13px;color:var(--ef-text-secondary);margin-bottom:20px;">${e.message}</div>
            <div style="font-size:13px;background:var(--ef-surface);padding:16px;border-radius:12px;text-align:left;max-width:560px;margin:0 auto;border:1px solid var(--ef-border);line-height:1.6;color:var(--ef-text-primary);">
              <strong>How to fix this error:</strong><br>
              1. Go to your <strong>Firebase Console</strong> &rarr; <strong>Firestore Database</strong> &rarr; <strong>Rules</strong> tab.<br>
              2. Add read and write permissions for the <code>users</code> collection:<br>
              <pre style="margin:10px 0;background:#1E293B;color:#F8F8F2;padding:12px;border-radius:6px;font-family:monospace;font-size:12px;overflow-x:auto;border:1px solid rgba(255,255,255,0.1);">
match /users/{userId} {
  allow read, write: if true;
}</pre>
              3. Click <strong>Publish</strong>. Then refresh this page.
            </div>
          </td>
        </tr>
      `;
    }
    return;
  }

  // Sort by createdAt desc
  users.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  renderUsersTable(users);
}

function renderUsersTable(users) {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;

  if (users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--ef-text-secondary);">No registered users found in Firestore</td></tr>';
    return;
  }

  tbody.innerHTML = users.map(u => {
    const regDate = u.createdAt?.toDate ? u.createdAt.toDate().toLocaleString() : (u.createdAt ? new Date(u.createdAt).toLocaleString() : 'N/A');
    const lastLogin = u.lastLogin?.toDate ? u.lastLogin.toDate().toLocaleString() : (u.lastLogin ? new Date(u.lastLogin).toLocaleString() : 'N/A');
    const statusClass = u.role === 'admin' ? 'ef-tag-approved' : 'ef-tag-pending';
    
    return `
      <tr>
        <td>#${(u.uid || '').slice(-6) || '—'}</td>
        <td style="font-weight:600;color:var(--ef-text-primary);">${u.name || 'User'}</td>
        <td>${u.email || '—'}</td>
        <td><span class="ef-card-tag ${statusClass}">${u.role || 'buyer'}</span></td>
        <td>${regDate}</td>
        <td>${lastLogin}</td>
      </tr>
    `;
  }).join('');
}

// ============================================
// TOKEN PAYMENTS — Section
// ============================================

async function showPaymentsSection() {
  document.getElementById('mainTableWrap').style.display = 'none';
  document.getElementById('sellRequestsWrap').style.display = 'none';
  if (document.getElementById('usersWrap')) document.getElementById('usersWrap').style.display = 'none';
  if (document.getElementById('paymentsWrap')) document.getElementById('paymentsWrap').style.display = 'block';

  document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
  const btn = document.getElementById('paymentsTabBtn');
  if (btn) btn.classList.add('active');

  const tbody = document.getElementById('paymentsTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;">Loading...</td></tr>';
  }

  let payments = [];
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('payments').get(), 8000);
      payments = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    }
  } catch (e) {
    console.error('showPaymentsSection Firestore error:', e);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center;padding:40px;color:var(--ef-danger);">
            <div style="font-weight:600;margin-bottom:8px;font-size:16px;">⚠️ Firebase Permission Error</div>
            <div style="font-size:13px;color:var(--ef-text-secondary);margin-bottom:20px;">${e.message}</div>
            <div style="font-size:13px;background:var(--ef-surface);padding:16px;border-radius:12px;text-align:left;max-width:560px;margin:0 auto;border:1px solid var(--ef-border);line-height:1.6;color:var(--ef-text-primary);">
              <strong>How to fix this error:</strong><br>
              1. Go to your <strong>Firebase Console</strong> &rarr; <strong>Firestore Database</strong> &rarr; <strong>Rules</strong> tab.<br>
              2. Add read and write permissions for the <code>payments</code> collection:<br>
              <pre style="margin:10px 0;background:#1E293B;color:#F8F8F2;padding:12px;border-radius:6px;font-family:monospace;font-size:12px;overflow-x:auto;border:1px solid rgba(255,255,255,0.1);">
match /payments/{paymentId} {
  allow read, write: if true;
}</pre>
              3. Click <strong>Publish</strong>. Then refresh this page.
            </div>
          </td>
        </tr>
      `;
    }
    return;
  }

  // Sort by createdAt desc
  payments.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  renderPaymentsTable(payments);
}

function renderPaymentsTable(payments) {
  const tbody = document.getElementById('paymentsTableBody');
  if (!tbody) return;

  if (payments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--ef-text-secondary);">No token payments recorded in Firestore yet</td></tr>';
    return;
  }

  tbody.innerHTML = payments.map(p => {
    const date = p.createdAt?.toDate ? p.createdAt.toDate().toLocaleString() : (p.createdAt ? new Date(p.createdAt).toLocaleString() : 'N/A');
    
    return `
      <tr>
        <td style="font-weight:600;color:var(--ef-text-primary);">#${p.bookingId || '—'}</td>
        <td>${p.userEmail || '—'}</td>
        <td>${p.userName || '—'}</td>
        <td>${p.propertyTitle || '—'}</td>
        <td><strong>${formatCurrency(p.amount || 50000)}</strong></td>
        <td>${date}</td>
        <td><span class="ef-card-tag ef-tag-approved">${p.status || 'Confirmed'}</span></td>
      </tr>
    `;
  }).join('');
}
