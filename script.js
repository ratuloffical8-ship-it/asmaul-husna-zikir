/* ==========================================================
   জিকির তসবি — অ্যাপ লজিক
   ========================================================== */

(function () {
  "use strict";

  /* ---------------------------------------------------------
     ০. টেলিগ্রাম মিনি অ্যাপ ইন্টিগ্রেশন
     --------------------------------------------------------- */
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor && tg.setHeaderColor("#04120F");
      tg.setBackgroundColor && tg.setBackgroundColor("#04120F");
      applyViewportHeight();
      tg.onEvent && tg.onEvent("viewportChanged", applyViewportHeight);
      window.addEventListener("resize", applyViewportHeight);
    } catch (e) { /* টেলিগ্রাম SDK না থাকলে নীরবে এড়িয়ে যাবে */ }
  }
  function applyViewportHeight() {
    const h = (tg && tg.viewportStableHeight) ? tg.viewportStableHeight : window.innerHeight;
    document.documentElement.style.setProperty("--tg-viewport-height", h + "px");
  }
  function haptic(style) {
    if (tg && tg.HapticFeedback) {
      try {
        if (style === "success" || style === "error" || style === "warning") {
          tg.HapticFeedback.notificationOccurred(style);
        } else {
          tg.HapticFeedback.impactOccurred(style || "light");
        }
      } catch (e) {}
    }
  }

  /* ---------------------------------------------------------
     ১. স্টোরেজ কী ও হেল্পার
     --------------------------------------------------------- */
  const LS_PROGRESS = "zikir_progress_v1";
  const LS_CUSTOM = "zikir_custom_v1";
  const LS_ACTIVE_MODE = "zikir_active_mode_v1";
  const TARGET = 99;

  function lsGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  /* ---------------------------------------------------------
     ২. কাস্টম (ইউজার-যোগকৃত) জিকির/আয়াত — সেটিংস থেকে
     বেস রুল (mode1/mode2 এর ৫ + ৬০ ধাপ) কখনো এডিট/ডিলিট হবে
     না — নির্ভুলতা রক্ষার জন্য এগুলো ফিক্সড থাকবে।
     --------------------------------------------------------- */
  function loadCustom() {
    return lsGet(LS_CUSTOM, { mode1: [], mode2: [] });
  }
  function saveCustom(data) { lsSet(LS_CUSTOM, data); }

  // custom item structure: { id, kind:'name'|'ayat', label, arabic, meaning, reference }

  /* ---------------------------------------------------------
     ৩. পূর্ণ ইউনিট তালিকা তৈরি (বেস + কাস্টম)
     প্রতিটি ইউনিট = এক-একটা স্বাধীন ৯৯-কাউন্ট গণনার এককক
     groupId দিয়ে বোঝা যাবে কোন ইউনিটগুলো একই "ধাপে" আছে
     --------------------------------------------------------- */
  function getFullUnits(modeId) {
    const base = ZIKIR_MODES[modeId];
    const baseUnits = buildUnits(base); // data.js থেকে (নাম-ইউনিট + আয়াত-ইউনিট)
    baseUnits.forEach(u => { u.groupId = u.stepId; u.isCustom = false; });

    const custom = loadCustom()[modeId] || [];
    const customUnits = custom.map((c, idx) => ({
      id: c.id,
      kind: c.kind,
      label: c.kind === "ayat" ? "আয়াত (কাস্টম)" : c.label,
      arabic: c.arabic || "",
      meaning: c.kind === "ayat" ? c.label : c.meaning,
      reference: c.reference || "",
      groupId: c.id,
      isCustom: true,
      stepNumber: baseUnits.length ? baseUnits[baseUnits.length - 1].stepNumber + idx + 1 : idx + 1,
      stepTotal: 0, // পরে বসানো হবে
      indexInStep: 1,
      namesInStep: 1
    }));

    const all = baseUnits.concat(customUnits);
    const totalGroups = new Set(all.map(u => u.groupId)).size;
    all.forEach(u => { u.stepTotal = totalGroups; });
    return all;
  }

  /* ---------------------------------------------------------
     ৪. প্রোগ্রেস স্টেট
     --------------------------------------------------------- */
  function defaultProgress() {
    return { mode1: { unitIndex: 0, counts: {}, completed: false }, mode2: { unitIndex: 0, counts: {}, completed: false } };
  }
  let progress = lsGet(LS_PROGRESS, defaultProgress());
  function saveProgress() { lsSet(LS_PROGRESS, progress); }

  let activeMode = lsGet(LS_ACTIVE_MODE, "mode1");
  let currentUnits = [];

  /* ---------------------------------------------------------
     ৫. DOM রেফারেন্স
     --------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  const el = {
    modeTabs: $("modeTabs"),
    mode1Sub: $("mode1Sub"),
    mode2Sub: $("mode2Sub"),
    stepLabel: $("stepLabel"),
    zikirCard: $("zikirCard"),
    zikirKindBadge: $("zikirKindBadge"),
    zikirArabic: $("zikirArabic"),
    zikirBengali: $("zikirBengali"),
    zikirMeaning: $("zikirMeaning"),
    zikirReference: $("zikirReference"),
    beadsRing: $("beadsRing"),
    tapButton: $("tapButton"),
    tapCount: $("tapCount"),
    stepFill: $("stepFill"),
    totalFill: $("totalFill"),
    stepCountText: $("stepCountText"),
    totalCountText: $("totalCountText"),
    resetBtn: $("resetBtn"),
    prevBtn: $("prevBtn"),
    nextBtn: $("nextBtn"),
    settingsBtn: $("settingsBtn"),
    settingsOverlay: $("settingsOverlay"),
    settingsBody: $("settingsBody"),
    closeSettings: $("closeSettings"),
    confirmOverlay: $("confirmOverlay"),
    confirmText: $("confirmText"),
    confirmActions: document.querySelector("#confirmOverlay .confirm-actions"),
    completeOverlay: $("completeOverlay"),
    completeTitle: $("completeTitle"),
    completeSub: $("completeSub"),
    completeClose: $("completeClose"),
    toast: $("toast"),
    particles: $("particles")
  };

  /* ---------------------------------------------------------
     ৬. বাংলা সংখ্যা রূপান্তর
     --------------------------------------------------------- */
  const BN_DIGITS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
  function toBn(num) {
    return String(num).replace(/[0-9]/g, d => BN_DIGITS[d]);
  }

  /* ---------------------------------------------------------
     ৭. তসবি বিডস রিং তৈরি ও আপডেট
     --------------------------------------------------------- */
  let beadEls = [];
  function buildBeadsRing() {
    el.beadsRing.innerHTML = "";
    beadEls = [];
    const cx = 160, cy = 160, r = 142;
    const n = TARGET;
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", x.toFixed(2));
      circle.setAttribute("cy", y.toFixed(2));
      circle.setAttribute("r", "5.2");
      circle.setAttribute("class", "bead");
      el.beadsRing.appendChild(circle);
      beadEls.push(circle);
    }
  }
  function updateBeads(count) {
    beadEls.forEach((b, i) => {
      if (i < count) b.classList.add("lit");
      else b.classList.remove("lit");
    });
  }

  /* ---------------------------------------------------------
     ৮. প্রধান রেন্ডার
     --------------------------------------------------------- */
  function currentModeProgress() { return progress[activeMode]; }

  function clampIndex() {
    const p = currentModeProgress();
    if (p.unitIndex >= currentUnits.length) p.unitIndex = currentUnits.length - 1;
    if (p.unitIndex < 0) p.unitIndex = 0;
  }

  function render() {
    currentUnits = getFullUnits(activeMode);
    clampIndex();
    const p = currentModeProgress();
    const unit = currentUnits[p.unitIndex];
    if (!unit) return;

    // মোড ট্যাব হাইলাইট
    document.querySelectorAll(".mode-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.mode === activeMode);
    });
    el.mode1Sub.textContent = progress.mode1.completed ? "সম্পূর্ণ ✓" : ZIKIR_MODES.mode1.subtitle;
    el.mode2Sub.textContent = progress.mode2.completed ? "সম্পূর্ণ ✓" : ZIKIR_MODES.mode2.subtitle;

    // ধাপ লেবেল
    el.stepLabel.textContent = `ধাপ ${toBn(unit.stepNumber)} / ${toBn(unit.stepTotal)}`;

    // কার্ড কন্টেন্ট
    if (unit.kind === "ayat") {
      el.zikirKindBadge.textContent = "আয়াত";
      el.zikirCard.style.setProperty("--card-accent", "var(--success)");
    } else {
      el.zikirKindBadge.textContent = unit.isCustom ? "কাস্টম জিকির" : "জিকির";
    }
    el.zikirArabic.textContent = unit.arabic || "—";
    el.zikirBengali.textContent = unit.label || "—";
    el.zikirMeaning.textContent = unit.meaning || "";
    el.zikirReference.textContent = unit.reference || "";

    // কাউন্ট
    const count = p.counts[unit.id] || 0;
    el.tapCount.textContent = toBn(count);
    updateBeads(count);

    // এই "গ্রুপ/ধাপ"-এর প্রোগ্রেস
    const groupUnits = currentUnits.filter(u => u.groupId === unit.groupId);
    const groupDone = groupUnits.reduce((s, u) => s + Math.min(p.counts[u.id] || 0, TARGET), 0);
    const groupTarget = groupUnits.length * TARGET;
    el.stepFill.style.width = Math.round((groupDone / groupTarget) * 100) + "%";
    el.stepCountText.textContent = `${toBn(groupDone)} / ${toBn(groupTarget)}`;

    // সর্বমোট প্রোগ্রেস
    const totalDone = currentUnits.reduce((s, u) => s + Math.min(p.counts[u.id] || 0, TARGET), 0);
    const totalTarget = currentUnits.length * TARGET;
    el.totalFill.style.width = Math.round((totalDone / totalTarget) * 100) + "%";
    el.totalCountText.textContent = `${toBn(totalDone)} / ${toBn(totalTarget)}`;

    el.prevBtn.disabled = p.unitIndex === 0;
    el.nextBtn.disabled = p.unitIndex >= currentUnits.length - 1;
  }

  /* ---------------------------------------------------------
     ৯. ট্যাপ হ্যান্ডলিং
     --------------------------------------------------------- */
  function handleTap() {
    const p = currentModeProgress();
    const unit = currentUnits[p.unitIndex];
    if (!unit) return;

    const cur = p.counts[unit.id] || 0;
    if (cur >= TARGET) return;

    p.counts[unit.id] = cur + 1;
    saveProgress();

    el.tapButton.classList.remove("ripple");
    void el.tapButton.offsetWidth; // reflow — অ্যানিমেশন রিস্টার্ট
    el.tapButton.classList.add("ripple");
    haptic("light");

    if (p.counts[unit.id] >= TARGET) {
      haptic("success");
      setTimeout(() => advanceAfterComplete(), 260);
    } else {
      render();
    }
  }

  function advanceAfterComplete() {
    const p = currentModeProgress();
    if (p.unitIndex < currentUnits.length - 1) {
      p.unitIndex += 1;
      saveProgress();
      render();
      showToast("মাশাআল্লাহ! পরের জিকিরে এগিয়ে যাওয়া হলো।");
    } else {
      p.completed = true;
      saveProgress();
      render();
      openCompletion();
    }
  }

  function openCompletion() {
    const modeTitle = ZIKIR_MODES[activeMode].title;
    el.completeTitle.textContent = `${modeTitle} সম্পূর্ণ হয়েছে`;
    el.completeSub.textContent = "আল্লাহ তা'আলা কবুল করুন। আপনি চাইলে আবার নতুন করে শুরু করতে পারেন।";
    openOverlay(el.completeOverlay);
  }

  /* ---------------------------------------------------------
     ১০. প্রেভ/নেক্সট নেভিগেশন
     --------------------------------------------------------- */
  el.prevBtn.addEventListener("click", () => {
    const p = currentModeProgress();
    if (p.unitIndex > 0) { p.unitIndex -= 1; saveProgress(); render(); }
  });
  el.nextBtn.addEventListener("click", () => {
    const p = currentModeProgress();
    if (p.unitIndex < currentUnits.length - 1) { p.unitIndex += 1; saveProgress(); render(); }
  });

  /* ---------------------------------------------------------
     ১১. রিসেট (কনফার্মেশনসহ)
     --------------------------------------------------------- */
  function showConfirm(text, actions) {
    el.confirmText.textContent = text;
    el.confirmActions.innerHTML = "";
    actions.forEach(a => {
      const btn = document.createElement("button");
      btn.className = "btn " + (a.className || "btn-ghost");
      btn.textContent = a.label;
      btn.addEventListener("click", () => {
        closeOverlay(el.confirmOverlay);
        a.onClick && a.onClick();
      });
      el.confirmActions.appendChild(btn);
    });
    openOverlay(el.confirmOverlay);
  }

  el.resetBtn.addEventListener("click", () => {
    showConfirm("আপনি কী রিসেট করতে চান?", [
      { label: "বাতিল", className: "btn-ghost" },
      {
        label: "এই ধাপ রিসেট",
        className: "btn-ghost",
        onClick: () => {
          const p = currentModeProgress();
          const unit = currentUnits[p.unitIndex];
          currentUnits.filter(u => u.groupId === unit.groupId).forEach(u => { p.counts[u.id] = 0; });
          saveProgress(); render();
          showToast("এই ধাপ রিসেট হয়েছে।");
        }
      },
      {
        label: "সম্পূর্ণ রিসেট",
        className: "btn-solid",
        onClick: () => {
          progress[activeMode] = { unitIndex: 0, counts: {}, completed: false };
          saveProgress(); render();
          showToast("পুরো মোড রিসেট হয়েছে — নতুন করে শুরু।");
        }
      }
    ]);
  });

  el.completeClose.addEventListener("click", () => {
    closeOverlay(el.completeOverlay);
  });

  /* ---------------------------------------------------------
     ১২. মোড পরিবর্তন
     --------------------------------------------------------- */
  el.modeTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-tab");
    if (!btn) return;
    activeMode = btn.dataset.mode;
    lsSet(LS_ACTIVE_MODE, activeMode);
    render();
  });

  /* ---------------------------------------------------------
     ১৩. ওভারলে হেল্পার
     --------------------------------------------------------- */
  function openOverlay(node) { node.classList.add("open"); }
  function closeOverlay(node) { node.classList.remove("open"); }

  /* ---------------------------------------------------------
     ১৪. টোস্ট
     --------------------------------------------------------- */
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2000);
  }

  /* ---------------------------------------------------------
     ১৫. সেটিংস প্যানেল
     --------------------------------------------------------- */
  let settingsEditMode = "mode1";

  function renderSettings() {
    const custom = loadCustom();
    const body = document.createElement("div");

    // মোড নির্বাচন
    const modeSel = document.createElement("div");
    modeSel.className = "settings-mode-select";
    ["mode1", "mode2"].forEach(m => {
      const b = document.createElement("button");
      b.textContent = ZIKIR_MODES[m].title;
      b.className = m === settingsEditMode ? "active" : "";
      b.addEventListener("click", () => { settingsEditMode = m; renderSettings(); });
      modeSel.appendChild(b);
    });
    body.appendChild(modeSel);

    // বর্তমান তালিকা (বেস + কাস্টম)
    const sec1 = document.createElement("div");
    sec1.className = "settings-section";
    sec1.innerHTML = `<h3>বর্তমান ধাপসমূহ (${toBn(getFullUnits(settingsEditMode).length ? new Set(getFullUnits(settingsEditMode).map(u=>u.groupId)).size : 0)}টি ধাপ)</h3>`;
    const list = document.createElement("div");
    list.className = "step-edit-list";

    const units = getFullUnits(settingsEditMode);
    const seenGroups = new Set();
    let n = 0;
    units.forEach(u => {
      if (seenGroups.has(u.groupId)) return;
      seenGroups.add(u.groupId);
      n++;
      const row = document.createElement("div");
      row.className = "step-edit-row";
      const label = u.kind === "ayat" ? "আয়াত" : (currentGroupLabel(units, u.groupId));
      row.innerHTML = `<span class="se-num">${toBn(n)}</span><span class="se-text">${label}</span>`;
      if (u.isCustom) {
        const delBtn = document.createElement("button");
        delBtn.textContent = "×";
        delBtn.addEventListener("click", () => {
          const c = loadCustom();
          c[settingsEditMode] = c[settingsEditMode].filter(item => item.id !== u.groupId);
          saveCustom(c);
          renderSettings();
          render();
          showToast("মুছে ফেলা হয়েছে।");
        });
        row.appendChild(delBtn);
      } else {
        const lock = document.createElement("span");
        lock.textContent = "🔒";
        lock.style.opacity = "0.5";
        lock.style.fontSize = "12px";
        row.appendChild(lock);
      }
      list.appendChild(row);
    });
    sec1.appendChild(list);
    body.appendChild(sec1);

    // নতুন জিকির/আয়াত যোগ
    const sec2 = document.createElement("div");
    sec2.className = "settings-section";
    sec2.innerHTML = `
      <h3>নতুন জিকির যোগ করুন</h3>
      <p class="settings-hint">প্রতি লাইনে একটি করে — ফরম্যাট: <b>নাম :: আরবি(ঐচ্ছিক) :: অর্থ(ঐচ্ছিক)</b><br>উদাহরণ: সুবহানাল্লাহ :: سبحان الله :: আল্লাহ পবিত্র। প্রতিটি ৯৯ বার গণনা হবে।</p>
      <textarea class="settings-textarea" id="addNamesArea" placeholder="সুবহানাল্লাহ :: سبحان الله :: আল্লাহ পবিত্র"></textarea>
      <div class="settings-actions">
        <button class="btn btn-solid" id="addNamesBtn">জিকির হিসেবে যোগ করুন</button>
      </div>
    `;
    body.appendChild(sec2);

    const sec3 = document.createElement("div");
    sec3.className = "settings-section";
    sec3.innerHTML = `
      <h3>নতুন আয়াত যোগ করুন</h3>
      <p class="settings-hint">প্রতি লাইনে একটি আয়াত — ফরম্যাট: <b>বাংলা উচ্চারণ :: আরবি(ঐচ্ছিক) :: রেফারেন্স(ঐচ্ছিক)</b></p>
      <textarea class="settings-textarea" id="addAyatArea" placeholder="ইন্নাল্লাহা মা'আস-সাবিরীন :: إن الله مع الصابرين :: সূরা বাকারা ১৫৩"></textarea>
      <div class="settings-actions">
        <button class="btn btn-solid" id="addAyatBtn">আয়াত হিসেবে যোগ করুন</button>
      </div>
    `;
    body.appendChild(sec3);

    // রিসেট কাস্টম
    const sec4 = document.createElement("div");
    sec4.className = "settings-section";
    sec4.innerHTML = `<h3>কাস্টম ডাটা</h3>`;
    const clearBtn = document.createElement("button");
    clearBtn.className = "btn btn-ghost";
    clearBtn.style.width = "100%";
    clearBtn.textContent = "এই মোডের সব কাস্টম জিকির মুছুন";
    clearBtn.addEventListener("click", () => {
      showConfirm("এই মোডের সব কাস্টম জিকির/আয়াত মুছে ফেলা হবে। (বেস রুলস অপরিবর্তিত থাকবে) নিশ্চিত?", [
        { label: "না", className: "btn-ghost" },
        { label: "হ্যাঁ, মুছুন", className: "btn-solid", onClick: () => {
          const c = loadCustom(); c[settingsEditMode] = []; saveCustom(c);
          renderSettings(); render();
          showToast("কাস্টম ডাটা মুছে ফেলা হয়েছে।");
        }}
      ]);
    });
    sec4.appendChild(clearBtn);
    body.appendChild(sec4);

    el.settingsBody.innerHTML = "";
    el.settingsBody.appendChild(body);

    $("addNamesBtn").addEventListener("click", () => {
      const raw = $("addNamesArea").value.trim();
      if (!raw) return;
      addCustomLines(raw, "name");
      $("addNamesArea").value = "";
      renderSettings(); render();
      showToast("নতুন জিকির যোগ করা হয়েছে।");
    });
    $("addAyatBtn").addEventListener("click", () => {
      const raw = $("addAyatArea").value.trim();
      if (!raw) return;
      addCustomLines(raw, "ayat");
      $("addAyatArea").value = "";
      renderSettings(); render();
      showToast("নতুন আয়াত যোগ করা হয়েছে।");
    });
  }

  function currentGroupLabel(units, groupId) {
    const items = units.filter(u => u.groupId === groupId);
    return items.map(u => u.label).join(" + ");
  }

  function addCustomLines(raw, kind) {
    const lines = raw.split("\n").map(l => l.trim()).filter(Boolean);
    const c = loadCustom();
    if (!c[settingsEditMode]) c[settingsEditMode] = [];
    lines.forEach((line, i) => {
      const parts = line.split("::").map(p => p.trim());
      const id = "custom-" + settingsEditMode + "-" + Date.now() + "-" + i + "-" + Math.floor(Math.random() * 1000);
      if (kind === "name") {
        c[settingsEditMode].push({
          id, kind: "name",
          label: parts[0] || "",
          arabic: parts[1] || "",
          meaning: parts[2] || ""
        });
      } else {
        c[settingsEditMode].push({
          id, kind: "ayat",
          label: parts[0] || "",
          arabic: parts[1] || "",
          reference: parts[2] || ""
        });
      }
    });
    saveCustom(c);
  }

  el.settingsBtn.addEventListener("click", () => {
    settingsEditMode = activeMode;
    renderSettings();
    openOverlay(el.settingsOverlay);
  });
  el.closeSettings.addEventListener("click", () => closeOverlay(el.settingsOverlay));
  el.settingsOverlay.addEventListener("click", (e) => {
    if (e.target === el.settingsOverlay) closeOverlay(el.settingsOverlay);
  });
  el.confirmOverlay.addEventListener("click", (e) => {
    if (e.target === el.confirmOverlay) closeOverlay(el.confirmOverlay);
  });
  el.completeOverlay.addEventListener("click", (e) => {
    if (e.target === el.completeOverlay) closeOverlay(el.completeOverlay);
  });

  /* ---------------------------------------------------------
     ১৬. ফ্লোটিং পার্টিকেল (নূরের কণা)
     --------------------------------------------------------- */
  function buildParticles() {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("div");
      p.className = "particle";
      p.style.left = Math.random() * 100 + "%";
      p.style.setProperty("--drift", (Math.random() * 40 - 20) + "px");
      const duration = 8 + Math.random() * 10;
      p.style.animationDuration = duration + "s";
      p.style.animationDelay = (Math.random() * duration) + "s";
      el.particles.appendChild(p);
    }
  }

  /* ---------------------------------------------------------
     ১৭. ট্যাপ বাটন ইভেন্ট (ট্যাপ + কীবোর্ড অ্যাক্সেসিবিলিটি)
     --------------------------------------------------------- */
  el.tapButton.addEventListener("click", handleTap);
  el.tapButton.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleTap(); }
  });

  /* ---------------------------------------------------------
     ১৮. ইনিশিয়ালাইজেশন
     --------------------------------------------------------- */
  function init() {
    buildBeadsRing();
    buildParticles();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState === "complete" || document.readyState === "interactive") {
    init();
  }

})();
