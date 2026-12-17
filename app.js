/**
 * Smart Medical Waste Segregation and Management System
 * Frontend Application Controller + Role-Based Portals & Authentication
 */

(function () {
  const STATUS_ORDER = [
    "Awaiting Collection",
    "Collection Assigned",
    "Picked Up",
    "In Transit",
    "Received at Treatment Facility",
    "Treatment Completed",
  ];

  const SEGREGATION_DATA = [
    {
      id: "yellow",
      name: "Yellow Category",
      subtitle: "Infectious, Anatomical, Chemical & Pharmaceutical Waste",
      examples: [
        "Human anatomical waste (tissues, organs, body parts) & animal anatomical waste",
        "Soiled waste: items contaminated with blood/body fluids (cotton swabs, dressings, plaster casts, linen, mattresses)",
        "Expired or discarded medicines (pharmaceutical & cytotoxic drugs)",
        "Chemical liquid & solid waste, discarded lab reagents, disinfectants",
        "Microbiology, biotechnology & clinical lab waste, blood bags & cultures (pre-treated)",
      ],
      container:
        "Yellow coloured non-chlorinated plastic bags; separate puncture-proof yellow containers for chemical liquid waste & cytotoxic drugs.",
      treatment:
        "Incineration or Plasma Pyrolysis or Deep Burial (where permitted). Microbiology/lab waste & blood bags must be pre-treated via autoclaving/microwaving/hydroclaving prior to incineration.",
    },
    {
      id: "red",
      name: "Red Category",
      subtitle: "Contaminated Waste (Recyclable Plastics)",
      examples: [
        "Wastes generated from disposable items such as intravenous (IV) tubes and sets",
        "Plastic saline bottles, catheters, urine bags, and dialysis tubings",
        "Syringes (without needles) and fixed-needle syringes with needles cut",
        "Vacutainers, disposable plastic pipettes, and contaminated gloves",
      ],
      container: "Red coloured non-chlorinated plastic bags or leak-proof containers.",
      treatment:
        "Autoclaving or Microwaving / Hydroclaving followed by shredding or mutilation (or combination of sterilization and shredding). Treated plastic must be sent to authorized recyclers — never sent to landfill.",
    },
    {
      id: "white",
      name: "White (Translucent) Category",
      subtitle: "Waste Sharps Including Metals",
      examples: [
        "Needles and syringes with fixed needles",
        "Needles from needle tip cutter or burner",
        "Scalpels, surgical blades, lancets, and suture needles",
        "Any contaminated sharp metallic object capable of causing puncture or cuts (used or unused)",
      ],
      container: "Puncture-proof, leak-proof, tamper-proof white translucent rigid containers.",
      treatment:
        "Autoclaving or Dry Heat Sterilization followed by shredding or mutilation or encapsulation in metal container or cement concrete; final disposal to authorized iron foundries or designated concrete waste sharp pit.",
    },
    {
      id: "blue",
      name: "Blue Category",
      subtitle: "Glassware & Metallic Body Implants",
      examples: [
        "Broken or discarded and contaminated glass including medicine vials and ampoules (excluding cytotoxic-contaminated glass)",
        "Glass slides, laboratory glassware, and broken reagent bottles",
        "Metallic body implants (orthopedic plates, screws, rods, dental implants)",
      ],
      container: "Puncture-proof and leak-proof cardboard boxes with blue coloured marking or rigid blue-marked containers.",
      treatment:
        "Disinfection by soaking washed glass waste after cleaning with detergent and Sodium Hypochlorite treatment, OR through autoclaving / microwaving / hydroclaving, and then sent for recycling.",
    },
  ];

  const ITEM_LOOKUP_INDEX = [
    { terms: ["cotton", "swab", "dressing", "bandage", "gauze", "plaster", "anatomical", "tissue", "placenta", "blood bag", "expired", "medicine", "tablet", "chemotherapy", "cytotoxic", "linen", "culture", "lab"], category: "Yellow", rule: "Yellow non-chlorinated plastic bag -> Incineration / Plasma Pyrolysis (pre-treat lab waste)." },
    { terms: ["iv", "tubing", "catheter", "urine bag", "saline bottle", "gloves", "vacutainer", "syringe without needle", "plastic", "dialysis"], category: "Red", rule: "Red non-chlorinated plastic bag -> Autoclaving/Microwaving + Shredding -> Authorized Recycler." },
    { terms: ["needle", "scalpel", "blade", "sharp", "lancet", "fixed needle", "suture"], category: "White (Translucent)", rule: "White translucent puncture-proof, leak-proof, tamper-proof container -> Autoclave/Dry Heat + Shredding/Encapsulation." },
    { terms: ["glass", "vial", "ampoule", "slide", "implant", "metallic implant", "orthopedic", "plate", "screw"], category: "Blue", rule: "Puncture-proof blue-marked box/container -> Sodium Hypochlorite disinfection / Autoclaving -> Authorized Recycler." },
  ];

  const TOKEN_KEY = "biomed_auth_token";

  const state = {
    auth: {
      token: sessionStorage.getItem(TOKEN_KEY) || "",
      user: null, // { role, actor_id, name, email }
    },
    activeView: "home",
    hospitals: [],
    vehicles: [],
    requests: [],
    requestFilter: "all",
    tracking: [],
    selectedTrackingId: null,
    pendingDeleteHospitalId: null,
    gpsMap: null,
    staffGpsMap: null,
    hospitalPortalData: null,
    hospitalHistoryFilter: "all",
    staffPortalData: null,
    adminPortalData: null,
    gps: {
      watchId: null,
      active: false,
      lastLat: null,
      lastLng: null,
      lastAccuracy: null,
      lastSpeed: null,
      lastUpdated: null,
      lastSyncMs: 0,
      firstFixSent: false,
    },
  };

  // ---------- Helpers ----------
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg, isError = false) {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${isError ? "error" : ""}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  async function api(path, options = {}) {
    const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    if (state.auth.token) {
      headers["Authorization"] = `Bearer ${state.auth.token}`;
    }
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Request failed");
      err.status = res.status;
      err.fields = data.fields || {};
      throw err;
    }
    return data;
  }

  function currentRole() {
    return state.auth.user ? state.auth.user.role : null;
  }

  function categoryBadge(cat) {
    const map = { Yellow: "cat-yellow", Red: "cat-red", "White (Translucent)": "cat-white", Blue: "cat-blue" };
    return `<span class="cat-badge ${map[cat] || "cat-blue"}">${esc(cat)}</span>`;
  }

  function statusPill(st) {
    const map = {
      "Awaiting Collection": "st-awaiting",
      "Collection Assigned": "st-assigned",
      "Picked Up": "st-picked",
      "In Transit": "st-transit",
      "Received at Treatment Facility": "st-received",
      "Treatment Completed": "st-completed",
      Rejected: "cat-red",
    };
    return `<span class="status-pill ${map[st] || "st-awaiting"}">${esc(st)}</span>`;
  }

  function approvalBadge(st) {
    const map = { Approved: "pill-green", Pending: "st-awaiting", Rejected: "cat-red" };
    return `<span class="status-pill ${map[st] || "st-awaiting"}">${esc(st)}</span>`;
  }

  function clearFieldErrors(formEl) {
    formEl.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
  }

  function applyFieldErrors(formEl, fields) {
    Object.entries(fields || {}).forEach(([k, msg]) => {
      const errEl = formEl.querySelector(`[data-error-for="${k}"]`);
      if (errEl) errEl.textContent = msg;
    });
  }

  // ---------- Authentication & URL Guard ----------
  function setSession(token, user) {
    state.auth.token = token || "";
    state.auth.user = user || null;
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
    updateRoleHeaderUI();
  }

  async function restoreSession() {
    if (!state.auth.token) {
      updateRoleHeaderUI();
      return;
    }
    try {
      const res = await api("/api/auth/me");
      state.auth.user = res.user;
    } catch {
      setSession("", null);
    }
    updateRoleHeaderUI();
  }

  function updateRoleHeaderUI() {
    const role = currentRole();
    const label = document.getElementById("sessionStatusLabel");
    const logoutBtn = document.getElementById("headerLogoutBtn");

    document.querySelectorAll("[data-role-portal]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.rolePortal === role);
    });

    if (state.auth.user) {
      const roleNames = { hospital: "Hospital Staff", staff: "Collection Staff", admin: "System Admin" };
      label.textContent = `${roleNames[role]}: ${state.auth.user.actor_id}`;
      logoutBtn.hidden = false;
    } else {
      label.textContent = "Role Portals:";
      logoutBtn.hidden = true;
    }

    const hospNotice = document.getElementById("hospitalRoleNotice");
    const reqNotice = document.getElementById("requestRoleNotice");
    if (hospNotice) {
      if (role === "admin") {
        hospNotice.className = "role-notice admin";
        hospNotice.textContent = `System Admin (${state.auth.user.actor_id}): Full Edit & Delete unlocked.`;
      } else {
        hospNotice.className = "role-notice";
        hospNotice.textContent = "Edit & Delete require System Admin login.";
      }
    }
    if (reqNotice) {
      if (role === "admin") {
        reqNotice.className = "role-notice admin";
        reqNotice.textContent = "System Admin: Vehicle assignment & status updates enabled.";
      } else if (role === "staff") {
        reqNotice.className = "role-notice staff";
        reqNotice.textContent = "Collection Staff: Pickup & transit status updates enabled.";
      } else {
        reqNotice.className = "role-notice";
        reqNotice.textContent = "Sign in as System Admin or Collection Staff for dispatch controls.";
      }
    }
  }

  function showView(viewId, hashValue) {
    state.activeView = viewId;
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById(`view-${viewId}`);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === viewId);
    });

    const navLinks = document.getElementById("navLinks");
    navLinks.classList.remove("open");
    document.getElementById("navToggle").setAttribute("aria-expanded", "false");

    if (hashValue && window.location.hash !== `#${hashValue}`) {
      history.replaceState(null, "", `#${hashValue}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function navigateTo(route) {
    // Public routes
    const publicRoutes = ["home", "dashboard", "hospitals", "tracking", "requests", "segregation"];
    if (publicRoutes.includes(route)) {
      showView(route, route);
      if (route === "dashboard") loadDashboard();
      if (route === "hospitals") loadHospitals();
      if (route === "tracking") loadTracking();
      if (route === "requests") loadRequestsModule();
      return;
    }

    // Separate Role Login Pages
    if (route.startsWith("login/")) {
      const r = route.split("/")[1];
      if (["hospital", "staff", "admin"].includes(r)) {
        if (currentRole() === r) {
          return navigateTo(`portal/${r}`);
        }
        showView(`login-${r}`, `login/${r}`);
        return;
      }
    }

    // Strictly Role-Protected Portal Dashboards (Block URL-tampering!)
    if (route.startsWith("portal/")) {
      const targetRole = route.split("/")[1];
      if (!["hospital", "staff", "admin"].includes(targetRole)) {
        return navigateTo("home");
      }
      if (currentRole() !== targetRole) {
        showToast(`Unauthorized: Please log in with ${targetRole.toUpperCase()} credentials first.`, true);
        showView(`login-${targetRole}`, `login/${targetRole}`);
        return;
      }
      showView(`portal-${targetRole}`, `portal/${targetRole}`);
      if (targetRole === "hospital") loadHospitalPortal();
      if (targetRole === "staff") loadStaffPortal();
      if (targetRole === "admin") loadAdminPortal();
      return;
    }

    navigateTo("home");
  }

  async function handleRoleLogin(e, role) {
    e.preventDefault();
    const cfg = {
      hospital: { id: "loginHospId", email: "loginHospEmail", pw: "loginHospPassword", err: "loginHospError" },
      staff: { id: "loginStaffId", email: "loginStaffEmail", pw: "loginStaffPassword", err: "loginStaffError" },
      admin: { id: "loginAdminId", email: "loginAdminEmail", pw: "loginAdminPassword", err: "loginAdminError" },
    }[role];

    const errBox = document.getElementById(cfg.err);
    errBox.hidden = true;
    errBox.textContent = "";

    const actor_id = document.getElementById(cfg.id).value.trim();
    const email = document.getElementById(cfg.email).value.trim();
    const password = document.getElementById(cfg.pw).value;

    if (!actor_id || !email || !password) {
      errBox.textContent = "All login fields (ID, Email address, and Password) are required.";
      errBox.hidden = false;
      return;
    }

    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ role, actor_id, email, password }),
      });
      setSession(res.token, res.user);
      showToast(res.message);
      e.target.reset();
      navigateTo(`portal/${role}`);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
      showToast(err.message, true);
    }
  }

  async function handleLogout() {
    stopRealTimeGpsTracking(true);
    const prevRole = currentRole();
    try {
      if (state.auth.token) {
        await api("/api/auth/logout", { method: "POST" });
      }
    } catch {
      // ignore
    }
    setSession("", null);
    state.hospitalPortalData = null;
    state.staffPortalData = null;
    state.adminPortalData = null;
    showToast("Logged out securely.");
    navigateTo(prevRole ? `login/${prevRole}` : "home");
  }

  // ---------- Portal Sub-Tab Helper ----------
  function setupPortalTabs(containerId) {
    const bar = document.getElementById(containerId);
    if (!bar) return;
    bar.querySelectorAll("[data-ptab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const panelId = tab.dataset.ptab;
        bar.querySelectorAll("[data-ptab]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const viewSection = bar.closest(".view");
        viewSection.querySelectorAll(".portal-panel").forEach((p) => {
          p.classList.toggle("active", p.id === `ptab-${panelId}`);
        });
      });
    });
  }

  // ---------- PORTAL 1: HOSPITAL STAFF DASHBOARD ----------
  async function loadHospitalPortal() {
    try {
      const data = await api("/api/portal/hospital/overview");
      state.hospitalPortalData = data;
      const p = data.profile;

      document.getElementById("hospPortalTitle").textContent = `${p.name} — Staff Dashboard`;
      document.getElementById("hospPortalSubtitle").textContent = `Logged in as ${p.hospital_id} (${p.city}, ${p.state})`;
      document.getElementById("hpApprovalBadge").textContent = p.approval_status;

      document.getElementById("hpDetailsGrid").innerHTML = `
        <div class="kv-box"><span>Hospital ID</span><strong>${esc(p.hospital_id)}</strong></div>
        <div class="kv-box"><span>Registration No.</span><strong>${esc(p.registration_number)}</strong></div>
        <div class="kv-box full"><span>Hospital Name</span><strong>${esc(p.name)}</strong></div>
        <div class="kv-box full"><span>Address</span><strong>${esc(p.address)}, ${esc(p.city)}, ${esc(p.state)}</strong></div>
        <div class="kv-box"><span>Contact Person</span><strong>${esc(p.contact_person)}</strong></div>
        <div class="kv-box"><span>Phone</span><strong>${esc(p.phone)}</strong></div>
        <div class="kv-box full"><span>Email</span><strong>${esc(p.email)}</strong></div>
      `;

      document.getElementById("hpContactPerson").value = p.contact_person;
      document.getElementById("hpPhone").value = p.phone;
      document.getElementById("hpEmail").value = p.email;
      document.getElementById("hpAddress").value = p.address;

      if (!document.getElementById("hpReqLocation").value) {
        document.getElementById("hpReqLocation").value = `${p.address}, ${p.city}, ${p.state}`;
      }

      // Waste Segregation Table
      const wBody = document.getElementById("hpWasteTableBody");
      wBody.innerHTML = data.waste_records.length
        ? data.waste_records
            .map(
              (r) => `
          <tr>
            <td><span class="id-badge">${esc(r.record_id)}</span></td>
            <td>${categoryBadge(r.waste_category)}</td>
            <td><strong>${esc(r.quantity_kg)} kg</strong></td>
            <td>${esc(r.generation_date)}</td>
            <td>${esc(r.notes || "—")}</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="5" style="text-align:center;color:#627D98;">No waste segregation records logged yet.</td></tr>`;

      // Recent Requests
      const reqList = document.getElementById("hpRecentReqList");
      reqList.innerHTML = data.requests.length
        ? data.requests
            .slice(0, 6)
            .map(
              (r) => `
          <div class="request-card">
            <div class="request-card-top">
              <div><span class="id-badge">${esc(r.request_id)}</span></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${categoryBadge(r.waste_category)}
                ${approvalBadge(r.approval_status)}
                ${statusPill(r.status)}
              </div>
            </div>
            <div class="request-card-meta">
              <div><strong>Quantity:</strong> ${esc(r.quantity_kg)} kg</div>
              <div><strong>Pickup Date:</strong> ${esc(r.preferred_date)}</div>
              <div><strong>Vehicle:</strong> ${esc(r.vehicle_id || "Pending Assignment")}</div>
              <div style="grid-column:1 / -1;"><strong>Pickup Location:</strong> ${esc(r.pickup_address)}</div>
            </div>
          </div>`
            )
            .join("")
        : `<p style="color:#627D98;text-align:center;padding:20px;">No collection requests submitted yet.</p>`;

      // Hospital Tracking View
      const trkMount = document.getElementById("hpTrackingMount");
      trkMount.innerHTML = data.tracking.length
        ? data.tracking
            .map((t) => {
              const activeIdx = STATUS_ORDER.indexOf(t.status);
              const steps = STATUS_ORDER.map((st, idx) => {
                const done = idx < activeIdx || (idx === STATUS_ORDER.length - 1 && activeIdx === STATUS_ORDER.length - 1);
                const act = idx === activeIdx && activeIdx < STATUS_ORDER.length - 1;
                return `<div class="step-node ${done ? "done" : act ? "active" : ""}">
                  <div class="step-circle">${done ? "✓" : idx + 1}</div>
                  <div class="step-name">${esc(st)}</div>
                </div>`;
              }).join("");
              return `
              <div class="request-card">
                <div class="request-card-top">
                  <div>
                    <span class="id-badge">${esc(t.tracking_id)}</span>
                    <strong style="margin-left:8px;color:#083358;">Request ${esc(t.request_id)}</strong>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${categoryBadge(t.waste_category)}
                    ${statusPill(t.status)}
                  </div>
                </div>
                <div class="request-card-meta">
                  <div><strong>Quantity:</strong> ${esc(t.quantity_kg)} kg</div>
                  <div><strong>Vehicle:</strong> ${esc(t.vehicle_id || "Not assigned")}</div>
                  <div><strong>Driver:</strong> ${esc(t.driver_name ? `${t.driver_name} (${t.driver_phone})` : "Pending")}</div>
                  <div style="grid-column:1 / -1;"><strong>Current Location:</strong> ${esc(t.location_label)} (${t.current_lat.toFixed(5)}, ${t.current_lng.toFixed(5)}${t.gps_accuracy_m ? `, ±${Math.round(t.gps_accuracy_m)}m` : ""})${t.gps_updated_at ? ` · Updated: ${esc(t.gps_updated_at)}` : ""} · <a href="https://www.google.com/maps?q=${t.current_lat},${t.current_lng}" target="_blank" rel="noopener noreferrer" style="color:var(--blue-700);font-weight:700;">Google Maps ↗</a></div>
                  <div style="grid-column:1 / -1;"><strong>Treatment Facility:</strong> ${esc(t.facility_name)}</div>
                </div>
                <div class="stepper-timeline" style="margin-top:10px;">${steps}</div>
              </div>`;
            })
            .join("")
        : `<p style="color:#627D98;text-align:center;padding:20px;">No tracking records found for your hospital.</p>`;

      renderHospitalHistory();
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setSession("", null);
        navigateTo("login/hospital");
      }
      showToast(err.message, true);
    }
  }

  function renderHospitalHistory() {
    if (!state.hospitalPortalData) return;
    const rows = state.hospitalPortalData.requests.filter((r) => {
      if (state.hospitalHistoryFilter === "pending") return r.status !== "Treatment Completed" && r.status !== "Rejected";
      if (state.hospitalHistoryFilter === "completed") return r.status === "Treatment Completed";
      return true;
    });
    const tbody = document.getElementById("hpHistoryTableBody");
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (r) => `
        <tr>
          <td><span class="id-badge">${esc(r.request_id)}</span></td>
          <td>${categoryBadge(r.waste_category)}<span class="sub-cell"><strong>${esc(r.quantity_kg)} kg</strong></span></td>
          <td>${esc(r.preferred_date)}<span class="sub-cell">${esc(r.pickup_address)}</span></td>
          <td>${approvalBadge(r.approval_status)}</td>
          <td>${esc(r.vehicle_id || "Unassigned")}</td>
          <td>${statusPill(r.status)}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="6" style="text-align:center;color:#627D98;padding:20px;">No collection history records in this filter.</td></tr>`;
  }

  // ---------- PORTAL 2: COLLECTION STAFF DASHBOARD ----------
  async function loadStaffPortal() {
    try {
      const data = await api("/api/portal/staff/overview");
      state.staffPortalData = data;
      const p = data.profile;

      document.getElementById("staffPortalTitle").textContent = `${p.name} — Collection Staff Dashboard`;
      document.getElementById("staffPortalSubtitle").textContent = `Staff ID: ${p.staff_id} · License: ${p.license_no}`;

      // Assigned Requests
      const reqMount = document.getElementById("stfRequestsMount");
      reqMount.innerHTML = data.assigned_requests.length
        ? data.assigned_requests
            .map(
              (r) => `
          <div class="request-card">
            <div class="request-card-top">
              <div>
                <span class="id-badge">${esc(r.request_id)}</span>
                <strong style="margin-left:8px;color:#083358;">${esc(r.hospital_name)}</strong>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${categoryBadge(r.waste_category)}
                ${statusPill(r.status)}
              </div>
            </div>
            <div class="request-card-meta">
              <div><strong>Quantity:</strong> ${esc(r.quantity_kg)} kg</div>
              <div><strong>Pickup Date:</strong> ${esc(r.preferred_date)}</div>
              <div><strong>Acceptance:</strong> ${r.staff_accepted ? "✅ Accepted" : "⏳ Awaiting Acceptance"}</div>
              <div style="grid-column:1 / -1;"><strong>Pickup Address:</strong> ${esc(r.pickup_address)}</div>
            </div>
            <div class="request-card-actions">
              <div class="action-group">
                ${
                  !r.staff_accepted
                    ? `<button type="button" class="btn btn-xs btn-primary" data-stf-accept="${esc(r.request_id)}">Accept Collection</button>`
                    : `<span class="pill pill-green">Accepted</span>`
                }
              </div>
              <div class="action-group">
                <button type="button" class="btn btn-xs btn-outline" data-stf-stage="${esc(r.request_id)}|Collection Assigned">Collection Assigned</button>
                <button type="button" class="btn btn-xs btn-outline" data-stf-stage="${esc(r.request_id)}|Picked Up">Picked Up</button>
                <button type="button" class="btn btn-xs btn-secondary" data-stf-stage="${esc(r.request_id)}|In Transit">In Transit</button>
              </div>
            </div>
          </div>`
            )
            .join("")
        : `<p style="color:#627D98;text-align:center;padding:24px;">No collection requests currently assigned to ${esc(p.staff_id)}.</p>`;

      reqMount.querySelectorAll("[data-stf-accept]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const res = await api(`/api/portal/staff/requests/${encodeURIComponent(btn.dataset.stfAccept)}/accept`, { method: "POST" });
            showToast(res.message);
            loadStaffPortal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      reqMount.querySelectorAll("[data-stf-stage]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [reqId, nextSt] = btn.dataset.stfStage.split("|");
          try {
            const res = await api(`/api/portal/staff/requests/${encodeURIComponent(reqId)}/status`, {
              method: "POST",
              body: JSON.stringify({ status: nextSt }),
            });
            showToast(res.message);
            loadStaffPortal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      // Vehicle Card & Schedule
      const v = data.vehicle;
      document.getElementById("stfVehicleCard").innerHTML = v
        ? `
        <div class="kv-box"><span>Vehicle ID</span><strong>${esc(v.vehicle_id)}</strong></div>
        <div class="kv-box"><span>Registration No.</span><strong>${esc(v.registration_no)}</strong></div>
        <div class="kv-box"><span>Driver Name</span><strong>${esc(v.driver_name)}</strong></div>
        <div class="kv-box"><span>Driver Phone</span><strong>${esc(v.driver_phone)}</strong></div>
        <div class="kv-box"><span>Driver License</span><strong>${esc(v.driver_license)}</strong></div>
        <div class="kv-box"><span>Capacity</span><strong>${esc(v.capacity_kg)} kg</strong></div>
        <div class="kv-box full"><span>Pickup Schedule</span><strong>${esc(v.schedule_note || "08:00 AM - 06:00 PM Daily")}</strong></div>
        <div class="kv-box full"><span>Vehicle GPS</span><strong>${v.current_lat.toFixed(4)}° N, ${v.current_lng.toFixed(4)}° E (${esc(v.status)})</strong></div>
      `
        : `<div class="kv-box full"><span>Vehicle Status</span><strong>No vehicle currently linked to your staff ID.</strong></div>`;

      document.getElementById("stfScheduleBody").innerHTML = data.assigned_requests.length
        ? data.assigned_requests
            .map(
              (r) => `
          <tr>
            <td><span class="id-badge">${esc(r.request_id)}</span></td>
            <td><strong>${esc(r.hospital_name)}</strong><span class="sub-cell">${esc(r.pickup_address)}</span></td>
            <td>${esc(r.preferred_date)}</td>
            <td>${categoryBadge(r.waste_category)}<span class="sub-cell">${esc(r.quantity_kg)} kg</span></td>
            <td>${statusPill(r.status)}</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="5" style="text-align:center;color:#627D98;">No scheduled hospital stops.</td></tr>`;

      // GPS Consignment Selector, Map & Real-Time History
      const gpsSel = document.getElementById("stfGpsRequestSelect");
      const prevGpsSel = gpsSel.value;
      gpsSel.innerHTML =
        `<option value="">All My Active Transit Manifests</option>` +
        data.assigned_requests
          .filter((r) => r.status !== "Treatment Completed")
          .map((r) => `<option value="${esc(r.request_id)}">${esc(r.request_id)} — ${esc(r.hospital_name)} (${esc(r.status)})</option>`)
          .join("");
      if (prevGpsSel) gpsSel.value = prevGpsSel;

      updateStaffGpsSecureNotice();
      renderStaffGpsLogs(data.gps_logs || []);

      if (state.gps.active && state.gps.lastLat !== null && state.gps.lastLng !== null) {
        updateStaffMapWithLiveFix(state.gps.lastLat, state.gps.lastLng, state.gps.lastAccuracy);
      } else if (data.tracking.length && state.staffGpsMap) {
        const focusTrack = data.tracking.find((t) => t.status !== "Treatment Completed") || data.tracking[0];
        state.staffGpsMap.setItem(focusTrack);
        document.getElementById("stfMapCaption").textContent = `${focusTrack.tracking_id} · ${focusTrack.location_label} (${focusTrack.gps_source})`;
        document.getElementById("stfMapFooterCoords").textContent = focusTrack.gps_updated_at
          ? `Last DB GPS: ${focusTrack.current_lat.toFixed(5)}°, ${focusTrack.current_lng.toFixed(5)}° (${focusTrack.gps_updated_at})`
          : `Assigned Route: ${focusTrack.tracking_id} (Click Start Tracking for live device GPS)`;
        document.getElementById("stfGoogleMapsLink").href = `https://www.google.com/maps?q=${focusTrack.current_lat},${focusTrack.current_lng}`;
      }

      // Delivery Confirmation Form dropdowns & list
      const delivReqSel = document.getElementById("stfDelivReqSelect");
      const openDeliveries = data.assigned_requests.filter((r) => r.status !== "Treatment Completed" && r.status !== "Rejected");
      delivReqSel.innerHTML = openDeliveries.length
        ? openDeliveries.map((r) => `<option value="${esc(r.request_id)}">${esc(r.request_id)} — ${esc(r.hospital_name)} (${esc(r.quantity_kg)} kg)</option>`).join("")
        : `<option value="">No pending deliveries</option>`;

      document.getElementById("stfDelivFacilitySelect").innerHTML = data.facilities
        .map((f) => `<option value="${esc(f.facility_id)}">${esc(f.name)} (${esc(f.city)})</option>`)
        .join("");

      document.getElementById("stfDeliveredList").innerHTML = data.tracking.length
        ? data.tracking
            .map(
              (t) => `
          <div class="request-card">
            <div class="request-card-top">
              <div><span class="id-badge">${esc(t.tracking_id)}</span> <strong style="margin-left:6px;">${esc(t.hospital_name)}</strong></div>
              ${statusPill(t.status)}
            </div>
            <div class="request-card-meta">
              <div><strong>Facility:</strong> ${esc(t.facility_name)}</div>
              <div><strong>Proof File:</strong> ${esc(t.delivery_proof_name || "Pending upload")}</div>
              <div><strong>Notes:</strong> ${esc(t.delivery_notes || "—")}</div>
            </div>
          </div>`
            )
            .join("")
        : `<p style="color:#627D98;text-align:center;">No delivery manifests yet.</p>`;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setSession("", null);
        navigateTo("login/staff");
      }
      showToast(err.message, true);
    }
  }

  // ---------- REAL-TIME HTML5 GEOLOCATION ENGINE ----------
  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function updateStaffGpsSecureNotice() {
    const notice = document.getElementById("stfGpsSecureNotice");
    if (!notice) return;
    if (!window.isSecureContext) {
      const httpsUrl = `https://${window.location.hostname}:8443${window.location.hash || ""}`;
      notice.hidden = false;
      notice.innerHTML = `Browser Geolocation requires HTTPS. Switch to the secure endpoint: <a href="${esc(httpsUrl)}">${esc(httpsUrl)}</a>`;
    } else if (window.location.protocol !== "https:") {
      const httpsUrl = `https://${window.location.hostname}:8443${window.location.hash || ""}`;
      notice.hidden = false;
      notice.innerHTML = `Geolocation works on localhost, and HTTPS is also active at <a href="${esc(httpsUrl)}">${esc(httpsUrl)}</a> for encrypted GPS access.`;
    } else {
      notice.hidden = true;
    }
  }

  function renderStaffGpsLogs(logs) {
    const list = document.getElementById("stfGpsHistoryList");
    if (!list) return;
    if (!logs || !logs.length) {
      list.innerHTML = `<div class="gps-history-row"><strong>No live GPS fixes recorded yet.</strong><span>Click Start Tracking to begin</span></div>`;
      return;
    }
    list.innerHTML = logs
      .slice(0, 8)
      .map(
        (g) => `
      <div class="gps-history-row">
        <div>
          <strong>${Number(g.lat).toFixed(5)}°, ${Number(g.lng).toFixed(5)}°</strong>
          ${g.accuracy_m != null ? `<span>(±${Math.round(g.accuracy_m)}m)</span>` : ""}
          <div style="font-size:0.74rem;color:#627D98;">${esc(g.location_label)}</div>
        </div>
        <span>${esc(g.recorded_at)}</span>
      </div>`
      )
      .join("");
  }

  function updateStaffMapWithLiveFix(lat, lng, accuracyM) {
    if (!state.staffGpsMap) return;
    const data = state.staffPortalData;
    const selectedReqId = document.getElementById("stfGpsRequestSelect").value;
    let baseTrack = null;
    if (data && data.tracking && data.tracking.length) {
      baseTrack =
        (selectedReqId && data.tracking.find((t) => t.request_id === selectedReqId)) ||
        data.tracking.find((t) => t.status !== "Treatment Completed") ||
        data.tracking[0];
    }
    const liveItem = Object.assign(
      {
        vehicle_id: data && data.vehicle ? data.vehicle.vehicle_id : "Live GPS",
        status: "Live Tracking",
        origin_lat: lat,
        origin_lng: lng,
        dest_lat: lat,
        dest_lng: lng,
      },
      baseTrack || {},
      {
        current_lat: lat,
        current_lng: lng,
        gps_accuracy_m: accuracyM,
      }
    );
    state.staffGpsMap.setItem(liveItem);
    document.getElementById("stfMapCaption").textContent = `Live HTML5 GPS Active · Accuracy ±${Math.round(accuracyM || 0)}m`;
    document.getElementById("stfMapFooterCoords").textContent = `Live: ${lat.toFixed(6)}° N, ${lng.toFixed(6)}° E (±${Math.round(accuracyM || 0)}m)`;
    document.getElementById("stfGoogleMapsLink").href = `https://www.google.com/maps?q=${lat},${lng}`;
  }

  function setGpsStatusUI(statusText, badgeClass, badgeText, errMessage = "") {
    const statusEl = document.getElementById("stfGpsWatchStatus");
    const badgeEl = document.getElementById("stfGpsLiveBadge");
    const errBox = document.getElementById("stfGpsErrorBox");
    if (statusEl) statusEl.textContent = statusText;
    if (badgeEl) {
      badgeEl.className = `status-pill ${badgeClass}`;
      badgeEl.textContent = badgeText;
    }
    if (errBox) {
      if (errMessage) {
        errBox.textContent = errMessage;
        errBox.hidden = false;
      } else {
        errBox.hidden = true;
        errBox.textContent = "";
      }
    }
  }

  function startRealTimeGpsTracking() {
    updateStaffGpsSecureNotice();
    if (!window.isSecureContext) {
      const msg = "Location access blocked: HTML5 Geolocation requires HTTPS (or localhost). Please open this site over HTTPS (https://127.0.0.1:8443).";
      setGpsStatusUI("HTTPS Required", "cat-red", "Blocked", msg);
      showToast(msg, true);
      return;
    }
    if (!("geolocation" in navigator)) {
      const msg = "Geolocation API is not supported by this browser.";
      setGpsStatusUI("Unsupported", "cat-red", "Unavailable", msg);
      showToast(msg, true);
      return;
    }
    if (state.gps.watchId !== null) {
      return;
    }

    state.gps.active = true;
    state.gps.firstFixSent = false;
    document.getElementById("stfStartGpsBtn").disabled = true;
    document.getElementById("stfStopGpsBtn").disabled = false;
    setGpsStatusUI("Requesting Location Permission...", "st-assigned", "Connecting");

    state.gps.watchId = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude, accuracy, speed, heading } = position.coords;
        const nowMs = Date.now();
        const timeStr = new Date(position.timestamp || nowMs).toLocaleTimeString();

        const movedMeters =
          state.gps.lastLat !== null && state.gps.lastLng !== null
            ? haversineMeters(state.gps.lastLat, state.gps.lastLng, latitude, longitude)
            : Infinity;

        state.gps.lastLat = latitude;
        state.gps.lastLng = longitude;
        state.gps.lastAccuracy = accuracy;
        state.gps.lastSpeed = speed;
        state.gps.lastUpdated = timeStr;

        setGpsStatusUI("Live Tracking Active", "st-completed", "Live GPS");
        document.getElementById("stfGpsCoordsDisplay").textContent = `${latitude.toFixed(6)}° N, ${longitude.toFixed(6)}° E`;
        document.getElementById("stfGpsAccuracyDisplay").textContent = `± ${Math.round(accuracy)} meters`;
        document.getElementById("stfGpsUpdatedDisplay").textContent = timeStr;
        document.getElementById("stfGpsSpeedDisplay").textContent =
          speed != null && !Number.isNaN(speed)
            ? `${(speed * 3.6).toFixed(1)} km/h`
            : movedMeters === Infinity
            ? "Initial Lock"
            : `${movedMeters.toFixed(1)} m moved`;

        updateStaffMapWithLiveFix(latitude, longitude, accuracy);

        // Automatically sync to backend when device moves (>= 3m) or every >= 5 seconds
        const shouldSync = !state.gps.firstFixSent || movedMeters >= 3 || nowMs - state.gps.lastSyncMs >= 5000;
        if (shouldSync && currentRole() === "staff") {
          state.gps.lastSyncMs = nowMs;
          const isFirst = !state.gps.firstFixSent;
          state.gps.firstFixSent = true;
          const customLabel = (document.getElementById("stfGpsLabel").value || "").trim();
          try {
            await api("/api/portal/staff/gps", {
              method: "POST",
              body: JSON.stringify({
                request_id: document.getElementById("stfGpsRequestSelect").value,
                lat: latitude,
                lng: longitude,
                accuracy_m: accuracy,
                speed_mps: speed,
                heading: heading,
                location_label: customLabel || `Live Device GPS (±${Math.round(accuracy)}m)`,
                gps_source: "HTML5 Geolocation API",
                add_timeline: isFirst,
              }),
            });
            if (isFirst) {
              showToast(`Live GPS tracking active (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
            }
            const refreshed = await api("/api/portal/staff/overview");
            state.staffPortalData = refreshed;
            renderStaffGpsLogs(refreshed.gps_logs || []);
          } catch (err) {
            showToast(`GPS sync error: ${err.message}`, true);
          }
        }
      },
      (geoErr) => {
        let errText = "Unable to retrieve device location.";
        if (geoErr.code === 1) {
          errText = "Location permission denied. Please allow Location access in your browser site settings and click Start Tracking again.";
          stopRealTimeGpsTracking(true);
          setGpsStatusUI("Permission Denied", "cat-red", "Denied", errText);
          showToast(errText, true);
        } else if (geoErr.code === 2) {
          errText = "GPS position unavailable. Check that device Location / GPS services are turned on.";
          setGpsStatusUI("Position Unavailable", "cat-red", "Unavailable", errText);
          showToast(errText, true);
        } else if (geoErr.code === 3) {
          errText = "GPS signal timed out while waiting for a fix. Keeping watch active to retry...";
          setGpsStatusUI("Signal Timeout (Retrying...)", "st-awaiting", "Retrying", errText);
          showToast("GPS signal timed out — retrying...", true);
        } else {
          setGpsStatusUI("GPS Error", "cat-red", "Error", errText);
          showToast(errText, true);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );
  }

  function stopRealTimeGpsTracking(silent = false) {
    if (state.gps.watchId !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(state.gps.watchId);
    }
    state.gps.watchId = null;
    state.gps.active = false;
    const startBtn = document.getElementById("stfStartGpsBtn");
    const stopBtn = document.getElementById("stfStopGpsBtn");
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
    setGpsStatusUI("Tracking Stopped", "st-awaiting", "Stopped");
    if (!silent) {
      showToast("Real-time GPS tracking stopped.");
    }
  }

  // ---------- PORTAL 3: SYSTEM ADMIN DASHBOARD ----------
  async function loadAdminPortal() {
    try {
      const data = await api("/api/portal/admin/overview");
      state.adminPortalData = data;
      const a = data.analytics;

      document.getElementById("adminPortalTitle").textContent = `${data.admin.name} — System Admin Console`;
      document.getElementById("adminPortalSubtitle").textContent = `Admin ID: ${data.admin.admin_id} · ${data.admin.email}`;

      // 1. Analytics & Reports
      document.getElementById("admKpiGrid").innerHTML = `
        <div class="kpi-card">
          <div><div class="kpi-label">Registered Hospitals</div><div class="kpi-value">${a.total_hospitals}</div><div class="kpi-foot">${a.pending_hospitals} Pending Approval</div></div>
          <div class="kpi-icon icon-blue">🏥</div>
        </div>
        <div class="kpi-card">
          <div><div class="kpi-label">Total Waste Collected</div><div class="kpi-value">${a.total_waste_kg} kg</div><div class="kpi-foot">${a.completed_collections} Completed</div></div>
          <div class="kpi-icon icon-green">⚖️</div>
        </div>
        <div class="kpi-card">
          <div><div class="kpi-label">Pending Requests</div><div class="kpi-value">${a.pending_requests}</div><div class="kpi-foot">Active Queue</div></div>
          <div class="kpi-icon icon-blue">📋</div>
        </div>
        <div class="kpi-card">
          <div><div class="kpi-label">Active Vehicles</div><div class="kpi-value">${a.active_vehicles}</div><div class="kpi-foot">${data.facilities.length} CBWTF Plants</div></div>
          <div class="kpi-icon icon-green">🚛</div>
        </div>
      `;

      BioVisuals.renderCategoryDonut(document.getElementById("admDonutMount"), a.by_category);

      document.getElementById("admMonthlyReportBody").innerHTML = a.monthly_reports
        .map(
          (m) => `
        <tr>
          <td><strong>${esc(m.month)}</strong></td>
          <td>${esc(m.manifests)}</td>
          <td><strong>${esc(m.total_kg)} kg</strong></td>
          <td>${esc(m.completed)}</td>
        </tr>`
        )
        .join("");

      // 2. Hospital Management
      const hBody = document.getElementById("admHospitalsBody");
      hBody.innerHTML = data.hospitals
        .map(
          (h) => `
        <tr>
          <td><span class="id-badge">${esc(h.hospital_id)}</span></td>
          <td><strong>${esc(h.name)}</strong><span class="sub-cell">${esc(h.registration_number)}</span></td>
          <td>${esc(h.city)}, ${esc(h.state)}</td>
          <td>${esc(h.contact_person)}<span class="sub-cell">${esc(h.email)}</span></td>
          <td>${approvalBadge(h.approval_status)}</td>
          <td>
            <div class="action-group">
              ${h.approval_status !== "Approved" ? `<button type="button" class="btn btn-xs btn-secondary" data-adm-hosp-rev="${esc(h.hospital_id)}|Approved">Approve</button>` : ""}
              ${h.approval_status !== "Rejected" ? `<button type="button" class="btn btn-xs btn-outline" data-adm-hosp-rev="${esc(h.hospital_id)}|Rejected">Reject</button>` : ""}
              <button type="button" class="btn btn-xs btn-outline" data-adm-hosp-edit="${esc(h.hospital_id)}">Edit</button>
              <button type="button" class="btn btn-xs btn-danger" data-adm-hosp-del="${esc(h.hospital_id)}">Delete</button>
            </div>
          </td>
        </tr>`
        )
        .join("");

      hBody.querySelectorAll("[data-adm-hosp-rev]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [hid, decision] = btn.dataset.admHospRev.split("|");
          try {
            const res = await api(`/api/portal/admin/hospitals/${encodeURIComponent(hid)}/review`, {
              method: "POST",
              body: JSON.stringify({ approval_status: decision }),
            });
            showToast(res.message);
            loadAdminPortal();
            loadHospitals();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      hBody.querySelectorAll("[data-adm-hosp-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.hospitals = data.hospitals;
          openEditHospitalModal(btn.dataset.admHospEdit);
        });
      });

      hBody.querySelectorAll("[data-adm-hosp-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.hospitals = data.hospitals;
          openDeleteHospitalModal(btn.dataset.admHospDel);
        });
      });

      // 3. Collection Request Management
      const reqMount = document.getElementById("admRequestsMount");
      reqMount.innerHTML = data.requests
        .map(
          (r) => `
        <div class="request-card">
          <div class="request-card-top">
            <div><span class="id-badge">${esc(r.request_id)}</span> <strong style="margin-left:8px;">${esc(r.hospital_name)}</strong></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${categoryBadge(r.waste_category)}
              ${approvalBadge(r.approval_status)}
              ${statusPill(r.status)}
            </div>
          </div>
          <div class="request-card-meta">
            <div><strong>Quantity:</strong> ${esc(r.quantity_kg)} kg</div>
            <div><strong>Date:</strong> ${esc(r.preferred_date)}</div>
            <div><strong>Vehicle / Staff:</strong> ${esc(r.vehicle_id || "None")} / ${esc(r.staff_id || "None")}</div>
            <div style="grid-column:1 / -1;"><strong>Pickup:</strong> ${esc(r.pickup_address)}</div>
          </div>
          <div class="request-card-actions">
            <div class="action-group">
              ${r.approval_status !== "Approved" ? `<button type="button" class="btn btn-xs btn-secondary" data-adm-req-rev="${esc(r.request_id)}|Approved">Approve</button>` : ""}
              ${r.approval_status !== "Rejected" && r.status !== "Treatment Completed" ? `<button type="button" class="btn btn-xs btn-danger" data-adm-req-rev="${esc(r.request_id)}|Rejected">Reject</button>` : ""}
            </div>
            <div class="action-group">
              ${r.approval_status !== "Rejected" ? `<button type="button" class="btn btn-xs btn-primary" data-adm-req-assign="${esc(r.request_id)}">Assign Vehicle &amp; Staff</button>` : ""}
            </div>
          </div>
        </div>`
        )
        .join("");

      reqMount.querySelectorAll("[data-adm-req-rev]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [reqId, dec] = btn.dataset.admReqRev.split("|");
          try {
            const res = await api(`/api/portal/admin/requests/${encodeURIComponent(reqId)}/review`, {
              method: "POST",
              body: JSON.stringify({ approval_status: dec }),
            });
            showToast(res.message);
            loadAdminPortal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      reqMount.querySelectorAll("[data-adm-req-assign]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const r = data.requests.find((x) => x.request_id === btn.dataset.admReqAssign);
          if (r) {
            state.vehicles = data.vehicles;
            openAssignVehicleModal(r.request_id, r.hospital_name, r.waste_category, r.quantity_kg, data.staff);
          }
        });
      });

      // 4. Collection Staff Management
      document.getElementById("admStaffVehicle").innerHTML =
        `<option value="">Unassigned</option>` +
        data.vehicles.map((v) => `<option value="${esc(v.vehicle_id)}">${esc(v.vehicle_id)} (${esc(v.registration_no)})</option>`).join("");

      const staffBody = document.getElementById("admStaffBody");
      staffBody.innerHTML = data.staff
        .map(
          (s) => `
        <tr>
          <td><span class="id-badge">${esc(s.staff_id)}</span></td>
          <td><strong>${esc(s.name)}</strong><span class="sub-cell">Lic: ${esc(s.license_no)}</span></td>
          <td>${esc(s.phone)}<span class="sub-cell">${esc(s.email)}</span></td>
          <td>${esc(s.assigned_vehicle_id || "None")}</td>
          <td><button type="button" class="btn btn-xs btn-danger" data-adm-del-staff="${esc(s.staff_id)}">Remove</button></td>
        </tr>`
        )
        .join("");

      staffBody.querySelectorAll("[data-adm-del-staff]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm(`Remove staff account ${btn.dataset.admDelStaff}?`)) return;
          try {
            const res = await api(`/api/portal/admin/staff/${encodeURIComponent(btn.dataset.admDelStaff)}`, { method: "DELETE" });
            showToast(res.message);
            loadAdminPortal();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      // 5. Vehicle Management
      document.getElementById("admVehStaff").innerHTML =
        `<option value="">None</option>` +
        data.staff.map((s) => `<option value="${esc(s.staff_id)}">${esc(s.staff_id)} — ${esc(s.name)}</option>`).join("");

      document.getElementById("admVehiclesBody").innerHTML = data.vehicles
        .map(
          (v) => `
        <tr>
          <td><span class="id-badge">${esc(v.vehicle_id)}</span></td>
          <td><strong>${esc(v.registration_no)}</strong><span class="sub-cell">${esc(v.capacity_kg)} kg</span></td>
          <td>${esc(v.driver_name)}<span class="sub-cell">Staff: ${esc(v.assigned_staff_id || "Unlinked")}</span></td>
          <td>${esc(v.schedule_note || "Daily")}</td>
          <td>${approvalBadge(v.status === "Available" ? "Approved" : "Pending").replace("Approved", "Available").replace("Pending", esc(v.status))}</td>
        </tr>`
        )
        .join("");

      // 6. Waste Records Management
      document.getElementById("admWasteRecordsBody").innerHTML = data.waste_records.length
        ? data.waste_records
            .map(
              (w) => `
          <tr>
            <td><span class="id-badge">${esc(w.record_id)}</span></td>
            <td><strong>${esc(w.hospital_name)}</strong><span class="sub-cell">${esc(w.hospital_id)}</span></td>
            <td>${categoryBadge(w.waste_category)}</td>
            <td><strong>${esc(w.quantity_kg)} kg</strong></td>
            <td>${esc(w.generation_date)}</td>
            <td>${esc(w.notes || "—")}</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="6" style="text-align:center;color:#627D98;">No waste segregation records yet.</td></tr>`;

      // 7. Treatment Facility Management & Completion Oversight
      document.getElementById("admFacilitiesBody").innerHTML = data.facilities
        .map(
          (f) => `
        <tr>
          <td><span class="id-badge">${esc(f.facility_id)}</span></td>
          <td><strong>${esc(f.name)}</strong><span class="sub-cell">${esc(f.authorization_no)}</span></td>
          <td>${esc(f.city)}, ${esc(f.state)}</td>
          <td>${esc(f.contact_person)}<span class="sub-cell">${esc(f.phone)}</span></td>
        </tr>`
        )
        .join("");

      const facOversight = document.getElementById("admFacilityOversightList");
      const receivedOrCompleted = data.tracking.filter(
        (t) => t.status === "Received at Treatment Facility" || t.status === "Treatment Completed"
      );
      facOversight.innerHTML = receivedOrCompleted.length
        ? receivedOrCompleted
            .map(
              (t) => `
          <div class="request-card">
            <div class="request-card-top">
              <div><span class="id-badge">${esc(t.tracking_id)}</span> <strong style="margin-left:6px;">${esc(t.hospital_name)}</strong></div>
              ${statusPill(t.status)}
            </div>
            <div class="request-card-meta">
              <div><strong>Facility:</strong> ${esc(t.facility_name)}</div>
              <div><strong>Category / Qty:</strong> ${esc(t.waste_category)} · ${esc(t.quantity_kg)} kg</div>
              <div><strong>Delivery Proof:</strong> ${esc(t.delivery_proof_name || "None")}</div>
            </div>
            ${
              t.status === "Received at Treatment Facility"
                ? `<div class="request-card-actions"><span>Awaiting final CBWTF treatment confirmation</span><button type="button" class="btn btn-xs btn-secondary" data-adm-complete-trk="${esc(t.tracking_id)}">Confirm Treatment Completed ✓</button></div>`
                : `<div class="request-card-actions"><span class="pill pill-green">Certified Complete ${esc(t.completed_at || "")}</span></div>`
            }
          </div>`
            )
            .join("")
        : `<p style="color:#627D98;text-align:center;">No shipments received at facilities yet.</p>`;

      facOversight.querySelectorAll("[data-adm-complete-trk]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const res = await api(`/api/portal/admin/tracking/${encodeURIComponent(btn.dataset.admCompleteTrk)}/complete`, {
              method: "POST",
              body: JSON.stringify({}),
            });
            showToast(res.message);
            loadAdminPortal();
            loadDashboard();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setSession("", null);
        navigateTo("login/admin");
      }
      showToast(err.message, true);
    }
  }

  // ---------- Public Dashboard ----------
  async function loadDashboard() {
    try {
      const data = await api("/api/dashboard");
      const k = data.kpis;
      const heroHosp = document.getElementById("heroHospCount");
      const heroWaste = document.getElementById("heroWasteKg");
      if (heroHosp) heroHosp.textContent = k.total_hospitals;
      if (heroWaste) heroWaste.textContent = `${k.total_waste_kg} kg`;

      const kpiMount = document.getElementById("dashboardKpis");
      if (kpiMount) {
        kpiMount.innerHTML = `
          <div class="kpi-card"><div><div class="kpi-label">Registered Hospitals</div><div class="kpi-value">${k.total_hospitals}</div><div class="kpi-foot">CPCB Verified Facilities</div></div><div class="kpi-icon icon-blue">🏥</div></div>
          <div class="kpi-card"><div><div class="kpi-label">Total Bio-Waste Tracked</div><div class="kpi-value">${k.total_waste_kg} kg</div><div class="kpi-foot">${k.total_manifests} Active Manifests</div></div><div class="kpi-icon icon-green">⚖️</div></div>
          <div class="kpi-card"><div><div class="kpi-label">In Transit / Assigned</div><div class="kpi-value">${k.active_transit}</div><div class="kpi-foot">${k.active_vehicles} GPS Fleet Units</div></div><div class="kpi-icon icon-blue">🚛</div></div>
          <div class="kpi-card"><div><div class="kpi-label">Completed Treatments</div><div class="kpi-value">${k.completed_treatments}</div><div class="kpi-foot">${k.compliance_rate}% Audit Score</div></div><div class="kpi-icon icon-green">✅</div></div>
        `;
      }

      BioVisuals.renderCategoryDonut(document.getElementById("categoryDonutMount"), data.by_category);
      BioVisuals.renderWeeklyBarChart(document.getElementById("weeklyBarMount"), data.weekly_trend);

      const pipelineMount = document.getElementById("statusPipelineMount");
      const maxCount = Math.max(...Object.values(data.by_status), 1);
      pipelineMount.innerHTML = STATUS_ORDER.map((st) => {
        const cnt = data.by_status[st] || 0;
        const pct = Math.round((cnt / maxCount) * 100);
        return `
          <div class="pipeline-row">
            <div class="pipeline-meta"><span>${esc(st)}</span><span>${cnt} manifest${cnt === 1 ? "" : "s"}</span></div>
            <div class="pipeline-bar-bg"><div class="pipeline-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
      }).join("");

      const recentBody = document.getElementById("dashboardRecentBody");
      recentBody.innerHTML = data.recent_manifests
        .map(
          (m) => `
        <tr>
          <td><span class="id-badge">${esc(m.tracking_id)}</span></td>
          <td><strong>${esc(m.hospital_name)}</strong><span class="sub-cell">${esc(m.collection_date)}</span></td>
          <td>${categoryBadge(m.waste_category)}</td>
          <td><strong>${esc(m.quantity_kg)} kg</strong></td>
          <td>${statusPill(m.status)}</td>
          <td><button type="button" class="btn btn-xs btn-outline" data-track-jump="${esc(m.tracking_id)}">Track</button></td>
        </tr>`
        )
        .join("");

      recentBody.querySelectorAll("[data-track-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.selectedTrackingId = btn.dataset.trackJump;
          navigateTo("tracking");
        });
      });
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ---------- Public Module 1: Hospital Registration ----------
  async function loadHospitals(query = "") {
    try {
      const q = query ? `?q=${encodeURIComponent(query)}` : "";
      const data = await api(`/api/hospitals${q}`);
      state.hospitals = data.hospitals;
      document.getElementById("nextHospitalIdPreview").textContent = `Next ID: ${data.next_hospital_id}`;
      document.getElementById("hospIdDisplay").value = `${data.next_hospital_id} (Auto-generated)`;
      renderHospitalsTable();
      populateRequestHospitalDropdown();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function renderHospitalsTable() {
    const tbody = document.getElementById("hospitalsTableBody");
    const countBadge = document.getElementById("hospitalCountBadge");
    if (!tbody) return;
    countBadge.textContent = state.hospitals.length;

    if (!state.hospitals.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#627D98;padding:24px;">No registered hospitals match your search.</td></tr>`;
      return;
    }

    const isAdmin = currentRole() === "admin";
    tbody.innerHTML = state.hospitals
      .map(
        (h) => `
      <tr>
        <td><span class="id-badge">${esc(h.hospital_id)}</span><span class="sub-cell">${approvalBadge(h.approval_status)}</span></td>
        <td><strong>${esc(h.name)}</strong><span class="sub-cell">Reg: ${esc(h.registration_number)}</span></td>
        <td>${esc(h.city)}, ${esc(h.state)}<span class="sub-cell">${esc(h.address)}</span></td>
        <td><strong>${esc(h.contact_person)}</strong><span class="sub-cell">${esc(h.phone)} · ${esc(h.email)}</span></td>
        <td>
          <div class="action-group">
            <button type="button" class="btn btn-xs btn-outline" data-edit-hosp="${esc(h.hospital_id)}" ${isAdmin ? "" : 'disabled title="Requires System Admin login"'}>Edit</button>
            <button type="button" class="btn btn-xs btn-danger" data-del-hosp="${esc(h.hospital_id)}" ${isAdmin ? "" : 'disabled title="Requires System Admin login"'}>Delete</button>
          </div>
        </td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-edit-hosp]").forEach((btn) => {
      btn.addEventListener("click", () => openEditHospitalModal(btn.dataset.editHosp));
    });
    tbody.querySelectorAll("[data-del-hosp]").forEach((btn) => {
      btn.addEventListener("click", () => openDeleteHospitalModal(btn.dataset.delHosp));
    });
  }

  function validateHospitalClient(payload) {
    const errors = {};
    if (!payload.name.trim()) errors.name = "Hospital name is required.";
    if (!payload.address.trim()) errors.address = "Hospital address is required.";
    if (!payload.city.trim()) errors.city = "City is required.";
    if (!payload.state.trim()) errors.state = "State is required.";
    if (!payload.contact_person.trim()) errors.contact_person = "Contact person is required.";
    const digits = payload.phone.replace(/\D/g, "");
    if (!digits || digits.length < 10 || digits.length > 13) errors.phone = "Enter a valid 10-13 digit phone number.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email.trim())) errors.email = "Enter a valid email address.";
    if (payload.registration_number.trim().length < 4) errors.registration_number = "Enter a valid registration number.";
    if ((payload.password || "").length < 6) errors.password = "Portal password must be at least 6 characters.";
    return errors;
  }

  async function handleHospitalSubmit(e) {
    e.preventDefault();
    const form = e.target;
    clearFieldErrors(form);
    const payload = {
      name: document.getElementById("hospName").value,
      address: document.getElementById("hospAddress").value,
      city: document.getElementById("hospCity").value,
      state: document.getElementById("hospState").value,
      contact_person: document.getElementById("hospContact").value,
      phone: document.getElementById("hospPhone").value,
      email: document.getElementById("hospEmail").value,
      registration_number: document.getElementById("hospRegNo").value,
      password: document.getElementById("hospPassword").value,
    };

    const clientErrs = validateHospitalClient(payload);
    if (Object.keys(clientErrs).length) {
      applyFieldErrors(form, clientErrs);
      showToast("Please fix highlighted hospital form errors.", true);
      return;
    }

    try {
      const res = await api("/api/hospitals", { method: "POST", body: JSON.stringify(payload) });
      showToast(res.message);
      form.reset();
      await loadHospitals();
      loadDashboard();
    } catch (err) {
      applyFieldErrors(form, err.fields);
      showToast(err.message, true);
    }
  }

  function openEditHospitalModal(hospitalId) {
    if (currentRole() !== "admin") return showToast("System Admin authentication required to edit hospitals.", true);
    const h = state.hospitals.find((x) => x.hospital_id === hospitalId);
    if (!h) return;
    document.getElementById("editHospId").value = h.hospital_id;
    document.getElementById("editHospName").value = h.name;
    document.getElementById("editHospAddress").value = h.address;
    document.getElementById("editHospCity").value = h.city;
    document.getElementById("editHospState").value = h.state;
    document.getElementById("editHospContact").value = h.contact_person;
    document.getElementById("editHospPhone").value = h.phone;
    document.getElementById("editHospEmail").value = h.email;
    document.getElementById("editHospRegNo").value = h.registration_number;
    document.getElementById("editHospitalModal").hidden = false;
  }

  async function handleEditHospitalSubmit(e) {
    e.preventDefault();
    const hospId = document.getElementById("editHospId").value;
    const payload = {
      name: document.getElementById("editHospName").value,
      address: document.getElementById("editHospAddress").value,
      city: document.getElementById("editHospCity").value,
      state: document.getElementById("editHospState").value,
      contact_person: document.getElementById("editHospContact").value,
      phone: document.getElementById("editHospPhone").value,
      email: document.getElementById("editHospEmail").value,
      registration_number: document.getElementById("editHospRegNo").value,
    };

    try {
      const res = await api(`/api/hospitals/${encodeURIComponent(hospId)}`, { method: "PUT", body: JSON.stringify(payload) });
      document.getElementById("editHospitalModal").hidden = true;
      showToast(res.message);
      await loadHospitals();
      if (state.activeView === "portal-admin") loadAdminPortal();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function openDeleteHospitalModal(hospitalId) {
    if (currentRole() !== "admin") return showToast("System Admin authentication required to delete hospitals.", true);
    const h = state.hospitals.find((x) => x.hospital_id === hospitalId);
    if (!h) return;
    state.pendingDeleteHospitalId = hospitalId;
    document.getElementById("deleteConfirmText").textContent =
      `Are you sure you want to permanently remove "${h.name}" (${h.hospital_id}) from the hospital registry?`;
    document.getElementById("deleteConfirmModal").hidden = false;
  }

  async function confirmDeleteHospital() {
    if (!state.pendingDeleteHospitalId) return;
    try {
      const res = await api(`/api/hospitals/${encodeURIComponent(state.pendingDeleteHospitalId)}`, { method: "DELETE" });
      document.getElementById("deleteConfirmModal").hidden = true;
      state.pendingDeleteHospitalId = null;
      showToast(res.message);
      await loadHospitals();
      loadDashboard();
      if (state.activeView === "portal-admin") loadAdminPortal();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ---------- Public Module 2: Waste Tracking ----------
  async function loadTracking() {
    try {
      const data = await api("/api/tracking");
      state.tracking = data.tracking;
      if (!state.selectedTrackingId && state.tracking.length) {
        state.selectedTrackingId = state.tracking[0].tracking_id;
      } else if (state.selectedTrackingId && !state.tracking.some((t) => t.tracking_id === state.selectedTrackingId) && state.tracking.length) {
        state.selectedTrackingId = state.tracking[0].tracking_id;
      }
      renderTrackingList();
      renderSelectedTracking();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function getFilteredTracking() {
    const q = (document.getElementById("trackingSearchInput").value || "").trim().toLowerCase();
    const st = document.getElementById("trackingStatusFilter").value;
    return state.tracking.filter((t) => {
      const matchesQ = !q || t.tracking_id.toLowerCase().includes(q) || t.hospital_name.toLowerCase().includes(q) || (t.vehicle_id || "").toLowerCase().includes(q);
      const matchesSt = !st || t.status === st;
      return matchesQ && matchesSt;
    });
  }

  function renderTrackingList() {
    const mount = document.getElementById("trackingConsignmentList");
    const badge = document.getElementById("trackingCountBadge");
    if (!mount) return;
    const items = getFilteredTracking();
    badge.textContent = items.length;
    if (!items.length) {
      mount.innerHTML = `<p style="color:#627D98;text-align:center;padding:20px;">No tracking records match your filter.</p>`;
      return;
    }
    mount.innerHTML = items
      .map(
        (t) => `
      <div class="consignment-item ${t.tracking_id === state.selectedTrackingId ? "selected" : ""}" data-trk-id="${esc(t.tracking_id)}">
        <div class="consignment-top"><span class="id-badge">${esc(t.tracking_id)}</span>${categoryBadge(t.waste_category)}</div>
        <div class="consignment-hosp">${esc(t.hospital_name)}</div>
        <div class="consignment-bottom"><span>${esc(t.quantity_kg)} kg · ${esc(t.collection_date)}</span>${statusPill(t.status)}</div>
      </div>`
      )
      .join("");
    mount.querySelectorAll("[data-trk-id]").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedTrackingId = el.dataset.trkId;
        renderTrackingList();
        renderSelectedTracking();
      });
    });
  }

  function renderSelectedTracking() {
    const item = state.tracking.find((t) => t.tracking_id === state.selectedTrackingId);
    if (!item) return;

    document.getElementById("trkIdDisplay").textContent = `${item.tracking_id} · Request ${item.request_id}`;
    document.getElementById("trkHospitalDisplay").textContent = item.hospital_name;
    document.getElementById("trkFacilityDisplay").textContent = `Destination CBWTF: ${item.facility_name}`;
    document.getElementById("trkCategoryBadge").outerHTML = `<span id="trkCategoryBadge" class="cat-badge ${
      { Yellow: "cat-yellow", Red: "cat-red", "White (Translucent)": "cat-white", Blue: "cat-blue" }[item.waste_category] || "cat-blue"
    }">${esc(item.waste_category)}</span>`;
    document.getElementById("trkStatusBadge").outerHTML = `<span id="trkStatusBadge" class="status-pill ${
      {
        "Awaiting Collection": "st-awaiting",
        "Collection Assigned": "st-assigned",
        "Picked Up": "st-picked",
        "In Transit": "st-transit",
        "Received at Treatment Facility": "st-received",
        "Treatment Completed": "st-completed",
      }[item.status] || "st-awaiting"
    }">${esc(item.status)}</span>`;

    document.getElementById("trkQtyDisplay").textContent = `${item.quantity_kg} kg`;
    document.getElementById("trkDateDisplay").textContent = item.collection_date;
    document.getElementById("trkVehicleDisplay").textContent = item.vehicle_id || "Pending Assignment";
    document.getElementById("trkDriverDisplay").textContent = item.driver_name ? `${item.driver_name} (${item.driver_phone})` : "Unassigned";
    document.getElementById("trkLocationLabel").textContent = item.location_label;
    const accTxt = item.gps_accuracy_m ? ` (±${Math.round(item.gps_accuracy_m)}m)` : "";
    const updTxt = item.gps_updated_at ? ` · Updated ${item.gps_updated_at}` : "";
    document.getElementById("trkCoordsDisplay").textContent = `GPS: ${item.current_lat.toFixed(5)}° N, ${item.current_lng.toFixed(5)}° E${accTxt}${updTxt}`;
    const gmLink = document.getElementById("trkGoogleMapsLink");
    if (gmLink) gmLink.href = `https://www.google.com/maps?q=${item.current_lat},${item.current_lng}`;

    const activeIdx = STATUS_ORDER.indexOf(item.status);
    const tlLookup = {};
    (item.timeline || []).forEach((ev) => (tlLookup[ev.status] = ev.time));

    document.getElementById("trackingStepper").innerHTML = STATUS_ORDER.map((st, idx) => {
      const isDone = idx < activeIdx || (idx === STATUS_ORDER.length - 1 && activeIdx === STATUS_ORDER.length - 1);
      const isActive = idx === activeIdx && activeIdx < STATUS_ORDER.length - 1;
      return `
        <div class="step-node ${isDone ? "done" : isActive ? "active" : ""}">
          <div class="step-circle">${isDone ? "✓" : idx + 1}</div>
          <div class="step-name">${esc(st)}</div>
          <div class="step-time">${esc(tlLookup[st] || (idx > activeIdx ? "Pending" : ""))}</div>
        </div>`;
    }).join("");

    const quickWrap = document.getElementById("trkStaffQuickAction");
    const role = currentRole();
    if ((role === "admin" || role === "staff") && activeIdx >= 0 && activeIdx < STATUS_ORDER.length - 1) {
      const nextStatus = STATUS_ORDER[activeIdx + 1];
      quickWrap.innerHTML = `<button type="button" class="btn btn-xs btn-secondary" id="quickAdvanceStatusBtn">Advance to: ${esc(nextStatus)} →</button>`;
      document.getElementById("quickAdvanceStatusBtn").addEventListener("click", async () => {
        try {
          const res = await api(`/api/requests/${encodeURIComponent(item.request_id)}/status`, {
            method: "POST",
            body: JSON.stringify({ status: nextStatus }),
          });
          showToast(res.message);
          await loadTracking();
          loadDashboard();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    } else {
      quickWrap.innerHTML = "";
    }

    document.getElementById("trackingEventLog").innerHTML = (item.timeline || [])
      .slice()
      .reverse()
      .map((ev) => `<div class="audit-entry"><strong>${esc(ev.status)}</strong><span>${esc(ev.time)}</span><p>${esc(ev.note)}</p></div>`)
      .join("");

    if (state.gpsMap) state.gpsMap.setItem(item);
  }

  // ---------- Public Module 3: Collection Request ----------
  async function loadVehicles() {
    const data = await api("/api/vehicles");
    state.vehicles = data.vehicles;
  }

  async function loadRequestsModule() {
    try {
      await Promise.all([loadHospitals(), loadVehicles(), fetchRequests()]);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function fetchRequests() {
    const data = await api(`/api/requests?filter=${encodeURIComponent(state.requestFilter)}`);
    state.requests = data.requests;
    renderRequestsList();
  }

  function populateRequestHospitalDropdown() {
    const select = document.getElementById("reqHospitalSelect");
    if (!select) return;
    const prev = select.value;
    select.innerHTML =
      `<option value="">Select Registered Hospital</option>` +
      state.hospitals.map((h) => `<option value="${esc(h.name)}" data-hid="${esc(h.hospital_id)}">${esc(h.name)} (${esc(h.city)})</option>`).join("");
    if (prev) select.value = prev;
  }

  function handleHospitalSelectionAutofill() {
    const name = document.getElementById("reqHospitalSelect").value;
    const h = state.hospitals.find((x) => x.name === name);
    if (!h) return;
    document.getElementById("reqAddress").value = `${h.address}, ${h.city}, ${h.state}`;
    document.getElementById("reqContact").value = h.contact_person;
  }

  async function handleRequestSubmit(e) {
    e.preventDefault();
    const form = e.target;
    clearFieldErrors(form);
    const selectedName = document.getElementById("reqHospitalSelect").value;
    const hosp = state.hospitals.find((h) => h.name === selectedName);

    const payload = {
      hospital_id: hosp ? hosp.hospital_id : "",
      hospital_name: selectedName,
      waste_category: document.getElementById("reqCategory").value,
      quantity_kg: parseFloat(document.getElementById("reqQuantity").value),
      pickup_address: document.getElementById("reqAddress").value,
      preferred_date: document.getElementById("reqDate").value,
      contact_person: document.getElementById("reqContact").value,
      instructions: document.getElementById("reqInstructions").value,
    };

    try {
      const res = await api("/api/requests", { method: "POST", body: JSON.stringify(payload) });
      showToast(res.message);
      form.reset();
      document.getElementById("reqDate").value = new Date().toISOString().split("T")[0];
      await fetchRequests();
      loadDashboard();
    } catch (err) {
      applyFieldErrors(form, err.fields);
      showToast(err.message, true);
    }
  }

  function renderRequestsList() {
    const mount = document.getElementById("requestsListMount");
    if (!mount) return;
    if (!state.requests.length) {
      mount.innerHTML = `<p style="text-align:center;color:#627D98;padding:28px;">No collection requests found in this view.</p>`;
      return;
    }

    const role = currentRole();
    const isAdmin = role === "admin";
    const isStaffOrAdmin = role === "admin" || role === "staff";

    mount.innerHTML = state.requests
      .map((r) => {
        const vehText = r.vehicle_details
          ? `${r.vehicle_details.vehicle_id} (${r.vehicle_details.registration_no}) · ${r.vehicle_details.driver_name}`
          : "Not yet assigned";

        return `
        <div class="request-card">
          <div class="request-card-top">
            <div><span class="id-badge">${esc(r.request_id)}</span><strong style="margin-left:8px;color:#083358;">${esc(r.hospital_name)}</strong></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">${categoryBadge(r.waste_category)}${statusPill(r.status)}</div>
          </div>
          <div class="request-card-meta">
            <div><strong>Quantity:</strong> ${esc(r.quantity_kg)} kg</div>
            <div><strong>Preferred Date:</strong> ${esc(r.preferred_date)}</div>
            <div><strong>Contact:</strong> ${esc(r.contact_person)}</div>
            <div style="grid-column:1 / -1;"><strong>Pickup Address:</strong> ${esc(r.pickup_address)}</div>
            <div style="grid-column:1 / -1;"><strong>Assigned Vehicle:</strong> ${esc(vehText)}</div>
          </div>
          <div class="request-card-actions">
            <button type="button" class="btn btn-xs btn-outline" data-view-req-track="${esc(r.request_id)}">View Live Tracking →</button>
            <div class="action-group">
              <button type="button" class="btn btn-xs btn-primary" data-assign-req="${esc(r.request_id)}" ${isAdmin ? "" : 'disabled title="Requires System Admin login"'}>
                ${r.vehicle_id ? "Reassign Vehicle" : "Assign Vehicle"}
              </button>
              <button type="button" class="btn btn-xs btn-secondary" data-status-req="${esc(r.request_id)}" ${isStaffOrAdmin ? "" : 'disabled title="Requires Collection Staff or Admin login"'}>
                Update Pickup Status
              </button>
            </div>
          </div>
        </div>`;
      })
      .join("");

    mount.querySelectorAll("[data-assign-req]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const req = state.requests.find((x) => x.request_id === btn.dataset.assignReq);
        if (req) openAssignVehicleModal(req.request_id, req.hospital_name, req.waste_category, req.quantity_kg);
      });
    });

    mount.querySelectorAll("[data-status-req]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const req = state.requests.find((x) => x.request_id === btn.dataset.statusReq);
        if (req) openUpdateStatusModal(req);
      });
    });

    mount.querySelectorAll("[data-view-req-track]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await loadTracking();
        const match = state.tracking.find((t) => t.request_id === btn.dataset.viewReqTrack);
        if (match) state.selectedTrackingId = match.tracking_id;
        navigateTo("tracking");
      });
    });
  }

  function openAssignVehicleModal(reqId, hospName, category, qty, staffList = null) {
    if (currentRole() !== "admin") return showToast("System Admin authentication required to assign vehicles.", true);
    document.getElementById("assignReqId").value = reqId;
    document.getElementById("assignReqSummary").textContent = `${reqId} · ${hospName} (${category}, ${qty} kg)`;
    document.getElementById("assignVehicleSelect").innerHTML = state.vehicles
      .map((v) => `<option value="${esc(v.vehicle_id)}">${esc(v.vehicle_id)} | ${esc(v.registration_no)} — ${esc(v.driver_name)} (${esc(v.status)})</option>`)
      .join("");

    const staffSel = document.getElementById("assignStaffSelect");
    const list = staffList || (state.adminPortalData ? state.adminPortalData.staff : []);
    staffSel.innerHTML =
      `<option value="">Auto-match vehicle driver / staff</option>` +
      list.map((s) => `<option value="${esc(s.staff_id)}">${esc(s.staff_id)} — ${esc(s.name)}</option>`).join("");

    document.getElementById("assignVehicleModal").hidden = false;
  }

  async function handleAssignVehicleSubmit(e) {
    e.preventDefault();
    const reqId = document.getElementById("assignReqId").value;
    const vehicle_id = document.getElementById("assignVehicleSelect").value;
    const staff_id = document.getElementById("assignStaffSelect").value;
    try {
      const res = await api(`/api/requests/${encodeURIComponent(reqId)}/assign`, {
        method: "POST",
        body: JSON.stringify({ vehicle_id, staff_id }),
      });
      document.getElementById("assignVehicleModal").hidden = true;
      showToast(res.message);
      if (state.activeView === "portal-admin") loadAdminPortal();
      else {
        await fetchRequests();
        await loadTracking();
      }
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function openUpdateStatusModal(req) {
    const role = currentRole();
    if (role !== "admin" && role !== "staff") {
      return showToast("Collection Staff or System Admin login required.", true);
    }
    document.getElementById("statusReqId").value = req.request_id;
    document.getElementById("statusReqSummary").textContent = `${req.request_id} · ${req.hospital_name} (Current: ${req.status})`;
    const sel = document.getElementById("statusSelect");
    const idx = STATUS_ORDER.indexOf(req.status);
    sel.value = STATUS_ORDER[Math.min(Math.max(idx + 1, 0), STATUS_ORDER.length - 1)];
    document.getElementById("statusNote").value = "";
    document.getElementById("updateStatusModal").hidden = false;
  }

  async function handleUpdateStatusSubmit(e) {
    e.preventDefault();
    const reqId = document.getElementById("statusReqId").value;
    const status = document.getElementById("statusSelect").value;
    const location_note = document.getElementById("statusNote").value;
    try {
      const res = await api(`/api/requests/${encodeURIComponent(reqId)}/status`, {
        method: "POST",
        body: JSON.stringify({ status, location_note }),
      });
      document.getElementById("updateStatusModal").hidden = true;
      showToast(res.message);
      await fetchRequests();
      await loadTracking();
      loadDashboard();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ---------- Public Module 4: Waste Segregation ----------
  function renderSegregationModule() {
    const grid = document.getElementById("segregationCardsGrid");
    grid.innerHTML = SEGREGATION_DATA.map(
      (cat) => `
      <article class="seg-card seg-${cat.id}">
        <div class="seg-card-head">
          ${BioVisuals.binIllustration(cat.id)}
          <div><h3>${esc(cat.name)}</h3><p>${esc(cat.subtitle)}</p></div>
        </div>
        <div class="seg-card-body">
          <div class="seg-block"><h4>Waste Examples</h4><ul>${cat.examples.map((ex) => `<li>${esc(ex)}</li>`).join("")}</ul></div>
          <div class="seg-block"><h4>Appropriate Container Information</h4><p>${esc(cat.container)}</p></div>
          <div class="seg-block"><h4>Applicable Treatment / Disposal</h4><p>${esc(cat.treatment)}</p></div>
        </div>
      </article>`
    ).join("");

    const lookupInput = document.getElementById("segregationLookupInput");
    const lookupResult = document.getElementById("segregationLookupResult");
    lookupInput.addEventListener("input", () => {
      const q = lookupInput.value.trim().toLowerCase();
      if (!q) {
        lookupResult.innerHTML = "";
        return;
      }
      const match = ITEM_LOOKUP_INDEX.find((entry) => entry.terms.some((t) => q.includes(t) || t.includes(q)));
      lookupResult.innerHTML = match
        ? `<div class="lookup-hit">${categoryBadge(match.category)}<span>${esc(match.rule)}</span></div>`
        : `<div class="lookup-hit"><span>No direct match for "<strong>${esc(q)}</strong>". Check the 4 categories below.</span></div>`;
    });
  }

  // ---------- Initialization ----------
  async function init() {
    // Mount Illustrations
    document.getElementById("heroIllustrationMount").innerHTML = BioVisuals.heroIllustration();
    document.getElementById("facilityIllustrationMount").innerHTML = BioVisuals.facilityIllustration();
    const lcIcons = BioVisuals.lifecycleIcons();
    [1, 2, 3, 4].forEach((n) => {
      const el = document.getElementById(`lcIcon${n}`);
      if (el) el.innerHTML = lcIcons[n];
    });

    // Maps
    state.gpsMap = BioVisuals.createInteractiveMap(document.getElementById("interactiveMapMount"));
    state.staffGpsMap = BioVisuals.createInteractiveMap(document.getElementById("stfMapMount"));
    document.getElementById("mapZoomIn").addEventListener("click", () => state.gpsMap.zoomIn());
    document.getElementById("mapZoomOut").addEventListener("click", () => state.gpsMap.zoomOut());
    document.getElementById("mapReset").addEventListener("click", () => state.gpsMap.reset());

    // Public Navigation clicks
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigateTo(el.dataset.nav);
      });
    });

    // Mobile drawer toggle
    const navToggle = document.getElementById("navToggle");
    const navLinks = document.getElementById("navLinks");
    navToggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(open));
    });

    // Top Role Buttons -> Open Separate Login Page or Authenticated Portal
    document.querySelectorAll("[data-role-portal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetRole = btn.dataset.rolePortal;
        if (currentRole() === targetRole) {
          navigateTo(`portal/${targetRole}`);
        } else {
          navigateTo(`login/${targetRole}`);
        }
      });
    });

    // Logout Buttons
    document.getElementById("headerLogoutBtn").addEventListener("click", handleLogout);
    document.querySelectorAll("[data-logout-btn]").forEach((btn) => btn.addEventListener("click", handleLogout));

    // Login Form Submissions & Demo Fillers
    document.getElementById("hospitalLoginForm").addEventListener("submit", (e) => handleRoleLogin(e, "hospital"));
    document.getElementById("staffLoginForm").addEventListener("submit", (e) => handleRoleLogin(e, "staff"));
    document.getElementById("adminLoginForm").addEventListener("submit", (e) => handleRoleLogin(e, "admin"));

    document.getElementById("fillDemoHospitalBtn").addEventListener("click", () => {
      document.getElementById("loginHospId").value = "HSP-2026-0001";
      document.getElementById("loginHospEmail").value = "bmw.nodal@aiimsdelhi.edu.in";
      document.getElementById("loginHospPassword").value = "Hospital@123";
    });
    document.getElementById("fillDemoStaffBtn").addEventListener("click", () => {
      document.getElementById("loginStaffId").value = "STF-2026-0001";
      document.getElementById("loginStaffEmail").value = "rajesh.staff@biowaste.in";
      document.getElementById("loginStaffPassword").value = "Staff@123";
    });
    document.getElementById("fillDemoAdminBtn").addEventListener("click", () => {
      document.getElementById("loginAdminId").value = "ADM-2026-0001";
      document.getElementById("loginAdminEmail").value = "admin@biowaste.gov.in";
      document.getElementById("loginAdminPassword").value = "Admin@123";
    });

    // Portal Sub-tabs
    setupPortalTabs("hospPortalTabs");
    setupPortalTabs("staffPortalTabs");
    setupPortalTabs("adminPortalTabs");

    // Hospital Portal Forms
    const todayIso = new Date().toISOString().split("T")[0];
    document.getElementById("hpWasteDate").value = todayIso;
    document.getElementById("hpReqDate").value = todayIso;
    document.getElementById("hospPortalRefreshBtn").addEventListener("click", loadHospitalPortal);

    document.getElementById("hpProfileForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/hospital/profile", {
          method: "PUT",
          body: JSON.stringify({
            contact_person: document.getElementById("hpContactPerson").value,
            phone: document.getElementById("hpPhone").value,
            email: document.getElementById("hpEmail").value,
            address: document.getElementById("hpAddress").value,
          }),
        });
        showToast(res.message);
        loadHospitalPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("hpWasteForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/hospital/waste-records", {
          method: "POST",
          body: JSON.stringify({
            waste_category: document.getElementById("hpWasteCat").value,
            quantity_kg: parseFloat(document.getElementById("hpWasteQty").value),
            generation_date: document.getElementById("hpWasteDate").value,
            notes: document.getElementById("hpWasteNotes").value,
          }),
        });
        showToast(res.message);
        e.target.reset();
        document.getElementById("hpWasteDate").value = todayIso;
        loadHospitalPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("hpRequestForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/hospital/requests", {
          method: "POST",
          body: JSON.stringify({
            waste_category: document.getElementById("hpReqCat").value,
            quantity_kg: parseFloat(document.getElementById("hpReqQty").value),
            pickup_address: document.getElementById("hpReqLocation").value,
            preferred_date: document.getElementById("hpReqDate").value,
            instructions: document.getElementById("hpReqNotes").value,
          }),
        });
        showToast(res.message);
        e.target.reset();
        document.getElementById("hpReqDate").value = todayIso;
        loadHospitalPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.querySelectorAll("#hpHistoryFilters .tab-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll("#hpHistoryFilters .tab-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        state.hospitalHistoryFilter = pill.dataset.hfilter;
        renderHospitalHistory();
      });
    });

    // Collection Staff Portal Forms & Real-Time HTML5 GPS Tracking
    document.getElementById("staffPortalRefreshBtn").addEventListener("click", loadStaffPortal);
    document.getElementById("stfStartGpsBtn").addEventListener("click", startRealTimeGpsTracking);
    document.getElementById("stfStopGpsBtn").addEventListener("click", () => stopRealTimeGpsTracking(false));
    document.getElementById("stfMapModeBtn").addEventListener("click", () => {
      if (!state.staffGpsMap) return;
      const next = state.staffGpsMap.getMode() === "route" ? "google" : "route";
      state.staffGpsMap.setMode(next);
      document.getElementById("stfMapModeBtn").textContent = next === "google" ? "Route Map View" : "Google Map View";
    });

    document.getElementById("stfDeliveryForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const reqId = document.getElementById("stfDelivReqSelect").value;
      const facilityId = document.getElementById("stfDelivFacilitySelect").value;
      const fileInput = document.getElementById("stfDelivProofFile");
      const notes = document.getElementById("stfDelivNotes").value;

      if (!reqId) return showToast("No pending delivery request selected.", true);
      if (!fileInput.files || !fileInput.files.length) return showToast("Please attach a delivery proof file.", true);

      const file = fileInput.files[0];
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const res = await api(`/api/portal/staff/requests/${encodeURIComponent(reqId)}/deliver`, {
            method: "POST",
            body: JSON.stringify({
              facility_id: facilityId,
              proof_name: file.name,
              proof_data: String(reader.result || "").slice(0, 280000),
              delivery_notes: notes,
            }),
          });
          showToast(res.message);
          e.target.reset();
          loadStaffPortal();
        } catch (err) {
          showToast(err.message, true);
        }
      };
      reader.readAsDataURL(file);
    });

    // System Admin Portal Forms
    document.getElementById("adminPortalRefreshBtn").addEventListener("click", loadAdminPortal);

    document.getElementById("admAddStaffForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/admin/staff", {
          method: "POST",
          body: JSON.stringify({
            name: document.getElementById("admStaffName").value,
            email: document.getElementById("admStaffEmail").value,
            phone: document.getElementById("admStaffPhone").value,
            license_no: document.getElementById("admStaffLicense").value,
            assigned_vehicle_id: document.getElementById("admStaffVehicle").value,
            password: document.getElementById("admStaffPassword").value,
          }),
        });
        showToast(res.message);
        e.target.reset();
        loadAdminPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("admAddVehicleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/admin/vehicles", {
          method: "POST",
          body: JSON.stringify({
            registration_no: document.getElementById("admVehReg").value,
            capacity_kg: parseInt(document.getElementById("admVehCap").value, 10),
            driver_name: document.getElementById("admVehDriver").value,
            driver_phone: document.getElementById("admVehPhone").value,
            driver_license: document.getElementById("admVehLicense").value,
            assigned_staff_id: document.getElementById("admVehStaff").value,
            schedule_note: document.getElementById("admVehSchedule").value,
          }),
        });
        showToast(res.message);
        e.target.reset();
        loadAdminPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("admAddFacilityForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/portal/admin/facilities", {
          method: "POST",
          body: JSON.stringify({
            name: document.getElementById("admFacName").value,
            address: document.getElementById("admFacAddr").value,
            city: document.getElementById("admFacCity").value,
            state: document.getElementById("admFacState").value,
            contact_person: document.getElementById("admFacContact").value,
            phone: document.getElementById("admFacPhone").value,
            authorization_no: document.getElementById("admFacAuth").value,
          }),
        });
        showToast(res.message);
        e.target.reset();
        loadAdminPortal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("admExportCsvBtn").addEventListener("click", () => {
      if (!state.adminPortalData) return;
      const rows = [["Month", "Manifests", "Total_KG", "Completed"]];
      state.adminPortalData.analytics.monthly_reports.forEach((m) => rows.push([m.month, m.manifests, m.total_kg, m.completed]));
      const csv = rows.map((r) => r.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "biomedical_waste_monthly_report.csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Monthly CSV report downloaded.");
    });

    // Public Module Listeners
    document.getElementById("refreshDashboardBtn").addEventListener("click", loadDashboard);
    document.getElementById("hospitalForm").addEventListener("submit", handleHospitalSubmit);
    document.getElementById("hospitalResetBtn").addEventListener("click", () => clearFieldErrors(document.getElementById("hospitalForm")));
    document.getElementById("hospitalSearchInput").addEventListener("input", (e) => loadHospitals(e.target.value));
    document.getElementById("editHospitalForm").addEventListener("submit", handleEditHospitalSubmit);
    document.getElementById("confirmDeleteBtn").addEventListener("click", confirmDeleteHospital);

    document.getElementById("trackingSearchInput").addEventListener("input", renderTrackingList);
    document.getElementById("trackingStatusFilter").addEventListener("change", renderTrackingList);

    document.getElementById("reqDate").value = todayIso;
    document.getElementById("reqHospitalSelect").addEventListener("change", handleHospitalSelectionAutofill);
    document.getElementById("requestForm").addEventListener("submit", handleRequestSubmit);
    document.querySelectorAll("#requestFilterTabs .tab-pill").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll("#requestFilterTabs .tab-pill").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.requestFilter = tab.dataset.filter;
        fetchRequests();
      });
    });
    document.getElementById("assignVehicleForm").addEventListener("submit", handleAssignVehicleSubmit);
    document.getElementById("updateStatusForm").addEventListener("submit", handleUpdateStatusSubmit);

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => (document.getElementById(btn.dataset.closeModal).hidden = true));
    });

    renderSegregationModule();

    // Restore session first, then enforce URL route guard
    await restoreSession();
    loadDashboard();
    loadHospitals();
    loadTracking();

    const initialRoute = (window.location.hash || "#home").replace(/^#/, "");
    navigateTo(initialRoute);

    window.addEventListener("hashchange", () => {
      const nextRoute = (window.location.hash || "#home").replace(/^#/, "");
      navigateTo(nextRoute);
    });

    // Real-time synchronization across dashboards every 6 seconds
    setInterval(() => {
      if (state.activeView === "tracking") loadTracking();
      else if (state.activeView === "portal-hospital" && currentRole() === "hospital") loadHospitalPortal();
      else if (state.activeView === "portal-staff" && currentRole() === "staff" && state.gps.active) {
        // Keep tracking log synced without overwriting active form typing
        api("/api/portal/staff/overview")
          .then((d) => {
            state.staffPortalData = d;
            renderStaffGpsLogs(d.gps_logs || []);
          })
          .catch(() => {});
      }
    }, 6000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
