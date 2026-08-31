/* ==========================================================
   জিকির তসবি — অ্যাপ লজিক (নতুন সিস্টেম: ১১ দিন + এক্সট্রা ট্যাব)
   ========================================================== */

(function () {
  "use strict";

  /* ---------------------------------------------------------
     ০. টেলিগ্রাম মিনি অ্যাপ ইন্টিগ্রেশন
     --------------------------------------------------------- */
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try {
      tg.ready(); tg.expand();
      tg.setHeaderColor && tg.setHeaderColor("#04120F");
      tg.setBackgroundColor && tg.setBackgroundColor("#04120F");
      applyViewportHeight();
      tg.onEvent && tg.onEvent("viewportChanged", applyViewportHeight);
      window.addEventListener("resize", applyViewportHeight);
    } catch (e) {}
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
     ১. স্টোরেজ
     --------------------------------------------------------- */
  const LS_DHIKR = "zikir11_state_v1";
  const LS_EXTRA = "zikir_extra_v1";
  const LS_TAB = "zikir_active_tab_v1";

  function lsGet(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function lsSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

  function defaultDhikrState() {
    return {
      cycle: 1,
      day: 1,
      counts: {},
      completedDaysThisCycle: [],
      activeIndex: 0,
      history: []
    };
  }
  function defaultExtraState() {
    return { items: [], progress: {}, activeIndex: 0 };
  }

  let dhikrState = lsGet(LS_DHIKR, defaultDhikrState());
  let extraState = lsGet(LS_EXTRA, defaultExtraState());
  let activeTab = lsGet(LS_TAB, "dhikr");

  function saveDhikr() { lsSet(LS_DHIKR, dhikrState); }
  function saveExtra() { lsSet(LS_EXTRA, extraState); }

  /* ---------------------------------------------------------
     ২. বাংলা সংখ্যা
     --------------------------------------------------------- */
  const BN_DIGITS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
  function toBn(num) { return String(num).replace(/[0-9]/g, d => BN_DIGITS[d]); }
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
  }

  /* ---------------------------------------------------------
     ৩. DOM রেফারেন্স
     --------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  const el = {
    topTabs: $("topTabs"),
    tabDhikr: $("tabDhikr"),
    tabExtra: $("tabExtra"),

    dayTrackerLabel: $("dayTrackerLabel"),
    dayDots: $("dayDots"),
    curOrderBadge: $("curOrderBadge"),
    curSagirBadge: $("curSagirBadge"),
    zikirArabic: $("zikirArabic"),
    zikirBengali: $("zikirBengali"),
    zikirMeaning: $("zikirMeaning"),
    ringFill: $("ringFill"),
    tapButton: $("tapButton"),
    tapCount: $("tapCount"),
    tapTargetText: $("tapTargetText"),
    dayFill: $("dayFill"),
    dayCountText: $("dayCountText"),
    namePills: $("namePills"),

    extraEmpty: $("extraEmpty"),
    extraActive: $("extraActive"),
    extraIndexBadge: $("extraIndexBadge"),
    extraKindBadge: $("extraKindBadge"),
    extraArabic: $("extraArabic"),
    extraBengali: $("extraBengali"),
    extraMeaning: $("extraMeaning"),
    extraReference: $("extraReference"),
    extraRingFill: $("extraRingFill"),
    extraTapButton: $("extraTapButton"),
    extraTapCount: $("extraTapCount"),
    extraTapTargetText: $("extraTapTargetText"),
    extraTotalFill: $("extraTotalFill"),
    extraTotalText: $("extraTotalText"),

    resetBtn: $("resetBtn"),
    prevBtn: $("prevBtn"),
    nextBtn: $("nextBtn"),
    settingsBtn: $("settingsBtn"),

    settingsOverlay: $("settingsOverlay"),
    settingsBody: $("settingsBody"),
    closeSettings: $("closeSettings"),

    confirmOverlay: $("confirmOverlay"),
    confirmText: $("confirmText"),
    confirmActions: $("confirmActions"),

    dayCompleteOverlay: $("dayCompleteOverlay"),
    dayCompleteTitle: $("dayCompleteTitle"),
    dayCompleteSub: $("dayCompleteSub"),
    dayCompleteNext: $("dayCompleteNext"),

    finalCompleteOverlay: $("finalCompleteOverlay"),
    finalRestart: $("finalRestart"),
    finalClose: $("finalClose"),

    toast: $("toast"),
    particles: $("particles")
  };

  /* ---------------------------------------------------------
     ৪. প্রোগ্রেস রিং
     --------------------------------------------------------- */
  const RING_R = 104;
  const RING_C = 2 * Math.PI * RING_R;
  function setRing(node, fraction) {
    const f = Math.max(0, Math.min(1, fraction));
    node.style.strokeDasharray = RING_C.toFixed(2);
    node.style.strokeDashoffset = (RING_C * (1 - f)).toFixed(2);
  }

  /* ---------------------------------------------------------
     ৫. দিন-ট্র্যাকার রেন্ডার
     --------------------------------------------------------- */
  function renderDayTracker() {
    el.dayTrackerLabel.textContent = `দিন ${toBn(dhikrState.day)} / ১১` + (dhikrState.cycle > 1 ? ` (চক্র ${toBn(dhikrState.cycle)})` : "");
    el.dayDots.innerHTML = "";
    for (let i = 1; i <= ELEVEN_DAY_CONFIG.totalDays; i++) {
      const dot = document.createElement("div");
      dot.className = "day-dot";
      if (dhikrState.completedDaysThisCycle.includes(i)) dot.classList.add("completed");
      if (i === dhikrState.day) dot.classList.add("current");
      dot.textContent = dhikrState.completedDaysThisCycle.includes(i) ? "✓" : toBn(i);
      el.dayDots.appendChild(dot);
    }
  }

  /* ---------------------------------------------------------
     ৬. ধিকর ট্যাব রেন্ডার
     --------------------------------------------------------- */
  function getDailyUnits() { return buildDailyUnits(); }

  function clampDhikrIndex(units) {
    if (dhikrState.activeIndex >= units.length) dhikrState.activeIndex = units.length - 1;
    if (dhikrState.activeIndex < 0) dhikrState.activeIndex = 0;
  }

  function renderDhikrTab() {
    renderDayTracker();
    const units = getDailyUnits();
    clampDhikrIndex(units);
    const unit = units[dhikrState.activeIndex];
    if (!unit) return;

    el.curOrderBadge.textContent = `ক্রম #${toBn(unit.order)}`;
    el.curSagirBadge.textContent = `সাগির ${toBn(unit.sagir)}`;
    el.zikirArabic.textContent = unit.arabic || "—";
    el.zikirBengali.textContent = unit.label || "—";
    el.zikirMeaning.textContent = unit.meaning || "";

    const count = dhikrState.counts[unit.id] || 0;
    el.tapCount.textContent = toBn(count);
    el.tapTargetText.textContent = "/ " + toBn(unit.target);
    setRing(el.ringFill, count / unit.target);

    const dayDone = units.reduce((s, u) => s + Math.min(dhikrState.counts[u.id] || 0, u.target), 0);
    const dayTarget = units.reduce((s, u) => s + u.target, 0);
    el.dayFill.style.width = Math.round((dayDone / dayTarget) * 100) + "%";
    el.dayCountText.textContent = `${toBn(dayDone)} / ${toBn(dayTarget)}`;

    el.namePills.innerHTML = "";
    units.forEach((u, idx) => {
      const pill = document.createElement("button");
      const c = dhikrState.counts[u.id] || 0;
      pill.className = "name-pill";
      if (c >= u.target) pill.classList.add("done");
      else if (idx === dhikrState.activeIndex) pill.classList.add("active");
      pill.textContent = toBn(u.order) + " · " + u.label;
      pill.addEventListener("click", () => {
        dhikrState.activeIndex = idx; saveDhikr(); renderDhikrTab();
      });
      el.namePills.appendChild(pill);
    });

    el.prevBtn.disabled = dhikrState.activeIndex === 0;
    el.nextBtn.disabled = dhikrState.activeIndex >= units.length - 1;
  }

  function handleDhikrTap() {
    const units = getDailyUnits();
    const unit = units[dhikrState.activeIndex];
    if (!unit) return;
    const cur = dhikrState.counts[unit.id] || 0;
    if (cur >= unit.target) return;

    dhikrState.counts[unit.id] = cur + 1;
    saveDhikr();

    el.tapButton.classList.remove("ripple");
    void el.tapButton.offsetWidth;
    el.tapButton.classList.add("ripple");
    haptic("light");

    if (dhikrState.counts[unit.id] >= unit.target) {
      haptic("success");
      setTimeout(() => advanceDhikrAfterNameComplete(units), 260);
    } else {
      renderDhikrTab();
    }
  }

  function advanceDhikrAfterNameComplete(units) {
    // পরের অসম্পূর্ণ নাম খুঁজে বের করা
    const nextPendingIdx = units.findIndex((u, idx) => (dhikrState.counts[u.id] || 0) < u.target);
    if (nextPendingIdx === -1) {
      // সবগুলো নাম সম্পূর্ণ — আজকের দিন সম্পন্ন
      finishDay();
    } else {
      dhikrState.activeIndex = nextPendingIdx;
      saveDhikr();
      renderDhikrTab();
      showToast("মাশাআল্লাহ! পরের নামে এগিয়ে যাওয়া হলো।");
    }
  }

  function finishDay() {
    if (!dhikrState.completedDaysThisCycle.includes(dhikrState.day)) {
      dhikrState.completedDaysThisCycle.push(dhikrState.day);
      dhikrState.history.push({ cycle: dhikrState.cycle, day: dhikrState.day, date: todayStr() });
    }
    saveDhikr();
    renderDhikrTab();

    if (dhikrState.day >= ELEVEN_DAY_CONFIG.totalDays) {
      openOverlay(el.finalCompleteOverlay);
    } else {
      el.dayCompleteTitle.textContent = `দিন ${toBn(dhikrState.day)} সম্পন্ন হয়েছে`;
      el.dayCompleteSub.textContent = "আলহামদুলিল্লাহ! আজকের সব জিকির শেষ হয়েছে। প্রস্তুত হলে পরের দিন শুরু করুন।";
      openOverlay(el.dayCompleteOverlay);
    }
  }

  el.dayCompleteNext.addEventListener("click", () => {
    dhikrState.day += 1;
    dhikrState.counts = {};
    dhikrState.activeIndex = 0;
    saveDhikr();
    closeOverlay(el.dayCompleteOverlay);
    renderDhikrTab();
  });

  el.finalRestart.addEventListener("click", () => {
    dhikrState.cycle += 1;
    dhikrState.day = 1;
    dhikrState.counts = {};
    dhikrState.completedDaysThisCycle = [];
    dhikrState.activeIndex = 0;
    saveDhikr();
    closeOverlay(el.finalCompleteOverlay);
    renderDhikrTab();
    showToast("নতুন চক্র শুরু হলো — দিন ১।");
  });
  el.finalClose.addEventListener("click", () => closeOverlay(el.finalCompleteOverlay));

  /* ---------------------------------------------------------
     ৭. এক্সট্রা ট্যাব রেন্ডার
     --------------------------------------------------------- */
  function clampExtraIndex() {
    if (extraState.activeIndex >= extraState.items.length) extraState.activeIndex = extraState.items.length - 1;
    if (extraState.activeIndex < 0) extraState.activeIndex = 0;
  }

  function renderExtraTab() {
    if (!extraState.items.length) {
      el.extraEmpty.style.display = "flex";
      el.extraActive.style.display = "none";
      return;
    }
    el.extraEmpty.style.display = "none";
    el.extraActive.style.display = "flex";
    clampExtraIndex();

    const item = extraState.items[extraState.activeIndex];
    el.extraIndexBadge.textContent = `${toBn(extraState.activeIndex + 1)} / ${toBn(extraState.items.length)}`;
    el.extraKindBadge.textContent = item.kind === "ayat" ? "আয়াত" : "জিকির";
    el.extraArabic.textContent = item.arabic || "—";
    el.extraBengali.textContent = item.label || "—";
    el.extraMeaning.textContent = item.meaning || "";
    el.extraReference.textContent = item.reference || "";

    const count = extraState.progress[item.id] || 0;
    const target = item.target || 99;
    el.extraTapCount.textContent = toBn(count);
    el.extraTapTargetText.textContent = "/ " + toBn(target);
    setRing(el.extraRingFill, count / target);

    const totalDone = extraState.items.reduce((s, it) => s + Math.min(extraState.progress[it.id] || 0, it.target || 99), 0);
    const totalTarget = extraState.items.reduce((s, it) => s + (it.target || 99), 0);
    el.extraTotalFill.style.width = Math.round((totalDone / totalTarget) * 100) + "%";
    el.extraTotalText.textContent = `${toBn(totalDone)} / ${toBn(totalTarget)}`;

    el.prevBtn.disabled = extraState.activeIndex === 0;
    el.nextBtn.disabled = extraState.activeIndex >= extraState.items.length - 1;
  }

  function handleExtraTap() {
    if (!extraState.items.length) return;
    const item = extraState.items[extraState.activeIndex];
    const target = item.target || 99;
    const cur = extraState.progress[item.id] || 0;
    if (cur >= target) return;

    extraState.progress[item.id] = cur + 1;
    saveExtra();

    el.extraTapButton.classList.remove("ripple");
    void el.extraTapButton.offsetWidth;
    el.extraTapButton.classList.add("ripple");
    haptic("light");

    if (extraState.progress[item.id] >= target) {
      haptic("success");
      setTimeout(() => {
        const nextIdx = extraState.items.findIndex(it => (extraState.progress[it.id] || 0) < (it.target || 99));
        if (nextIdx === -1) {
          showToast("মাশাআল্লাহ! সবগুলো সম্পূর্ণ হয়েছে।");
          renderExtraTab();
        } else {
          extraState.activeIndex = nextIdx;
          saveExtra();
          renderExtraTab();
          showToast("পরেরটায় এগিয়ে যাওয়া হলো।");
        }
      }, 260);
    } else {
      renderExtraTab();
    }
  }

  /* ---------------------------------------------------------
     ৮. ট্যাব সুইচিং
     --------------------------------------------------------- */
  function renderActiveTab() {
    document.querySelectorAll(".top-tab").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === activeTab));
    el.tabDhikr.classList.toggle("active", activeTab === "dhikr");
    el.tabExtra.classList.toggle("active", activeTab === "extra");
    if (activeTab === "dhikr") renderDhikrTab(); else renderExtraTab();
  }

  el.topTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".top-tab");
    if (!btn) return;
    activeTab = btn.dataset.tab;
    lsSet(LS_TAB, activeTab);
    renderActiveTab();
  });

  /* ---------------------------------------------------------
     ৯. প্রেভ/নেক্সট (সক্রিয় ট্যাব অনুযায়ী)
     --------------------------------------------------------- */
  el.prevBtn.addEventListener("click", () => {
    if (activeTab === "dhikr") {
      if (dhikrState.activeIndex > 0) { dhikrState.activeIndex -= 1; saveDhikr(); renderDhikrTab(); }
    } else {
      if (extraState.activeIndex > 0) { extraState.activeIndex -= 1; saveExtra(); renderExtraTab(); }
    }
  });
  el.nextBtn.addEventListener("click", () => {
    if (activeTab === "dhikr") {
      const units = getDailyUnits();
      if (dhikrState.activeIndex < units.length - 1) { dhikrState.activeIndex += 1; saveDhikr(); renderDhikrTab(); }
    } else {
      if (extraState.activeIndex < extraState.items.length - 1) { extraState.activeIndex += 1; saveExtra(); renderExtraTab(); }
    }
  });

  /* ---------------------------------------------------------
     ১০. রিসেট
     --------------------------------------------------------- */
  function showConfirm(text, actions) {
    el.confirmText.textContent = text;
    el.confirmActions.innerHTML = "";
    actions.forEach(a => {
      const btn = document.createElement("button");
      btn.className = "btn " + (a.className || "btn-ghost");
      btn.textContent = a.label;
      btn.addEventListener("click", () => { closeOverlay(el.confirmOverlay); a.onClick && a.onClick(); });
      el.confirmActions.appendChild(btn);
    });
    openOverlay(el.confirmOverlay);
  }

  el.resetBtn.addEventListener("click", () => {
    if (activeTab === "dhikr") {
      const units = getDailyUnits();
      const unit = units[dhikrState.activeIndex];
      showConfirm("আপনি কী রিসেট করতে চান?", [
        { label: "বাতিল", className: "btn-ghost" },
        { label: "শুধু এই নাম রিসেট", className: "btn-ghost", onClick: () => {
          dhikrState.counts[unit.id] = 0; saveDhikr(); renderDhikrTab();
          showToast("এই নামের কাউন্ট রিসেট হয়েছে।");
        }},
        { label: "আজকের পুরো দিন রিসেট", className: "btn-solid", onClick: () => {
          dhikrState.counts = {}; dhikrState.activeIndex = 0; saveDhikr(); renderDhikrTab();
          showToast("আজকের দিন রিসেট হয়েছে।");
        }}
      ]);
    } else {
      if (!extraState.items.length) return;
      const item = extraState.items[extraState.activeIndex];
      showConfirm("আপনি কী রিসেট করতে চান?", [
        { label: "বাতিল", className: "btn-ghost" },
        { label: "শুধু এইটা রিসেট", className: "btn-ghost", onClick: () => {
          extraState.progress[item.id] = 0; saveExtra(); renderExtraTab();
          showToast("রিসেট হয়েছে।");
        }},
        { label: "সবগুলো রিসেট", className: "btn-solid", onClick: () => {
          extraState.progress = {}; extraState.activeIndex = 0; saveExtra(); renderExtraTab();
          showToast("সব রিসেট হয়েছে।");
        }}
      ]);
    }
  });

  /* ---------------------------------------------------------
     ১১. ওভারলে হেল্পার
     --------------------------------------------------------- */
  function openOverlay(node) { node.classList.add("open"); }
  function closeOverlay(node) { node.classList.remove("open"); }

  [el.settingsOverlay, el.confirmOverlay, el.dayCompleteOverlay, el.finalCompleteOverlay].forEach(ov => {
    ov.addEventListener("click", (e) => { if (e.target === ov) closeOverlay(ov); });
  });

  /* ---------------------------------------------------------
     ১২. টোস্ট
     --------------------------------------------------------- */
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2000);
  }

  /* ---------------------------------------------------------
     ১৩. সেটিংস প্যানেল
     --------------------------------------------------------- */
  function renderSettings() {
    const body = document.createElement("div");

    if (activeTab === "dhikr") {
      // ইতিহাস
      const sec1 = document.createElement("div");
      sec1.className = "settings-section";
      sec1.innerHTML = `<h3>ইতিহাস (সম্পন্ন দিনসমূহ)</h3>`;
      const hist = document.createElement("div");
      hist.className = "history-list";
      if (!dhikrState.history.length) {
        hist.innerHTML = `<p class="settings-hint">এখনো কোনো দিন সম্পন্ন হয়নি।</p>`;
      } else {
        dhikrState.history.slice().reverse().forEach(h => {
          const row = document.createElement("div");
          row.className = "history-row";
          row.innerHTML = `<span>চক্র ${toBn(h.cycle)} · দিন ${toBn(h.day)}</span><span>${h.date}</span>`;
          hist.appendChild(row);
        });
      }
      sec1.appendChild(hist);
      body.appendChild(sec1);

      // বর্তমান অবস্থা
      const sec2 = document.createElement("div");
      sec2.className = "settings-section";
      sec2.innerHTML = `<h3>বর্তমান অবস্থা</h3>
        <p class="settings-hint">চক্র ${toBn(dhikrState.cycle)} · দিন ${toBn(dhikrState.day)} / ১১<br>মোট সম্পন্ন দিন (এই চক্রে): ${toBn(dhikrState.completedDaysThisCycle.length)}</p>`;
      const restartBtn = document.createElement("button");
      restartBtn.className = "btn btn-ghost";
      restartBtn.style.width = "100%";
      restartBtn.textContent = "চক্র নতুন করে শুরু করুন (দিন ১ থেকে)";
      restartBtn.addEventListener("click", () => {
        showConfirm("বর্তমান চক্রের অগ্রগতি মুছে দিন ১ থেকে আবার শুরু হবে (ইতিহাস অক্ষত থাকবে)। নিশ্চিত?", [
          { label: "না", className: "btn-ghost" },
          { label: "হ্যাঁ, শুরু করুন", className: "btn-solid", onClick: () => {
            dhikrState.cycle += 1; dhikrState.day = 1; dhikrState.counts = {};
            dhikrState.completedDaysThisCycle = []; dhikrState.activeIndex = 0;
            saveDhikr(); renderSettings(); renderActiveTab();
            showToast("নতুন চক্র শুরু হয়েছে।");
          }}
        ]);
      });
      sec2.appendChild(restartBtn);
      body.appendChild(sec2);

    } else {
      // এক্সট্রা ট্যাব সেটিংস
      const sec1 = document.createElement("div");
      sec1.className = "settings-section";
      sec1.innerHTML = `<h3>বর্তমান তালিকা (${toBn(extraState.items.length)}টি)</h3>`;
      const list = document.createElement("div");
      list.className = "step-edit-list";
      if (!extraState.items.length) {
        list.innerHTML = `<p class="settings-hint">এখনো কিছু যোগ করা হয়নি।</p>`;
      } else {
        extraState.items.forEach((it, idx) => {
          const row = document.createElement("div");
          row.className = "step-edit-row";
          row.innerHTML = `<span class="se-num">${toBn(idx+1)}</span><span class="se-text">${it.label}</span><span class="se-target">${toBn(it.target || 99)}×</span>`;
          const delBtn = document.createElement("button");
          delBtn.textContent = "×";
          delBtn.addEventListener("click", () => {
            extraState.items = extraState.items.filter(x => x.id !== it.id);
            delete extraState.progress[it.id];
            saveExtra(); renderSettings(); renderActiveTab();
            showToast("মুছে ফেলা হয়েছে।");
          });
          row.appendChild(delBtn);
          list.appendChild(row);
        });
      }
      sec1.appendChild(list);
      body.appendChild(sec1);

      const sec2 = document.createElement("div");
      sec2.className = "settings-section";
      sec2.innerHTML = `
        <h3>নতুন জিকির যোগ করুন</h3>
        <p class="settings-hint">প্রতি লাইনে একটি — ফরম্যাট: <b>নাম :: আরবি(ঐচ্ছিক) :: অর্থ(ঐচ্ছিক) :: কতবার(ঐচ্ছিক, ডিফল্ট ৯৯)</b></p>
        <textarea class="settings-textarea" id="addNamesArea" placeholder="সুবহানাল্লাহ :: سبحان الله :: আল্লাহ পবিত্র :: ৯৯"></textarea>
        <div class="settings-actions"><button class="btn btn-solid" id="addNamesBtn">জিকির হিসেবে যোগ করুন</button></div>
      `;
      body.appendChild(sec2);

      const sec3 = document.createElement("div");
      sec3.className = "settings-section";
      sec3.innerHTML = `
        <h3>নতুন আয়াত যোগ করুন</h3>
        <p class="settings-hint">ফরম্যাট: <b>বাংলা উচ্চারণ :: আরবি(ঐচ্ছিক) :: রেফারেন্স(ঐচ্ছিক) :: কতবার(ঐচ্ছিক, ডিফল্ট ৯৯)</b></p>
        <textarea class="settings-textarea" id="addAyatArea" placeholder="ইন্নাল্লাহা মা'আস-সাবিরীন :: إن الله مع الصابرين :: সূরা বাকারা ১৫৩ :: ৯৯"></textarea>
        <div class="settings-actions"><button class="btn btn-solid" id="addAyatBtn">আয়াত হিসেবে যোগ করুন</button></div>
      `;
      body.appendChild(sec3);

      if (extraState.items.length) {
        const sec4 = document.createElement("div");
        sec4.className = "settings-section";
        sec4.innerHTML = `<h3>সব মুছে ফেলুন</h3>`;
        const clearBtn = document.createElement("button");
        clearBtn.className = "btn btn-ghost";
        clearBtn.style.width = "100%";
        clearBtn.textContent = "এই ট্যাবের সব মুছুন";
        clearBtn.addEventListener("click", () => {
          showConfirm("সব কাস্টম জিকির/আয়াত মুছে ফেলা হবে। নিশ্চিত?", [
            { label: "না", className: "btn-ghost" },
            { label: "হ্যাঁ, মুছুন", className: "btn-solid", onClick: () => {
              extraState = defaultExtraState(); saveExtra(); renderSettings(); renderActiveTab();
              showToast("সব মুছে ফেলা হয়েছে।");
            }}
          ]);
        });
        sec4.appendChild(clearBtn);
        body.appendChild(sec4);
      }
    }

    el.settingsBody.innerHTML = "";
    el.settingsBody.appendChild(body);

    if (activeTab === "extra") {
      $("addNamesBtn").addEventListener("click", () => {
        const raw = $("addNamesArea").value.trim();
        if (!raw) return;
        addExtraLines(raw, "name");
        $("addNamesArea").value = "";
        renderSettings(); renderActiveTab();
        showToast("নতুন জিকির যোগ করা হয়েছে।");
      });
      $("addAyatBtn").addEventListener("click", () => {
        const raw = $("addAyatArea").value.trim();
        if (!raw) return;
        addExtraLines(raw, "ayat");
        $("addAyatArea").value = "";
        renderSettings(); renderActiveTab();
        showToast("নতুন আয়াত যোগ করা হয়েছে।");
      });
    }
  }

  function addExtraLines(raw, kind) {
    const lines = raw.split("\n").map(l => l.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      const parts = line.split("::").map(p => p.trim());
      const target = parseInt(parts[3], 10);
      const id = "extra-" + Date.now() + "-" + i + "-" + Math.floor(Math.random() * 1000);
      if (kind === "name") {
        extraState.items.push({
          id, kind: "name", label: parts[0] || "", arabic: parts[1] || "",
          meaning: parts[2] || "", target: isNaN(target) ? 99 : target
        });
      } else {
        extraState.items.push({
          id, kind: "ayat", label: parts[0] || "", arabic: parts[1] || "",
          reference: parts[2] || "", target: isNaN(target) ? 99 : target
        });
      }
    });
    saveExtra();
  }

  el.settingsBtn.addEventListener("click", () => {
    renderSettings();
    openOverlay(el.settingsOverlay);
  });
  el.closeSettings.addEventListener("click", () => closeOverlay(el.settingsOverlay));

  /* ---------------------------------------------------------
     ১৪. ফ্লোটিং পার্টিকেল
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
     ১৫. ট্যাপ বাটন ইভেন্ট
     --------------------------------------------------------- */
  el.tapButton.addEventListener("click", handleDhikrTap);
  el.tapButton.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleDhikrTap(); } });
  el.extraTapButton.addEventListener("click", handleExtraTap);
  el.extraTapButton.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleExtraTap(); } });

  /* ---------------------------------------------------------
     ১৬. ইনিশিয়ালাইজেশন
     --------------------------------------------------------- */
  function init() {
    buildParticles();
    renderActiveTab();
  }

  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState === "complete" || document.readyState === "interactive") init();

})();
