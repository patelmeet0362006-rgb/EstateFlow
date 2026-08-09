# EstateFlow — Real Estate Management System

## 🚀 What's New in This Update

### 1. Password-Protected Admin Panel
- **admin-login.html** — New separate login gate for admin access
- Default password: `estateflow2026` (change in production)
- Admin button is hidden in bottom-left corner of homepage (NOT in navbar)
- 30-minute session timeout for security
- Wrong password shows shake animation + error message

### 2. Clean Registration
- Register page now only allows **Buyer** accounts
- Admin/Agent roles removed from public registration
- Added info banner explaining: "Agent accounts are created by admin verification only"
- This prevents security vulnerabilities

### 3. Dummy Payment System
- **"Book Now"** button on property detail page
- Beautiful card payment modal with live card preview
- Fake validation (card number, expiry, CVV, name)
- 2-second processing animation
- Success screen with booking receipt
- Clear disclaimer: "Demo Payment — No real money deducted"

---

## 📁 File Structure

```
estateflow/
├── index.html              (Landing Page + hidden admin button)
├── login.html              (Login with Email + Google)
├── register.html           (Buyer-only registration)
├── properties.html         (Approved properties only)
├── property-detail.html    (3D tour + AI chat + PAYMENT)
├── sell-property.html      (Submit → Pending approval)
├── dashboard.html          (User dashboard)
├── mortgage.html           (EMI calculator)
├── compare.html            (Side-by-side compare)
├── chat.html               (AI + Agent messaging)
├── about.html              (About + Contact)
├── admin-login.html        (NEW — Password gate)
├── admin.html              (Admin panel with lock screen)
├── css/style.css           (Design system)
├── js/firebase-config.js   (Paste your Firebase config here)
├── js/app.js               (Auth, dark mode, toast, lightbox)
├── js/properties.js        (Fetch approved properties)
└── js/admin.js             (Admin approval workflow)
```

---

## 🔐 Admin Access Flow

```
1. Homepage → Click ⚙️ button (bottom-left corner)
        ↓
2. admin-login.html → Enter password: estateflow2026
        ↓
3. admin.html → Full admin dashboard unlocked
        ↓
4. See Pending Approvals → Approve/Reject/Edit properties
        ↓
5. Add Property directly (auto-approved)
```

**Security:** If someone tries to open admin.html directly without password → Shows lock screen

---

## 💳 Payment Flow (Demo)

```
Property Detail Page → Click "💳 Book Now"
        ↓
Payment Modal opens → Enter fake card details
        ↓
Click "Pay ₹50,000" → 2 second processing
        ↓
Success screen with booking receipt
```

**Note:** This is a UI demo only. No real payment gateway is connected.

---

## 🔥 Firebase Setup (Required)

1. Go to https://console.firebase.google.com
2. Create project → Enable Email/Password Auth + Google Auth
3. Create Firestore Database (test mode)
4. Create Storage (test mode)
5. Copy config → Paste in `js/firebase-config.js`
6. Open `index.html` in browser

---

## 🎓 For College Demo

Tell your professor:
- "Admin access is password-protected with session timeout"
- "Registration is restricted to buyers only — agents need admin approval"
- "Payment system is UI-ready and can integrate with Razorpay in production"
- "All properties go through admin approval before appearing on the site"

---

Made with precision for modern real estate. 🏠
