/**
 * Custom Healthcare SVG Illustrations, Charts & Interactive GPS Route Map
 * Zero external dependencies — crisp offline-ready vector graphics.
 */

window.BioVisuals = (function () {
  function heroIllustration() {
    return `
    <svg viewBox="0 0 560 400" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Smart Medical Waste Management Ecosystem Illustration">
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#E0F2FE"/>
          <stop offset="100%" stop-color="#ECFDF5"/>
        </linearGradient>
        <linearGradient id="hospGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#F1F5F9"/>
        </linearGradient>
        <linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#0B4F8A"/>
          <stop offset="50%" stop-color="#0284C7"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
      </defs>

      <!-- Background Canvas -->
      <rect width="560" height="400" rx="18" fill="url(#skyGrad)"/>
      <circle cx="480" cy="68" r="46" fill="#D1FAE5" opacity="0.65"/>
      <circle cx="72" cy="318" r="56" fill="#BAE6FD" opacity="0.45"/>

      <!-- Ground & Smart Highway -->
      <rect x="20" y="295" width="520" height="70" rx="14" fill="#FFFFFF" stroke="#DCE6F0"/>
      <path d="M95 270 C190 270, 210 215, 290 215 C370 215, 390 270, 465 270" fill="none" stroke="#CBD5E1" stroke-width="14" stroke-linecap="round"/>
      <path d="M95 270 C190 270, 210 215, 290 215 C370 215, 390 270, 465 270" fill="none" stroke="url(#routeGrad)" stroke-width="4" stroke-dasharray="8 6" stroke-linecap="round"/>

      <!-- Hospital Building (Left) -->
      <g transform="translate(36, 120)">
        <rect x="0" y="28" width="128" height="122" rx="10" fill="url(#hospGrad)" stroke="#0B4F8A" stroke-width="2"/>
        <rect x="34" y="0" width="60" height="34" rx="8" fill="#0B4F8A"/>
        <path d="M64 8v18M55 17h18" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
        <!-- Windows -->
        <rect x="16" y="48" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="53" y="48" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="90" y="48" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="16" y="78" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="53" y="78" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="90" y="78" width="22" height="18" rx="3" fill="#BAE6FD"/>
        <rect x="46" y="112" width="36" height="38" rx="4" fill="#0284C7"/>
        <text x="64" y="168" text-anchor="middle" font-size="11" font-weight="700" fill="#083358">HOSPITAL</text>
      </g>

      <!-- GPS Medical Waste Vehicle (Center) -->
      <g transform="translate(226, 158)">
        <!-- GPS Signal Rings -->
        <circle cx="56" cy="-14" r="18" fill="none" stroke="#10B981" stroke-width="2" opacity="0.4"/>
        <circle cx="56" cy="-14" r="10" fill="none" stroke="#059669" stroke-width="2" opacity="0.7"/>
        <circle cx="56" cy="-14" r="4" fill="#059669"/>
        <!-- Truck Body -->
        <rect x="0" y="8" width="84" height="48" rx="8" fill="#0B4F8A"/>
        <path d="M84 20h26c6 0 12 6 14 14l2 22H84V20z" fill="#0284C7"/>
        <rect x="91" y="26" width="22" height="14" rx="3" fill="#E0F2FE"/>
        <!-- Biohazard / Cross Badge on Van -->
        <circle cx="42" cy="32" r="14" fill="#FFFFFF"/>
        <path d="M42 24v16M34 32h16" stroke="#059669" stroke-width="3.2" stroke-linecap="round"/>
        <!-- Wheels -->
        <circle cx="24" cy="58" r="10" fill="#0F2537"/>
        <circle cx="24" cy="58" r="4" fill="#CBD5E1"/>
        <circle cx="104" cy="58" r="10" fill="#0F2537"/>
        <circle cx="104" cy="58" r="4" fill="#CBD5E1"/>
        <rect x="14" y="72" width="96" height="20" rx="10" fill="#ECFDF5" stroke="#10B981"/>
        <text x="62" y="86" text-anchor="middle" font-size="10" font-weight="700" fill="#047857">GPS LIVE TRANSIT</text>
      </g>

      <!-- Treatment Facility CBWTF (Right) -->
      <g transform="translate(398, 126)">
        <rect x="14" y="16" width="18" height="36" rx="4" fill="#059669"/>
        <rect x="40" y="6" width="18" height="46" rx="4" fill="#10B981"/>
        <rect x="0" y="42" width="126" height="102" rx="10" fill="#FFFFFF" stroke="#059669" stroke-width="2"/>
        <rect x="16" y="60" width="94" height="24" rx="6" fill="#ECFDF5"/>
        <text x="63" y="76" text-anchor="middle" font-size="10" font-weight="800" fill="#047857">CBWTF PLANT</text>
        <!-- Eco leaf & check -->
        <circle cx="63" cy="112" r="18" fill="#D1FAE5"/>
        <path d="M55 112l6 6 11-12" fill="none" stroke="#059669" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="63" y="162" text-anchor="middle" font-size="11" font-weight="700" fill="#047857">SAFE TREATMENT</text>
      </g>

      <!-- Four Color-Coded Bins Strip -->
      <g transform="translate(46, 309)">
        <rect x="0" y="0" width="104" height="42" rx="9" fill="#FEF9C3" stroke="#EAB308"/>
        <circle cx="20" cy="21" r="9" fill="#EAB308"/>
        <text x="36" y="19" font-size="10" font-weight="800" fill="#854D0E">YELLOW</text>
        <text x="36" y="31" font-size="8.5" fill="#854D0E">Infectious</text>

        <rect x="120" y="0" width="104" height="42" rx="9" fill="#FEE2E2" stroke="#DC2626"/>
        <circle cx="140" cy="21" r="9" fill="#DC2626"/>
        <text x="156" y="19" font-size="10" font-weight="800" fill="#991B1B">RED</text>
        <text x="156" y="31" font-size="8.5" fill="#991B1B">Recyclables</text>

        <rect x="240" y="0" width="110" height="42" rx="9" fill="#F8FAFC" stroke="#94A3B8"/>
        <circle cx="260" cy="21" r="9" fill="#FFFFFF" stroke="#64748B" stroke-width="2"/>
        <text x="276" y="19" font-size="10" font-weight="800" fill="#334155">WHITE</text>
        <text x="276" y="31" font-size="8.5" fill="#334155">Metal Sharps</text>

        <rect x="366" y="0" width="104" height="42" rx="9" fill="#DBEAFE" stroke="#2563EB"/>
        <circle cx="386" cy="21" r="9" fill="#2563EB"/>
        <text x="402" y="19" font-size="10" font-weight="800" fill="#1E40AF">BLUE</text>
        <text x="402" y="31" font-size="8.5" fill="#1E40AF">Glassware</text>
      </g>
    </svg>`;
  }

  function facilityIllustration() {
    return `
    <svg viewBox="0 0 460 320" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Biomedical Waste Compliance & Digital Tracking Illustration">
      <rect width="460" height="320" rx="18" fill="#F0F9FF"/>
      <rect x="24" y="24" width="412" height="272" rx="14" fill="#FFFFFF" stroke="#DCE6F0"/>
      <!-- Header bar -->
      <rect x="42" y="42" width="190" height="14" rx="7" fill="#0B4F8A"/>
      <rect x="330" y="40" width="88" height="22" rx="11" fill="#D1FAE5"/>
      <text x="374" y="55" text-anchor="middle" font-size="10" font-weight="800" fill="#047857">VERIFIED</text>

      <!-- Barcode & Telemetry Box -->
      <rect x="42" y="76" width="175" height="120" rx="12" fill="#F8FAFC" stroke="#DCE6F0"/>
      <g transform="translate(62, 95)" fill="#083358">
        <rect x="0" y="0" width="4" height="48"/>
        <rect x="8" y="0" width="2" height="48"/>
        <rect x="14" y="0" width="6" height="48"/>
        <rect x="24" y="0" width="3" height="48"/>
        <rect x="31" y="0" width="5" height="48"/>
        <rect x="40" y="0" width="2" height="48"/>
        <rect x="46" y="0" width="6" height="48"/>
        <rect x="56" y="0" width="3" height="48"/>
        <rect x="64" y="0" width="4" height="48"/>
        <rect x="72" y="0" width="2" height="48"/>
        <rect x="78" y="0" width="5" height="48"/>
        <rect x="88" y="0" width="4" height="48"/>
        <rect x="96" y="0" width="3" height="48"/>
        <rect x="104" y="0" width="6" height="48"/>
        <rect x="114" y="0" width="2" height="48"/>
        <rect x="120" y="0" width="5" height="48"/>
      </g>
      <text x="129" y="166" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0284C7">BARCODE: TRK-BMW-8401</text>
      <text x="129" y="182" text-anchor="middle" font-size="9" fill="#627D98">CPCB Manifest Synchronized</text>

      <!-- Live Checkpoints -->
      <g transform="translate(236, 78)">
        <rect x="0" y="0" width="182" height="34" rx="8" fill="#ECFDF5" stroke="#A7F3D0"/>
        <circle cx="18" cy="17" r="8" fill="#059669"/>
        <path d="M14 17l3 3 5-6" stroke="#fff" stroke-width="2" fill="none"/>
        <text x="34" y="21" font-size="10.5" font-weight="700" fill="#065F46">Segregated &amp; Weighed</text>

        <rect x="0" y="44" width="182" height="34" rx="8" fill="#E0F2FE" stroke="#BAE6FD"/>
        <circle cx="18" cy="61" r="8" fill="#0284C7"/>
        <circle cx="18" cy="61" r="3" fill="#fff"/>
        <text x="34" y="65" font-size="10.5" font-weight="700" fill="#075985">GPS Fleet In Transit</text>

        <rect x="0" y="88" width="182" height="34" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <circle cx="18" cy="105" r="8" fill="#0B4F8A"/>
        <text x="34" y="109" font-size="10.5" font-weight="700" fill="#083358">Autoclave / Incineration</text>
      </g>

      <!-- Bottom Progress Meter -->
      <rect x="42" y="218" width="376" height="58" rx="12" fill="#083358"/>
      <text x="60" y="242" font-size="11" font-weight="700" fill="#FFFFFF">Real-Time Regulatory Audit Readiness</text>
      <rect x="60" y="253" width="280" height="8" rx="4" fill="#1E4E79"/>
      <rect x="60" y="253" width="268" height="8" rx="4" fill="#10B981"/>
      <text x="354" y="261" font-size="12" font-weight="800" fill="#34D399">98.6%</text>
    </svg>`;
  }

  function binIllustration(variant) {
    const palette = {
      yellow: { body: "#FACC15", lid: "#EAB308", stroke: "#A16207", badge: "#FEF9C3", text: "#854D0E" },
      red: { body: "#EF4444", lid: "#DC2626", stroke: "#991B1B", badge: "#FEE2E2", text: "#991B1B" },
      white: { body: "#F1F5F9", lid: "#CBD5E1", stroke: "#475569", badge: "#FFFFFF", text: "#334155" },
      blue: { body: "#3B82F6", lid: "#2563EB", stroke: "#1E40AF", badge: "#DBEAFE", text: "#1E40AF" },
    }[variant];

    return `
    <svg class="seg-bin-svg" viewBox="0 0 90 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="26" y="6" width="38" height="8" rx="4" fill="${palette.stroke}"/>
      <rect x="12" y="14" width="66" height="12" rx="5" fill="${palette.lid}" stroke="${palette.stroke}" stroke-width="2"/>
      <path d="M18 26h54l-5 64a6 6 0 0 1-6 5H29a6 6 0 0 1-6-5l-5-64z" fill="${palette.body}" stroke="${palette.stroke}" stroke-width="2.2"/>
      <circle cx="45" cy="57" r="15" fill="${palette.badge}" stroke="${palette.stroke}" stroke-width="1.6"/>
      ${
        variant === "white"
          ? `<path d="M39 63l12-12M48 51l5 5M37 65l4-4" stroke="${palette.text}" stroke-width="2.4" stroke-linecap="round"/>`
          : `<path d="M45 48v18M36 57h18" stroke="${palette.text}" stroke-width="3.2" stroke-linecap="round"/>`
      }
    </svg>`;
  }

  function lifecycleIcons() {
    return {
      1: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
      2: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v1"/><path d="M9 13v1"/><path d="M9 17v1"/></svg>`,
      3: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
      4: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`,
    };
  }

  function renderCategoryDonut(container, byCategory) {
    const entries = [
      { key: "Yellow", label: "Yellow (Infectious)", color: "#EAB308", value: byCategory["Yellow"] || 0 },
      { key: "Red", label: "Red (Recyclables)", color: "#EF4444", value: byCategory["Red"] || 0 },
      { key: "White", label: "White (Sharps)", color: "#94A3B8", value: byCategory["White (Translucent)"] || 0 },
      { key: "Blue", label: "Blue (Glassware)", color: "#2563EB", value: byCategory["Blue"] || 0 },
    ];
    const total = entries.reduce((s, e) => s + e.value, 0) || 1;
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments = entries
      .map((e) => {
        const dash = (e.value / total) * circumference;
        const seg = `<circle cx="95" cy="95" r="${radius}" fill="transparent" stroke="${e.color}" stroke-width="26"
          stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 95 95)"/>`;
        offset += dash;
        return seg;
      })
      .join("");

    const legend = entries
      .map((e) => {
        const pct = Math.round((e.value / total) * 100);
        return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 10px;background:#F8FAFC;border-radius:8px;border:1px solid #E2E8F0;">
          <span style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:600;color:#334E68;">
            <i style="width:11px;height:11px;border-radius:3px;background:${e.color};display:inline-block;"></i>
            ${e.label}
          </span>
          <strong style="font-size:0.85rem;color:#083358;">${e.value.toFixed(1)} kg (${pct}%)</strong>
        </div>`;
      })
      .join("");

    container.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-around;gap:18px;flex-wrap:wrap;">
        <svg width="190" height="190" viewBox="0 0 190 190" role="img" aria-label="Waste distribution donut chart">
          <circle cx="95" cy="95" r="${radius}" fill="transparent" stroke="#E2E8F0" stroke-width="26"/>
          ${segments}
          <text x="95" y="90" text-anchor="middle" font-size="19" font-weight="800" fill="#083358">${total.toFixed(1)}</text>
          <text x="95" y="108" text-anchor="middle" font-size="10.5" font-weight="600" fill="#627D98">TOTAL KG</text>
        </svg>
        <div style="flex:1 1 210px;display:grid;gap:8px;">
          ${legend}
        </div>
      </div>
    `;
  }

  function renderWeeklyBarChart(container, weeklyTrend) {
    const maxVal = Math.max(
      ...weeklyTrend.map((d) => d.Yellow + d.Red + d.White + d.Blue),
      100
    );
    const chartH = 165;
    const barW = 28;
    const gap = 36;
    const leftPad = 40;
    const svgW = leftPad + weeklyTrend.length * (barW + gap) + 10;

    const bars = weeklyTrend
      .map((d, idx) => {
        const x = leftPad + idx * (barW + gap);
        const parts = [
          { val: d.Yellow, color: "#EAB308" },
          { val: d.Red, color: "#EF4444" },
          { val: d.White, color: "#94A3B8" },
          { val: d.Blue, color: "#2563EB" },
        ];
        let yCursor = chartH + 18;
        const rects = parts
          .map((p) => {
            const h = Math.max(2, (p.val / maxVal) * chartH);
            yCursor -= h;
            return `<rect x="${x}" y="${yCursor.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="2" fill="${p.color}"/>`;
          })
          .join("");
        const total = Math.round(d.Yellow + d.Red + d.White + d.Blue);
        return `
          <g>
            ${rects}
            <text x="${x + barW / 2}" y="${(yCursor - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334E68">${total}</text>
            <text x="${x + barW / 2}" y="${chartH + 34}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#627D98">${d.day}</text>
          </g>`;
      })
      .join("");

    container.innerHTML = `
      <div style="overflow-x:auto;">
        <svg viewBox="0 0 ${svgW} 215" width="100%" height="215" role="img" aria-label="7-day waste volume bar chart">
          <line x1="34" y1="18" x2="34" y2="${chartH + 18}" stroke="#DCE6F0" stroke-width="1.5"/>
          <line x1="34" y1="${chartH + 18}" x2="${svgW - 10}" y2="${chartH + 18}" stroke="#DCE6F0" stroke-width="1.5"/>
          <line x1="34" y1="${18 + chartH * 0.5}" x2="${svgW - 10}" y2="${18 + chartH * 0.5}" stroke="#EDF2F7" stroke-dasharray="4 4"/>
          <text x="28" y="24" text-anchor="end" font-size="9.5" fill="#627D98">${Math.round(maxVal)}</text>
          <text x="28" y="${22 + chartH * 0.5}" text-anchor="end" font-size="9.5" fill="#627D98">${Math.round(maxVal / 2)}</text>
          <text x="28" y="${chartH + 20}" text-anchor="end" font-size="9.5" fill="#627D98">0</text>
          ${bars}
        </svg>
      </div>
    `;
  }

  // Interactive GPS Route Map + Google Maps Embed Mode
  function createInteractiveMap(mountEl) {
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let currentItem = null;
    let mode = "route"; // 'route' | 'google'
    let dragging = false;
    let startX = 0;
    let startY = 0;

    window.addEventListener("mousemove", (e) => {
      if (!dragging || mode !== "route") return;
      panX = e.clientX - startX;
      panY = e.clientY - startY;
      render();
    });
    window.addEventListener("mouseup", () => {
      dragging = false;
    });

    function project(lat, lng, bounds) {
      const w = 520;
      const h = 300;
      const pad = 54;
      const spanLng = Math.max(0.04, bounds.maxLng - bounds.minLng);
      const spanLat = Math.max(0.04, bounds.maxLat - bounds.minLat);
      const x = pad + ((lng - bounds.minLng) / spanLng) * (w - pad * 2);
      const y = h - pad - ((lat - bounds.minLat) / spanLat) * (h - pad * 2);
      return { x, y };
    }

    function render() {
      if (!currentItem) {
        mountEl.innerHTML = `<div style="display:grid;place-items:center;height:100%;color:#627D98;font-weight:600;padding:18px;text-align:center;">Waiting for GPS coordinates or selected consignment...</div>`;
        return;
      }
      const it = currentItem;

      if (mode === "google") {
        const lat = Number(it.current_lat).toFixed(6);
        const lng = Number(it.current_lng).toFixed(6);
        mountEl.innerHTML = `
          <iframe
            title="Live Google Map"
            width="100%"
            height="100%"
            style="border:0;display:block;"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            src="https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed">
          </iframe>
        `;
        return;
      }

      const lats = [it.origin_lat, it.current_lat, it.dest_lat].filter((v) => typeof v === "number");
      const lngs = [it.origin_lng, it.current_lng, it.dest_lng].filter((v) => typeof v === "number");
      const padLat = Math.max(0.02, (Math.max(...lats) - Math.min(...lats)) * 0.35);
      const padLng = Math.max(0.02, (Math.max(...lngs) - Math.min(...lngs)) * 0.35);
      const bounds = {
        minLat: Math.min(...lats) - padLat,
        maxLat: Math.max(...lats) + padLat,
        minLng: Math.min(...lngs) - padLng,
        maxLng: Math.max(...lngs) + padLng,
      };

      const o = project(it.origin_lat ?? it.current_lat, it.origin_lng ?? it.current_lng, bounds);
      const c = project(it.current_lat, it.current_lng, bounds);
      const d = project(it.dest_lat ?? it.current_lat, it.dest_lng ?? it.current_lng, bounds);

      const midX = (o.x + d.x) / 2;
      const midY = (o.y + d.y) / 2 - 22;
      const accLabel = it.gps_accuracy_m ? ` (±${Math.round(it.gps_accuracy_m)}m)` : "";

      mountEl.innerHTML = `
        <svg class="gps-svg-canvas" viewBox="0 0 520 300" width="100%" height="100%" style="cursor:grab;user-select:none;background:#EAF4FB;">
          <defs>
            <pattern id="mapGrid-${mountEl.id}" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#D5E7F5" stroke-width="1"/>
            </pattern>
          </defs>
          <rect width="520" height="300" fill="url(#mapGrid-${mountEl.id})"/>
          <g transform="translate(${260 + panX}, ${150 + panY}) scale(${zoom}) translate(-260, -150)">
            <!-- Ambient Roads -->
            <path d="M 20 70 Q 220 110 500 50" stroke="#FFFFFF" stroke-width="8" fill="none" opacity="0.7"/>
            <path d="M 40 250 Q 270 190 490 230" stroke="#FFFFFF" stroke-width="7" fill="none" opacity="0.7"/>
            <path d="M 140 15 Q 240 160 190 290" stroke="#FFFFFF" stroke-width="6" fill="none" opacity="0.6"/>

            <!-- Planned Route -->
            <path d="M ${o.x} ${o.y} Q ${midX} ${midY} ${d.x} ${d.y}" fill="none" stroke="#94A3B8" stroke-width="4" stroke-dasharray="7 6"/>
            <!-- Completed Route Segment -->
            <line x1="${o.x}" y1="${o.y}" x2="${c.x}" y2="${c.y}" stroke="#059669" stroke-width="4.5" stroke-linecap="round"/>

            <!-- Hospital Origin Pin -->
            <g transform="translate(${o.x}, ${o.y})">
              <circle r="11" fill="#0B4F8A" stroke="#FFFFFF" stroke-width="2.5"/>
              <path d="M-4 0h8M0-4v8" stroke="#FFFFFF" stroke-width="2"/>
              <rect x="-56" y="15" width="112" height="20" rx="6" fill="#FFFFFF" stroke="#BAE6FD"/>
              <text x="0" y="29" text-anchor="middle" font-size="9" font-weight="700" fill="#083358">Origin Hospital</text>
            </g>

            <!-- Treatment Facility Pin -->
            <g transform="translate(${d.x}, ${d.y})">
              <circle r="11" fill="#DC2626" stroke="#FFFFFF" stroke-width="2.5"/>
              <circle r="4" fill="#FFFFFF"/>
              <rect x="-58" y="-36" width="116" height="20" rx="6" fill="#FFFFFF" stroke="#FECACA"/>
              <text x="0" y="-22" text-anchor="middle" font-size="9" font-weight="700" fill="#991B1B">CBWTF Facility</text>
            </g>

            <!-- Live Vehicle GPS Beacon -->
            <g transform="translate(${c.x}, ${c.y})">
              <circle r="24" fill="#10B981" opacity="0.18">
                <animate attributeName="r" values="12;26;12" dur="2.2s" repeatCount="indefinite"/>
                <animate attributeName="opacity" values="0.45;0.05;0.45" dur="2.2s" repeatCount="indefinite"/>
              </circle>
              <circle r="11" fill="#059669" stroke="#FFFFFF" stroke-width="2.5"/>
              <text x="0" y="3.5" text-anchor="middle" font-size="9" font-weight="800" fill="#FFFFFF">GPS</text>
              <rect x="-76" y="-34" width="152" height="20" rx="6" fill="#083358"/>
              <text x="0" y="-20" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">${it.vehicle_id ? it.vehicle_id.split(" ")[0] : "Vehicle"} · ${it.status}${accLabel}</text>
            </g>
          </g>
        </svg>
      `;

      const svg = mountEl.querySelector(".gps-svg-canvas");
      if (svg) {
        svg.addEventListener("mousedown", (e) => {
          dragging = true;
          startX = e.clientX - panX;
          startY = e.clientY - panY;
          svg.style.cursor = "grabbing";
        });
      }
    }

    return {
      setItem(item) {
        currentItem = item;
        render();
      },
      setMode(nextMode) {
        mode = nextMode === "google" ? "google" : "route";
        render();
      },
      getMode() {
        return mode;
      },
      zoomIn() {
        zoom = Math.min(2.4, zoom + 0.25);
        render();
      },
      zoomOut() {
        zoom = Math.max(0.75, zoom - 0.25);
        render();
      },
      reset() {
        zoom = 1;
        panX = 0;
        panY = 0;
        render();
      },
    };
  }

  return {
    heroIllustration,
    facilityIllustration,
    binIllustration,
    lifecycleIcons,
    renderCategoryDonut,
    renderWeeklyBarChart,
    createInteractiveMap,
  };
})();
