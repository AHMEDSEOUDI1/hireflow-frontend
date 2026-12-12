// Job board: list, search and filter open jobs, show one job and apply for it

let allJobs = [];
let currentUser = null;

async function getJobs() {
    const result = document.getElementById('result');

    try {
        const response = await fetch(`${API}/jobs`, {
            method: 'GET',
            credentials: 'include'
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Failed to fetch jobs');
        }

        allJobs = data.data;
        fillDepartments();
        showJobs();

    } catch (error) {
        const msg = error instanceof TypeError
            ? 'Cannot connect to server. Is the backend running?'
            : error.message;
        result.innerHTML = `<p class="error">${esc(msg)}</p>`;
        console.error('Error fetching jobs:', error);
    }
}

// One option for every department that has an open job
function fillDepartments() {
    const select = document.getElementById('departmentFilter');
    const selected = select.value;
    const departments = [];

    select.innerHTML = '<option value="">All departments</option>';

    allJobs.forEach(job => {
        if (!departments.includes(job.department)) departments.push(job.department);
    });

    departments.forEach(department => {
        const option = document.createElement('option');
        option.value = department;
        option.textContent = department;
        select.appendChild(option);
    });

    select.value = selected;
}

// Shows the jobs that match the search box and the two filters
function showJobs() {
    const result = document.getElementById('result');
    const search = document.getElementById('searchInput').value.trim().toLowerCase();
    const department = document.getElementById('departmentFilter').value;
    const jobType = document.getElementById('typeFilter').value;

    const jobs = [];
    for (const job of allJobs) {
        const matchesSearch = job.title.toLowerCase().includes(search) ||
            job.location.toLowerCase().includes(search);

        if (matchesSearch && (!department || job.department === department) &&
            (!jobType || job.jobType === jobType)) {
            jobs.push(job);
        }
    }

    if (allJobs.length === 0) {
        result.innerHTML = '<p class="placeholder">No jobs available.</p>';
        return;
    }

    if (jobs.length === 0) {
        result.innerHTML = '<p class="placeholder">No jobs match your search.</p>';
        return;
    }

    result.innerHTML = '';

    jobs.forEach(job => {
        let deadlineText = 'No deadline';
        if (job.deadline) {
            deadlineText = 'Apply by ' + job.deadline;
        }

        const card = document.createElement('div');
        card.className = 'job-card';
        card.innerHTML = `
            <h3>${esc(job.title)}</h3>
            <p><strong>Department:</strong> ${esc(job.department)}</p>
            <p><strong>Location:</strong> ${esc(job.location)}</p>
            <p><span class="chip">${esc(JOB_TYPE_LABELS[job.jobType])}</span></p>
            <p class="price">EGP ${formatSalary(job.salary)} / month</p>
            <p class="muted">${esc(deadlineText)}</p>
        `;
        card.addEventListener('click', () => showJob(job.id));
        result.appendChild(card);
    });
}

// Loads one job (this also saves the "last viewed job" cookie) and shows the apply form
async function showJob(id) {
    const detail = document.getElementById('jobDetail');

    try {
        const response = await fetch(`${API}/jobs/${id}`, {
            method: 'GET',
            credentials: 'include'
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || 'Job not found');
        }

        const job = data.data;

        let deadlineText = 'No deadline';
        if (job.deadline) {
            deadlineText = 'Apply by ' + job.deadline;
        }

        let applyHtml;
        if (!currentUser) {
            applyHtml = '<p>Please <a href="login.html">log in</a> or <a href="signup.html">sign up</a> to apply.</p>';
        } else if (currentUser.role === 'admin') {
            applyHtml = '<p class="muted">You are logged in as HR. Candidates apply from this page.</p>';
        } else {
            applyHtml = `
                <form id="applyForm" class="apply-form" novalidate>
                    <h3>Apply for this job</h3>
                    <div class="input-group">
                        <label for="coverLetter">Cover letter (50 to 3000 characters)</label>
                        <textarea id="coverLetter" rows="7"></textarea>
                        <span class="char-count" id="charCount">0 / 3000</span>
                    </div>
                    <button type="submit">Submit Application</button>
                    <p id="applyMessage" class="form-message"></p>
                </form>`;
        }

        detail.innerHTML = `
            <div class="card">
                <h2>${esc(job.title)}</h2>
                <p class="job-meta">
                    <span class="chip">${esc(job.department)}</span>
                    <span class="chip">${esc(job.location)}</span>
                    <span class="chip">${esc(JOB_TYPE_LABELS[job.jobType])}</span>
                </p>
                <p class="price">EGP ${formatSalary(job.salary)} / month</p>
                <p class="muted">${esc(deadlineText)}</p>
                <p class="job-description">${esc(job.description)}</p>
                ${applyHtml}
            </div>`;

        detail.classList.remove('hidden');
        window.location.href = '#jobDetail'; // jump down to the details

        const form = document.getElementById('applyForm');
        if (form) {
            const letter = document.getElementById('coverLetter');
            letter.addEventListener('input', () => {
                document.getElementById('charCount').textContent = `${letter.value.length} / 3000`;
            });
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                applyForJob(job.id);
            });
        }

    } catch (error) {
        const msg = error instanceof TypeError
            ? 'Cannot connect to server. Is the backend running?'
            : error.message;
        showToast(msg, 'error');
        console.error('Error fetching job:', error);
    }
}

async function applyForJob(jobId) {
    const coverLetter = document.getElementById('coverLetter').value.trim();

    // Same rule as the backend
    if (coverLetter.length < 50 || coverLetter.length > 3000) {
        setMessage('applyMessage', 'The cover letter must be 50 to 3000 characters.', 'error');
        return;
    }

    try {
        const response = await fetch(`${API}/applications`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ jobId, coverLetter })
        });

        const data = await response.json().catch(() => ({}));

        if (response.ok) {
            setMessage('applyMessage', 'Application sent! Follow it in My Account.', 'success');
            document.getElementById('coverLetter').value = '';
            document.getElementById('charCount').textContent = '0 / 3000';
        } else {
            setMessage('applyMessage', data.message || 'Could not apply', 'error');
        }
    } catch (error) {
        console.error(error);
        setMessage('applyMessage', 'Could not connect to server. Is the backend running?', 'error');
    }
}

async function initJobBoard() {
    try {
        currentUser = await getCurrentUser();
    } catch (error) {
        console.error(error); // getJobs() below shows "Cannot connect to server"
        currentUser = null;
    }
    renderNav(currentUser);

    document.getElementById('searchInput').addEventListener('input', showJobs);
    document.getElementById('departmentFilter').addEventListener('change', showJobs);
    document.getElementById('typeFilter').addEventListener('change', showJobs);

    await getJobs();
}

// Countdown to Avengers: Doomsday in Egypt.
// The server sends the seconds left and the page takes 1 off every second,
// so the time on the user's computer is never used.
let secondsLeft = null;

async function loadCountdown() {
    try {
        const response = await fetch(`${API}/countdown`);
        const data = await response.json();
        secondsLeft = data.data.secondsLeft;
        showCountdown();
    } catch (error) {
        console.error(error);
        document.getElementById('countdownTime').textContent = 'Countdown unavailable';
    }
}

function showCountdown() {
    if (secondsLeft === null) return;

    const days = Math.floor(secondsLeft / 86400);
    const hours = Math.floor((secondsLeft % 86400) / 3600);
    const minutes = Math.floor((secondsLeft % 3600) / 60);
    const seconds = secondsLeft % 60;

    if (secondsLeft === 0) {
        document.getElementById('countdownTime').textContent = 'Out now in cinemas!';
    } else {
        document.getElementById('countdownTime').textContent = `${days}d ${hours}h ${minutes}m ${seconds}s`;
    }
}

function tickCountdown() {
    if (secondsLeft > 0) secondsLeft--;
    showCountdown();
}

initJobBoard();
loadCountdown();
setInterval(tickCountdown, 1000);       // take 1 second off every second
setInterval(loadCountdown, 60 * 1000);  // ask the server again every minute
