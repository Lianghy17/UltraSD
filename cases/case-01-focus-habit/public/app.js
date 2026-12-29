(function () {
  "use strict";

  const DEFAULT_MAX_HABITS = 3;
  const DEFAULT_FOCUS_MINUTES = 25;

  // Client UI & Timer State
  const uiState = {
    dashboard: null,
    selectedMinutes: DEFAULT_FOCUS_MINUTES,
    totalSeconds: DEFAULT_FOCUS_MINUTES * 60,
    remainingSeconds: DEFAULT_FOCUS_MINUTES * 60,
    timerRunning: false,
    timerId: null,
    completingFocus: false,
    customSpeech: null
  };

  // DOM References
  const el = {
    cumulativeLitDaysText: document.getElementById("cumulativeLitDaysText"),
    btnExportBackup: document.getElementById("btnExportBackup"),
    todayDateBadge: document.getElementById("todayDateBadge"),
    dailyQuoteText: document.getElementById("dailyQuoteText"),
    headerSlotPill: document.getElementById("headerSlotPill"),
    globalAlert: document.getElementById("globalAlert"),
    globalAlertText: document.getElementById("globalAlertText"),
    btnRetryState: document.getElementById("btnRetryState"),

    petCard: document.getElementById("petCard"),
    petNameHeading: document.getElementById("petNameHeading"),
    petStatusBadge: document.getElementById("petStatusBadge"),
    petSvgWrap: document.getElementById("petSvgWrap"),
    svgSparkles: document.getElementById("svgSparkles"),
    eyesHappy: document.getElementById("eyesHappy"),
    eyesCalm: document.getElementById("eyesCalm"),
    eyesSleeping: document.getElementById("eyesSleeping"),
    petMouth: document.getElementById("petMouth"),
    svgBlanket: document.getElementById("svgBlanket"),
    petNameLabel: document.getElementById("petNameLabel"),
    petStateDetail: document.getElementById("petStateDetail"),
    petSpeech: document.getElementById("petSpeech"),

    energyValueText: document.getElementById("energyValueText"),
    energyProgressBar: document.getElementById("energyProgressBar"),
    energyFill: document.getElementById("energyFill"),
    moodValueText: document.getElementById("moodValueText"),
    moodProgressBar: document.getElementById("moodProgressBar"),
    moodFill: document.getElementById("moodFill"),
    totalFocusMinutesText: document.getElementById("totalFocusMinutesText"),

    btnSleepSim: document.getElementById("btnSleepSim"),
    btnWakePet: document.getElementById("btnWakePet"),

    habitSlotCounter: document.getElementById("habitSlotCounter"),
    habitDoneCounter: document.getElementById("habitDoneCounter"),
    habitLimitBanner: document.getElementById("habitLimitBanner"),
    habitLimitBannerText: document.getElementById("habitLimitBannerText"),
    btnDismissBanner: document.getElementById("btnDismissBanner"),
    habitList: document.getElementById("habitList"),
    habitAddForm: document.getElementById("habitAddForm"),
    habitTitleInput: document.getElementById("habitTitleInput"),
    btnAddHabit: document.getElementById("btnAddHabit"),
    habitHelperHint: document.getElementById("habitHelperHint"),

    pomoStatusTag: document.getElementById("pomoStatusTag"),
    durationPills: Array.from(document.querySelectorAll(".duration-pill")),
    customMinutesInput: document.getElementById("customMinutesInput"),
    focusHabitSelect: document.getElementById("focusHabitSelect"),
    pomoCompanionText: document.getElementById("pomoCompanionText"),
    pomoTimerDisplay: document.getElementById("pomoTimerDisplay"),
    pomoProgressFill: document.getElementById("pomoProgressFill"),
    btnTogglePomo: document.getElementById("btnTogglePomo"),
    btnResetPomo: document.getElementById("btnResetPomo"),
    btnCompleteFocusNow: document.getElementById("btnCompleteFocusNow"),
    pomoTotalMinutesText: document.getElementById("pomoTotalMinutesText"),

    toastBanner: document.getElementById("toastBanner")
  };

  let toastTimeoutId = null;

  function showToast(message) {
    if (!el.toastBanner) return;
    el.toastBanner.textContent = String(message || "");
    el.toastBanner.classList.add("visible");
    if (toastTimeoutId) {
      clearTimeout(toastTimeoutId);
    }
    toastTimeoutId = setTimeout(function () {
      el.toastBanner.classList.remove("visible");
    }, 3200);
  }

  function showLimitBanner(message) {
    el.habitLimitBannerText.textContent = String(message || "");
    el.habitLimitBanner.hidden = false;
  }

  function hideLimitBanner() {
    el.habitLimitBanner.hidden = true;
    el.habitLimitBannerText.textContent = "";
  }

  function showGlobalAlert(message) {
    el.globalAlertText.textContent = String(message || "");
    el.globalAlert.hidden = false;
  }

  function hideGlobalAlert() {
    el.globalAlert.hidden = true;
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function clamp(num, min, max) {
    return Math.max(min, Math.min(max, num));
  }

  function formatSeconds(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const minutes = Math.floor(safe / 60);
    const seconds = safe % 60;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  }

  function triggerPetCelebration() {
    el.petSvgWrap.classList.remove("celebrate");
    void el.petSvgWrap.offsetWidth;
    el.petSvgWrap.classList.add("celebrate");
  }

  async function apiRequest(url, options) {
    const opts = options || {};
    const headers = { Accept: "application/json" };
    const fetchConfig = {
      method: opts.method || "GET",
      headers: headers
    };

    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      fetchConfig.body = JSON.stringify(opts.body);
    }

    const response = await fetch(url, fetchConfig);
    let data = null;
    try {
      data = await response.json();
    } catch (_err) {
      data = { ok: false, error: "服务返回了无法解析的响应格式" };
    }

    if (response.status === 429) {
      const rateMsg = (data && data.error) || "操作太频繁啦，团子喘口气，请稍后再试～";
      showToast("⏳ " + rateMsg);
    }

    return {
      status: response.status,
      ok: response.ok && (!data || data.ok !== false),
      data: data || {}
    };
  }

  function derivePetStatus(pet) {
    if (!pet) return "calm";
    if (pet.sleeping === true || pet.status === "sleeping") {
      return "sleeping";
    }
    if (pet.status === "happy" || pet.status === "calm") {
      return pet.status;
    }
    return Number(pet.energy) >= 60 ? "happy" : "calm";
  }

  function defaultSpeechForStatus(status, timerRunning) {
    if (status === "sleeping") {
      return "“呼噜…呼噜…（团子裹着小毯子打瞌睡中，没有扣血也没有归零，摸摸我就能醒来～）”";
    }
    if (timerRunning) {
      return "“嘘～团子正安安静静陪你专注，不用追求完美，慢慢来就好。”";
    }
    if (status === "happy") {
      return "“暖星能量满满！你今天迈出的每一小步都超级棒，我一直在你身边～”";
    }
    return "“今天不用给自己太大压力，挑一件最小的事开始，我就陪着你～”";
  }

  function applyDashboardState(nextState, speechOverride) {
    if (!nextState || typeof nextState !== "object") return;
    uiState.dashboard = nextState;
    if (speechOverride !== undefined) {
      uiState.customSpeech = speechOverride;
    }
    hideGlobalAlert();
    renderAll();
  }

  function renderHeader(dashboard) {
    const litDays = Number(dashboard.cumulativeLitDays) || 0;
    const maxHabits = Number(dashboard.maxActiveHabits) || DEFAULT_MAX_HABITS;
    const habitsCount = Array.isArray(dashboard.habits) ? dashboard.habits.length : 0;

    el.cumulativeLitDaysText.textContent = String(litDays);
    el.todayDateBadge.textContent = dashboard.today ? "📅 " + String(dashboard.today) : "";
    el.dailyQuoteText.textContent =
      dashboard.dailyQuote || "慢慢来也没关系，今天只要完成一件小事就已经很棒啦！";

    el.headerSlotPill.textContent =
      "习惯槽位：" + habitsCount + " / " + maxHabits + (habitsCount >= maxHabits ? "（防过载保护中）" : "");
  }

  function renderPet(dashboard) {
    const pet = dashboard.pet || {
      name: "团子",
      energy: 60,
      mood: 75,
      status: "happy",
      sleeping: false,
      totalFocusMinutes: 0
    };

    const petName = pet.name || "团子";
    const energy = clamp(Number(pet.energy) || 0, 0, 100);
    const mood = clamp(Number(pet.mood) || 0, 0, 100);
    const totalMinutes = Math.max(0, Number(pet.totalFocusMinutes) || 0);
    const status = derivePetStatus(pet);

    el.petNameHeading.textContent = petName;
    el.petNameLabel.textContent = petName;

    el.petCard.classList.remove("status-happy", "status-calm", "status-sleeping");
    el.petCard.classList.add("status-" + status);
    el.petCard.setAttribute("data-pet-status", status);

    if (status === "sleeping") {
      el.svgSparkles.style.display = "none";
      el.eyesHappy.style.display = "none";
      el.eyesCalm.style.display = "none";
      el.eyesSleeping.style.display = "block";
      el.svgBlanket.style.display = "block";
      el.petMouth.setAttribute("d", "M77 82C78.5 83.2 81.5 83.2 83 82");
      el.petStatusBadge.textContent = "💤 打瞌睡等你唤醒";
      el.petStateDetail.textContent = "状态：打瞌睡 (sleeping)";
    } else if (status === "happy") {
      el.svgSparkles.style.display = "block";
      el.eyesHappy.style.display = "block";
      el.eyesCalm.style.display = "none";
      el.eyesSleeping.style.display = "none";
      el.svgBlanket.style.display = "none";
      el.petMouth.setAttribute("d", "M72 79C75.5 86.5 84.5 86.5 88 79");
      el.petStatusBadge.textContent = uiState.timerRunning ? "🍅 陪你专注中" : "🌟 元气开心";
      el.petStateDetail.textContent = "状态：元气满满 (happy)";
    } else {
      el.svgSparkles.style.display = "none";
      el.eyesHappy.style.display = "none";
      el.eyesCalm.style.display = "block";
      el.eyesSleeping.style.display = "none";
      el.svgBlanket.style.display = "none";
      el.petMouth.setAttribute("d", "M74 81C76.5 84.5 83.5 84.5 86 81");
      el.petStatusBadge.textContent = uiState.timerRunning ? "🍅 陪你专注中" : "✨ 安静陪伴";
      el.petStateDetail.textContent = "状态：平静陪伴 (calm)";
    }

    el.petSpeech.textContent =
      uiState.customSpeech || defaultSpeechForStatus(status, uiState.timerRunning);

    el.energyValueText.textContent = energy + " / 100";
    el.energyFill.style.width = energy + "%";
    el.energyProgressBar.setAttribute("aria-valuenow", String(energy));

    el.moodValueText.textContent = mood + " / 100";
    el.moodFill.style.width = mood + "%";
    el.moodProgressBar.setAttribute("aria-valuenow", String(mood));

    el.totalFocusMinutesText.textContent = String(totalMinutes);
    el.pomoTotalMinutesText.textContent = String(totalMinutes);
  }

  function renderHabits(dashboard) {
    const habits = Array.isArray(dashboard.habits) ? dashboard.habits : [];
    const maxHabits = Number(dashboard.maxActiveHabits) || DEFAULT_MAX_HABITS;
    const doneCount = habits.filter(function (h) {
      return Boolean(h.completedToday);
    }).length;

    el.habitSlotCounter.textContent = "槽位 " + habits.length + " / " + maxHabits;
    el.habitSlotCounter.classList.toggle("is-full", habits.length >= maxHabits);
    el.habitDoneCounter.textContent = "已完成 " + doneCount + " / " + habits.length;

    if (habits.length >= maxHabits) {
      el.habitTitleInput.placeholder = "今日 3 件槽位已满（可归档旧习惯后再添加）…";
    } else {
      el.habitTitleInput.placeholder = "输入一件 2 分钟就能启动的微习惯（1~60 字）…";
    }

    clearChildren(el.habitList);

    if (habits.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "habit-empty-state";
      emptyLi.textContent = "🌱 今天还没有设定微习惯，写下一件毫无压力的小事（比如：喝一杯温水）开启陪伴吧！";
      el.habitList.appendChild(emptyLi);
    } else {
      habits.forEach(function (habit) {
        const isDone = Boolean(habit.completedToday);
        const li = document.createElement("li");
        li.className = "habit-item" + (isDone ? " completed" : "");
        li.setAttribute("data-habit-id", String(habit.id));

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "habit-toggle-btn";
        toggleBtn.setAttribute("role", "checkbox");
        toggleBtn.setAttribute("aria-checked", isDone ? "true" : "false");
        toggleBtn.setAttribute("aria-label", (isDone ? "取消完成微习惯：" : "完成微习惯：") + String(habit.title));

        const box = document.createElement("span");
        box.className = "habit-checkbox";
        box.textContent = isDone ? "✓" : "";

        const titleSpan = document.createElement("span");
        titleSpan.className = "habit-title-text";
        titleSpan.textContent = String(habit.title);

        toggleBtn.appendChild(box);
        toggleBtn.appendChild(titleSpan);

        toggleBtn.addEventListener("click", function () {
          handleToggleHabit(habit, toggleBtn);
        });

        const meta = document.createElement("div");
        meta.className = "habit-meta";

        const rewardTag = document.createElement("span");
        rewardTag.className = "habit-reward-tag";
        rewardTag.textContent = isDone ? "已喂养 +15" : "+15 能量";

        const archiveBtn = document.createElement("button");
        archiveBtn.type = "button";
        archiveBtn.className = "btn-archive-habit";
        archiveBtn.title = "归档该习惯并腾出槽位";
        archiveBtn.setAttribute("aria-label", "归档微习惯：" + String(habit.title));
        archiveBtn.textContent = "归档 ✕";

        archiveBtn.addEventListener("click", function () {
          handleDeleteHabit(habit, archiveBtn);
        });

        meta.appendChild(rewardTag);
        meta.appendChild(archiveBtn);

        li.appendChild(toggleBtn);
        li.appendChild(meta);
        el.habitList.appendChild(li);
      });
    }

    syncFocusHabitSelect(habits);
  }

  function syncFocusHabitSelect(habits) {
    const previousVal = el.focusHabitSelect.value;
    clearChildren(el.focusHabitSelect);

    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "不绑定特定习惯（自由无压专注）";
    el.focusHabitSelect.appendChild(defaultOpt);

    let canRestore = false;
    habits.forEach(function (habit) {
      const opt = document.createElement("option");
      opt.value = String(habit.id);
      opt.textContent = (habit.completedToday ? "✓ " : "🌱 ") + String(habit.title);
      if (String(habit.id) === previousVal) {
        canRestore = true;
      }
      el.focusHabitSelect.appendChild(opt);
    });

    el.focusHabitSelect.value = canRestore ? previousVal : "";
    updatePomoCompanionCaption();
  }

  function updatePomoCompanionCaption() {
    const habits = (uiState.dashboard && uiState.dashboard.habits) || [];
    const selectedId = el.focusHabitSelect.value;
    const linked = selectedId
      ? habits.find(function (h) {
          return String(h.id) === selectedId;
        })
      : null;

    if (linked) {
      el.pomoCompanionText.textContent =
        "当前陪伴微习惯：「" + linked.title + "」· 专注 " + uiState.selectedMinutes + " 分钟";
      return;
    }

    const firstUndone = habits.find(function (h) {
      return !h.completedToday;
    });
    if (firstUndone) {
      el.pomoCompanionText.textContent =
        "推荐轻松起步：「" + firstUndone.title + "」· 随时可以暂停休息";
    } else {
      el.pomoCompanionText.textContent =
        "当前陪伴：享受一段无压力的 " + uiState.selectedMinutes + " 分钟专注时光～";
    }
  }

  function renderPomo() {
    el.pomoTimerDisplay.textContent = formatSeconds(uiState.remainingSeconds);

    const total = Math.max(1, uiState.totalSeconds);
    const elapsed = clamp(total - uiState.remainingSeconds, 0, total);
    const pct = Math.round((elapsed / total) * 100);
    el.pomoProgressFill.style.width = pct + "%";

    el.durationPills.forEach(function (pill) {
      const pillMins = Number(pill.getAttribute("data-minutes"));
      pill.classList.toggle("active", pillMins === uiState.selectedMinutes);
    });

    el.pomoStatusTag.classList.toggle("running", uiState.timerRunning);

    if (uiState.timerRunning) {
      el.btnTogglePomo.textContent = "⏸ 暂停休息";
      el.pomoStatusTag.textContent = "专注进行中";
    } else if (uiState.remainingSeconds < uiState.totalSeconds && uiState.remainingSeconds > 0) {
      el.btnTogglePomo.textContent = "▶ 继续专注";
      el.pomoStatusTag.textContent = "已暂停";
    } else {
      el.btnTogglePomo.textContent = "▶ 开始专注";
      el.pomoStatusTag.textContent = "随时开启";
    }

    updatePomoCompanionCaption();
  }

  function renderAll() {
    if (uiState.dashboard) {
      renderHeader(uiState.dashboard);
      renderPet(uiState.dashboard);
      renderHabits(uiState.dashboard);
    }
    renderPomo();
  }

  // =========================================
  // API Action Handlers
  // =========================================

  async function loadInitialState() {
    try {
      const res = await apiRequest("/api/state");
      if (!res.ok) {
        showGlobalAlert((res.data && res.data.error) || "无法加载暖星数据，请点击重试。");
        return;
      }
      const snapshot = res.data.state || res.data;
      applyDashboardState(snapshot);
    } catch (_err) {
      showGlobalAlert("网络连接失败，请确认本地服务已启动后重试。");
    }
  }

  async function handleAddHabit(event) {
    event.preventDefault();
    const rawTitle = el.habitTitleInput.value.trim();
    const habits = (uiState.dashboard && uiState.dashboard.habits) || [];
    const maxHabits =
      (uiState.dashboard && Number(uiState.dashboard.maxActiveHabits)) || DEFAULT_MAX_HABITS;

    if (!rawTitle) {
      if (habits.length >= maxHabits) {
        const capMsg = "今日最多只定 3 件微习惯哦，先完成或归档一件再添加吧！";
        showLimitBanner(capMsg);
        uiState.customSpeech = "“贪多容易有压力哦～今天只做好这 3 件小事就已经超级棒啦！”";
        renderAll();
        showToast("🌱 " + capMsg);
        return;
      }
      el.habitTitleInput.focus();
      showToast("请先写下一件微习惯名称（1~60 字）～");
      return;
    }

    el.btnAddHabit.disabled = true;
    try {
      const res = await apiRequest("/api/habits", {
        method: "POST",
        body: { title: rawTitle }
      });

      if (res.status === 409 || (res.data && res.data.code === "MAX_HABITS_REACHED")) {
        const friendlyMsg =
          (res.data && res.data.error) ||
          "今日最多只定 3 件微习惯哦，先完成或归档一件再添加吧！";
        showLimitBanner(friendlyMsg);
        uiState.customSpeech = "“贪多容易焦虑哦～先把眼前的 3 件小事挑一件做完，或者归档替换吧！”";
        renderAll();
        showToast("🌱 " + friendlyMsg);
        return;
      }

      if (!res.ok) {
        const errMsg = (res.data && res.data.error) || "添加微习惯失败，请检查输入（1~60 字）";
        showLimitBanner(errMsg);
        showToast("⚠️ " + errMsg);
        return;
      }

      el.habitTitleInput.value = "";
      hideLimitBanner();
      const nextState = res.data.state || res.data;
      applyDashboardState(
        nextState,
        "“新微习惯记好啦！不用着急，等你想动的时候我们随时开始～”"
      );
      showToast("✨ 已添加微习惯！");
    } catch (_err) {
      showToast("网络小波动，未能添加微习惯，请稍后再试。");
    } finally {
      el.btnAddHabit.disabled = false;
    }
  }

  async function handleToggleHabit(habit, buttonEl) {
    const wasCompleted = Boolean(habit.completedToday);
    buttonEl.disabled = true;
    try {
      const res = await apiRequest(
        "/api/habits/" + encodeURIComponent(String(habit.id)) + "/toggle",
        {
          method: "POST",
          body: {}
        }
      );

      if (!res.ok) {
        showToast((res.data && res.data.error) || "更新微习惯状态失败");
        return;
      }

      const nextState = res.data.state || res.data;
      if (!wasCompleted) {
        triggerPetCelebration();
        const allDone =
          Array.isArray(nextState.habits) &&
          nextState.habits.length > 0 &&
          nextState.habits.every(function (h) {
            return Boolean(h.completedToday);
          });
        const cheer = allDone
          ? "“太棒啦！今天的微习惯全部点亮，你已经比昨天的自己更进一步啦！”"
          : "“耶！完成一件小事啦，暖星能量 +15、心情 +10，今日星光已点亮～”";
        applyDashboardState(nextState, cheer);
        showToast("🌟 微习惯达成！团子 +15 能量 & +10 心情");
      } else {
        applyDashboardState(nextState, "“没关系，随时调整今日状态，我一直都在～”");
      }
    } catch (_err) {
      showToast("网络小波动，请稍后重试。");
    } finally {
      buttonEl.disabled = false;
    }
  }

  async function handleDeleteHabit(habit, buttonEl) {
    buttonEl.disabled = true;
    try {
      const res = await apiRequest("/api/habits/" + encodeURIComponent(String(habit.id)), {
        method: "DELETE"
      });

      if (!res.ok) {
        showToast((res.data && res.data.error) || "归档微习惯失败");
        return;
      }

      hideLimitBanner();
      const nextState = res.data.state || res.data;
      applyDashboardState(nextState, "“已帮你归档腾出槽位啦，随时换上当下最想做的小事～”");
      showToast("🍃 已归档微习惯，腾出 1 个槽位");
    } catch (_err) {
      showToast("网络小波动，归档未成功，请重试。");
    } finally {
      buttonEl.disabled = false;
    }
  }

  async function handleSleepSimulation() {
    if (uiState.timerRunning) {
      stopCountdownInterval();
    }
    el.btnSleepSim.disabled = true;
    try {
      const res = await apiRequest("/api/pet/sleep-sim", {
        method: "POST",
        body: {}
      });
      if (!res.ok) {
        showToast((res.data && res.data.error) || "模拟打瞌睡失败");
        return;
      }
      const nextState = res.data.state || res.data;
      applyDashboardState(
        nextState,
        "“呼噜…呼噜…（团子裹着小毯子打瞌睡中，累计点亮天数完好无损，点‘温柔摸摸唤醒’我就会醒来～）”"
      );
      showToast("🌙 已模拟断签：团子只是安静打瞌睡，绝不饿死，累计点亮天数永不归零！");
    } catch (_err) {
      showToast("网络小波动，请稍后再试。");
    } finally {
      el.btnSleepSim.disabled = false;
    }
  }

  async function handleWakePet() {
    el.btnWakePet.disabled = true;
    try {
      const res = await apiRequest("/api/pet/wake", {
        method: "POST",
        body: {}
      });
      if (!res.ok) {
        showToast((res.data && res.data.error) || "唤醒团子失败");
        return;
      }
      triggerPetCelebration();
      const nextState = res.data.state || res.data;
      applyDashboardState(
        nextState,
        "“揉揉眼睛～欢迎回来呀！过去忙忘了也没关系，今天愿意回来看看我就超级开心啦！”"
      );
      showToast("☀️ 已温柔唤醒团子！零惩罚恢复满满陪伴感");
    } catch (_err) {
      showToast("网络小波动，请稍后再试。");
    } finally {
      el.btnWakePet.disabled = false;
    }
  }

  function stopCountdownInterval() {
    if (uiState.timerId) {
      clearInterval(uiState.timerId);
      uiState.timerId = null;
    }
    uiState.timerRunning = false;
  }

  function setFocusDurationMinutes(minutes) {
    const parsed = Math.floor(Number(minutes));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 180) {
      showToast("专注时长需在 1~180 分钟之间哦");
      el.customMinutesInput.value = String(uiState.selectedMinutes);
      return false;
    }
    stopCountdownInterval();
    uiState.selectedMinutes = parsed;
    uiState.totalSeconds = parsed * 60;
    uiState.remainingSeconds = parsed * 60;
    el.customMinutesInput.value = String(parsed);
    renderPomo();
    return true;
  }

  function handleTogglePomo() {
    if (uiState.timerRunning) {
      stopCountdownInterval();
      uiState.customSpeech = "“先暂停深呼吸一下也没关系，准备好我们随时继续～”";
      renderAll();
      return;
    }

    // Sync custom input in case user typed a new number before clicking start
    const inputMins = Math.floor(Number(el.customMinutesInput.value));
    if (!Number.isFinite(inputMins) || inputMins < 1 || inputMins > 180) {
      showToast("专注时长需在 1~180 分钟之间");
      el.customMinutesInput.focus();
      return;
    }
    if (inputMins !== uiState.selectedMinutes) {
      uiState.selectedMinutes = inputMins;
      uiState.totalSeconds = inputMins * 60;
      uiState.remainingSeconds = inputMins * 60;
    }

    if (uiState.remainingSeconds <= 0) {
      uiState.remainingSeconds = uiState.totalSeconds;
    }

    uiState.timerRunning = true;
    uiState.customSpeech = "“嘘～团子正安静陪你专注 " + uiState.selectedMinutes + " 分钟，放轻松慢慢做。”";
    renderAll();

    uiState.timerId = setInterval(function () {
      if (uiState.remainingSeconds > 1) {
        uiState.remainingSeconds -= 1;
        renderPomo();
      } else {
        uiState.remainingSeconds = 0;
        renderPomo();
        completeFocusSession();
      }
    }, 1000);
  }

  function handleResetPomo() {
    stopCountdownInterval();
    uiState.remainingSeconds = uiState.totalSeconds;
    renderAll();
    showToast("↺ 番茄钟已重置为 " + formatSeconds(uiState.totalSeconds));
  }

  async function completeFocusSession() {
    if (uiState.completingFocus) return;

    stopCountdownInterval();

    const rawMins = Math.floor(Number(el.customMinutesInput.value));
    const minutesToSubmit = Number.isFinite(rawMins) ? rawMins : uiState.selectedMinutes;

    if (minutesToSubmit < 1 || minutesToSubmit > 180) {
      showToast("⚠️ 专注时长需在 1~180 分钟之间");
      return;
    }

    const selectedHabitVal = el.focusHabitSelect.value;
    const habitId = selectedHabitVal ? Number(selectedHabitVal) : null;

    uiState.completingFocus = true;
    el.btnCompleteFocusNow.disabled = true;
    try {
      const res = await apiRequest("/api/focus/complete", {
        method: "POST",
        body: {
          minutes: minutesToSubmit,
          habitId: Number.isFinite(habitId) && habitId > 0 ? habitId : null
        }
      });

      if (!res.ok) {
        showToast("⚠️ " + ((res.data && res.data.error) || "提交专注记录失败"));
        return;
      }

      uiState.selectedMinutes = minutesToSubmit;
      uiState.totalSeconds = minutesToSubmit * 60;
      uiState.remainingSeconds = uiState.totalSeconds;

      triggerPetCelebration();
      const nextState = res.data.state || res.data;
      applyDashboardState(
        nextState,
        "“哇！专注了 " +
          minutesToSubmit +
          " 分钟！团子吃饱了 +25 暖星能量 & +15 心情，快起来伸个懒腰喝口水吧～”"
      );
      showToast("🎉 完成 " + minutesToSubmit + " 分钟专注！团子 +25 能量 & +15 心情");
    } catch (_err) {
      showToast("网络小波动，专注记录尚未同步，请重试。");
    } finally {
      uiState.completingFocus = false;
      el.btnCompleteFocusNow.disabled = false;
      renderPomo();
    }
  }

  async function handleExportBackup() {
    el.btnExportBackup.disabled = true;
    try {
      const res = await apiRequest("/api/export");
      if (!res.ok) {
        showToast((res.data && res.data.error) || "导出数据备份失败");
        return;
      }

      const jsonText = JSON.stringify(res.data, null, 2);
      const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
      const downloadUrl = URL.createObjectURL(blob);

      const dateTag =
        (uiState.dashboard && uiState.dashboard.today) ||
        new Date().toISOString().slice(0, 10);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = "focuspet-backup-" + dateTag + ".json";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(function () {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);

      showToast("📦 数据备份已导出（focuspet-backup-" + dateTag + ".json）");
    } catch (_err) {
      showToast("导出备份时遇到网络波动，请稍后重试。");
    } finally {
      el.btnExportBackup.disabled = false;
    }
  }

  // =========================================
  // Wire Event Listeners & Boot
  // =========================================

  function bindEvents() {
    el.habitAddForm.addEventListener("submit", handleAddHabit);
    el.btnDismissBanner.addEventListener("click", hideLimitBanner);
    el.btnRetryState.addEventListener("click", loadInitialState);
    el.btnExportBackup.addEventListener("click", handleExportBackup);

    el.btnSleepSim.addEventListener("click", handleSleepSimulation);
    el.btnWakePet.addEventListener("click", handleWakePet);

    el.durationPills.forEach(function (pill) {
      pill.addEventListener("click", function () {
        const mins = Number(pill.getAttribute("data-minutes"));
        setFocusDurationMinutes(mins);
      });
    });

    el.customMinutesInput.addEventListener("change", function () {
      const val = Number(el.customMinutesInput.value);
      setFocusDurationMinutes(val);
    });

    el.focusHabitSelect.addEventListener("change", function () {
      updatePomoCompanionCaption();
    });

    el.btnTogglePomo.addEventListener("click", handleTogglePomo);
    el.btnResetPomo.addEventListener("click", handleResetPomo);
    el.btnCompleteFocusNow.addEventListener("click", completeFocusSession);
  }

  bindEvents();
  renderAll();
  loadInitialState();
})();
