// Code shared by every page: who is logged in, the navigation bar, logout
// and small pop-up messages (toasts).

const STATUS_LABELS = {
  submitted: 'Submitted',
  screening: 'Screening',
  interview: 'Interview',
  offered: 'Offered',
  hired: 'Hired',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn'
};

// The normal order of the hiring stages
const PIPELINE = ['submitted', 'screening', 'interview', 'offered', 'hired'];

// Every status, used for the dashboard bars
const ALL_STATUSES = ['submitted', 'screening', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'];

const JOB_TYPE_LABELS = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  internship: 'Internship',
  contract: 'Contract'
};

// Returns the logged-in user, or null for a visitor.
// When the server cannot be reached fetch throws, and the page shows "Cannot connect to server".
async function getCurrentUser() {
  const res = await fetch(`${API}/auth/me`, {
    method: 'GET',
    credentials: 'include'
  });

  if (!res.ok) return null;

  const data = await res.json().catch(() => ({}));
  return data.user || null;
}

// Fills <div id="navLinks"> with the right links for a visitor, candidate or admin
function renderNav(user) {
  const nav = document.getElementById('navLinks');
  let html = '<a href="index.html">Jobs</a>';

  if (!user) {
    html += '<a href="login.html">Login</a><a href="signup.html">Sign Up</a>';
  } else {
    if (user.role === 'admin') html += '<a href="admin.html">HR Dashboard</a>';
    html += '<a href="home.html">My Account</a>';
    html += `<span class="nav-user">${esc(user.username)}</span>`;
    html += '<button id="logoutBtn" class="btn-small">Logout</button>';
  }

  nav.innerHTML = html;

  if (user) {
    document.getElementById('logoutBtn').addEventListener('click', logout);
  }
}

async function logout() {
  await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' });
  window.location.href = 'login.html';
}

// Small message in the corner that disappears after 4 seconds
function showToast(text, type) {
  const box = document.getElementById('toasts');
  const toast = document.createElement('div');
  toast.className = 'toast';
  if (type) toast.classList.add('toast-' + type);
  toast.textContent = text;
  box.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('hidden');
  }, 4000);
}

// Shows a message under a form: type is 'error' or 'success'
function setMessage(id, text, type) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = 'form-message ' + type;
}

function formatSalary(salary) {
  return Number(salary).toFixed(2);
}

// Makes a button that runs onClick when it is clicked (used for Delete / Withdraw)
function makeButton(text, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}
