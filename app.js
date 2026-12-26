(() => {
  const STORAGE_KEY = "beauticianindex_jobs_state_v2";
  const LEGACY_KEY = "beauticianindex_jobs_state_v1";

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function defaultSettings() {
    return {
      siteName: "BeauticianIndex Jobs",
      domain: "beauticianindex.in",
      ownerName: "Abdul Ruab Nisthar",
      supportPhone: "",
      enforceTwoWayPaid: true,
      newJobStatus: "active",
      adminPass: "admin123"
    };
  }

  function seedState() {
    return {
      jobs: window.BI_SAMPLE_JOBS.map(j => ({ ...clone(j), status: j.status || "active" })),
      workers: window.BI_SAMPLE_WORKERS.map(w => ({ ...clone(w), status: w.status || "active" })),
      users: (window.BI_SAMPLE_USERS || []).map(u => clone(u)),
      savedJobs: [],
      savedWorkers: [],
      applications: [],
      invites: [],
      viewerPaid: false,
      currentUserId: null,
      adminAuthed: false,
      settings: defaultSettings()
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        const seeded = seedState();
        return {
          jobs: Array.isArray(p.jobs) ? p.jobs : seeded.jobs,
          workers: Array.isArray(p.workers) ? p.workers : seeded.workers,
          users: Array.isArray(p.users) ? p.users : seeded.users,
          savedJobs: Array.isArray(p.savedJobs) ? p.savedJobs : [],
          savedWorkers: Array.isArray(p.savedWorkers) ? p.savedWorkers : [],
          applications: Array.isArray(p.applications) ? p.applications : [],
          invites: Array.isArray(p.invites) ? p.invites : [],
          viewerPaid: Boolean(p.viewerPaid),
          currentUserId: p.currentUserId || null,
          adminAuthed: Boolean(p.adminAuthed),
          settings: { ...defaultSettings(), ...(p.settings || {}) }
        };
      }
      // Migrate v1 state if present
      const legacyRaw = localStorage.getItem(LEGACY_KEY);
      if (legacyRaw) {
        const v1 = JSON.parse(legacyRaw);
        const base = seedState();
        const customJobs = Array.isArray(v1.customJobs) ? v1.customJobs : [];
        const customWorkers = Array.isArray(v1.customWorkers) ? v1.customWorkers : [];
        return {
          ...base,
          jobs: [...customJobs, ...base.jobs],
          workers: [...customWorkers, ...base.workers],
          savedJobs: Array.isArray(v1.savedJobs) ? v1.savedJobs : [],
          savedWorkers: Array.isArray(v1.savedWorkers) ? v1.savedWorkers : [],
          applications: Array.isArray(v1.applications) ? v1.applications : [],
          invites: Array.isArray(v1.invites) ? v1.invites : [],
          viewerPaid: Boolean(v1.viewerPaid)
        };
      }
    } catch {}
    return seedState();
  }

  let state = loadState();
  let activeTab = "jobs";
  let activeAdminTab = "users";
  let adminUserFilter = "all";
  let searchMode = "jobs";
  let searchKeyword = "";
  let lastRegisteredJobId = null;

  function currentUser() {
    if (!state.currentUserId) return null;
    const u = state.users.find(x => x.id === state.currentUserId);
    if (!u || u.status === "suspended") {
      state.currentUserId = null;
      return null;
    }
    return u;
  }

  function viewerIsPaid() {
    const u = currentUser();
    return u ? Boolean(u.paidPlan) : Boolean(state.viewerPaid);
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    updateCounts();
  }

  function publicJobs() {
    return state.jobs.filter(j => (j.status || "active") === "active");
  }

  function publicWorkers() {
    return state.workers.filter(w => (w.status || "active") !== "hidden");
  }

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  function formatINR(num) {
    return "₹" + Number(num || 0).toLocaleString("en-IN");
  }

  function digitsOnly(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0]?.toUpperCase() || "")
      .join("");
  }

  function whatsappUrl(phone, text) {
    const clean = digitsOnly(phone);
    return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
  }

  function generateRefId() {
    const year = new Date().getFullYear();
    return `BIJ-${year}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  }

  function isBothPaid(otherPartyPaid) {
    if (!state.settings.enforceTwoWayPaid) return true;
    return viewerIsPaid() && Boolean(otherPartyPaid);
  }

  function maskPhone(phone) {
    const d = digitsOnly(phone);
    const tail = d.length >= 2 ? d.slice(-2) : "XX";
    return `+91 ••••• •••${tail}`;
  }

  let toastTimer = null;
  function toast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function applySettingsToUi() {
    const s = state.settings;
    document.querySelectorAll(".brand-domain").forEach(el => { el.textContent = s.domain; });
    const ownerLine = document.getElementById("adminOwnerLine");
    if (ownerLine) {
      ownerLine.textContent = `Managed by ${s.ownerName} • ${s.domain} • Privacy Rule: ${s.enforceTwoWayPaid ? "Two-Way Paid ON" : "Public Contacts ON"}`;
    }
  }

  function updatePlanUi() {
    const u = currentUser();
    const isPaid = viewerIsPaid();
    const pill = document.getElementById("openPlanBtn");
    const label = document.getElementById("navPlanLabel");
    const statusText = document.getElementById("planModalStatusText");
    const freeBtn = document.getElementById("setPlanFreeBtn");
    const paidBtn = document.getElementById("setPlanPaidBtn");
    const authBtn = document.getElementById("openUserAuthBtn");
    if (pill && label) {
      pill.classList.toggle("paid", isPaid);
      pill.classList.toggle("free", !isPaid);
      label.textContent = isPaid ? "Paid Plan ✓" : "Free Plan";
    }
    if (authBtn) {
      if (u) {
        const shortName = u.name.split(/\s+/).slice(0, 2).join(" ");
        authBtn.textContent = `${shortName} (${u.type === "parlour" ? "Parlour" : "Worker"})`;
        authBtn.classList.add("active");
      } else {
        authBtn.textContent = "Login";
        authBtn.classList.remove("active");
      }
    }
    if (statusText) {
      statusText.textContent = !state.settings.enforceTwoWayPaid
        ? "Admin currently turned off Two-Way Paid restrictions — all contacts are public."
        : u
          ? `Signed in as ${u.name} (${u.type === "parlour" ? "Parlour / Employer" : "Beauty Worker"}). Your plan is ${isPaid ? "Paid Member" : "Free"} (controlled by Admin).`
          : isPaid
            ? "You are on the Paid Member plan. Contacts & addresses unlock automatically for Paid listings/workers (two-way match)."
            : "You are on the Free plan. All phone numbers, WhatsApp links, and exact addresses are hidden until BOTH parties are Paid.";
    }
    if (freeBtn && paidBtn) {
      freeBtn.className = isPaid ? "btn-outline btn-sm" : "btn-primary btn-sm";
      paidBtn.className = isPaid ? "btn-primary btn-sm" : "btn-outline btn-sm";
    }
  }

  function lockStatusMessage(otherPaid) {
    const vp = viewerIsPaid();
    if (!vp && !otherPaid) {
      return "Both parties are on Free plans. Phone number, WhatsApp & exact address unlock only when BOTH parlour and worker are Paid members.";
    }
    if (!vp && otherPaid) {
      return "This party is a Paid member ✓. Activate your Paid plan to unlock phone number, WhatsApp & exact address both ways.";
    }
    return "You are a Paid member ✓, but this party is still on a Free plan. Contact details unlock once both parties are Paid.";
  }

  function setViewerPaid(paid) {
    const u = currentUser();
    if (u) {
      u.paidPlan = Boolean(paid);
    } else {
      state.viewerPaid = Boolean(paid);
    }
    saveState();
    updatePlanUi();
    renderJobs();
    renderWorkers();
    if (activeTab === "admin") renderAdmin();
    toast(Boolean(paid) ? "Paid Plan active! Two-way Paid matches are now unlocked." : "Switched to Free Plan. All contacts & addresses are hidden.");
  }

  function populateSelects() {
    const cats = window.BI_CATEGORIES;
    const cities = window.BI_CITIES;
    const addOpts = (id, list, keepFirst) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const first = keepFirst ? sel.options[0]?.outerHTML || "" : "";
      sel.innerHTML = first + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    };

    ["heroCity", "jobCityFilter", "workerCityFilter"].forEach(id => addOpts(id, cities, true));
    ["jobCategoryFilter", "workerRoleFilter"].forEach(id => addOpts(id, cats, true));
    ["pjCategory", "vrCategory", "ejCategory", "pwRole", "ewRole"].forEach(id => addOpts(id, cats, false));
    ["pjCity", "vrCity", "ejCity", "pwCity", "ewCity", "auCity"].forEach(id => addOpts(id, cities, false));
  }

  function updateCounts() {
    const jobs = publicJobs();
    const workers = publicWorkers();
    const citySet = new Set([...jobs.map(j => j.city), ...workers.map(w => w.city)]);
    document.getElementById("statJobs").textContent = jobs.length;
    document.getElementById("statWorkers").textContent = workers.length;
    document.getElementById("statCities").textContent = citySet.size;
    document.getElementById("savedCount").textContent =
      state.savedJobs.length + state.savedWorkers.length + state.applications.length + state.invites.length;
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.remove("active"));
    const map = {
      jobs: "jobsSection",
      workers: "workersSection",
      register: "registerSection",
      employers: "employersSection",
      admin: "adminSection"
    };
    document.getElementById(map[tabName] || "jobsSection").classList.add("active");

    if (tabName === "jobs" || tabName === "workers") setSearchMode(tabName);
    if (tabName === "jobs") renderJobs();
    if (tabName === "workers") renderWorkers();
    if (tabName === "register") {
      renderLiveVacancyPreview();
      renderRegisteredVacancies();
    }
    if (tabName === "employers") renderCategoriesShowcase();
    if (tabName === "admin") renderAdmin();
  }

  function setSearchMode(mode) {
    searchMode = mode;
    document.querySelectorAll(".mode-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.mode === mode));
    document.getElementById("heroKeyword").placeholder = mode === "jobs"
      ? "Role, skill, or salon (e.g. Hair Stylist, Bridal)"
      : "Skill or specialization (e.g. Nail Artist, Spa)";
  }

  function renderJobs() {
    const category = document.getElementById("jobCategoryFilter").value;
    const city = document.getElementById("jobCityFilter").value;
    const type = document.getElementById("jobTypeFilter").value;
    const exp = document.getElementById("jobExpFilter").value;
    const wantAcc = document.getElementById("filterAccommodation").checked;
    const wantFood = document.getElementById("filterFood").checked;
    const wantComm = document.getElementById("filterCommission").checked;
    const sort = document.getElementById("jobSort").value;
    const q = searchKeyword.trim().toLowerCase();

    let list = publicJobs().filter(job => {
      if (category && job.category !== category) return false;
      if (city && job.city !== city) return false;
      if (type && job.type !== type) return false;
      if (exp && job.experience !== exp) return false;
      if (wantAcc && !(job.perks || []).includes("Accommodation")) return false;
      if (wantFood && !(job.perks || []).includes("Food")) return false;
      if (wantComm && !(job.perks || []).includes("Commission")) return false;
      if (q) {
        const hay = `${job.title} ${job.salon} ${job.category} ${job.city} ${job.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "salary") list.sort((a, b) => (b.salaryMax || 0) - (a.salaryMax || 0));
    else list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    document.getElementById("jobsResultMeta").textContent = q
      ? `Showing ${list.length} opening(s) for "${searchKeyword.trim()}"`
      : `Showing ${list.length} parlour & salon opening(s)`;

    const container = document.getElementById("jobsList");
    if (list.length === 0) {
      container.innerHTML = `<div class="empty-state"><h3>No matching job openings</h3><p>Try clearing some filters or search a different city.</p></div>`;
      return;
    }

    container.innerHTML = list.map(job => {
      const isSaved = state.savedJobs.includes(job.id);
      const isApplied = state.applications.some(a => a.jobId === job.id);
      const unlocked = isBothPaid(job.paidPlan);
      const waText = `Hi ${job.salon}, I saw your opening for "${job.title}" (${job.city}) on ${state.settings.siteName} (${state.settings.domain}) and would like to apply.`;
      return `<article class="job-card ${job.featured ? "featured" : ""}">
        <div class="job-top">
          <div>
            <div class="job-title-row">
              <h3 class="job-title">${esc(job.title)}</h3>
              ${job.urgency === "Urgent" ? `<span class="chip chip-urgent">Urgent</span>` : ""}
              ${job.paidPlan ? `<span class="chip chip-paid">Paid Party</span>` : `<span class="chip chip-paused">Free Party</span>`}
              ${job.verified ? `<span class="chip chip-green">Verified Salon</span>` : ""}
              ${job.featured ? `<span class="chip chip-gold">Featured</span>` : ""}
            </div>
            <div class="salon-name">${esc(job.salon)} &middot; ${esc(job.category)}${job.openings > 1 ? ` &middot; ${esc(job.openings)} openings` : ""}</div>
          </div>
          <button class="save-btn ${isSaved ? "saved" : ""}" data-save-job="${esc(job.id)}">${isSaved ? "Saved" : "Save"}</button>
        </div>

        <div class="job-meta">
          <span class="meta-item salary-text">${formatINR(job.salaryMin)} - ${formatINR(job.salaryMax)} / mo</span>
          <span class="meta-item">${unlocked ? `${esc(job.area)}, ${esc(job.city)}` : `${esc(job.city)} <span style="color:var(--muted);font-size:12px;">(Address hidden)</span>`}</span>
          <span class="meta-item">${esc(job.type)}</span>
          <span class="meta-item">Exp: ${esc(job.experience)}</span>
        </div>

        <p class="job-desc">${esc(job.description)}</p>
        <div class="chips-row">${(job.perks || []).map(p => `<span class="chip">${esc(p)}</span>`).join("")}</div>

        <div class="job-footer">
          <span class="posted-time">Posted ${esc(job.postedLabel || "Recently")} &middot; ${esc(job.hours || "Full Day")}</span>
          <div class="card-actions">
            ${unlocked
              ? `<a class="btn-whatsapp btn-sm" href="${whatsappUrl(job.phone, waText)}" target="_blank" rel="noopener">WhatsApp</a>`
              : `<button type="button" class="locked-pill" data-open-plan="1">&#128274; Contact Locked</button>`}
            <button class="btn-primary btn-sm" data-open-job="${esc(job.id)}">${isApplied ? "Applied (View)" : unlocked ? "View & Apply" : "View Details"}</button>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  function renderWorkers() {
    const role = document.getElementById("workerRoleFilter").value;
    const city = document.getElementById("workerCityFilter").value;
    const avail = document.getElementById("workerAvailFilter").value;
    const sort = document.getElementById("workerSort").value;
    const q = searchKeyword.trim().toLowerCase();

    let list = publicWorkers().filter(w => {
      if (role && w.role !== role) return false;
      if (city && w.city !== city) return false;
      if (avail && w.availability !== avail) return false;
      if (q) {
        const hay = `${w.name} ${w.role} ${w.city} ${(w.skills || []).join(" ")} ${w.bio}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "exp") list.sort((a, b) => (b.experience || 0) - (a.experience || 0));
    else list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    document.getElementById("workersResultMeta").textContent = q
      ? `Showing ${list.length} beauty worker(s) for "${searchKeyword.trim()}"`
      : `Showing ${list.length} available beauty professional(s)`;

    const container = document.getElementById("workersList");
    if (list.length === 0) {
      container.innerHTML = `<div class="empty-state"><h3>No matching beauty workers</h3><p>Try resetting filters or searching another city or specialization.</p></div>`;
      return;
    }

    container.innerHTML = list.map(w => {
      const isSaved = state.savedWorkers.includes(w.id);
      const isInvited = state.invites.some(i => i.workerId === w.id);
      const unlocked = isBothPaid(w.paidPlan);
      const waText = `Hi ${w.name}, we found your profile (${w.role}) on ${state.settings.siteName} (${state.settings.domain}) and would like to discuss an opportunity.`;
      return `<article class="worker-card">
        <div class="worker-head">
          <div class="worker-identity">
            <div class="avatar">${esc(initials(w.name))}</div>
            <div>
              <div class="worker-name">${esc(w.name)}</div>
              <div class="worker-role">${esc(w.role)}</div>
              <div style="margin-top:4px;">${w.paidPlan ? `<span class="chip chip-paid" style="font-size:10.5px;">Paid Party</span>` : `<span class="chip chip-paused" style="font-size:10.5px;">Free Party</span>`}</div>
            </div>
          </div>
          <button class="save-btn ${isSaved ? "saved" : ""}" data-save-worker="${esc(w.id)}">${isSaved ? "Saved" : "Save"}</button>
        </div>
        <div class="worker-stats">
          <div><span class="ws-label">City</span><span class="ws-val">${esc(w.city)}</span></div>
          <div><span class="ws-label">Experience</span><span class="ws-val">${esc(w.experience)} yrs</span></div>
          <div><span class="ws-label">Expected</span><span class="ws-val">${formatINR(w.expectedSalary)}</span></div>
        </div>
        <p class="worker-bio">${esc(w.bio)}</p>
        <div class="chips-row" style="margin-bottom:0;">
          <span class="chip chip-green">${esc(w.availability)}</span>
          ${(w.skills || []).slice(0, 3).map(s => `<span class="chip">${esc(s)}</span>`).join("")}
        </div>
        <div class="job-footer" style="margin-top:4px;">
          ${unlocked
            ? `<a class="btn-whatsapp btn-sm" href="${whatsappUrl(w.phone, waText)}" target="_blank" rel="noopener">WhatsApp</a>`
            : `<button type="button" class="locked-pill" data-open-plan="1">&#128274; Phone Hidden</button>`}
          <button class="btn-primary btn-sm" data-open-worker="${esc(w.id)}">${isInvited ? "Invited (View)" : unlocked ? "View & Hire" : "View Profile"}</button>
        </div>
      </article>`;
    }).join("");
  }

  function renderCategoriesShowcase() {
    const jobs = publicJobs();
    const workers = publicWorkers();
    document.getElementById("categoriesShowcase").innerHTML = window.BI_CATEGORIES.map(cat => {
      const jCount = jobs.filter(j => j.category === cat).length;
      const wCount = workers.filter(w => w.role === cat).length;
      return `<button class="cat-tile" data-pick-category="${esc(cat)}"><strong>${esc(cat)}</strong><span>${jCount} job(s) &middot; ${wCount} worker(s)</span></button>`;
    }).join("");
  }

  function openModal(id) { document.getElementById(id).classList.add("open"); }
  function closeModal(id) { document.getElementById(id).classList.remove("open"); }

  function openJobDetail(jobId) {
    const job = state.jobs.find(j => j.id === jobId);
    if (!job) return;
    const unlocked = state.adminAuthed || isBothPaid(job.paidPlan);
    document.getElementById("jobDetailCategory").textContent = job.category;
    document.getElementById("jobDetailTitle").textContent = job.title;
    document.getElementById("jobDetailSub").textContent = unlocked
      ? `${job.salon} • ${job.area}, ${job.city}`
      : `${job.salon} • ${job.city} (Exact address hidden)`;
    document.getElementById("applyJobId").value = job.id;

    const waBtn = document.getElementById("jobWhatsappBtn");
    if (unlocked) {
      const waText = `Hi ${job.salon}, I saw your opening for "${job.title}" (${job.city}) on ${state.settings.siteName} and would like to apply.`;
      waBtn.href = whatsappUrl(job.phone, waText);
      waBtn.textContent = "Apply on WhatsApp";
      waBtn.className = "btn-whatsapp btn-full";
      waBtn.removeAttribute("data-open-plan");
    } else {
      waBtn.href = "#";
      waBtn.textContent = "Locked — Two-Way Paid Only";
      waBtn.className = "btn-outline btn-full lock-btn-block";
      waBtn.setAttribute("data-open-plan", "1");
    }

    const contactBlock = unlocked
      ? `<div class="unlocked-banner">&#10003; ${state.adminAuthed && !isBothPaid(job.paidPlan) ? "Admin Full Access — All contact details visible." : "Mutual Paid Access Unlocked — Full phone number, WhatsApp & address visible."}</div>
         <div class="detail-grid">
           <div><span class="detail-label">Phone / WhatsApp</span><span class="detail-val">${esc(job.phone)}</span></div>
           <div><span class="detail-label">Exact Location</span><span class="detail-val">${esc(job.area)}, ${esc(job.city)}</span></div>
           ${job.address ? `<div style="grid-column:span 2;"><span class="detail-label">Full Address</span><span class="detail-val">${esc(job.address)}</span></div>` : ""}
           ${job.email ? `<div><span class="detail-label">Email</span><span class="detail-val">${esc(job.email)}</span></div>` : ""}
           ${job.mapUrl ? `<div><span class="detail-label">Directions</span><span class="detail-val"><a href="${esc(job.mapUrl)}" target="_blank" rel="noopener" style="color:var(--primary);">Open Google Map</a></span></div>` : ""}
         </div>`
      : `<div class="locked-box">
           <h4>&#128274; Phone Number &amp; Exact Address Hidden</h4>
           <div class="party-status-row">
             <span class="party-badge ${viewerIsPaid() ? "is-paid" : "is-free"}">Your Plan: ${viewerIsPaid() ? "Paid ✓" : "Free"}</span>
             <span class="party-badge ${job.paidPlan ? "is-paid" : "is-free"}">Parlour: ${job.paidPlan ? "Paid ✓" : "Free"}</span>
           </div>
           <p>${esc(lockStatusMessage(job.paidPlan))}</p>
           <div style="display:flex;flex-wrap:wrap;gap:8px;">
             ${!viewerIsPaid() ? `<button type="button" class="btn-primary btn-sm" data-quick-pay-viewer="1">Activate My Paid Plan (Demo)</button>` : ""}
             <button type="button" class="btn-outline btn-sm" data-open-plan="1">How Two-Way Unlock Works</button>
           </div>
         </div>`;

    document.getElementById("jobDetailBody").innerHTML = `
      <div class="detail-grid">
        ${job.refId ? `<div><span class="detail-label">Registration ID</span><span class="detail-val">${esc(job.refId)}</span></div>` : ""}
        <div><span class="detail-label">Salary Range</span><span class="detail-val salary-text">${formatINR(job.salaryMin)} - ${formatINR(job.salaryMax)} ${esc(job.salaryType || "/ mo")}</span></div>
        <div><span class="detail-label">Job Type</span><span class="detail-val">${esc(job.type)}${job.openings ? ` (${esc(job.openings)} vacancy)` : ""}</span></div>
        <div><span class="detail-label">Experience</span><span class="detail-val">${esc(job.experience)}</span></div>
        <div><span class="detail-label">Working Hours</span><span class="detail-val">${esc(job.hours || "Full Day")}${job.weeklyOff ? ` • Off: ${esc(job.weeklyOff)}` : ""}</span></div>
        <div><span class="detail-label">City</span><span class="detail-val">${esc(job.city)}</span></div>
      </div>
      ${contactBlock}
      <div class="detail-section"><h4>Role Description</h4><p style="font-size:14px;color:var(--text);line-height:1.65;">${esc(job.description)}</p></div>
      <div class="detail-section"><h4>Perks &amp; Benefits</h4><div class="chips-row">${(job.perks && job.perks.length ? job.perks : ["Direct salon hiring"]).map(p => `<span class="chip">${esc(p)}</span>`).join("")}</div></div>
    `;
    openModal("jobDetailModal");
  }

  function openWorkerDetail(workerId) {
    const w = state.workers.find(item => item.id === workerId);
    if (!w) return;
    const unlocked = state.adminAuthed || isBothPaid(w.paidPlan);
    document.getElementById("workerDetailRole").textContent = w.role;
    document.getElementById("workerDetailTitle").textContent = w.name;
    document.getElementById("workerDetailSub").textContent = `${w.city} • ${w.experience} yrs experience • ${w.availability}`;
    document.getElementById("inviteWorkerId").value = w.id;

    const waBtn = document.getElementById("workerWhatsappBtn");
    if (unlocked) {
      const waText = `Hi ${w.name}, we found your profile (${w.role}) on ${state.settings.siteName} and would like to invite you for an interview.`;
      waBtn.href = whatsappUrl(w.phone, waText);
      waBtn.textContent = "Message on WhatsApp";
      waBtn.className = "btn-whatsapp btn-full";
      waBtn.removeAttribute("data-open-plan");
    } else {
      waBtn.href = "#";
      waBtn.textContent = "Locked — Two-Way Paid Only";
      waBtn.className = "btn-outline btn-full lock-btn-block";
      waBtn.setAttribute("data-open-plan", "1");
    }

    const contactBlock = unlocked
      ? `<div class="unlocked-banner">&#10003; ${state.adminAuthed && !isBothPaid(w.paidPlan) ? "Admin Full Access — Phone number visible." : "Mutual Paid Access Unlocked — Worker phone & WhatsApp visible."}</div>
         <div class="detail-grid">
           <div><span class="detail-label">Phone / WhatsApp</span><span class="detail-val">${esc(w.phone)}</span></div>
           <div><span class="detail-label">Preferred City</span><span class="detail-val">${esc(w.city)}</span></div>
         </div>`
      : `<div class="locked-box">
           <h4>&#128274; Worker Phone Number Hidden</h4>
           <div class="party-status-row">
             <span class="party-badge ${viewerIsPaid() ? "is-paid" : "is-free"}">Your Plan: ${viewerIsPaid() ? "Paid ✓" : "Free"}</span>
             <span class="party-badge ${w.paidPlan ? "is-paid" : "is-free"}">Worker: ${w.paidPlan ? "Paid ✓" : "Free"}</span>
           </div>
           <p>${esc(lockStatusMessage(w.paidPlan))}</p>
           <div style="display:flex;flex-wrap:wrap;gap:8px;">
             ${!viewerIsPaid() ? `<button type="button" class="btn-primary btn-sm" data-quick-pay-viewer="1">Activate My Paid Plan (Demo)</button>` : ""}
             <button type="button" class="btn-outline btn-sm" data-open-plan="1">How Two-Way Unlock Works</button>
           </div>
         </div>`;

    document.getElementById("workerDetailBody").innerHTML = `
      <div class="detail-grid">
        <div><span class="detail-label">Expected Salary</span><span class="detail-val salary-text">${formatINR(w.expectedSalary)} / mo</span></div>
        <div><span class="detail-label">Availability</span><span class="detail-val">${esc(w.availability)}</span></div>
        <div><span class="detail-label">Experience</span><span class="detail-val">${esc(w.experience)} years</span></div>
        <div><span class="detail-label">Languages</span><span class="detail-val">${esc(w.languages || "English, Malayalam")}</span></div>
      </div>
      ${contactBlock}
      <div class="detail-section"><h4>About</h4><p style="font-size:14px;color:var(--text);line-height:1.65;">${esc(w.bio)}</p></div>
      <div class="detail-section"><h4>Key Skills</h4><div class="chips-row">${(w.skills || []).map(s => `<span class="chip">${esc(s)}</span>`).join("")}</div></div>
    `;
    openModal("workerDetailModal");
  }

  function openSavedModal() {
    const body = document.getElementById("savedBody");
    const jobsMap = new Map(state.jobs.map(j => [j.id, j]));
    const workersMap = new Map(state.workers.map(w => [w.id, w]));

    const savedJobsHtml = state.savedJobs.map(id => jobsMap.get(id)).filter(Boolean)
      .map(j => `<div class="saved-row"><div><strong>${esc(j.title)}</strong><span>${esc(j.salon)} • ${esc(j.city)}</span></div><button class="btn-outline btn-sm" data-open-from-saved-job="${esc(j.id)}">View</button></div>`).join("");
    const savedWorkersHtml = state.savedWorkers.map(id => workersMap.get(id)).filter(Boolean)
      .map(w => `<div class="saved-row"><div><strong>${esc(w.name)}</strong><span>${esc(w.role)} • ${esc(w.city)}</span></div><button class="btn-outline btn-sm" data-open-from-saved-worker="${esc(w.id)}">View</button></div>`).join("");
    const appsHtml = state.applications.map(a => {
      const job = jobsMap.get(a.jobId);
      const shown = (state.adminAuthed || (job && isBothPaid(job.paidPlan))) ? a.phone : maskPhone(a.phone);
      return `<div class="saved-row"><div><strong>${esc(a.jobTitle)}</strong><span>Applied as ${esc(a.name)} (${esc(shown)})</span></div><span class="chip chip-green">Sent</span></div>`;
    }).join("");
    const invHtml = state.invites.map(i => {
      const w = workersMap.get(i.workerId);
      const shown = (state.adminAuthed || (w && isBothPaid(w.paidPlan))) ? i.phone : maskPhone(i.phone);
      return `<div class="saved-row"><div><strong>${esc(i.workerName)}</strong><span>Invited by ${esc(i.parlour)} (${esc(shown)})</span></div><span class="chip chip-gold">Invited</span></div>`;
    }).join("");

    body.innerHTML = `
      <div class="saved-group"><h4>Saved Jobs (${state.savedJobs.length})</h4>${savedJobsHtml || '<p class="muted">No saved jobs yet.</p>'}</div>
      <div class="saved-group"><h4>Saved Beauty Workers (${state.savedWorkers.length})</h4>${savedWorkersHtml || '<p class="muted">No saved worker profiles yet.</p>'}</div>
      <div class="saved-group"><h4>Submitted Applications (${state.applications.length})</h4>${appsHtml || '<p class="muted">No applications submitted yet.</p>'}</div>
      <div class="saved-group"><h4>Interview Invites Sent (${state.invites.length})</h4>${invHtml || '<p class="muted">No interview invites sent yet.</p>'}</div>
      <div style="display:flex;justify-content:flex-end;border-top:1px solid var(--border);padding-top:12px;">
        <button class="btn-outline btn-sm" id="clearLocalDataBtn">Clear Saved Activity</button>
      </div>
    `;
    openModal("savedModal");
  }

  function renderLiveVacancyPreview() {
    const el = document.getElementById("liveVacancyPreview");
    if (!el) return;
    const title = document.getElementById("vrTitle").value.trim() || "Experienced Beautician";
    const salon = document.getElementById("vrSalon").value.trim() || "Your Parlour Name";
    const category = document.getElementById("vrCategory").value || "Beautician";
    const city = document.getElementById("vrCity").value || "Kozhikode";
    const type = document.getElementById("vrType").value || "Full-Time";
    const exp = document.getElementById("vrExp").value || "2+ Years";
    const openings = Number(document.getElementById("vrOpenings").value) || 1;
    const salMin = Number(document.getElementById("vrSalMin").value) || 18000;
    const salMax = Math.max(salMin, Number(document.getElementById("vrSalMax").value) || 30000);
    const salType = document.getElementById("vrSalaryType").value || "Per Month";
    const hours = document.getElementById("vrHours").value.trim() || "10:00 AM - 7:30 PM";
    const urgency = document.getElementById("vrUrgency").value;
    const isPaid = document.getElementById("vrPaidPlan").value === "paid";
    const perks = Array.from(document.querySelectorAll('input[name="vrPerk"]:checked')).map(c => c.value);
    const desc = document.getElementById("vrDesc").value.trim() || "Describe daily duties, required skills, and trial details here...";

    el.innerHTML = `<article class="job-card featured">
      <div class="job-top">
        <div>
          <div class="job-title-row">
            <h3 class="job-title">${esc(title)}</h3>
            ${urgency === "Urgent" ? `<span class="chip chip-urgent">Urgent</span>` : ""}
            ${isPaid ? `<span class="chip chip-paid">Paid Party</span>` : `<span class="chip chip-paused">Free Party</span>`}
            <span class="chip-soft">Preview</span>
          </div>
          <div class="salon-name">${esc(salon)} &middot; ${esc(category)}${openings > 1 ? ` &middot; ${openings} openings` : ""}</div>
        </div>
      </div>
      <div class="job-meta">
        <span class="meta-item salary-text">${formatINR(salMin)} - ${formatINR(salMax)} (${esc(salType)})</span>
        <span class="meta-item">${esc(city)} <span style="color:var(--muted);font-size:12px;">(Address hidden)</span></span>
        <span class="meta-item">${esc(type)}</span>
        <span class="meta-item">Exp: ${esc(exp)}</span>
      </div>
      <p class="job-desc">${esc(desc)}</p>
      <div class="chips-row">${perks.map(p => `<span class="chip">${esc(p)}</span>`).join("")}</div>
      <div class="job-footer">
        <span class="posted-time">${esc(hours)}</span>
        <div class="card-actions">
          <span class="locked-pill">&#128274; Contact Locked</span>
          <span class="btn-primary btn-sm" style="pointer-events:none;opacity:0.9;">View Details</span>
        </div>
      </div>
    </article>`;
  }

  function renderRegisteredVacancies() {
    const wrap = document.getElementById("registeredVacanciesWrap");
    const meta = document.getElementById("regTableMeta");
    if (!wrap) return;
    const list = state.jobs.filter(j => j.isLocal);
    if (meta) {
      meta.textContent = list.length === 0
        ? "No vacancies registered from this form yet. Fill the form above to register your first vacancy."
        : `${list.length} vacancy registration(s) submitted from this browser.`;
    }
    if (list.length === 0) {
      wrap.innerHTML = `<div class="empty-state" style="padding:28px 18px;"><h3>No Registered Vacancies Yet</h3><p>Submit the Job Vacancy Registration form above to see your listings and registration IDs here.</p></div>`;
      return;
    }
    wrap.innerHTML = `<table class="reg-table">
      <thead><tr><th>Ref ID</th><th>Vacancy</th><th>Parlour</th><th>City</th><th>Salary</th><th>Plan</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${list.map(j => {
        const status = j.status || "active";
        const chipCls = status === "active" ? "chip-green" : status === "pending" ? "chip-pending" : "chip-paused";
        const paid = Boolean(j.paidPlan);
        return `<tr>
          <td><code style="font-weight:700;color:var(--primary);">${esc(j.refId || j.id)}</code></td>
          <td><strong>${esc(j.title)}</strong></td>
          <td>${esc(j.salon)}</td>
          <td>${esc(j.city)}</td>
          <td>${formatINR(j.salaryMin)} - ${formatINR(j.salaryMax)}</td>
          <td><span class="chip ${paid ? "chip-paid" : "chip-paused"}">${paid ? "Paid" : "Free"}</span></td>
          <td><span class="chip ${chipCls}">${esc(status.charAt(0).toUpperCase() + status.slice(1))}</span></td>
          <td><div class="table-actions">
            <button type="button" class="btn-outline btn-sm" data-open-job="${esc(j.id)}">View</button>
            <button type="button" class="btn-outline btn-sm" data-toggle-paid-job="${esc(j.id)}">${paid ? "Set Free" : "Set Paid"}</button>
            <button type="button" class="btn-outline btn-sm" data-toggle-job="${esc(j.id)}">${status === "paused" ? "Reopen" : "Pause"}</button>
            <button type="button" class="btn-danger-outline btn-sm" data-delete-job="${esc(j.id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("")}</tbody>
    </table>`;
  }

  // ===== ADMIN PANEL =====
  function renderAdmin() {
    const gate = document.getElementById("adminGate");
    const ws = document.getElementById("adminWorkspace");
    if (!state.adminAuthed) {
      gate.style.display = "flex";
      ws.style.display = "none";
      return;
    }
    gate.style.display = "none";
    ws.style.display = "block";
    applySettingsToUi();

    const activeJobs = state.jobs.filter(j => (j.status || "active") === "active").length;
    const paidJobs = state.jobs.filter(j => j.paidPlan).length;
    const parlourUsers = state.users.filter(u => u.type === "parlour");
    const workerUsers = state.users.filter(u => u.type === "worker");
    const paidUsers = state.users.filter(u => u.paidPlan).length;

    document.getElementById("adminKpis").innerHTML = `
      <div class="admin-kpi"><div class="k-num">${state.users.length}</div><div class="k-label">Total Users (${parlourUsers.length} Parlours, ${workerUsers.length} Workers)</div></div>
      <div class="admin-kpi"><div class="k-num">${paidUsers} / ${state.users.length}</div><div class="k-label">Paid Member Accounts</div></div>
      <div class="admin-kpi"><div class="k-num">${state.jobs.length}</div><div class="k-label">Jobs (${activeJobs} live, ${paidJobs} Paid)</div></div>
      <div class="admin-kpi"><div class="k-num">${state.applications.length}</div><div class="k-label">Job Applications</div></div>
      <div class="admin-kpi"><div class="k-num">${state.invites.length}</div><div class="k-label">Interview Invites</div></div>
    `;

    document.querySelectorAll(".admin-subtab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.adminTab === activeAdminTab);
    });
    document.querySelectorAll(".admin-pane").forEach(pane => pane.classList.remove("active"));
    const map = { users: "adminPaneUsers", jobs: "adminPaneJobs", workers: "adminPaneWorkers", connections: "adminPaneConnections", settings: "adminPaneSettings" };
    document.getElementById(map[activeAdminTab] || "adminPaneUsers").classList.add("active");

    if (activeAdminTab === "users") renderAdminUsers();
    if (activeAdminTab === "jobs") renderAdminJobs();
    if (activeAdminTab === "workers") renderAdminWorkers();
    if (activeAdminTab === "connections") renderAdminConnections();
    if (activeAdminTab === "settings") fillAdminSettings();
  }

  function renderAdminUsers() {
    const parlours = state.users.filter(u => u.type === "parlour");
    const workers = state.users.filter(u => u.type === "worker");
    const pPaid = parlours.filter(u => u.paidPlan).length;
    const pPend = parlours.filter(u => u.status === "pending").length;
    const pSusp = parlours.filter(u => u.status === "suspended").length;
    const wPaid = workers.filter(u => u.paidPlan).length;
    const wPend = workers.filter(u => u.status === "pending").length;
    const wSusp = workers.filter(u => u.status === "suspended").length;

    document.getElementById("adminUserTypeSplit").innerHTML = `
      <div class="type-stat-card parlour-accent">
        <div>
          <div class="type-stat-title">Type 1 &middot; Parlours / Employers</div>
          <div class="type-stat-num">${parlours.length}</div>
          <div class="type-stat-meta">${pPaid} Paid &middot; ${parlours.length - pPaid} Free &middot; ${pPend} Pending &middot; ${pSusp} Suspended</div>
        </div>
        <button type="button" class="btn-outline btn-sm" data-quick-add-user="parlour">+ Add Parlour</button>
      </div>
      <div class="type-stat-card worker-accent">
        <div>
          <div class="type-stat-title">Type 2 &middot; Beauty Workers</div>
          <div class="type-stat-num">${workers.length}</div>
          <div class="type-stat-meta">${wPaid} Paid &middot; ${workers.length - wPaid} Free &middot; ${wPend} Pending &middot; ${wSusp} Suspended</div>
        </div>
        <button type="button" class="btn-outline btn-sm" data-quick-add-user="worker">+ Add Worker</button>
      </div>
    `;

    document.querySelectorAll(".uf-pill").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.userFilter === adminUserFilter);
    });

    const q = (document.getElementById("adminUserSearch").value || "").trim().toLowerCase();
    const list = state.users.filter(u => {
      if (adminUserFilter !== "all" && u.type !== adminUserFilter) return false;
      if (!q) return true;
      return `${u.name} ${u.ownerOrRole || ""} ${u.username} ${u.city} ${u.phone} ${u.email || ""} ${u.notes || ""}`.toLowerCase().includes(q);
    });

    const wrap = document.getElementById("adminUsersTable");
    wrap.className = "table-wrap admin-table-wrap";
    wrap.innerHTML = `<table class="reg-table">
      <thead><tr><th>Account &amp; Type</th><th>Login (User / Pass)</th><th>City &amp; Contact</th><th>Plan</th><th>Status</th><th>Admin Controls</th></tr></thead>
      <tbody>${list.map(u => {
        const isParlour = u.type === "parlour";
        const status = u.status || "active";
        const sCls = status === "active" ? "chip-green" : status === "pending" ? "chip-pending" : "chip-suspended";
        return `<tr>
          <td>
            <strong>${esc(u.name)}</strong> ${u.verified ? `<span class="chip chip-green" style="font-size:10px;">✓ Verified</span>` : ""}
            <br />
            <span class="chip ${isParlour ? "type-badge-parlour" : "type-badge-worker"}" style="font-size:10.5px;margin-top:3px;display:inline-block;">${isParlour ? "Parlour / Employer" : "Beauty Worker"}</span>
            <span class="muted" style="margin-left:4px;">${esc(u.ownerOrRole || "")}</span>
          </td>
          <td><code>${esc(u.username)}</code><br /><span class="muted">Pass: <code>${esc(u.password)}</code></span></td>
          <td>${esc(u.city)}<br /><strong>${esc(u.phone)}</strong>${u.email ? `<br /><span class="muted">${esc(u.email)}</span>` : ""}</td>
          <td><span class="chip ${u.paidPlan ? "chip-paid" : "chip-paused"}">${u.paidPlan ? "Paid" : "Free"}</span></td>
          <td><span class="chip ${sCls}">${esc(status.charAt(0).toUpperCase() + status.slice(1))}</span></td>
          <td><div class="table-actions">
            <button type="button" class="btn-outline btn-sm" data-admin-edit-user="${esc(u.id)}">Edit</button>
            <button type="button" class="btn-outline btn-sm" data-admin-paid-user="${esc(u.id)}">${u.paidPlan ? "Set Free" : "Set Paid"}</button>
            <button type="button" class="btn-outline btn-sm" data-admin-verify-user="${esc(u.id)}">${u.verified ? "Unverify" : "Verify"}</button>
            <button type="button" class="btn-outline btn-sm" data-admin-status-user="${esc(u.id)}">${status === "active" ? "Suspend" : status === "pending" ? "Approve" : "Activate"}</button>
            <button type="button" class="btn-danger-outline btn-sm" data-admin-delete-user="${esc(u.id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("") || `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--muted);">No matching users.</td></tr>`}</tbody>
    </table>`;
  }

  function openAdminUserModal(userId, defaultType) {
    const isEdit = Boolean(userId);
    const u = isEdit ? state.users.find(x => x.id === userId) : null;
    document.getElementById("adminUserModalTitle").textContent = isEdit ? "Edit User Account" : "Add New User Account";
    document.getElementById("auId").value = u ? u.id : "";
    document.getElementById("auType").value = u ? u.type : (defaultType || "parlour");
    document.getElementById("auName").value = u ? u.name : "";
    document.getElementById("auOwnerOrRole").value = u ? (u.ownerOrRole || "") : "";
    document.getElementById("auUsername").value = u ? u.username : "";
    document.getElementById("auPassword").value = u ? u.password : "demo-user";
    document.getElementById("auCity").value = u ? u.city : window.BI_CITIES[0];
    document.getElementById("auPhone").value = u ? u.phone : "";
    document.getElementById("auEmail").value = u ? (u.email || "") : "";
    document.getElementById("auPlan").value = u && u.paidPlan ? "paid" : "free";
    document.getElementById("auStatus").value = u ? (u.status || "active") : "active";
    document.getElementById("auVerified").checked = Boolean(u && u.verified);
    document.getElementById("auNotes").value = u ? (u.notes || "") : "";
    openModal("adminUserModal");
  }

  function openUserAuthModal() {
    const u = currentUser();
    const panel = document.getElementById("userLoggedInPanel");
    const form = document.getElementById("userLoginForm");
    if (u) {
      panel.style.display = "block";
      form.style.display = "none";
      panel.innerHTML = `
        <div class="account-summary-card">
          <span class="chip ${u.type === "parlour" ? "type-badge-parlour" : "type-badge-worker"}">${u.type === "parlour" ? "Parlour / Employer" : "Beauty Worker"}</span>
          ${u.paidPlan ? `<span class="chip chip-paid" style="margin-left:6px;">Paid Member ✓</span>` : `<span class="chip chip-paused" style="margin-left:6px;">Free Account</span>`}
          ${u.verified ? `<span class="chip chip-green" style="margin-left:6px;">Verified ✓</span>` : ""}
          <h4>${esc(u.name)}</h4>
          <p class="muted">${esc(u.ownerOrRole || "")} &middot; ${esc(u.city)} &middot; <code>@${esc(u.username)}</code></p>
          <p class="field-hint" style="margin-top:8px;">${u.paidPlan ? "Two-way paid unlocks are ACTIVE for this account when viewing other Paid parties." : "Your phone & exact address are locked. Ask Admin to upgrade your account to Paid."}</p>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="btn-outline" id="userQuickSwitchTabBtn">${u.type === "parlour" ? "Browse Workers" : "Browse Jobs"}</button>
          <button type="button" class="btn-danger-outline" id="userLogoutBtn">Sign Out</button>
        </div>
      `;
    } else {
      panel.style.display = "none";
      form.style.display = "flex";
    }
    openModal("userAuthModal");
  }

  function renderAdminJobs() {
    const q = (document.getElementById("adminJobSearch").value || "").trim().toLowerCase();
    const list = state.jobs.filter(j => {
      if (!q) return true;
      return `${j.refId || ""} ${j.title} ${j.salon} ${j.city} ${j.area} ${j.phone} ${j.email || ""}`.toLowerCase().includes(q);
    });
    const wrap = document.getElementById("adminJobsTable");
    wrap.className = "table-wrap admin-table-wrap";
    wrap.innerHTML = `<table class="reg-table">
      <thead><tr><th>Ref / Title</th><th>Parlour &amp; Full Address</th><th>Phone / WhatsApp</th><th>Salary</th><th>Plan</th><th>Status</th><th>Admin Controls</th></tr></thead>
      <tbody>${list.map(j => {
        const status = j.status || "active";
        const chipCls = status === "active" ? "chip-green" : status === "pending" ? "chip-pending" : "chip-paused";
        return `<tr>
          <td><strong>${esc(j.title)}</strong><br /><span class="muted">${esc(j.refId || j.id)} ${j.verified ? "• Verified" : ""} ${j.featured ? "• ★" : ""}</span></td>
          <td>${esc(j.salon)}<br /><span class="muted">${esc(j.address || j.area)}, ${esc(j.city)}</span></td>
          <td><strong>${esc(j.phone)}</strong>${j.email ? `<br /><span class="muted">${esc(j.email)}</span>` : ""}</td>
          <td>${formatINR(j.salaryMin)} - ${formatINR(j.salaryMax)}</td>
          <td><span class="chip ${j.paidPlan ? "chip-paid" : "chip-paused"}">${j.paidPlan ? "Paid" : "Free"}</span></td>
          <td><span class="chip ${chipCls}">${esc(status.charAt(0).toUpperCase() + status.slice(1))}</span></td>
          <td><div class="table-actions">
            <button type="button" class="btn-outline btn-sm" data-admin-edit-job="${esc(j.id)}">Edit</button>
            <button type="button" class="btn-outline btn-sm" data-toggle-paid-job="${esc(j.id)}">${j.paidPlan ? "Set Free" : "Set Paid"}</button>
            <button type="button" class="btn-outline btn-sm" data-admin-approve-job="${esc(j.id)}">${status === "active" ? "Pause" : "Approve/Live"}</button>
            <button type="button" class="btn-outline btn-sm" data-admin-verify-job="${esc(j.id)}">${j.verified ? "Unverify" : "Verify"}</button>
            <button type="button" class="btn-danger-outline btn-sm" data-delete-job="${esc(j.id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("") || `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--muted);">No matching jobs.</td></tr>`}</tbody>
    </table>`;
  }

  function renderAdminWorkers() {
    const q = (document.getElementById("adminWorkerSearch").value || "").trim().toLowerCase();
    const list = state.workers.filter(w => {
      if (!q) return true;
      return `${w.name} ${w.role} ${w.city} ${w.phone} ${(w.skills || []).join(" ")}`.toLowerCase().includes(q);
    });
    const wrap = document.getElementById("adminWorkersTable");
    wrap.className = "table-wrap admin-table-wrap";
    wrap.innerHTML = `<table class="reg-table">
      <thead><tr><th>Name &amp; Role</th><th>City &amp; Exp</th><th>Phone / WhatsApp</th><th>Expected</th><th>Plan</th><th>Status</th><th>Admin Controls</th></tr></thead>
      <tbody>${list.map(w => {
        const status = w.status || "active";
        return `<tr>
          <td><strong>${esc(w.name)}</strong><br /><span class="muted">${esc(w.role)}</span></td>
          <td>${esc(w.city)} &middot; ${esc(w.experience)} yrs</td>
          <td><strong>${esc(w.phone)}</strong></td>
          <td>${formatINR(w.expectedSalary)}</td>
          <td><span class="chip ${w.paidPlan ? "chip-paid" : "chip-paused"}">${w.paidPlan ? "Paid" : "Free"}</span></td>
          <td><span class="chip ${status === "active" ? "chip-green" : "chip-paused"}">${status === "active" ? "Active" : "Hidden"}</span></td>
          <td><div class="table-actions">
            <button type="button" class="btn-outline btn-sm" data-admin-edit-worker="${esc(w.id)}">Edit</button>
            <button type="button" class="btn-outline btn-sm" data-toggle-paid-worker="${esc(w.id)}">${w.paidPlan ? "Set Free" : "Set Paid"}</button>
            <button type="button" class="btn-outline btn-sm" data-admin-toggle-worker="${esc(w.id)}">${status === "active" ? "Hide" : "Show"}</button>
            <button type="button" class="btn-danger-outline btn-sm" data-admin-delete-worker="${esc(w.id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("") || `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--muted);">No matching workers.</td></tr>`}</tbody>
    </table>`;
  }

  function renderAdminConnections() {
    document.getElementById("adminAppsTable").innerHTML = state.applications.length === 0
      ? `<p class="muted">No job applications submitted yet.</p>`
      : `<table class="reg-table">
          <thead><tr><th>Applicant</th><th>Phone</th><th>Applied Job</th><th>Exp</th><th>Message</th><th>Action</th></tr></thead>
          <tbody>${state.applications.map((a, idx) => `<tr>
            <td><strong>${esc(a.name)}</strong></td>
            <td><strong>${esc(a.phone)}</strong></td>
            <td>${esc(a.jobTitle)}<br /><span class="muted">${esc(a.salon)}</span></td>
            <td>${esc(a.exp)}</td>
            <td style="white-space:normal;max-width:220px;">${esc(a.message || "-")}</td>
            <td><button type="button" class="btn-danger-outline btn-sm" data-admin-del-app="${idx}">Delete</button></td>
          </tr>`).join("")}</tbody>
        </table>`;

    document.getElementById("adminInvitesTable").innerHTML = state.invites.length === 0
      ? `<p class="muted">No interview invites sent yet.</p>`
      : `<table class="reg-table">
          <thead><tr><th>Parlour</th><th>Phone</th><th>Invited Worker</th><th>Offered</th><th>Details</th><th>Action</th></tr></thead>
          <tbody>${state.invites.map((i, idx) => `<tr>
            <td><strong>${esc(i.parlour)}</strong></td>
            <td><strong>${esc(i.phone)}</strong></td>
            <td>${esc(i.workerName)}</td>
            <td>${esc(i.salary || "-")}</td>
            <td style="white-space:normal;max-width:220px;">${esc(i.message || "-")}</td>
            <td><button type="button" class="btn-danger-outline btn-sm" data-admin-del-inv="${idx}">Delete</button></td>
          </tr>`).join("")}</tbody>
        </table>`;
  }

  function fillAdminSettings() {
    const s = state.settings;
    document.getElementById("setSiteName").value = s.siteName;
    document.getElementById("setDomain").value = s.domain;
    document.getElementById("setOwnerName").value = s.ownerName;
    document.getElementById("setSupportPhone").value = s.supportPhone || "";
    document.getElementById("setEnforcePaid").value = s.enforceTwoWayPaid ? "on" : "off";
    document.getElementById("setNewJobStatus").value = s.newJobStatus || "active";
    document.getElementById("setAdminPass").value = "";
  }

  function openAdminEditJob(id) {
    const j = state.jobs.find(x => x.id === id);
    if (!j) return;
    document.getElementById("ejId").value = j.id;
    document.getElementById("ejTitle").value = j.title || "";
    document.getElementById("ejSalon").value = j.salon || "";
    document.getElementById("ejOwner").value = j.ownerName || "";
    document.getElementById("ejCategory").value = j.category || window.BI_CATEGORIES[0];
    document.getElementById("ejCity").value = j.city || window.BI_CITIES[0];
    document.getElementById("ejArea").value = j.area || "";
    document.getElementById("ejAddress").value = j.address || "";
    document.getElementById("ejPhone").value = j.phone || "";
    document.getElementById("ejEmail").value = j.email || "";
    document.getElementById("ejSalMin").value = j.salaryMin || 0;
    document.getElementById("ejSalMax").value = j.salaryMax || 0;
    document.getElementById("ejOpenings").value = j.openings || 1;
    document.getElementById("ejStatus").value = j.status || "active";
    document.getElementById("ejPlan").value = j.paidPlan ? "paid" : "free";
    document.getElementById("ejVerified").checked = Boolean(j.verified);
    document.getElementById("ejFeatured").checked = Boolean(j.featured);
    document.getElementById("ejMapUrl").value = j.mapUrl || "";
    document.getElementById("ejDesc").value = j.description || "";
    openModal("adminEditJobModal");
  }

  function openAdminEditWorker(id) {
    const w = state.workers.find(x => x.id === id);
    if (!w) return;
    document.getElementById("ewId").value = w.id;
    document.getElementById("ewName").value = w.name || "";
    document.getElementById("ewRole").value = w.role || window.BI_CATEGORIES[0];
    document.getElementById("ewCity").value = w.city || window.BI_CITIES[0];
    document.getElementById("ewPhone").value = w.phone || "";
    document.getElementById("ewExp").value = w.experience || 0;
    document.getElementById("ewSalary").value = w.expectedSalary || 0;
    document.getElementById("ewAvail").value = w.availability || "Immediate";
    document.getElementById("ewPlan").value = w.paidPlan ? "paid" : "free";
    document.getElementById("ewStatus").value = w.status || "active";
    document.getElementById("ewLangs").value = w.languages || "";
    document.getElementById("ewSkills").value = (w.skills || []).join(", ");
    document.getElementById("ewBio").value = w.bio || "";
    openModal("adminEditWorkerModal");
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv(filename, cols, rows) {
    const escCsv = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const body = [cols.join(",")].concat(rows.map(r => cols.map(c => escCsv(Array.isArray(r[c]) ? r[c].join("; ") : r[c])).join(","))).join("\r\n");
    downloadFile(filename, body, "text/csv;charset=utf-8;");
    toast(`Exported ${filename}`);
  }

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll(".admin-subtab").forEach(btn => {
      btn.addEventListener("click", () => {
        activeAdminTab = btn.dataset.adminTab;
        renderAdmin();
      });
    });

    document.addEventListener("click", e => {
      const switchBtn = e.target.closest("[data-switch-tab]");
      if (switchBtn) {
        e.preventDefault();
        switchTab(switchBtn.dataset.switchTab);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const trig = e.target.closest("[data-trigger]");
      if (trig) {
        if (trig.dataset.trigger === "job-modal") {
          switchTab("register");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        if (trig.dataset.trigger === "worker-modal") openModal("postWorkerModal");
        return;
      }

      const closeBtn = e.target.closest("[data-close]");
      if (closeBtn) { closeModal(closeBtn.dataset.close); return; }

      const openPlan = e.target.closest("[data-open-plan]");
      if (openPlan) { e.preventDefault(); openModal("planModal"); return; }

      const quickPay = e.target.closest("[data-quick-pay-viewer]");
      if (quickPay) {
        setViewerPaid(true);
        if (document.getElementById("jobDetailModal").classList.contains("open")) {
          openJobDetail(document.getElementById("applyJobId").value);
        }
        if (document.getElementById("workerDetailModal").classList.contains("open")) {
          openWorkerDetail(document.getElementById("inviteWorkerId").value);
        }
        return;
      }

      const saveJobBtn = e.target.closest("[data-save-job]");
      if (saveJobBtn) {
        const id = saveJobBtn.dataset.saveJob;
        state.savedJobs = state.savedJobs.includes(id)
          ? state.savedJobs.filter(x => x !== id)
          : [...state.savedJobs, id];
        saveState(); renderJobs();
        toast(state.savedJobs.includes(id) ? "Job saved to shortlist" : "Job removed from saved");
        return;
      }

      const saveWorkerBtn = e.target.closest("[data-save-worker]");
      if (saveWorkerBtn) {
        const id = saveWorkerBtn.dataset.saveWorker;
        state.savedWorkers = state.savedWorkers.includes(id)
          ? state.savedWorkers.filter(x => x !== id)
          : [...state.savedWorkers, id];
        saveState(); renderWorkers();
        toast(state.savedWorkers.includes(id) ? "Worker saved" : "Worker removed from saved");
        return;
      }

      const openJobBtn = e.target.closest("[data-open-job]");
      if (openJobBtn) { openJobDetail(openJobBtn.dataset.openJob); return; }

      const openWorkerBtn = e.target.closest("[data-open-worker]");
      if (openWorkerBtn) { openWorkerDetail(openWorkerBtn.dataset.openWorker); return; }

      const sj = e.target.closest("[data-open-from-saved-job]");
      if (sj) { closeModal("savedModal"); openJobDetail(sj.dataset.openFromSavedJob); return; }

      const sw = e.target.closest("[data-open-from-saved-worker]");
      if (sw) { closeModal("savedModal"); openWorkerDetail(sw.dataset.openFromSavedWorker); return; }

      const catTile = e.target.closest("[data-pick-category]");
      if (catTile) {
        document.getElementById("jobCategoryFilter").value = catTile.dataset.pickCategory;
        searchKeyword = ""; document.getElementById("heroKeyword").value = "";
        switchTab("jobs"); document.getElementById("jobsSection").scrollIntoView({ behavior: "smooth" });
        return;
      }

      // Shared Job Controls (Register table + Admin)
      const tpj = e.target.closest("[data-toggle-paid-job]");
      if (tpj) {
        const j = state.jobs.find(x => x.id === tpj.dataset.togglePaidJob);
        if (j) {
          j.paidPlan = !j.paidPlan;
          saveState(); renderJobs(); renderRegisteredVacancies(); if (activeTab === "admin") renderAdmin();
          toast(j.paidPlan ? "Job marked Paid." : "Job marked Free.");
        }
        return;
      }

      const tj = e.target.closest("[data-toggle-job]");
      if (tj) {
        const j = state.jobs.find(x => x.id === tj.dataset.toggleJob);
        if (j) {
          j.status = j.status === "paused" ? "active" : "paused";
          saveState(); renderJobs(); renderRegisteredVacancies(); if (activeTab === "admin") renderAdmin();
          toast(j.status === "paused" ? "Vacancy paused." : "Vacancy live!");
        }
        return;
      }

      const dj = e.target.closest("[data-delete-job]");
      if (dj) {
        const id = dj.dataset.deleteJob;
        state.jobs = state.jobs.filter(x => x.id !== id);
        state.savedJobs = state.savedJobs.filter(x => x !== id);
        saveState(); renderJobs(); renderRegisteredVacancies(); if (activeTab === "admin") renderAdmin();
        toast("Vacancy deleted.");
        return;
      }

      // Admin Two-Type User Controls
      const ufPill = e.target.closest("[data-user-filter]");
      if (ufPill) {
        adminUserFilter = ufPill.dataset.userFilter;
        renderAdminUsers();
        return;
      }

      const quickAddUser = e.target.closest("[data-quick-add-user]");
      if (quickAddUser) { openAdminUserModal(null, quickAddUser.dataset.quickAddUser); return; }

      const editUserBtn = e.target.closest("[data-admin-edit-user]");
      if (editUserBtn) { openAdminUserModal(editUserBtn.dataset.adminEditUser); return; }

      const paidUserBtn = e.target.closest("[data-admin-paid-user]");
      if (paidUserBtn) {
        const u = state.users.find(x => x.id === paidUserBtn.dataset.adminPaidUser);
        if (u) {
          u.paidPlan = !u.paidPlan;
          saveState(); updatePlanUi(); renderJobs(); renderWorkers(); renderAdmin();
          toast(`${u.name} set to ${u.paidPlan ? "Paid" : "Free"} plan.`);
        }
        return;
      }

      const verifyUserBtn = e.target.closest("[data-admin-verify-user]");
      if (verifyUserBtn) {
        const u = state.users.find(x => x.id === verifyUserBtn.dataset.adminVerifyUser);
        if (u) {
          u.verified = !u.verified;
          saveState(); updatePlanUi(); renderAdmin();
          toast(`${u.name} ${u.verified ? "verified ✓" : "unverified"}.`);
        }
        return;
      }

      const statusUserBtn = e.target.closest("[data-admin-status-user]");
      if (statusUserBtn) {
        const u = state.users.find(x => x.id === statusUserBtn.dataset.adminStatusUser);
        if (u) {
          u.status = u.status === "active" ? "suspended" : "active";
          if (u.status === "suspended" && state.currentUserId === u.id) state.currentUserId = null;
          saveState(); updatePlanUi(); renderAdmin();
          toast(`${u.name} is now ${u.status}.`);
        }
        return;
      }

      const delUserBtn = e.target.closest("[data-admin-delete-user]");
      if (delUserBtn) {
        const id = delUserBtn.dataset.adminDeleteUser;
        if (state.currentUserId === id) state.currentUserId = null;
        state.users = state.users.filter(x => x.id !== id);
        saveState(); updatePlanUi(); renderAdmin();
        toast("User account deleted.");
        return;
      }

      if (e.target.id === "userLogoutBtn") {
        state.currentUserId = null;
        saveState(); updatePlanUi(); renderJobs(); renderWorkers(); closeModal("userAuthModal");
        toast("Signed out of member account.");
        return;
      }

      if (e.target.id === "userQuickSwitchTabBtn") {
        const u = currentUser();
        closeModal("userAuthModal");
        if (u) switchTab(u.type === "parlour" ? "workers" : "jobs");
        return;
      }

      // Admin-only actions
      const ejBtn = e.target.closest("[data-admin-edit-job]");
      if (ejBtn) { openAdminEditJob(ejBtn.dataset.adminEditJob); return; }

      const apJob = e.target.closest("[data-admin-approve-job]");
      if (apJob) {
        const j = state.jobs.find(x => x.id === apJob.dataset.adminApproveJob);
        if (j) {
          j.status = (j.status || "active") === "active" ? "paused" : "active";
          saveState(); renderJobs(); renderAdmin();
          toast(j.status === "active" ? "Job approved & live!" : "Job paused.");
        }
        return;
      }

      const vfJob = e.target.closest("[data-admin-verify-job]");
      if (vfJob) {
        const j = state.jobs.find(x => x.id === vfJob.dataset.adminVerifyJob);
        if (j) {
          j.verified = !j.verified;
          saveState(); renderJobs(); renderAdmin();
          toast(j.verified ? "Salon verified." : "Verification removed.");
        }
        return;
      }

      const ewBtn = e.target.closest("[data-admin-edit-worker]");
      if (ewBtn) { openAdminEditWorker(ewBtn.dataset.adminEditWorker); return; }

      const tpw = e.target.closest("[data-toggle-paid-worker]");
      if (tpw) {
        const w = state.workers.find(x => x.id === tpw.dataset.togglePaidWorker);
        if (w) {
          w.paidPlan = !w.paidPlan;
          saveState(); renderWorkers(); renderAdmin();
          toast(w.paidPlan ? "Worker marked Paid." : "Worker marked Free.");
        }
        return;
      }

      const tw = e.target.closest("[data-admin-toggle-worker]");
      if (tw) {
        const w = state.workers.find(x => x.id === tw.dataset.adminToggleWorker);
        if (w) {
          w.status = (w.status || "active") === "active" ? "hidden" : "active";
          saveState(); renderWorkers(); renderAdmin();
          toast(w.status === "active" ? "Worker visible publicly." : "Worker hidden from public list.");
        }
        return;
      }

      const dw = e.target.closest("[data-admin-delete-worker]");
      if (dw) {
        const id = dw.dataset.adminDeleteWorker;
        state.workers = state.workers.filter(x => x.id !== id);
        state.savedWorkers = state.savedWorkers.filter(x => x !== id);
        saveState(); renderWorkers(); renderAdmin();
        toast("Worker profile deleted.");
        return;
      }

      const da = e.target.closest("[data-admin-del-app]");
      if (da) {
        state.applications.splice(Number(da.dataset.adminDelApp), 1);
        saveState(); renderAdmin();
        toast("Application removed.");
        return;
      }

      const di = e.target.closest("[data-admin-del-inv]");
      if (di) {
        state.invites.splice(Number(di.dataset.adminDelInv), 1);
        saveState(); renderAdmin();
        toast("Invite removed.");
        return;
      }

      if (e.target.id === "clearLocalDataBtn") {
        state.savedJobs = []; state.savedWorkers = []; state.applications = []; state.invites = [];
        saveState(); renderJobs(); renderWorkers(); closeModal("savedModal");
        toast("Saved activity cleared.");
      }
    });

    document.querySelectorAll(".modal-backdrop").forEach(bd => {
      bd.addEventListener("click", e => { if (e.target === bd) bd.classList.remove("open"); });
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
    });

    // Navbar controls
    document.getElementById("openPlanBtn").addEventListener("click", () => openModal("planModal"));
    document.getElementById("openUserAuthBtn").addEventListener("click", openUserAuthModal);
    document.getElementById("setPlanFreeBtn").addEventListener("click", () => { setViewerPaid(false); closeModal("planModal"); });
    document.getElementById("setPlanPaidBtn").addEventListener("click", () => { setViewerPaid(true); closeModal("planModal"); });
    document.getElementById("openJobModalBtn").addEventListener("click", () => { switchTab("register"); window.scrollTo({ top: 0, behavior: "smooth" }); });
    document.getElementById("openWorkerModalBtn").addEventListener("click", () => openModal("postWorkerModal"));
    document.getElementById("openSavedBtn").addEventListener("click", openSavedModal);
    document.getElementById("brandHome").addEventListener("click", e => {
      e.preventDefault(); searchKeyword = "";
      document.getElementById("heroKeyword").value = ""; document.getElementById("heroCity").value = "";
      switchTab("jobs"); window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // Hero search
    document.querySelectorAll(".mode-btn").forEach(btn => btn.addEventListener("click", () => setSearchMode(btn.dataset.mode)));
    document.getElementById("heroSearchForm").addEventListener("submit", e => {
      e.preventDefault();
      searchKeyword = document.getElementById("heroKeyword").value;
      const city = document.getElementById("heroCity").value;
      if (searchMode === "jobs") {
        document.getElementById("jobCityFilter").value = city;
        switchTab("jobs"); document.getElementById("jobsSection").scrollIntoView({ behavior: "smooth" });
      } else {
        document.getElementById("workerCityFilter").value = city;
        switchTab("workers"); document.getElementById("workersSection").scrollIntoView({ behavior: "smooth" });
      }
    });
    document.querySelectorAll(".tag-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        searchKeyword = chip.dataset.keyword;
        document.getElementById("heroKeyword").value = searchKeyword;
        if (activeTab === "workers") renderWorkers(); else switchTab("jobs");
        document.querySelector(".main-content").scrollIntoView({ behavior: "smooth" });
      });
    });

    // Filters
    ["jobCategoryFilter", "jobCityFilter", "jobTypeFilter", "jobExpFilter", "filterAccommodation", "filterFood", "filterCommission", "jobSort"]
      .forEach(id => document.getElementById(id).addEventListener("change", renderJobs));
    ["workerRoleFilter", "workerCityFilter", "workerAvailFilter", "workerSort"]
      .forEach(id => document.getElementById(id).addEventListener("change", renderWorkers));
    document.getElementById("resetJobFilters").addEventListener("click", () => {
      ["jobCategoryFilter", "jobCityFilter", "jobTypeFilter", "jobExpFilter"].forEach(id => document.getElementById(id).value = "");
      ["filterAccommodation", "filterFood", "filterCommission"].forEach(id => document.getElementById(id).checked = false);
      searchKeyword = ""; document.getElementById("heroKeyword").value = ""; document.getElementById("heroCity").value = "";
      renderJobs();
    });
    document.getElementById("resetWorkerFilters").addEventListener("click", () => {
      ["workerRoleFilter", "workerCityFilter", "workerAvailFilter"].forEach(id => document.getElementById(id).value = "");
      searchKeyword = ""; document.getElementById("heroKeyword").value = ""; document.getElementById("heroCity").value = "";
      renderWorkers();
    });

    // Vacancy Registration Form
    const vrForm = document.getElementById("vacancyRegForm");
    vrForm.addEventListener("input", renderLiveVacancyPreview);
    vrForm.addEventListener("change", renderLiveVacancyPreview);
    vrForm.addEventListener("reset", () => setTimeout(renderLiveVacancyPreview, 0));
    vrForm.addEventListener("submit", e => {
      e.preventDefault();
      const perks = Array.from(document.querySelectorAll('input[name="vrPerk"]:checked')).map(c => c.value);
      const salMin = Number(document.getElementById("vrSalMin").value);
      const salMax = Math.max(salMin, Number(document.getElementById("vrSalMax").value));
      const refId = generateRefId();
      const status = state.settings.newJobStatus || "active";
      const newJob = {
        id: "job-local-" + Date.now(),
        refId,
        title: document.getElementById("vrTitle").value.trim(),
        salon: document.getElementById("vrSalon").value.trim(),
        ownerName: document.getElementById("vrOwner").value.trim(),
        salonType: document.getElementById("vrSalonType").value,
        category: document.getElementById("vrCategory").value,
        city: document.getElementById("vrCity").value,
        area: document.getElementById("vrArea").value.trim(),
        address: document.getElementById("vrAddress").value.trim(),
        mapUrl: document.getElementById("vrMapUrl").value.trim(),
        openings: Number(document.getElementById("vrOpenings").value) || 1,
        type: document.getElementById("vrType").value,
        genderPref: document.getElementById("vrGender").value,
        experience: document.getElementById("vrExp").value,
        salaryType: document.getElementById("vrSalaryType").value,
        salaryMin: salMin,
        salaryMax: salMax,
        hours: document.getElementById("vrHours").value.trim() || "10:00 AM - 7:30 PM",
        weeklyOff: document.getElementById("vrWeeklyOff").value,
        perks,
        phone: document.getElementById("vrPhone").value.trim(),
        email: document.getElementById("vrEmail").value.trim(),
        urgency: document.getElementById("vrUrgency").value,
        deadline: document.getElementById("vrDeadline").value,
        paidPlan: document.getElementById("vrPaidPlan").value === "paid",
        status,
        postedLabel: "Just now",
        createdAt: Date.now(),
        featured: true,
        verified: false,
        isLocal: true,
        description: document.getElementById("vrDesc").value.trim()
      };
      lastRegisteredJobId = newJob.id;
      state.jobs.unshift(newJob);
      saveState();
      renderRegisteredVacancies();
      renderJobs();
      document.getElementById("regRefCode").textContent = refId;
      document.getElementById("regSuccessCard").style.display = "flex";
      vrForm.reset();
      renderLiveVacancyPreview();
      toast(status === "pending" ? `Submitted (${refId}) — awaiting Admin approval.` : `Vacancy registered (${refId}) and live!`);
    });

    document.getElementById("exportRegistrationsBtn").addEventListener("click", () => {
      const local = state.jobs.filter(j => j.isLocal);
      if (!local.length) return toast("No registered vacancies to export yet.");
      exportCsv("beauticianindex-vacancies.csv", ["refId", "title", "salon", "ownerName", "city", "area", "address", "phone", "email", "salaryMin", "salaryMax", "paidPlan", "status"], local);
    });
    document.getElementById("viewLiveVacancyBtn").addEventListener("click", () => {
      switchTab("jobs");
      if (lastRegisteredJobId) openJobDetail(lastRegisteredJobId);
    });
    document.getElementById("printReceiptBtn").addEventListener("click", () => window.print());
    document.getElementById("registerAnotherBtn").addEventListener("click", () => {
      document.getElementById("regSuccessCard").style.display = "none";
      document.getElementById("vrSalon").focus();
    });

    // Post Worker Profile
    document.getElementById("postWorkerForm").addEventListener("submit", e => {
      e.preventDefault();
      const skills = document.getElementById("pwSkills").value.split(",").map(s => s.trim()).filter(Boolean);
      const w = {
        id: "wrk-local-" + Date.now(),
        name: document.getElementById("pwName").value.trim(),
        role: document.getElementById("pwRole").value,
        city: document.getElementById("pwCity").value,
        experience: Number(document.getElementById("pwExp").value),
        expectedSalary: Number(document.getElementById("pwSalary").value),
        availability: document.getElementById("pwAvail").value,
        languages: document.getElementById("pwLangs").value.trim() || "English, Malayalam",
        skills: skills.length ? skills : ["Beauty Services"],
        phone: document.getElementById("pwPhone").value.trim(),
        paidPlan: document.getElementById("pwPaidPlan").value === "paid",
        status: "active",
        createdAt: Date.now(),
        bio: document.getElementById("pwBio").value.trim()
      };
      state.workers.unshift(w);
      saveState();
      e.target.reset();
      closeModal("postWorkerModal");
      switchTab("workers");
      toast("Worker profile published!");
    });

    // Apply & Invite
    document.getElementById("applyJobForm").addEventListener("submit", e => {
      e.preventDefault();
      const jobId = document.getElementById("applyJobId").value;
      const job = state.jobs.find(j => j.id === jobId);
      if (!job) return;
      state.applications.unshift({
        jobId, jobTitle: job.title, salon: job.salon,
        name: document.getElementById("applyName").value.trim(),
        phone: document.getElementById("applyPhone").value.trim(),
        exp: document.getElementById("applyExp").value,
        message: document.getElementById("applyMsg").value.trim(),
        createdAt: Date.now()
      });
      saveState(); e.target.reset(); closeModal("jobDetailModal"); renderJobs();
      toast(`Application saved for ${job.salon}!`);
    });

    document.getElementById("inviteWorkerForm").addEventListener("submit", e => {
      e.preventDefault();
      const workerId = document.getElementById("inviteWorkerId").value;
      const w = state.workers.find(item => item.id === workerId);
      if (!w) return;
      state.invites.unshift({
        workerId, workerName: w.name,
        parlour: document.getElementById("inviteParlour").value.trim(),
        phone: document.getElementById("invitePhone").value.trim(),
        salary: document.getElementById("inviteSalary").value.trim(),
        message: document.getElementById("inviteMsg").value.trim(),
        createdAt: Date.now()
      });
      saveState(); e.target.reset(); closeModal("workerDetailModal"); renderWorkers();
      toast(`Interview invite recorded for ${w.name}!`);
    });

    // Member Login (Parlour / Worker)
    document.getElementById("userLoginForm").addEventListener("submit", e => {
      e.preventDefault();
      const uname = document.getElementById("ulUsername").value.trim().toLowerCase();
      const pw = document.getElementById("ulPassword").value;
      const u = state.users.find(x => x.username.toLowerCase() === uname && x.password === pw);
      if (!u) {
        toast("Invalid username or password.");
        return;
      }
      if (u.status === "suspended") {
        toast("Account suspended by Admin. Contact support.");
        return;
      }
      if (u.status === "pending") {
        toast("Account pending Admin approval.");
        return;
      }
      state.currentUserId = u.id;
      saveState(); updatePlanUi(); renderJobs(); renderWorkers();
      e.target.reset();
      closeModal("userAuthModal");
      toast(`Welcome ${u.name} (${u.type === "parlour" ? "Parlour" : "Worker"} • ${u.paidPlan ? "Paid" : "Free"})!`);
    });

    // Admin Users controls
    document.getElementById("adminUserSearch").addEventListener("input", renderAdminUsers);
    document.getElementById("adminAddUserBtn").addEventListener("click", () => openAdminUserModal(null, adminUserFilter === "worker" ? "worker" : "parlour"));
    document.getElementById("adminExportUsersCsv").addEventListener("click", () => {
      exportCsv("all-users-admin.csv", ["id", "type", "name", "ownerOrRole", "username", "city", "phone", "email", "paidPlan", "verified", "status", "notes"], state.users);
    });
    document.getElementById("adminUserForm").addEventListener("submit", e => {
      e.preventDefault();
      const editId = document.getElementById("auId").value;
      const username = document.getElementById("auUsername").value.trim();
      const dup = state.users.find(x => x.username.toLowerCase() === username.toLowerCase() && x.id !== editId);
      if (dup) {
        toast(`Username "${username}" is already taken.`);
        return;
      }
      const data = {
        type: document.getElementById("auType").value,
        name: document.getElementById("auName").value.trim(),
        ownerOrRole: document.getElementById("auOwnerOrRole").value.trim(),
        username,
        password: document.getElementById("auPassword").value,
        city: document.getElementById("auCity").value,
        phone: document.getElementById("auPhone").value.trim(),
        email: document.getElementById("auEmail").value.trim(),
        paidPlan: document.getElementById("auPlan").value === "paid",
        status: document.getElementById("auStatus").value,
        verified: document.getElementById("auVerified").checked,
        notes: document.getElementById("auNotes").value.trim()
      };
      if (editId) {
        const existing = state.users.find(x => x.id === editId);
        if (existing) Object.assign(existing, data);
        if (data.status === "suspended" && state.currentUserId === editId) state.currentUserId = null;
        toast(`Updated user "${data.name}".`);
      } else {
        state.users.unshift({
          id: "usr-local-" + Date.now(),
          ...data,
          createdAt: Date.now()
        });
        toast(`Added ${data.type === "parlour" ? "Parlour" : "Worker"} account "${data.name}"!`);
      }
      saveState(); updatePlanUi(); renderJobs(); renderWorkers(); closeModal("adminUserModal"); renderAdmin();
    });

    // Admin Login / Logout / Search / Exports / Edits / Settings
    document.getElementById("adminLoginForm").addEventListener("submit", e => {
      e.preventDefault();
      const entered = document.getElementById("adminPassInput").value;
      if (entered === state.settings.adminPass) {
        state.adminAuthed = true;
        saveState();
        document.getElementById("adminPassInput").value = "";
        renderAdmin();
        toast("Admin Panel unlocked — full access granted.");
      } else {
        toast("Incorrect Admin Password. Default is admin123.");
      }
    });
    document.getElementById("adminLogoutBtn").addEventListener("click", () => {
      state.adminAuthed = false;
      saveState();
      renderAdmin();
      toast("Admin Panel locked.");
    });
    document.getElementById("adminJobSearch").addEventListener("input", renderAdminJobs);
    document.getElementById("adminWorkerSearch").addEventListener("input", renderAdminWorkers);
    document.getElementById("adminExportBackupBtn").addEventListener("click", () => {
      downloadFile("beauticianindex-admin-backup.json", JSON.stringify(state, null, 2), "application/json");
      toast("Full Admin JSON backup downloaded!");
    });
    document.getElementById("adminExportJobsCsv").addEventListener("click", () => {
      exportCsv("all-jobs-admin.csv", ["refId", "title", "salon", "ownerName", "city", "area", "address", "phone", "email", "salaryMin", "salaryMax", "paidPlan", "verified", "featured", "status"], state.jobs);
    });
    document.getElementById("adminExportWorkersCsv").addEventListener("click", () => {
      exportCsv("all-workers-admin.csv", ["id", "name", "role", "city", "experience", "expectedSalary", "availability", "phone", "skills", "paidPlan", "status"], state.workers);
    });

    document.getElementById("adminEditJobForm").addEventListener("submit", e => {
      e.preventDefault();
      const j = state.jobs.find(x => x.id === document.getElementById("ejId").value);
      if (!j) return;
      j.title = document.getElementById("ejTitle").value.trim();
      j.salon = document.getElementById("ejSalon").value.trim();
      j.ownerName = document.getElementById("ejOwner").value.trim();
      j.category = document.getElementById("ejCategory").value;
      j.city = document.getElementById("ejCity").value;
      j.area = document.getElementById("ejArea").value.trim();
      j.address = document.getElementById("ejAddress").value.trim();
      j.phone = document.getElementById("ejPhone").value.trim();
      j.email = document.getElementById("ejEmail").value.trim();
      j.salaryMin = Number(document.getElementById("ejSalMin").value);
      j.salaryMax = Math.max(j.salaryMin, Number(document.getElementById("ejSalMax").value));
      j.openings = Number(document.getElementById("ejOpenings").value) || 1;
      j.status = document.getElementById("ejStatus").value;
      j.paidPlan = document.getElementById("ejPlan").value === "paid";
      j.verified = document.getElementById("ejVerified").checked;
      j.featured = document.getElementById("ejFeatured").checked;
      j.mapUrl = document.getElementById("ejMapUrl").value.trim();
      j.description = document.getElementById("ejDesc").value.trim();
      saveState(); closeModal("adminEditJobModal"); renderJobs(); renderRegisteredVacancies(); renderAdmin();
      toast("Job details updated by Admin!");
    });

    document.getElementById("adminEditWorkerForm").addEventListener("submit", e => {
      e.preventDefault();
      const w = state.workers.find(x => x.id === document.getElementById("ewId").value);
      if (!w) return;
      w.name = document.getElementById("ewName").value.trim();
      w.role = document.getElementById("ewRole").value;
      w.city = document.getElementById("ewCity").value;
      w.phone = document.getElementById("ewPhone").value.trim();
      w.experience = Number(document.getElementById("ewExp").value);
      w.expectedSalary = Number(document.getElementById("ewSalary").value);
      w.availability = document.getElementById("ewAvail").value;
      w.paidPlan = document.getElementById("ewPlan").value === "paid";
      w.status = document.getElementById("ewStatus").value;
      w.languages = document.getElementById("ewLangs").value.trim();
      w.skills = document.getElementById("ewSkills").value.split(",").map(s => s.trim()).filter(Boolean);
      w.bio = document.getElementById("ewBio").value.trim();
      saveState(); closeModal("adminEditWorkerModal"); renderWorkers(); renderAdmin();
      toast("Worker profile updated by Admin!");
    });

    document.getElementById("adminSettingsForm").addEventListener("submit", e => {
      e.preventDefault();
      state.settings.siteName = document.getElementById("setSiteName").value.trim() || "BeauticianIndex Jobs";
      state.settings.domain = document.getElementById("setDomain").value.trim() || "beauticianindex.in";
      state.settings.ownerName = document.getElementById("setOwnerName").value.trim() || "Abdul Ruab Nisthar";
      state.settings.supportPhone = document.getElementById("setSupportPhone").value.trim();
      state.settings.enforceTwoWayPaid = document.getElementById("setEnforcePaid").value === "on";
      state.settings.newJobStatus = document.getElementById("setNewJobStatus").value;
      const newPass = document.getElementById("setAdminPass").value;
      if (newPass) state.settings.adminPass = newPass;
      saveState(); applySettingsToUi(); updatePlanUi(); renderJobs(); renderWorkers(); renderAdmin();
      toast("Site settings saved!");
    });

    document.getElementById("adminResetAllBtn").addEventListener("click", () => {
      const fresh = seedState();
      fresh.adminAuthed = true;
      state = fresh;
      saveState(); applySettingsToUi(); updatePlanUi(); renderJobs(); renderWorkers(); renderRegisteredVacancies(); renderAdmin();
      toast("Reset to default sample data.");
    });
  }

  populateSelects();
  bindEvents();
  applySettingsToUi();
  updateCounts();
  updatePlanUi();
  renderJobs();
  renderWorkers();
  renderLiveVacancyPreview();
  renderRegisteredVacancies();
  renderCategoriesShowcase();
})();
