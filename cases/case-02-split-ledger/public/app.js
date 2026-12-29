(() => {
  "use strict";

  const IDS = [
    "currentEventTitle", "eventSelect", "toggleNewEventBtn", "exportBtn", "newEventForm",
    "newEventTitle", "cancelNewEventBtn", "noticeBar", "memberCountBadge", "memberChips",
    "addMemberForm", "memberNameInput", "memberSummaryGrid", "expenseForm", "expenseTitleInput",
    "expenseAmountInput", "expensePayerSelect", "expenseSubmitBtn", "selectAllParticipantsBtn",
    "participantCheckboxes", "expenseList", "totalSpendVal", "expenseCountVal", "transferCompressVal",
    "transferList", "toneTabStandard", "toneTabPlayful", "wechatCopyPreview", "copyWechatBtn"
  ];
  const els = Object.fromEntries(IDS.map((id) => [id, document.getElementById(id)]));

  function makeReqId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "req-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function fmtYuan(cents) {
    const n = Math.trunc(Number(cents) || 0), abs = Math.abs(n);
    return `${n < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = String(v);
      else if (k === "value") node.value = String(v);
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in node && typeof v === "boolean") node[k] = v;
      else node.setAttribute(k, String(v));
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const state = {
    events: [], snapshot: null, uncheckedIds: new Set(), selectedPayerId: null,
    draftReqId: makeReqId(), submittingExpense: false, tone: "standard", noticeTimer: null
  };

  function showNotice(msg, isError = false) {
    clearTimeout(state.noticeTimer);
    els.noticeBar.textContent = msg;
    els.noticeBar.classList.toggle("is-error", Boolean(isError));
    els.noticeBar.hidden = false;
    state.noticeTimer = setTimeout(() => { els.noticeBar.hidden = true; }, 4200);
  }

  async function apiFetch(url, options = {}) {
    const init = { ...options, headers: { ...(options.headers || {}) } };
    if (init.body && typeof init.body === "object") {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(init.body);
    }
    try {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok && data.ok !== false, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: "网络连接异常，请稍后重试" } };
    }
  }

  function applySnapshot(snap, resetDraft = false) {
    if (!snap || !snap.event) return;
    state.snapshot = snap;
    const idx = state.events.findIndex((ev) => ev.id === snap.event.id);
    if (idx >= 0) state.events[idx] = { id: snap.event.id, title: snap.event.title };
    else state.events.unshift({ id: snap.event.id, title: snap.event.title });

    const validIds = new Set((snap.members || []).map((m) => m.id));
    for (const id of [...state.uncheckedIds]) if (!validIds.has(id)) state.uncheckedIds.delete(id);
    if (resetDraft) {
      state.uncheckedIds.clear();
      state.draftReqId = makeReqId();
    }
    render();
  }

  function render() {
    const snap = state.snapshot, event = snap?.event;
    const members = snap?.members || [], expenses = snap?.expenses || [];
    const summary = snap?.summary || { totalCents: 0, rawPairCount: 0, transfers: [], wechatCopy: {} };

    els.currentEventTitle.textContent = event ? event.title : "暂无拼局";
    els.eventSelect.replaceChildren(...state.events.map((ev) => el("option", { value: ev.id, text: ev.title })));
    if (event) els.eventSelect.value = String(event.id);
    els.exportBtn.disabled = !event;
    els.memberCountBadge.textContent = `${members.length} / 30 人`;

    if (!members.length) {
      els.memberChips.replaceChildren(el("div", { className: "empty-hint", text: "👋 先添加拼局好友昵称（免注册），即可开始记账分摊" }));
      els.memberSummaryGrid.replaceChildren();
    } else {
      els.memberChips.replaceChildren(...members.map((m) =>
        el("span", { className: "chip" },
          el("span", { text: m.name }),
          el("button", { type: "button", className: "chip-rm", title: `移除 ${m.name}`, "aria-label": `移除 ${m.name}`, text: "×", onClick: () => removeMember(m) })
        )
      ));
      els.memberSummaryGrid.replaceChildren(...members.map((m) => {
        const cls = m.netCents > 0 ? "pos" : (m.netCents < 0 ? "neg" : "");
        const netCls = m.netCents > 0 ? "net-pos-txt" : (m.netCents < 0 ? "net-neg-txt" : "");
        const netTxt = m.netCents > 0 ? `净应收 +¥${fmtYuan(m.netCents)}` : (m.netCents < 0 ? `净应付 -¥${fmtYuan(-m.netCents)}` : "已平账 ¥0.00");
        return el("div", { className: `net-card ${cls}`.trim() },
          el("div", { className: "net-top" }, el("span", { text: m.name }), el("span", { className: netCls, text: netTxt })),
          el("div", { className: "sub-hint", text: `垫付 ¥${fmtYuan(m.paidCents)} ｜ 应摊 ¥${fmtYuan(m.owedCents)}` })
        );
      }));
    }

    if (!members.some((m) => m.id === state.selectedPayerId)) state.selectedPayerId = members[0]?.id ?? null;
    if (!members.length) {
      els.expensePayerSelect.replaceChildren(el("option", { value: "", text: "请先添加成员" }));
      els.expensePayerSelect.disabled = true;
      els.expenseSubmitBtn.disabled = true;
      els.participantCheckboxes.replaceChildren(el("span", { className: "empty-hint", text: "添加成员后自动全选参与人" }));
    } else {
      els.expensePayerSelect.disabled = false;
      els.expenseSubmitBtn.disabled = state.submittingExpense;
      els.expensePayerSelect.replaceChildren(...members.map((m) => el("option", { value: m.id, text: `${m.name} 垫付` })));
      if (state.selectedPayerId != null) els.expensePayerSelect.value = String(state.selectedPayerId);
      els.participantCheckboxes.replaceChildren(...members.map((m) => {
        const checked = !state.uncheckedIds.has(m.id);
        const box = el("input", { type: "checkbox", value: m.id, checked });
        const pill = el("label", { className: `chk-pill${checked ? " active" : ""}` }, box, el("span", { text: m.name }));
        box.addEventListener("change", () => {
          if (box.checked) state.uncheckedIds.delete(m.id);
          else state.uncheckedIds.add(m.id);
          pill.classList.toggle("active", box.checked);
        });
        return pill;
      }));
    }

    if (!expenses.length) {
      els.expenseList.replaceChildren(el("div", { className: "empty-hint", text: "暂无消费记录，在上方记入第一笔账单吧（如 100元 ÷ 3人 体验分币精确补差）" }));
    } else {
      els.expenseList.replaceChildren(...expenses.map((exp, idx) => {
        const shares = exp.shares || [], partSet = new Set(exp.participantIds || shares.map((s) => s.memberId));
        const skipped = members.filter((m) => !partSet.has(m.id));
        const left = el("div", {}, el("span", { className: "bill-name", text: `${idx + 1}. ${exp.title}` }), el("span", { className: "bill-meta", text: `${exp.payerName} 垫付 · ${shares.length}人分摊` }));
        const right = el("div", {}, el("span", { className: "bill-amt", text: `¥${fmtYuan(exp.amountCents)}` }), el("button", { type: "button", className: "del-btn", text: "删除", onClick: () => deleteExpense(exp) }));
        const tags = [
          ...shares.map((s) => el("span", { className: "share-tag", text: `✓ ${s.name} ¥${fmtYuan(s.shareCents)}` })),
          ...skipped.map((m) => el("span", { className: "share-tag skipped", text: `未参与 ${m.name}` }))
        ];
        return el("div", { className: "bill-item" }, el("div", { className: "bill-main" }, left, right), el("div", { className: "bill-checks", style: "margin-top:7px;" }, ...tags));
      }));
    }

    const transfers = summary.transfers || [];
    els.totalSpendVal.textContent = `¥${fmtYuan(summary.totalCents)}`;
    els.expenseCountVal.textContent = `${expenses.length} 笔`;
    els.transferCompressVal.textContent = transfers.length
      ? `原 ${summary.rawPairCount ?? transfers.length} 笔 ➔ 仅 ${transfers.length} 笔`
      : "0 笔待转";

    if (!transfers.length) {
      els.transferList.replaceChildren(el("div", { className: "empty-hint", text: expenses.length ? "🎉 当前全员已收支平衡，无需任何转账！" : "记账后将自动计算最少转账抵消方案" }));
    } else {
      els.transferList.replaceChildren(...transfers.map((t) => {
        const btn = el("button", { type: "button", className: "settle-btn", "aria-pressed": String(Boolean(t.settled)), text: t.settled ? "✅ 已结清" : "○ 标记已结清", onClick: () => toggleTransfer(t.key, !t.settled) });
        return el("div", { className: `transfer-row${t.settled ? " is-settled" : ""}` },
          el("div", {}, el("span", { text: t.fromName }), el("span", { className: "arrow", text: "➔" }), el("span", { text: t.toName })),
          el("div", { className: "transfer-right" }, el("span", { className: "transfer-amt", text: `¥${fmtYuan(t.amountCents)}` }), btn)
        );
      }));
    }

    const isPlayful = state.tone === "playful";
    els.toneTabStandard.classList.toggle("active", !isPlayful);
    els.toneTabStandard.setAttribute("aria-selected", String(!isPlayful));
    els.toneTabPlayful.classList.toggle("active", isPlayful);
    els.toneTabPlayful.setAttribute("aria-selected", String(isPlayful));
    const wx = summary.wechatCopy || {};
    els.wechatCopyPreview.textContent = (isPlayful ? wx.playful : wx.standard) || "添加账单后自动生成微信群清账文案";
  }

  async function switchEvent(eventId) {
    const res = await apiFetch(`/api/events/${encodeURIComponent(eventId)}`);
    if (res.status === 404) {
      const exp = await apiFetch(`/api/events/${encodeURIComponent(eventId)}/export`);
      if (exp.ok && exp.data.snapshot) return applySnapshot(exp.data.snapshot, true);
    }
    if (!res.ok) return showNotice(res.data.error || "切换拼局失败", true);
    applySnapshot(res.data.snapshot || res.data, true);
  }

  async function removeMember(member) {
    const eventId = state.snapshot?.event?.id;
    if (!eventId) return;
    const res = await apiFetch(`/api/events/${eventId}/members/${member.id}`, { method: "DELETE" });
    if (!res.ok) {
      const msg = res.data.code === "MEMBER_IN_USE"
        ? (res.data.error || `「${member.name}」已关联消费账单，请先删除对应账单后再移除`)
        : (res.data.error || "移除成员失败");
      return showNotice(msg, true);
    }
    applySnapshot(res.data, false);
    showNotice(`已移除成员「${member.name}」`);
  }

  async function deleteExpense(exp) {
    const eventId = state.snapshot?.event?.id;
    if (!eventId) return;
    const res = await apiFetch(`/api/events/${eventId}/expenses/${exp.id}`, { method: "DELETE" });
    if (!res.ok) return showNotice(res.data.error || "删除账单失败", true);
    applySnapshot(res.data, false);
    showNotice(`已删除账单「${exp.title}」`);
  }

  async function toggleTransfer(key, settled) {
    const eventId = state.snapshot?.event?.id;
    if (!eventId) return;
    const res = await apiFetch(`/api/events/${eventId}/transfers/toggle`, { method: "POST", body: { key, settled } });
    if (!res.ok) return showNotice(res.data.error || "更新结清状态失败", true);
    applySnapshot(res.data, false);
    showNotice(settled ? "✅ 已标记该笔转账为已结清" : "已恢复为待结清状态");
  }

  els.eventSelect.addEventListener("change", () => { if (els.eventSelect.value) switchEvent(els.eventSelect.value); });
  els.toggleNewEventBtn.addEventListener("click", () => {
    els.newEventForm.hidden = !els.newEventForm.hidden;
    if (!els.newEventForm.hidden) els.newEventTitle.focus();
  });
  els.cancelNewEventBtn.addEventListener("click", () => { els.newEventForm.hidden = true; els.newEventTitle.value = ""; });

  els.newEventForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = els.newEventTitle.value.trim();
    if (!title) return showNotice("请输入新拼局名称（1~50 字）", true);
    const res = await apiFetch("/api/events", { method: "POST", body: { title } });
    if (!res.ok) return showNotice(res.data.error || "创建拼局失败", true);
    els.newEventTitle.value = "";
    els.newEventForm.hidden = true;
    applySnapshot(res.data, true);
    showNotice(`✅ 已创建并进入拼局「${res.data.event.title}」`);
  });

  els.exportBtn.addEventListener("click", async () => {
    const eventId = state.snapshot?.event?.id;
    if (!eventId) return;
    const res = await apiFetch(`/api/events/${eventId}/export`);
    if (!res.ok) return showNotice(res.data.error || "导出账本备份失败", true);
    const url = URL.createObjectURL(new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json;charset=utf-8" }));
    const a = el("a", { href: url, download: `splitsnap-event-${eventId}.json` });
    document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showNotice("✅ 账本 JSON 备份已导出");
  });

  els.addMemberForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const eventId = state.snapshot?.event?.id;
    if (!eventId) return showNotice("请先选择或创建一个拼局", true);
    const name = els.memberNameInput.value.trim();
    if (!name) return showNotice("请输入成员昵称", true);
    const res = await apiFetch(`/api/events/${eventId}/members`, { method: "POST", body: { name } });
    if (!res.ok) {
      const msg = (res.status === 409 || res.data.code === "DUPLICATE_MEMBER")
        ? (res.data.error || "该成员昵称已存在，加个备注区分一下吧")
        : (res.data.error || "添加成员失败");
      return showNotice(msg, true);
    }
    els.memberNameInput.value = "";
    applySnapshot(res.data, false);
    showNotice(`✅ 已添加成员「${name}」`);
  });

  els.expensePayerSelect.addEventListener("change", () => { state.selectedPayerId = Number(els.expensePayerSelect.value) || null; });
  els.selectAllParticipantsBtn.addEventListener("click", () => { state.uncheckedIds.clear(); render(); });

  els.expenseForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.submittingExpense) return;
    const eventId = state.snapshot?.event?.id, members = state.snapshot?.members || [];
    if (!eventId || !members.length) return showNotice("请先在上方添加拼局成员", true);

    const title = els.expenseTitleInput.value.trim(), amountYuan = els.expenseAmountInput.value.trim();
    if (!title) return showNotice("请输入消费项目名称", true);
    if (!/^\d+(\.\d{1,2})?$/.test(amountYuan)) return showNotice("请输入有效金额（正数，最多两位小数，如 100 或 88.50）", true);
    const [yuanPart, centPart = ""] = amountYuan.split(".");
    const cents = Number(yuanPart) * 100 + Number(centPart.padEnd(2, "0"));
    if (cents < 1 || cents > 10_000_000) return showNotice("单笔金额需在 ¥0.01 至 ¥100,000.00 之间", true);

    const participantIds = members.filter((m) => !state.uncheckedIds.has(m.id)).map((m) => m.id);
    if (!participantIds.length) return showNotice("请至少勾选 1 位参与分摊的成员", true);
    const payerId = Number(els.expensePayerSelect.value);
    if (!payerId) return showNotice("请选择垫付成员", true);

    state.submittingExpense = true; els.expenseSubmitBtn.disabled = true;
    const res = await apiFetch(`/api/events/${eventId}/expenses`, {
      method: "POST", body: { title, amountYuan, payerId, participantIds, clientReqId: state.draftReqId }
    });
    state.submittingExpense = false; els.expenseSubmitBtn.disabled = false;
    if (!res.ok) return showNotice(res.data.error || "保存账单失败", true);
    els.expenseTitleInput.value = ""; els.expenseAmountInput.value = "";
    applySnapshot(res.data, true);
    showNotice(`✅ 已记一笔「${title}」¥${fmtYuan(cents)}`);
  });

  [els.toneTabStandard, els.toneTabPlayful].forEach((btn) => {
    btn.addEventListener("click", () => { state.tone = btn.dataset.tone; render(); });
  });

  els.copyWechatBtn.addEventListener("click", async () => {
    const text = els.wechatCopyPreview.textContent || "";
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = el("textarea", { value: text });
      document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    const orig = els.copyWechatBtn.textContent;
    els.copyWechatBtn.textContent = "✅ 已复制！";
    setTimeout(() => { els.copyWechatBtn.textContent = orig; }, 1600);
    showNotice("✅ 已复制微信群清账文案，可直接前往群聊粘贴！");
  });

  async function init() {
    const res = await apiFetch("/api/events");
    if (!res.ok) {
      els.currentEventTitle.textContent = "加载失败";
      return showNotice(res.data.error || "无法加载拼局数据，请刷新重试", true);
    }
    state.events = Array.isArray(res.data.events) ? res.data.events : [];
    if (res.data.activeEvent?.event) applySnapshot(res.data.activeEvent, true);
    else if (state.events.length > 0) await switchEvent(state.events[0].id);
    else { els.newEventForm.hidden = false; render(); }
  }

  init();
})();
