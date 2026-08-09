// ============================================
// ESTATEFLOW — Properties Logic
// ============================================

let allProperties = [];
let filteredProperties = [];

// Helper to fetch with timeout
async function fetchWithTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms))
  ]);
}

async function loadProperties(filters = {}) {
  const grid = document.getElementById('propertiesGrid');
  if (!grid) return;

  grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;"><div class="ef-skeleton" style="height:200px;width:100%;max-width:400px;margin:0 auto;border-radius:16px;"></div></div>';

  // IDs that were deleted by admin — never show these again
  const deletedIds = JSON.parse(localStorage.getItem('ef_deleted_ids') || '[]');

  let firestoreProps = [];
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('properties').where('status', '==', 'approved').get(), 8000);
      firestoreProps = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    }
  } catch (e) {
    console.error('loadProperties error or timeout:', e);
  }

  // Get local custom properties (approved only, not deleted)
  const localProps = JSON.parse(localStorage.getItem('ef_custom_properties') || '[]')
    .filter(p => p.status === 'approved' && !deletedIds.includes(p.id));

  // Combine and deduplicate — filter out deleted IDs
  const combinedMap = new Map();
  localProps.forEach(p => combinedMap.set(p.id, p));
  firestoreProps.filter(p => !deletedIds.includes(p.id)).forEach(p => combinedMap.set(p.id, p));

  let props = Array.from(combinedMap.values());

  // Sort client-side by createdAt descending
  props.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  allProperties = props;
  applyFilters(filters);
}

function getDemoProperties() {
  // No hardcoded demo properties — only real admin-added properties are shown
  return [];
}

function applyFilters(filters) {
  filteredProperties = allProperties.filter(p => {
    if (filters.type && filters.type !== 'all' && p.type !== filters.type) return false;
    if (filters.minPrice && p.price < parseInt(filters.minPrice)) return false;
    if (filters.maxPrice && p.price > parseInt(filters.maxPrice)) return false;
    if (filters.bedrooms && filters.bedrooms !== 'any' && p.bedrooms !== parseInt(filters.bedrooms)) return false;
    if (filters.location && !p.location.toLowerCase().includes(filters.location.toLowerCase())) return false;
    if (filters.search && !p.title.toLowerCase().includes(filters.search.toLowerCase())) return false;
    return true;
  });
  renderProperties();
}

function renderProperties() {
  const grid = document.getElementById('propertiesGrid');
  const countEl = document.getElementById('propertyCount');
  if (!grid) return;

  if (countEl) countEl.textContent = filteredProperties.length + ' properties found';

  if (filteredProperties.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px 20px;">
      <div style="font-size:48px;margin-bottom:16px;">🏠</div>
      <h3 style="font-size:20px;font-weight:600;margin-bottom:8px;">No properties found</h3>
      <p style="color:var(--ef-text-secondary);">Try adjusting your filters or search criteria</p>
    </div>`;
    return;
  }

  grid.innerHTML = filteredProperties.map(p => `
    <div class="ef-card" data-reveal>
      <div style="position:relative;overflow:hidden;">
        <img src="${p.image}" alt="${p.title}" class="ef-card-img" onclick="openLightbox('${p.image}')" style="cursor:zoom-in;" onerror="this.src='https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=600&h=400&fit=crop'">
        <span class="ef-card-tag ${p.type === 'sale' ? 'ef-tag-sale' : 'ef-tag-rent'}">${p.type === 'sale' ? 'For Sale' : 'For Rent'}</span>
      </div>
      <div class="ef-card-body">
        <div class="ef-card-price">${formatCurrency(p.price)}${p.type === 'rent' ? '/mo' : ''}</div>
        <div class="ef-card-title">${p.title}</div>
        <div class="ef-card-location">📍 ${p.location}</div>
        <div class="ef-card-meta">
          <span>🛏 ${p.bedrooms} BHK</span>
          <span>🛁 ${p.bathrooms}</span>
          <span>📐 ${p.area} sqft</span>
        </div>
        <div style="margin-top:16px;display:flex;gap:8px;">
          <a href="property-detail.html?id=${p.id}" class="ef-btn ef-btn-primary ef-btn-sm" style="flex:1;">View Details</a>
          <button onclick="compareAdd('${p.id}')" class="ef-btn ef-btn-ghost ef-btn-sm">⚖️ Compare</button>
        </div>
      </div>
    </div>
  `).join('');

  // Re-observe new elements
  document.querySelectorAll('[data-reveal]').forEach(el => {
    el.style.opacity = '0';
    revealObserver.observe(el);
  });
}

// Compare functionality (session-based)
let compareList = JSON.parse(sessionStorage.getItem('ef_compare') || '[]');
function compareAdd(id) {
  if (compareList.includes(id)) {
    showToast('Already in compare list', 'warning');
    return;
  }
  if (compareList.length >= 3) {
    showToast('You can compare max 3 properties', 'warning');
    return;
  }
  compareList.push(id);
  sessionStorage.setItem('ef_compare', JSON.stringify(compareList));
  showToast('Added to compare', 'success');
}

// Load featured for homepage
async function loadFeatured() {
  const grid = document.getElementById('featuredGrid');
  if (!grid) return;
  
  const deletedIds = JSON.parse(localStorage.getItem('ef_deleted_ids') || '[]');

  let firestoreProps = [];
  try {
    if (typeof db !== 'undefined') {
      const snap = await fetchWithTimeout(db.collection('properties').where('status', '==', 'approved').get(), 8000);
      firestoreProps = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    }
  } catch (e) {
    console.error('loadFeatured Firestore error:', e);
  }

  const localProps = JSON.parse(localStorage.getItem('ef_custom_properties') || '[]')
    .filter(p => p.status === 'approved' && !deletedIds.includes(p.id));

  const combinedMap = new Map();
  localProps.forEach(p => combinedMap.set(p.id, p));
  firestoreProps.filter(p => !deletedIds.includes(p.id)).forEach(p => combinedMap.set(p.id, p));

  let props = Array.from(combinedMap.values());
  props.sort((a, b) => {
    const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt || 0);
    const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt || 0);
    return tb - ta;
  });

  props = props.slice(0, 3);
  renderFeatured(props);
}

function renderFeatured(props) {
  const grid = document.getElementById('featuredGrid');
  if (!grid) return;
  grid.innerHTML = props.map(p => `
    <div class="ef-card" data-reveal>
      <div style="position:relative;overflow:hidden;">
        <img src="${p.image}" alt="${p.title}" class="ef-card-img" onclick="openLightbox('${p.image}')" style="cursor:zoom-in;" onerror="this.src='https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=600&h=400&fit=crop'">
        <span class="ef-card-tag ${p.type === 'sale' ? 'ef-tag-sale' : 'ef-tag-rent'}">${p.type === 'sale' ? 'For Sale' : 'For Rent'}</span>
      </div>
      <div class="ef-card-body">
        <div class="ef-card-price">${formatCurrency(p.price)}${p.type === 'rent' ? '/mo' : ''}</div>
        <div class="ef-card-title">${p.title}</div>
        <div class="ef-card-location">📍 ${p.location}</div>
        <div class="ef-card-meta">
          <span>🛏 ${p.bedrooms} BHK</span>
          <span>🛁 ${p.bathrooms}</span>
          <span>📐 ${p.area} sqft</span>
        </div>
        <div style="margin-top:16px;">
          <a href="property-detail.html?id=${p.id}" class="ef-btn ef-btn-primary ef-btn-sm" style="width:100%;">View Details</a>
        </div>
      </div>
    </div>
  `).join('');
}
