// HR Dashboard (admin only): overview, jobs, applications and users

// Same workflow rule as the backend: the stages HR can move an application to
const NEXT_STATUSES = {
  submitted: ['screening', 'rejected'],
  screening: ['interview', 'rejected'],
  interview: ['offered', 'rejected'],
  offered: ['hired', 'rejected'],
  hired: [],
  rejected: [],
  withdrawn: []
};

let allJobs = [];
let allApplications = [];
let allUsers = [];
let editingJobId = null;
let editingUserId = null;
let reviewingApplication = null;

// ---------- Tabs ----------
const TABS = ['Overview', 'Jobs', 'Applications', 'Users'];

function openTab(name) {
  TABS.forEach(tab => {
    const button = document.getElementById('tab' + tab);
    const panel = document.getElementById('panel' + tab);

    if (tab === name) {
      button.classList.add('active');
      panel.classList.remove('hidden');
    } else {
      button.classList.remove('active');
      panel.classList.add('hidden');
    }
  });
}

TABS.forEach(tab => {
  document.getElementById('tab' + tab).addEventListener('click', () => openTab(tab));
});

// ---------- Overview ----------
async function loadStats() {
  const statsBox = document.getElementById('stats');

  try {
    const res = await fetch(`${API}/admin/stats`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch the dashboard numbers');
    }

    const stats = data.data;

    statsBox.innerHTML = `
      <div class="stat">
        <span class="value">${esc(stats.candidates)}</span>
        <span class="label">Candidates</span>
      </div>
      <div class="stat">
        <span class="value">${esc(stats.openJobs)}</span>
        <span class="label">Open jobs</span>
      </div>
      <div class="stat">
        <span class="value">${esc(stats.closedJobs)}</span>
        <span class="label">Closed jobs</span>
      </div>
      <div class="stat">
        <span class="value">${esc(stats.applications)}</span>
        <span class="label">Applications</span>
      </div>`;

    // One bar for each stage; the width shows its share of all applications
    const bars = document.getElementById('statusBars');
    bars.innerHTML = '';

    for (const status of ALL_STATUSES) {
      const total = stats.applicationsByStatus[status] || 0; // stages with none stay 0

      let percent = 0;
      if (stats.applications > 0) {
        percent = total / stats.applications * 100;
      }

      const bar = document.createElement('div');
      bar.className = 'bar-row';
      bar.innerHTML = `
        <span>${STATUS_LABELS[status]}</span>
        <div class="bar-track">
          <div class="bar-fill badge-${status}" style="width: ${percent}%"></div>
        </div>
        <strong>${total}</strong>`;
      bars.appendChild(bar);
    }

  } catch (err) {
    console.error('Error fetching the dashboard numbers:', err);
    const msg = err instanceof TypeError
      ? 'Cannot connect to server. Is the backend running?'
      : err.message;
    statsBox.innerHTML = `<p class="error">${esc(msg)}</p>`;
  }
}

// ---------- Jobs ----------
async function loadJobs() {
  const table = document.getElementById('jobsTable');

  try {
    const res = await fetch(`${API}/jobs/all`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch jobs');
    }

    allJobs = data.data;
    table.innerHTML = '';

    allJobs.forEach(job => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${esc(job.title)}</td>
        <td>${esc(job.department)}</td>
        <td>${esc(JOB_TYPE_LABELS[job.jobType])}</td>
        <td>${esc(job.deadline || '-')}</td>
        <td><span class="badge badge-${esc(job.status)}">${esc(job.status)}</span></td>
        <td>${esc(job.applicationCount)}</td>`;

      const actions = document.createElement('td');
      actions.className = 'actions';
      actions.appendChild(makeButton('Edit', 'btn-small', () => editJob(job)));
      actions.appendChild(makeButton('Delete', 'btn-small btn-danger', () => deleteJob(job)));

      row.appendChild(actions);
      table.appendChild(row);
    });

  } catch (err) {
    console.error('Error fetching jobs:', err);
    const msg = err instanceof TypeError
      ? 'Cannot connect to server. Is the backend running?'
      : err.message;
    table.innerHTML = `<tr><td colspan="7" class="error">${esc(msg)}</td></tr>`;
  }
}

function editJob(job) {
  editingJobId = job.id;
  document.getElementById('jobTitle').value = job.title;
  document.getElementById('jobDepartment').value = job.department;
  document.getElementById('jobLocation').value = job.location;
  document.getElementById('jobType').value = job.jobType;
  document.getElementById('jobSalary').value = job.salary;
  document.getElementById('jobDeadline').value = job.deadline || '';
  document.getElementById('jobStatus').value = job.status;
  document.getElementById('jobDescription').value = job.description;

  document.getElementById('jobFormTitle').textContent = 'Edit Job: ' + job.title;
  document.getElementById('jobSubmitBtn').textContent = 'Save Changes';
  document.getElementById('jobCancelBtn').classList.remove('hidden');
  window.location.href = '#jobForm';
}

function resetJobForm() {
  editingJobId = null;
  document.getElementById('jobTitle').value = '';
  document.getElementById('jobDepartment').value = '';
  document.getElementById('jobLocation').value = '';
  document.getElementById('jobSalary').value = '';
  document.getElementById('jobDeadline').value = '';
  document.getElementById('jobDescription').value = '';
  document.getElementById('jobType').value = 'full-time';
  document.getElementById('jobStatus').value = 'open';
  document.getElementById('jobFormTitle').textContent = 'Post a New Job';
  document.getElementById('jobSubmitBtn').textContent = 'Post Job';
  document.getElementById('jobCancelBtn').classList.add('hidden');
}

document.getElementById('jobCancelBtn').addEventListener('click', resetJobForm);

document.getElementById('jobForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const job = {
    title: document.getElementById('jobTitle').value.trim(),
    department: document.getElementById('jobDepartment').value.trim(),
    location: document.getElementById('jobLocation').value.trim(),
    jobType: document.getElementById('jobType').value,
    salary: document.getElementById('jobSalary').value,
    deadline: document.getElementById('jobDeadline').value,
    status: document.getElementById('jobStatus').value,
    description: document.getElementById('jobDescription').value.trim()
  };

  if (!job.title || !job.department || !job.location || job.salary === '' || job.description.length < 20) {
    setMessage('jobMessage', 'Fill in every field (description at least 20 characters).', 'error');
    return;
  }

  // New job: POST, editing a job: PUT
  let method = 'POST';
  let url = `${API}/jobs`;
  if (editingJobId) {
    method = 'PUT';
    url = `${API}/jobs/${editingJobId}`;
  }

  try {
    const res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(job)
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      setMessage('jobMessage', data.message, 'success');
      resetJobForm();
      loadJobs();
      loadStats();
    } else {
      setMessage('jobMessage', data.message || 'Could not save the job', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('jobMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
});

async function deleteJob(job) {
  try {
    const res = await fetch(`${API}/jobs/${job.id}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      showToast(data.message, 'success');
    } else {
      showToast(data.message || 'Could not delete the job', 'error');
    }

    loadJobs();
    loadApplications();
    loadStats();
  } catch (err) {
    console.error(err);
    showToast('Could not connect to server. Is the backend running?', 'error');
  }
}

// ---------- Applications ----------
async function loadApplications() {
  const table = document.getElementById('applicationsTable');

  try {
    const res = await fetch(`${API}/applications`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch applications');
    }

    allApplications = data.data;
    showApplications();

  } catch (err) {
    console.error('Error fetching applications:', err);
    const msg = err instanceof TypeError
      ? 'Cannot connect to server. Is the backend running?'
      : err.message;
    table.innerHTML = `<tr><td colspan="5" class="error">${esc(msg)}</td></tr>`;
  }
}

// Shows the applications that match the search box and the stage filter
function showApplications() {
  const search = document.getElementById('appSearch').value.trim().toLowerCase();
  const status = document.getElementById('appStatusFilter').value;
  const table = document.getElementById('applicationsTable');

  const applications = [];
  for (const app of allApplications) {
    const matchesSearch = app.applicantName.toLowerCase().includes(search) ||
      app.applicantEmail.toLowerCase().includes(search) ||
      app.jobTitle.toLowerCase().includes(search);

    if (matchesSearch && (!status || app.status === status)) {
      applications.push(app);
    }
  }

  table.innerHTML = '';

  if (applications.length === 0) {
    table.innerHTML = '<tr><td colspan="5" class="muted">No applications found.</td></tr>';
    return;
  }

  applications.forEach(app => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${esc(app.applicantName)}<br><span class="muted">${esc(app.applicantEmail)}</span></td>
      <td>${esc(app.jobTitle)}</td>
      <td><span class="badge badge-${esc(app.status)}">${esc(STATUS_LABELS[app.status])}</span></td>
      <td>${esc(app.interviewDate || '-')}</td>`;

    const actions = document.createElement('td');
    actions.className = 'actions';
    actions.appendChild(makeButton('Review', 'btn-small', () => openReview(app)));
    actions.appendChild(makeButton('Delete', 'btn-small btn-danger', () => deleteApplication(app)));

    row.appendChild(actions);
    table.appendChild(row);
  });
}

document.getElementById('appSearch').addEventListener('input', showApplications);
document.getElementById('appStatusFilter').addEventListener('change', showApplications);

function openReview(app) {
  reviewingApplication = app;

  document.getElementById('reviewTitle').textContent = `${app.applicantName}: ${app.jobTitle}`;
  document.getElementById('reviewInfo').textContent =
    `${app.applicantEmail} · current stage: ${STATUS_LABELS[app.status]}`;
  document.getElementById('reviewLetter').textContent = app.coverLetter;
  document.getElementById('reviewNote').value = app.adminNote || '';
  document.getElementById('reviewDate').value = app.interviewDate || '';
  document.getElementById('reviewMessage').textContent = '';

  // Only the stages allowed by the workflow
  const select = document.getElementById('reviewStatus');
  const options = NEXT_STATUSES[app.status];
  select.innerHTML = '';
  for (const status of options) {
    select.innerHTML += `<option value="${status}">${STATUS_LABELS[status]}</option>`;
  }

  const finished = options.length === 0;
  select.disabled = finished;
  document.getElementById('reviewSaveBtn').disabled = finished;
  if (finished) setMessage('reviewMessage', 'This application is finished and cannot be moved.', 'error');

  showDateField();
  document.getElementById('reviewPanel').classList.remove('hidden');
  window.location.href = '#reviewPanel';
}

// The date is only needed when inviting to an interview
function showDateField() {
  const dateGroup = document.getElementById('interviewDateGroup');

  if (document.getElementById('reviewStatus').value === 'interview') {
    dateGroup.classList.remove('hidden');
  } else {
    dateGroup.classList.add('hidden');
  }
}

document.getElementById('reviewStatus').addEventListener('change', showDateField);

document.getElementById('reviewCloseBtn').addEventListener('click', () => {
  document.getElementById('reviewPanel').classList.add('hidden');
});

document.getElementById('reviewPanel').addEventListener('submit', async (e) => {
  e.preventDefault();

  const status = document.getElementById('reviewStatus').value;
  const interviewDate = document.getElementById('reviewDate').value;
  const adminNote = document.getElementById('reviewNote').value.trim();

  if (status === 'interview' && !interviewDate) {
    setMessage('reviewMessage', 'Choose the interview date', 'error');
    return;
  }

  try {
    const res = await fetch(`${API}/applications/${reviewingApplication.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status, interviewDate, adminNote })
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      showToast(data.message, 'success');
      document.getElementById('reviewPanel').classList.add('hidden');
      loadApplications();
      loadStats();
    } else {
      setMessage('reviewMessage', data.message || 'Could not update the application', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('reviewMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
});

async function deleteApplication(app) {
  try {
    const res = await fetch(`${API}/applications/${app.id}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      showToast(data.message, 'success');
    } else {
      showToast(data.message || 'Could not delete the application', 'error');
    }

    loadApplications();
    loadStats();
  } catch (err) {
    console.error(err);
    showToast('Could not connect to server. Is the backend running?', 'error');
  }
}

// ---------- Users ----------
async function loadUsers() {
  const table = document.getElementById('usersTable');

  try {
    const res = await fetch(`${API}/users`, {
      method: 'GET',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch users');
    }

    allUsers = data.data;
    table.innerHTML = '';

    allUsers.forEach(user => {
      let roleName = 'Candidate';
      if (user.role === 'admin') {
        roleName = 'HR admin';
      }

      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${esc(user.username)}</td>
        <td>${esc(user.email)}</td>
        <td><span class="badge badge-${esc(user.role)}">${roleName}</span></td>
        <td>${esc(user.phone || '-')}</td>`;

      const actions = document.createElement('td');
      actions.className = 'actions';
      actions.appendChild(makeButton('Edit', 'btn-small', () => editUser(user)));
      actions.appendChild(makeButton('Delete', 'btn-small btn-danger', () => deleteUser(user)));

      row.appendChild(actions);
      table.appendChild(row);
    });

  } catch (err) {
    console.error('Error fetching users:', err);
    const msg = err instanceof TypeError
      ? 'Cannot connect to server. Is the backend running?'
      : err.message;
    table.innerHTML = `<tr><td colspan="5" class="error">${esc(msg)}</td></tr>`;
  }
}

function editUser(user) {
  editingUserId = user.id;
  document.getElementById('userName').value = user.username;
  document.getElementById('userEmail').value = user.email;
  document.getElementById('userPassword').value = '';
  document.getElementById('userRole').value = user.role;

  document.getElementById('userFormTitle').textContent = 'Edit User: ' + user.username;
  document.getElementById('userPasswordHint').textContent = 'Leave empty to keep the current password';
  document.getElementById('userSubmitBtn').textContent = 'Save Changes';
  document.getElementById('userCancelBtn').classList.remove('hidden');
  window.location.href = '#userForm';
}

function resetUserForm() {
  editingUserId = null;
  document.getElementById('userName').value = '';
  document.getElementById('userEmail').value = '';
  document.getElementById('userPassword').value = '';
  document.getElementById('userRole').value = 'user';
  document.getElementById('userFormTitle').textContent = 'Add a User';
  document.getElementById('userPasswordHint').textContent = '8+ chars with upper, lower, number and special character';
  document.getElementById('userSubmitBtn').textContent = 'Add User';
  document.getElementById('userCancelBtn').classList.add('hidden');
}

document.getElementById('userCancelBtn').addEventListener('click', resetUserForm);

document.getElementById('userForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const user = {
    username: document.getElementById('userName').value.trim(),
    email: document.getElementById('userEmail').value.trim(),
    role: document.getElementById('userRole').value
  };
  const password = document.getElementById('userPassword').value;
  if (password) user.password = password;

  // New user: POST, editing a user: PUT
  let method = 'POST';
  let url = `${API}/users`;
  if (editingUserId) {
    method = 'PUT';
    url = `${API}/users/${editingUserId}`;
  }

  try {
    const res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(user)
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      setMessage('userMessage', data.message, 'success');
      resetUserForm();
      loadUsers();
      loadStats();
    } else {
      setMessage('userMessage', data.message || 'Could not save the user', 'error');
    }
  } catch (err) {
    console.error(err);
    setMessage('userMessage', 'Could not connect to server. Is the backend running?', 'error');
  }
});

async function deleteUser(user) {
  try {
    const res = await fetch(`${API}/users/${user.id}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      showToast(data.message, 'success');
    } else {
      showToast(data.message || 'Could not delete the user', 'error');
    }

    loadUsers();
    loadApplications();
    loadStats();
  } catch (err) {
    console.error(err);
    showToast('Could not connect to server. Is the backend running?', 'error');
  }
}

// ---------- Start ----------
async function initAdmin() {
  let user;

  try {
    user = await getCurrentUser();
  } catch (err) {
    console.error(err);
    document.getElementById('stats').innerHTML = '<p class="error">Cannot connect to server</p>';
    return;
  }

  if (!user) {
    window.location.href = 'login.html';
    return;
  }
  if (user.role !== 'admin') {
    window.location.href = 'home.html'; // candidates cannot open the dashboard
    return;
  }

  renderNav(user);
  loadStats();
  loadJobs();
  loadApplications();
  loadUsers();
}

initAdmin();
