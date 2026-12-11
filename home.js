// My Account: profile, my applications with their progress, password and account deletion

function loadProfile(user) {
  let roleName = 'candidate';
  if (user.role === 'admin') {
    roleName = 'HR admin';
  }

  document.getElementById('welcomeText').textContent = 'Welcome ' + user.username;
  document.getElementById('roleText').textContent = user.email + ' (' + roleName + ')';

  document.getElementById('profileName').value = user.username;
  document.getElementById('profileHeadline').value = user.headline || '';
  document.getElementById('profilePhone').value = user.phone || '';
}

// The "continue where you left off" banner
async function loadLastViewedJob() {
  try {
    const res = await fetch(`${API}/jobs/last-viewed`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!res.ok) return; // no job viewed yet

    const data = await res.json().catch(() => ({}));
    const banner = document.getElementById('lastViewed');
    banner.innerHTML = `Last job you looked at: <strong>${esc(data.data.title)}</strong> (${esc(data.data.location)})
      &nbsp; <a href="index.html#jobs">Back to jobs</a>`;
    banner.classList.remove('hidden');
  } catch (err) {
    console.error(err); // no banner when the server cannot be reached
  }
}

// Builds the step-by-step tracker: Submitted > Screening > Interview > Offered > Hired
function pipelineHtml(status) {
  const stopped = status === 'rejected' || status === 'withdrawn';

  // Position of the current stage (-1 when rejected or withdrawn)
  let currentIndex = -1;
  PIPELINE.forEach((step, index) => {
    if (step === status) currentIndex = index;
  });

  let html = '<ol class="pipeline">';
  if (stopped) {
    html = '<ol class="pipeline stopped">';
  }

  PIPELINE.forEach((step, index) => {
    let className = '';
    if (index < currentIndex) className = 'done';
    if (index === currentIndex) className = 'current';
    html += `<li class="${className}"><span class="dot"></span>${STATUS_LABELS[step]}</li>`;
  });
  html += '</ol>';
  return html;
}

async function loadApplications() {
  const box = document.getElementById('applications');

  try {
    const res = await fetch(`${API}/applications/mine`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch applications');
    }

    if (data.data.length === 0) {
      box.innerHTML = '<p class="placeholder">You have not applied yet. <a href="index.html#jobs">Browse jobs</a></p>';
      return;
    }

    box.innerHTML = '';

    data.data.forEach(app => {
      let interviewHtml = '';
      if (app.interviewDate && app.status === 'interview') {
        interviewHtml = `<p class="interview-box">Interview date: <strong>${esc(app.interviewDate)}</strong></p>`;
      }

      const item = document.createElement('div');
      item.className = 'application';
      item.innerHTML = `
        <div class="application-top">
          <h4>${esc(app.jobTitle)}</h4>
          <span class="badge badge-${esc(app.status)}">${esc(STATUS_LABELS[app.status])}</span>
        </div>
        <p class="muted">${esc(app.department)} &middot; ${esc(app.location)}</p>
        ${pipelineHtml(app.status)}
        ${interviewHtml}
      `;

      // Withdraw is possible until there is a final decision
      if (app.status !== 'hired' && app.status !== 'rejected' && app.status !== 'withdrawn') {
        item.appendChild(makeButton('Withdraw', 'btn-small btn-secondary', () => withdraw(app.id)));
      }

      box.appendChild(item);
    });
  } catch (err) {
    console.error('Error fetching applications:', err);
    const msg = err instanceof TypeError
      ? 'Cannot connect to server. Is the backend running?'
      : err.message;
    box.innerHTML = `<p class="error">${esc(msg)}</p>`;
  }
}

async function withdraw(id) {
  try {
    const res = await fetch(`${API}/applications/${id}/withdraw`, {
      method: 'PUT',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      showToast(data.message, 'success');
    } else {
      showToast(data.message || 'Could not withdraw the application', 'error');
    }

    loadApplications();
  } catch (err) {
    console.error(err);
    showToast('Could not connect to server. Is the backend running?', 'error');
  }
}

document.getElementById('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = document.getElementById('profileName').value.trim();
  const headline = document.getElementById('profileHeadline').value.trim();
  const phone = document.getElementById('profilePhone').value.trim();

  if (username.length < 2) {
    setMessage('profileMessage', 'Name must be at least 2 characters', 'error');
    return;
  }

  try {
    const res = await fetch(`${API}/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, headline, phone })
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      setMessage('profileMessage', data.message, 'success');
      loadProfile(data.data);
    } else {
      setMessage('profileMessage', data.message || 'Could not save your details', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('profileMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
});

document.getElementById('passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;

  try {
    const res = await fetch(`${API}/profile/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      setMessage('passwordMessage', data.message, 'success');

      // The server logged us out: log in again with the new password
      setTimeout(() => { window.location.href = 'login.html'; }, 1500);
    } else {
      setMessage('passwordMessage', data.message || 'Could not change the password', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('passwordMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
});

async function deleteAccount() {
  try {
    const res = await fetch(`${API}/profile`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      window.location.href = 'index.html';
    } else {
      setMessage('deleteMessage', data.message || 'Could not delete the account', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('deleteMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
}

document.getElementById('deleteAccountBox').appendChild(
  makeButton('Delete My Account', 'btn-danger', deleteAccount)
);

async function initHome() {
  let user;

  try {
    user = await getCurrentUser();
  } catch (err) {
    console.error(err);
    document.getElementById('welcomeText').textContent = 'Cannot connect to server';
    return;
  }

  if (!user) {
    window.location.href = 'login.html'; // not logged in
    return;
  }

  renderNav(user);
  loadProfile(user);
  loadLastViewedJob();

  if (user.role === 'admin') {
    document.getElementById('applicationsCard').classList.add('hidden');
  } else {
    loadApplications();
  }
}

initHome();
