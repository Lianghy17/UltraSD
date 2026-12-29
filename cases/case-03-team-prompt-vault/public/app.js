(() => {
  'use strict';

  const TOKEN_KEY = 'pv_session_token';
  const TPL_LABELS = { xhs: '📕 小红书种草笔记', taobao: '🧡 淘宝高转化标题卖点', douyin: '🎵 抖音30秒口播脚本' };
  const state = {
    token: readToken(), user: null, templateId: 'xhs', history: [],
    currentCopy: '', lastTempPassword: '', lastReq: { sig: '', id: '', ts: 0 }
  };
  const $ = (id) => document.getElementById(id);

  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }
  function saveToken(tok) {
    state.token = tok || '';
    try {
      if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* ignore private storage error */ }
  }

  function makeClientReqId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      return 'req-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function resolveClientReqId(sig) {
    const now = Date.now();
    if (state.lastReq.sig === sig && now - state.lastReq.ts < 1500) return state.lastReq.id;
    const id = makeClientReqId();
    state.lastReq = { sig, id, ts: now };
    return id;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.add('hidden'), 2800);
  }

  async function copyText(text, successMsg) {
    if (!text) return showToast('暂无可复制内容');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return showToast(successMsg);
      }
    } catch { /* LAN HTTP fallback below */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    try { document.execCommand('copy'); showToast(successMsg); }
    catch { showToast('请手动选中复制'); }
    finally { document.body.removeChild(area); }
  }

  function formatApiError(status, data, isLogin) {
    const code = String((data && (data.code || data.error)) || '');
    if (code.includes('ACCOUNT_DISABLED') || (isLogin && status === 403)) return '该员工账号已被冻结停用，请联系管理员老周恢复';
    if (code.includes('QUOTA_EXCEEDED')) return '🛑 今日生成额度已达上限（防盗刷熔断生效），请联系老周或明日再试';
    if (code.includes('DUPLICATE_USER') || status === 409) return '该登录账号已存在，请更换其他用户名';
    if (status === 401) return isLogin ? '账号或口令错误，忘密码请联系老周一键重置临时口令' : '登录会话已失效或口令已重置，请重新登录';
    if (status === 429) return '请求过于频繁或今日额度已满，请稍后再试';
    if (data && typeof data.message === 'string' && data.message) return data.message;
    if (data && typeof data.error === 'string' && !/^[A-Z0-9_]+$/.test(data.error)) return data.error;
    return '操作未成功（状态码 ' + status + '）';
  }

  async function apiFetch(path, options = {}) {
    const headers = Object.assign({}, options.headers || {});
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    let body = options.body;
    if (body !== undefined && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const res = await fetch(path, { method: options.method || 'GET', headers, body });
    const raw = await res.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
    if (res.status === 401 && path !== '/api/auth/login') clearSessionUI('登录状态已失效或口令已被重置，请重新登录');
    return { ok: res.ok, status: res.status, data };
  }

  function normalizeGen(g, root) {
    const extra = root && typeof root === 'object' && !Array.isArray(root) ? root : null;
    const rawWarnings = Array.isArray(g.adLawWarnings)
      ? g.adLawWarnings
      : (Array.isArray(g.ad_law_warnings) ? g.ad_law_warnings : (extra && Array.isArray(extra.adLawWarnings) ? extra.adLawWarnings : []));
    return {
      id: g.id,
      templateId: g.templateId || g.template_id || 'xhs',
      productName: g.productName || g.product_name || '',
      sellingPoints: g.sellingPoints || g.selling_points || '',
      outputCopy: g.outputCopy || g.output_copy || '',
      createdAt: g.createdAt || g.created_at || '',
      adLawWarnings: rawWarnings,
      adLawNotice: g.adLawNotice || g.ad_law_notice || (extra && extra.adLawNotice) || null
    };
  }

  function renderAdLawBanner(warnings, notice) {
    const banner = $('adLawBanner');
    banner.replaceChildren();
    if (!Array.isArray(warnings) || warnings.length === 0) {
      banner.classList.add('hidden');
      return;
    }
    const baseNotice = notice || '检测到《广告法》高风险极限词，已自动替换为合规表述；机器替换不能替代人工终审，发布前请务必完成最终人工合规审核！';
    const fullNotice = /人工/.test(baseNotice) ? baseNotice : (baseNotice + '（发布前请务必完成最终人工合规审核！）');
    const title = el('div', 'ad-law-title', (fullNotice.startsWith('⚠️') ? '' : '⚠️ ') + fullNotice);
    const pairs = warnings
      .map((w) => '「' + (w.original || w.from || '') + '」→「' + (w.replacedWith || w.to || '') + '」')
      .join('、');
    banner.append(title, el('div', 'ad-law-pairs', '已自动替换：' + pairs));
    banner.classList.remove('hidden');
  }

  function updateQuotaUI(used, quota) {
    const u = Number(used || 0), q = Number(quota || 50);
    $('quotaBadge').textContent = '今日额度: ' + u + ' / ' + q;
    $('quotaBadge').classList.toggle('fused', u >= q);
  }

  function setErrorBox(id, msg) {
    $(id).textContent = msg || '';
    $(id).classList.toggle('hidden', !msg);
  }

  function clearSessionUI(notice) {
    saveToken('');
    state.user = null; state.history = []; state.currentCopy = '';
    ['userBar', 'workspacePanel', 'adminPanel', 'tempPwdBanner', 'adLawBanner'].forEach((id) => $(id).classList.add('hidden'));
    $('adLawBanner').replaceChildren();
    $('staffTableBody').replaceChildren();
    $('historyList').replaceChildren();
    $('loginPanel').classList.remove('hidden');
    setErrorBox('loginError', notice || '');
  }

  function selectTemplate(tplId) {
    state.templateId = TPL_LABELS[tplId] ? tplId : 'xhs';
    document.querySelectorAll('.tpl-btn').forEach((b) => b.classList.toggle('active', b.dataset.template === state.templateId));
  }

  function renderHistory() {
    const list = $('historyList');
    list.replaceChildren();
    $('historyCount').textContent = '共 ' + state.history.length + ' 条';
    if (!state.history.length) {
      return list.appendChild(el('div', 'muted-text', '暂无生成记录，输入商品信息即可生成第一篇爆款文案。'));
    }
    state.history.slice(0, 12).forEach((item) => {
      const card = el('button', 'history-item');
      card.type = 'button';
      const top = el('div', 'history-top');
      top.append(el('span', '', TPL_LABELS[item.templateId] || item.templateId), el('span', '', (item.createdAt || '').slice(5, 16).replace('T', ' ')));
      card.append(top, el('div', 'history-prod', item.productName), el('div', 'history-snippet', item.outputCopy));
      card.addEventListener('click', () => {
        selectTemplate(item.templateId);
        $('productNameInput').value = item.productName;
        if (item.sellingPoints) $('sellingPointsInput').value = item.sellingPoints;
        state.currentCopy = item.outputCopy;
        $('outputBox').textContent = item.outputCopy;
        $('outputMeta').textContent = (TPL_LABELS[item.templateId] || item.templateId) + ' · ' + item.productName;
        renderAdLawBanner(item.adLawWarnings, item.adLawNotice);
        showToast('已回填历史文案，可一键复制');
      });
      list.appendChild(card);
    });
  }

  function showTempPasswordBanner(label, tempPassword) {
    state.lastTempPassword = tempPassword;
    $('tempPwdLabel').textContent = '✅ ' + label + ' 临时口令：';
    $('tempPwdCode').textContent = tempPassword;
    $('tempPwdBanner').classList.remove('hidden');
  }

  async function loadAdminStaff() {
    if (!state.user || state.user.role !== 'admin') return;
    const { ok, data } = await apiFetch('/api/admin/staff');
    if (!ok || !Array.isArray(data.staff)) return;
    const tbody = $('staffTableBody');
    tbody.replaceChildren();
    data.staff.forEach((s) => {
      const tr = document.createElement('tr');
      const isActive = Boolean(s.active), used = Number(s.usedToday || 0), quota = Number(s.dailyQuota || 50);
      const fused = used >= quota, pct = Math.min(100, Math.round((used / Math.max(1, quota)) * 100));

      const tdUser = document.createElement('td');
      tdUser.append(el('strong', '', s.displayName || s.username), el('span', 'muted-text', ' @' + s.username + (s.role === 'admin' ? ' (管理员)' : '')));

      const tdUsage = document.createElement('td');
      const track = el('span', 'bar-track'), fill = el('span', 'bar-fill');
      fill.style.width = pct + '%';
      fill.style.background = fused ? '#dc2626' : (pct >= 75 ? '#f59e0b' : '#10b981');
      track.appendChild(fill);
      tdUsage.append(track, el('strong', '', used + ' / ' + quota));

      const tdStatus = document.createElement('td');
      tdStatus.appendChild(el('span', 'tag-pill ' + (isActive ? 'tag-ok' : 'tag-off'), isActive ? '正常启用' : '已冻结'));
      if (fused) tdStatus.appendChild(el('span', 'tag-pill tag-fuse', '额度已熔断'));

      const tdOps = document.createElement('td'), actions = el('div', 'row-actions');
      const resetBtn = el('button', 'btn btn-sm btn-reset', '🔑 一键重置临时口令');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', async () => {
        resetBtn.disabled = true;
        const res = await apiFetch('/api/admin/staff/' + encodeURIComponent(s.id) + '/reset-password', { method: 'POST', body: {} });
        resetBtn.disabled = false;
        if (!res.ok) return showToast(formatApiError(res.status, res.data, false));
        showTempPasswordBanner('已为 ' + (s.displayName || s.username) + ' 重置', res.data.tempPassword);
        copyText(res.data.tempPassword, '🔑 已重置并复制临时口令：' + res.data.tempPassword);
        loadAdminStaff();
      });

      const toggleBtn = el('button', 'btn btn-sm ' + (isActive ? 'btn-freeze' : 'btn-unfreeze'), isActive ? '冻结' : '启用');
      toggleBtn.type = 'button';
      if (s.id === state.user.id) { toggleBtn.disabled = true; toggleBtn.title = '不可冻结当前登录管理员'; }
      toggleBtn.addEventListener('click', async () => {
        toggleBtn.disabled = true;
        const res = await apiFetch('/api/admin/staff/' + encodeURIComponent(s.id) + '/toggle-active', { method: 'POST', body: { active: !isActive } });
        toggleBtn.disabled = false;
        if (!res.ok) return showToast(formatApiError(res.status, res.data, false));
        showToast(res.data.active ? '✅ 账号已恢复启用' : '🛑 账号已冻结，旧会话已强制下线');
        loadAdminStaff();
      });
      actions.append(resetBtn, toggleBtn);
      tdOps.appendChild(actions);
      tr.append(tdUser, tdUsage, tdStatus, tdOps);
      tbody.appendChild(tr);
    });
  }

  async function hydrateSession() {
    if (!state.token) return clearSessionUI('');
    const { ok, data } = await apiFetch('/api/me');
    if (!ok || !data.user) return;
    state.user = data.user;
    state.history = Array.isArray(data.history) ? data.history.map((g) => normalizeGen(g)) : [];
    $('loginPanel').classList.add('hidden');
    $('workspacePanel').classList.remove('hidden');
    $('userBar').classList.remove('hidden');
    const isAdmin = state.user.role === 'admin';
    $('userStatus').textContent = '👤 ' + (state.user.displayName || state.user.username) + (isAdmin ? ' · 老板管理员' : ' · 团队运营');
    $('adminPanel').classList.toggle('hidden', !isAdmin);
    $('adminJumpBtn').classList.toggle('hidden', !isAdmin);
    updateQuotaUI(state.user.usedToday, state.user.dailyQuota);
    renderHistory();
    if (isAdmin) await loadAdminStaff();
  }

  $('fillStaffBtn').addEventListener('click', () => {
    $('loginUsername').value = 'xiaochen';
    $('loginPassword').value = 'Chen-8888';
    setErrorBox('loginError', '');
    $('loginSubmitBtn').focus();
  });
  $('fillBossBtn').addEventListener('click', () => {
    $('loginUsername').value = 'laozhou';
    $('loginPassword').value = '';
    setErrorBox('loginError', '');
    $('loginPassword').focus();
    showToast('已填入老板账号 laozhou，请输入管理员口令');
  });

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    setErrorBox('loginError', '');
    const username = $('loginUsername').value.trim(), password = $('loginPassword').value;
    if (!username || !password) return setErrorBox('loginError', '请输入账号和登录口令');
    $('loginSubmitBtn').disabled = true;
    const { ok, status, data } = await apiFetch('/api/auth/login', { method: 'POST', body: { username, password } });
    $('loginSubmitBtn').disabled = false;
    if (!ok || !data.token) return setErrorBox('loginError', formatApiError(status, data, true));
    saveToken(data.token);
    $('loginPassword').value = '';
    await hydrateSession();
    showToast('欢迎回来，' + ((state.user && state.user.displayName) || username));
  });

  $('logoutBtn').addEventListener('click', async () => {
    if (state.token) { try { await apiFetch('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ } }
    clearSessionUI('');
    showToast('已安全退出登录');
  });
  $('adminJumpBtn').addEventListener('click', () => $('adminPanel').scrollIntoView({ behavior: 'smooth' }));
  document.querySelectorAll('.tpl-btn').forEach((btn) => btn.addEventListener('click', () => selectTemplate(btn.dataset.template)));

  $('generateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    setErrorBox('genError', '');
    const productName = $('productNameInput').value.trim(), sellingPoints = $('sellingPointsInput').value.trim();
    if (!productName || !sellingPoints) return setErrorBox('genError', '请填写商品名称与核心卖点');
    const clientReqId = resolveClientReqId(state.templateId + '|' + productName + '|' + sellingPoints);
    $('generateBtn').disabled = true;
    const { ok, status, data } = await apiFetch('/api/generate', {
      method: 'POST', body: { templateId: state.templateId, productName, sellingPoints, clientReqId }
    });
    $('generateBtn').disabled = false;
    if (!ok || !data.generation) return setErrorBox('genError', formatApiError(status, data, false));
    const gen = normalizeGen(data.generation, data);
    state.currentCopy = gen.outputCopy;
    $('outputBox').textContent = gen.outputCopy;
    $('outputMeta').textContent = (TPL_LABELS[gen.templateId] || gen.templateId) + ' · ' + gen.productName;
    renderAdLawBanner(gen.adLawWarnings, gen.adLawNotice);
    updateQuotaUI(data.usedToday, data.dailyQuota);
    state.history = [gen, ...state.history.filter((h) => h.id !== gen.id)];
    renderHistory();
    if (state.user && state.user.role === 'admin') loadAdminStaff();
    showToast(gen.adLawWarnings.length ? '⚠️ 文案已生成（已替换 ' + gen.adLawWarnings.length + ' 处极限词，请人工复核）' : '✨ 爆款文案已生成！');
  });

  $('copyOutputBtn').addEventListener('click', () => copyText(state.currentCopy || $('outputBox').textContent, '📋 文案已复制，可直接去发布！'));
  $('copyTempPwdBtn').addEventListener('click', () => copyText(state.lastTempPassword, '📋 临时口令已复制，可发给员工微信！'));

  $('addStaffForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = $('newStaffUsername').value.trim(), displayName = $('newStaffDisplayName').value.trim();
    if (!username || !displayName) return showToast('请填写新员工登录账号与姓名');
    $('addStaffBtn').disabled = true;
    const { ok, status, data } = await apiFetch('/api/admin/staff', { method: 'POST', body: { username, displayName } });
    $('addStaffBtn').disabled = false;
    if (!ok) return showToast(formatApiError(status, data, false));
    $('newStaffUsername').value = ''; $('newStaffDisplayName').value = '';
    showTempPasswordBanner('新开通员工 ' + displayName + ' (@' + username + ')', data.tempPassword);
    copyText(data.tempPassword, '➕ 已开通账号并复制初始口令：' + data.tempPassword);
    loadAdminStaff();
  });

  $('refreshStaffBtn').addEventListener('click', () => { loadAdminStaff(); showToast('🔄 团队额度状态已刷新'); });
  $('exportAuditBtn').addEventListener('click', async () => {
    $('exportAuditBtn').disabled = true;
    const { ok, status, data } = await apiFetch('/api/admin/export');
    $('exportAuditBtn').disabled = false;
    if (!ok) return showToast(formatApiError(status, data, false));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'prompt-vault-audit-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    showToast('📥 审计记录已导出（生成记录 ' + (Array.isArray(data.generations) ? data.generations.length : 0) + ' 条）');
  });

  apiFetch('/api/health').then(({ ok, data }) => {
    if (ok && data.ok) $('engineStatus').textContent = (data.engineMode === 'builtin-engine' ? '内置电商引擎已就绪' : '云端模型安全代理已就绪') + ' · 网页端零密钥暴露';
  }).catch(() => {});
  hydrateSession();
})();
