// ============================================
// ESTATEFLOW — Global App Logic
// ============================================

// Dark Mode
const themeToggle = document.querySelector('.ef-theme-toggle');
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ef-theme', next);
  });
}
// Load saved theme
const savedTheme = localStorage.getItem('ef-theme');
if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);

// Mobile Menu
const mobileMenuBtn = document.querySelector('.ef-mobile-menu-btn');
const mobileMenu = document.querySelector('.ef-mobile-menu');
if (mobileMenuBtn && mobileMenu) {
  mobileMenuBtn.addEventListener('click', () => {
    const isOpen = mobileMenu.style.display === 'flex';
    mobileMenu.style.display = isOpen ? 'none' : 'flex';
  });
}

// Toast System
function showToast(message, type = 'success', duration = 3500) {
  let container = document.querySelector('.ef-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'ef-toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `ef-toast ${type}`;
  const icons = {
    success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️'
  };
  toast.innerHTML = `<span>${icons[type] || '✅'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// Lightbox
let lightboxImg = null;
function openLightbox(src) {
  let box = document.querySelector('.ef-lightbox');
  if (!box) {
    box = document.createElement('div');
    box.className = 'ef-lightbox';
    box.innerHTML = `<img src="" alt=""><button class="ef-lightbox-close">&times;</button>`;
    document.body.appendChild(box);
    box.querySelector('.ef-lightbox-close').addEventListener('click', closeLightbox);
    box.addEventListener('click', (e) => { if (e.target === box) closeLightbox(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });
  }
  lightboxImg = box.querySelector('img');
  lightboxImg.src = src;
  box.classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeLightbox() {
  const box = document.querySelector('.ef-lightbox');
  if (box) { box.classList.remove('active'); document.body.style.overflow = ''; }
}

// Auth State & UI
let currentUser = null;
let currentUserData = null;

function updateAuthUI(user, userData) {
  currentUser = user;
  currentUserData = userData;
  const authDivs = document.querySelectorAll('.ef-nav-auth');
  const userDivs = document.querySelectorAll('.ef-nav-user');
  const userNames = document.querySelectorAll('.ef-user-name');

  if (user) {
    authDivs.forEach(d => d.style.display = 'none');
    userDivs.forEach(d => d.style.display = 'flex');
    const name = userData?.name || user.displayName || user.email.split('@')[0];
    userNames.forEach(el => el.textContent = name);
  } else {
    authDivs.forEach(d => d.style.display = 'flex');
    userDivs.forEach(d => d.style.display = 'none');
  }
}

function logout() {
  if (typeof firebase !== 'undefined' && auth) {
    auth.signOut().then(() => {
      showToast('Logged out successfully', 'success');
      setTimeout(() => window.location.href = 'index.html', 800);
    });
  }
}

// Check if user is admin
async function isAdmin() {
  if (!currentUser || !currentUserData) return false;
  return currentUserData.role === 'admin';
}

// Admin Guard — call this on admin pages
function guardAdmin() {
  if (typeof firebase === 'undefined') return;
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      showToast('Please login as admin', 'error');
      setTimeout(() => window.location.href = 'login.html?redirect=admin.html', 600);
      return;
    }
    try {
      const snap = await db.collection('users').doc(user.uid).get();
      const data = snap.data();
      updateAuthUI(user, data);
      if (!data || data.role !== 'admin') {
        showToast('Access denied. Admins only.', 'error');
        setTimeout(() => window.location.href = 'index.html', 800);
      }
    } catch(err) {
      console.error(err);
      showToast('Access denied or permission error', 'error');
      setTimeout(() => window.location.href = 'index.html', 800);
    }
  });
}

// Auth Guard — call this on protected pages
function guardAuth() {
  if (typeof firebase === 'undefined') return;
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      showToast('Please login first', 'warning');
      setTimeout(() => window.location.href = 'login.html', 600);
    } else {
      try {
        const snap = await db.collection('users').doc(user.uid).get();
        updateAuthUI(user, snap.data());
      } catch (err) {
        console.error(err);
        updateAuthUI(user, null);
      }
    }
  });
}

// General Auth Listener (for nav)
if (typeof firebase !== 'undefined' && auth) {
  auth.onAuthStateChanged(async (user) => {
    if (user) {
      try {
        const snap = await db.collection('users').doc(user.uid).get();
        updateAuthUI(user, snap.data());
      } catch (err) {
        console.error(err);
        updateAuthUI(user, null);
      }
    } else {
      updateAuthUI(null, null);
    }
  });
}

// Scroll Reveal
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('animate-fade-up');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('[data-reveal]').forEach(el => {
  el.style.opacity = '0';
  revealObserver.observe(el);
});

// Format currency
function formatCurrency(num) {
  if (num >= 10000000) return '₹ ' + (num / 10000000).toFixed(2) + ' Cr';
  if (num >= 100000) return '₹ ' + (num / 100000).toFixed(1) + ' Lakh';
  return '₹ ' + num.toLocaleString();
}

// Format number
function formatNumber(num) {
  return num.toLocaleString('en-IN');
}
