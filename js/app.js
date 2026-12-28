/**
 * 智账 · AI 智能体记账助手
 * 应用主控制器：状态持久化、视图路由、AI 解析工作流、账单 CRUD、CSV/JSON 导入导出、语音输入与多智能体对话
 */
(function (ZZ) {
  const STORAGE_KEYS = {
    txs: 'zhizhang_v2_transactions',
    budgets: 'zhizhang_v2_budgets',
    goals: 'zhizhang_v2_goals',
    aiConfig: 'zhizhang_v2_ai_config',
    theme: 'zhizhang_v2_theme'
  };

  const VIEW_TITLES = {
    dashboard: '财务总览',
    ledger: '账单明细',
    agents: 'AI 财务智能体',
    analytics: '统计与日历',
    budgets: '预算与心愿',
    settings: '系统与 AI 配置'
  };

  const state = {
    view: 'dashboard',
    monthKey: ZZ.formatDate(new Date()).slice(0, 7),
    transactions: [],
    budgets: ZZ.getEmptyBudgets(),
    goals: [],
    aiConfig: ZZ.getDefaultAIConfig(),
    theme: 'light',
    pendingParsedItems: [],
    selectedCalendarDate: null,
    agentReports: null,
    chatHistory: [],
    modalType: 'expense',
    lastDeletedTx: null
  };

  const { fmtMoney, escapeHtml } = ZZ.Charts;

  // ==================== 1. 持久化存储（纯净空白启动，绝不预置虚构账单） ====================
  function loadState() {
    try {
      // 清理旧版可能残留的演示缓存键，确保全新空白账本
      ['zhizhang_v1_transactions', 'zhizhang_v1_budgets', 'zhizhang_v1_goals'].forEach(k => localStorage.removeItem(k));

      const rawTxs = localStorage.getItem(STORAGE_KEYS.txs);
      if (rawTxs) {
        const parsed = JSON.parse(rawTxs);
        state.transactions = Array.isArray(parsed) ? parsed : [];
      } else {
        state.transactions = [];
      }

      const rawBudgets = localStorage.getItem(STORAGE_KEYS.budgets);
      if (rawBudgets) state.budgets = { ...ZZ.getEmptyBudgets(), ...JSON.parse(rawBudgets) };

      const rawGoals = localStorage.getItem(STORAGE_KEYS.goals);
      if (rawGoals) {
        const parsedGoals = JSON.parse(rawGoals);
        state.goals = Array.isArray(parsedGoals) ? parsedGoals : [];
      }

      const rawAi = localStorage.getItem(STORAGE_KEYS.aiConfig);
      if (rawAi) state.aiConfig = { ...ZZ.getDefaultAIConfig(), ...JSON.parse(rawAi) };

      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      if (savedTheme === 'dark' || savedTheme === 'light') state.theme = savedTheme;
    } catch (e) {
      state.transactions = [];
    }
    applyTheme();
  }

  function saveTransactions() {
    state.transactions.sort((a, b) => (b.date.localeCompare(a.date)) || ((b.createdAt || 0) - (a.createdAt || 0)));
    localStorage.setItem(STORAGE_KEYS.txs, JSON.stringify(state.transactions));
  }
  function saveBudgets() {
    localStorage.setItem(STORAGE_KEYS.budgets, JSON.stringify(state.budgets));
  }
  function saveGoals() {
    localStorage.setItem(STORAGE_KEYS.goals, JSON.stringify(state.goals));
  }
  function saveAiConfig() {
    localStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(state.aiConfig));
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
  }

  // ==================== 2. Toast 提示（支持撤销删除） ====================
  function showToast(message, undoCallback) {
    const stack = document.getElementById('toastStack');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${escapeHtml(message)}</span>`;
    if (typeof undoCallback === 'function') {
      const btn = document.createElement('button');
      btn.className = 'toast-undo';
      btn.textContent = '撤销';
      btn.addEventListener('click', () => {
        undoCallback();
        el.remove();
      });
      el.appendChild(btn);
    }
    stack.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, undoCallback ? 5500 : 3000);
  }

  // ==================== 3. 导航与月份切换 ====================
  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    state.view = viewName;
    document.getElementById('pageTitle').textContent = VIEW_TITLES[viewName];

    document.querySelectorAll('.view-section').forEach(sec => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    document.querySelectorAll('#desktopNav .nav-btn, #mobileNav button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    renderAll();
  }

  function shiftMonth(delta) {
    const [y, m] = state.monthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    state.monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    state.selectedCalendarDate = null;
    state.agentReports = null;
    renderAll();
  }

  function updateHeaderControls() {
    const [y, m] = state.monthKey.split('-').map(Number);
    document.getElementById('currentMonthLabel').textContent = `${y}年${m}月`;

    const isApi = state.aiConfig.mode === 'api' && !!state.aiConfig.apiKey;
    document.getElementById('engineStatusText').textContent = isApi
      ? `大模型 API · ${state.aiConfig.model || '已配置'}`
      : '本地智能引擎 · 离线可用';
    document.getElementById('aiEntryEngineHint').textContent = isApi
      ? `当前解析引擎：云端 ${state.aiConfig.model}（异常自动回退本地）`
      : '当前解析引擎：本地可解释 NLP 引擎（零延迟离线运行）';
  }

  // ==================== 4. 渲染总览视图 ====================
  function renderDashboard(metrics) {
    const momBadge = metrics.momChangePct === null
      ? `<span class="delta-badge neutral">无上月对照</span>`
      : `<span class="delta-badge ${metrics.momChangePct > 0 ? 'up' : 'down'}">环比 ${metrics.momChangePct > 0 ? '+' : ''}${metrics.momChangePct}%</span>`;

    const budgetPct = Math.min(100, Math.max(0, metrics.budgetUsagePct));
    const barClass = metrics.budgetUsagePct > 100 ? 'danger' : metrics.budgetUsagePct > 80 ? 'warn' : '';
    const remainText = metrics.monthlyBudget > 0
      ? (metrics.budgetRemaining >= 0
        ? `剩余 ¥${fmtMoney(metrics.budgetRemaining)}`
        : `已超支 ¥${fmtMoney(Math.abs(metrics.budgetRemaining))}`)
      : '未设置预算';

    document.getElementById('dashboardKpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-top"><span>本月总支出</span><span>${metrics.expenseCount} 笔</span></div>
        <div class="kpi-value expense num">¥${fmtMoney(metrics.totalExpense)}</div>
        <div class="kpi-foot"><span>日均 ¥${fmtMoney(metrics.dailyAvg)}</span>${momBadge}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>本月总收入</span><span>${metrics.incomeCount} 笔</span></div>
        <div class="kpi-value income num">+¥${fmtMoney(metrics.totalIncome)}</div>
        <div class="kpi-foot"><span>固定与兼职/奖助汇总</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>本月净结余</span><span>${metrics.totalIncome > 0 ? `储蓄率 ${metrics.savingsRate}%` : '暂无收入基准'}</span></div>
        <div class="kpi-value ${metrics.balance < 0 ? 'negative' : ''} num">${metrics.balance >= 0 ? '' : '-'}¥${fmtMoney(Math.abs(metrics.balance))}</div>
        <div class="kpi-foot"><span>${metrics.health.total !== null ? `财务健康度 ${metrics.health.total}/100（${metrics.health.grade}）` : '记入账单后自动评分'}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>月度预算执行</span><span class="num">${metrics.monthlyBudget > 0 ? `${metrics.budgetUsagePct}%` : '未设置'}</span></div>
        <div class="kpi-value num" style="font-size:21px">${remainText}</div>
        <div class="progress-track" style="margin:4px 0 6px">
          <div class="progress-fill ${barClass}" style="width:${budgetPct}%"></div>
        </div>
        <div class="kpi-foot"><span>${metrics.monthlyBudget > 0 ? `预算 ¥${Math.round(metrics.monthlyBudget)}` : '点击“预算与心愿”设置'}</span><span>${metrics.expenseCount > 0 ? `预测 ¥${Math.round(metrics.projectedMonthExpense)}` : '暂无预测'}</span></div>
      </div>
    `;

    // 实时 AI 洞察卡片
    const anomalyInsight = metrics.expenseCount === 0
      ? `记入消费后，风控预算师将自动运行 Z-Score 异常检测与月末消费趋势预测。`
      : (metrics.anomalies.length > 0
        ? `发现 ${metrics.anomalies.length} 笔显著离群支出，最高为【${escapeHtml(metrics.anomalies[0].note)}】¥${fmtMoney(metrics.anomalies[0].amount)}（Z=${metrics.anomalies[0].zScore}）。`
        : `Z-Score 统计审计显示本月消费波动平稳，未出现明显冲动大额离群支出。`);

    document.getElementById('dashboardInsights').innerHTML = `
      <div class="insight-card">
        <span class="insight-tag" style="background:var(--brand-soft);color:var(--brand-text)">恩格尔系数</span>
        <div class="insight-title num">${metrics.totalExpense > 0 ? `${metrics.engelStrict}% <span style="font-weight:500;font-size:12px;color:var(--text-muted)">(含饮品 ${metrics.engelWithDrink}%)</span>` : '--'}</div>
        <div class="insight-desc">${metrics.totalExpense > 0 ? (metrics.engelStrict > 55 ? '餐饮占比较高，可适当平衡外卖频次与食堂就餐比例。' : '餐饮支出占比处于校园健康区间，整体结构均衡。') : '暂无支出记录，记入首笔消费后自动测算恩格尔系数。'}</div>
      </div>
      <div class="insight-card">
        <span class="insight-tag" style="background:var(--ai-soft);color:var(--ai-accent)">拿铁因子 · 高频微消费</span>
        <div class="insight-title num">${metrics.expenseCount > 0 ? `¥${fmtMoney(metrics.latteTotal)} <span style="font-weight:500;font-size:12px;color:var(--text-muted)">(${metrics.latteCount} 笔)</span>` : '--'}</div>
        <div class="insight-desc">${metrics.expenseCount === 0 ? '自动追踪单笔≤¥30的饮品、零食与轻娱乐高频微消费累积效应。' : (metrics.latteCount > 0 ? `单笔≤¥30的饮品零食与轻娱乐累计 ¥${fmtMoney(metrics.latteTotal)}，按年折算约 ¥${Math.round(metrics.latteTotal * 12)}。` : '本月暂无高频小额微消费累积，消费习惯很克制！')}</div>
      </div>
      <div class="insight-card">
        <span class="insight-tag" style="background:var(--warn-soft);color:var(--warn)">风控异常与月末预测</span>
        <div class="insight-title num">${metrics.expenseCount > 0 ? `预计月末 ¥${fmtMoney(metrics.projectedMonthExpense)}` : '等待账单录入'}</div>
        <div class="insight-desc">${anomalyInsight}</div>
      </div>
    `;

    // 渲染图表
    const dailyBudget = metrics.monthlyBudget > 0 ? metrics.monthlyBudget / metrics.daysInMonth : 0;
    ZZ.Charts.renderDailyTrendChart(document.getElementById('dailyTrendChart'), metrics.dailySeries, dailyBudget);
    ZZ.Charts.renderDonutChart(document.getElementById('categoryDonutChart'), metrics.categoryBreakdown, metrics.totalExpense);

    // 渲染最近 6 笔账单
    const monthTxs = state.transactions.filter(t => t.date.startsWith(state.monthKey)).slice(0, 6);
    const anomIds = new Set(metrics.anomalies.map(a => a.id));
    const recentEl = document.getElementById('recentTxList');
    if (!monthTxs.length) {
      recentEl.innerHTML = `<div class="chart-empty" style="height:120px">本月暂无账单记录，在上方“AI 一句话记账”试试输入一笔消费吧！</div>`;
    } else {
      recentEl.innerHTML = monthTxs.map(tx => renderTxRowHtml(tx, anomIds.has(tx.id))).join('');
      bindTxRowActions(recentEl);
    }
  }

  function renderTxRowHtml(tx, isAnomaly) {
    const cat = ZZ.getCategory(tx.type, tx.category);
    const acc = ZZ.getAccount(tx.account);
    const tagsHtml = (tx.tags || []).map(tag => `<span class="mini-tag">#${escapeHtml(tag)}</span>`).join('');
    const aiBadge = tx.aiParsed ? `<span class="mini-tag ai">AI解析</span>` : '';
    const anomBadge = isAnomaly ? `<span class="mini-tag anomaly">异常大额</span>` : '';
    const sign = tx.type === 'income' ? '+' : '-';

    return `
      <div class="tx-row" data-id="${tx.id}">
        <div class="tx-icon" style="background:${cat.bg};color:${cat.color}">${cat.icon}</div>
        <div class="tx-main">
          <div class="tx-title-line">
            <span class="tx-note">${escapeHtml(tx.note)}</span>
            ${aiBadge}${anomBadge}
          </div>
          <div class="tx-meta">
            <span>${tx.date}</span>
            <span>· ${escapeHtml(cat.name)}</span>
            <span>· ${escapeHtml(acc.name)}</span>
            ${tagsHtml}
          </div>
        </div>
        <div class="tx-amount num ${tx.type}">${sign}¥${fmtMoney(tx.amount)}</div>
        <div class="tx-actions">
          <button type="button" class="tx-act-btn edit" data-id="${tx.id}" title="编辑">✎</button>
          <button type="button" class="tx-act-btn del" data-id="${tx.id}" title="删除">✕</button>
        </div>
      </div>
    `;
  }

  function bindTxRowActions(container) {
    container.querySelectorAll('.tx-act-btn.edit').forEach(btn => {
      btn.addEventListener('click', () => openTxModal(btn.dataset.id));
    });
    container.querySelectorAll('.tx-act-btn.del').forEach(btn => {
      btn.addEventListener('click', () => deleteTransaction(btn.dataset.id));
    });
  }

  // ==================== 5. AI 自然语言解析交互 ====================
  async function handleAIParse() {
    const inputEl = document.getElementById('aiQuickInput');
    const text = inputEl.value.trim();
    if (!text) {
      showToast('请先输入一句记账内容，或点击下方示例标签体验');
      inputEl.focus();
      return;
    }

    const btn = document.getElementById('aiParseBtn');
    btn.disabled = true;
    btn.innerHTML = `<span>AI 解析中...</span>`;

    try {
      const result = await ZZ.parseNaturalLanguage(text, state.aiConfig);
      state.pendingParsedItems = result.items || [];

      if (!state.pendingParsedItems.length) {
        showToast('未识别到有效金额，请补充数字金额（如“食堂吃面16元”）');
        document.getElementById('aiPreviewBox').classList.remove('open');
        return;
      }

      const titleEl = document.getElementById('aiPreviewTitle');
      const engineLabel = result.engine === 'api' ? `云端模型 ${result.model}` : '本地可解释 NLP 引擎';
      titleEl.textContent = `${engineLabel}已精准拆解出 ${state.pendingParsedItems.length} 笔账单（支持确认前微调）`;
      document.getElementById('aiPreviewNotice').textContent = result.fallbackNotice || '';

      renderAIPreviewList();
      document.getElementById('aiPreviewBox').classList.add('open');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/></svg><span>AI 智能解析</span>`;
    }
  }

  function renderAIPreviewList() {
    const container = document.getElementById('aiPreviewList');
    if (!state.pendingParsedItems.length) {
      document.getElementById('aiPreviewBox').classList.remove('open');
      return;
    }

    container.innerHTML = state.pendingParsedItems.map((item, idx) => {
      const catList = item.type === 'income' ? ZZ.INCOME_CATEGORIES : ZZ.EXPENSE_CATEGORIES;
      const catOpts = catList.map(c => `<option value="${c.id}" ${c.id === item.category ? 'selected' : ''}>${c.name}</option>`).join('');
      const accOpts = ZZ.ACCOUNTS.map(a => `<option value="${a.id}" ${a.id === item.account ? 'selected' : ''}>${a.name}</option>`).join('');
      const r = item.reasoning || {};

      return `
        <div class="preview-item" data-idx="${idx}">
          <div class="preview-grid">
            <select data-field="type">
              <option value="expense" ${item.type === 'expense' ? 'selected' : ''}>支出</option>
              <option value="income" ${item.type === 'income' ? 'selected' : ''}>收入</option>
            </select>
            <input type="date" data-field="date" value="${item.date}" />
            <select data-field="category">${catOpts}</select>
            <input type="number" step="0.01" min="0.01" data-field="amount" value="${item.amount}" class="num" />
            <input type="text" data-field="note" value="${escapeHtml(item.note)}" placeholder="备注说明" />
            <select data-field="account">${accOpts}</select>
            <button type="button" class="icon-btn preview-del-btn" data-idx="${idx}" title="移除此笔">✕</button>
          </div>
          <div class="reasoning-strip">
            <span class="trace-tag conf">AI 置信度 ${item.confidence || 90}%</span>
            ${r.dateTrace ? `<span class="trace-tag">${escapeHtml(r.dateTrace)}</span>` : ''}
            ${r.amountTrace ? `<span class="trace-tag">${escapeHtml(r.amountTrace)}</span>` : ''}
            ${r.categoryTrace ? `<span class="trace-tag">${escapeHtml(r.categoryTrace)}</span>` : ''}
            ${r.accountTrace ? `<span class="trace-tag">${escapeHtml(r.accountTrace)}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.preview-item').forEach(row => {
      const idx = Number(row.dataset.idx);
      row.querySelectorAll('[data-field]').forEach(input => {
        input.addEventListener('change', () => {
          const field = input.dataset.field;
          const item = state.pendingParsedItems[idx];
          if (!item) return;
          if (field === 'amount') {
            item.amount = Math.max(0.01, Number(parseFloat(input.value || 0).toFixed(2)));
          } else if (field === 'type') {
            item.type = input.value;
            item.category = item.type === 'income' ? ZZ.INCOME_CATEGORIES[0].id : ZZ.EXPENSE_CATEGORIES[0].id;
            renderAIPreviewList();
          } else {
            item[field] = input.value;
          }
        });
      });
    });

    container.querySelectorAll('.preview-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.pendingParsedItems.splice(Number(btn.dataset.idx), 1);
        renderAIPreviewList();
      });
    });
  }

  function confirmSaveParsedItems() {
    if (!state.pendingParsedItems.length) return;
    let added = 0;
    const savedDates = [];

    for (const draft of state.pendingParsedItems) {
      if (!draft.amount || draft.amount <= 0) continue;
      state.transactions.unshift({
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: draft.date,
        type: draft.type,
        category: draft.category,
        amount: Number(draft.amount.toFixed(2)),
        account: draft.account,
        note: draft.note.trim() || ZZ.getCategory(draft.type, draft.category).name,
        tags: draft.tags || [],
        aiParsed: true,
        createdAt: Date.now() + added
      });
      savedDates.push(draft.date);
      added++;
    }

    saveTransactions();
    state.pendingParsedItems = [];
    document.getElementById('aiPreviewBox').classList.remove('open');
    document.getElementById('aiQuickInput').value = '';

    // 若新记账日期不在当前所选月份，自动切到该月方便用户立刻看到入账结果
    if (savedDates.length && !savedDates.some(d => d.startsWith(state.monthKey))) {
      state.monthKey = savedDates[0].slice(0, 7);
    }
    state.agentReports = null;
    renderAll();
    showToast(`已成功记入 ${added} 笔 AI 智能解析账单！`);
  }

  // ==================== 6. 语音输入（Web Speech API） ====================
  function setupVoiceInput() {
    const btn = document.getElementById('voiceInputBtn');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      btn.addEventListener('click', () => {
        showToast('当前浏览器不支持原生 Web Speech 语音接口，建议在 Chrome / Edge 中体验语音记账，或直接文字输入。');
      });
      return;
    }

    let recognition = null;
    let listening = false;
    btn.addEventListener('click', () => {
      if (listening && recognition) {
        recognition.stop();
        return;
      }
      recognition = new SpeechRec();
      recognition.lang = 'zh-CN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        listening = true;
        btn.classList.add('recording');
        showToast('正在聆听，请说出消费内容（如“午饭吃面18元”）...');
      };
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          document.getElementById('aiQuickInput').value = transcript;
          handleAIParse();
        }
      };
      recognition.onerror = (e) => {
        showToast(`语音识别未成功（${e.error}），请改用文字输入`);
      };
      recognition.onend = () => {
        listening = false;
        btn.classList.remove('recording');
      };
      recognition.start();
    });
  }

  // ==================== 7. 账单明细视图 ====================
  function populateFilterDropdowns() {
    const catSel = document.getElementById('filterCategory');
    const currentVal = catSel.value;
    catSel.innerHTML = `<option value="all">全部分类</option>`
      + `<optgroup label="支出分类">`
      + ZZ.EXPENSE_CATEGORIES.map(c => `<option value="expense:${c.id}">${c.name}</option>`).join('')
      + `</optgroup><optgroup label="收入分类">`
      + ZZ.INCOME_CATEGORIES.map(c => `<option value="income:${c.id}">${c.name}</option>`).join('')
      + `</optgroup>`;
    catSel.value = currentVal || 'all';

    const accSel = document.getElementById('filterAccount');
    const curAcc = accSel.value;
    accSel.innerHTML = `<option value="all">全部账户</option>`
      + ZZ.ACCOUNTS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
    accSel.value = curAcc || 'all';
  }

  function renderLedger(metrics) {
    const q = document.getElementById('filterSearch').value.trim().toLowerCase();
    const typeF = document.getElementById('filterType').value;
    const catF = document.getElementById('filterCategory').value;
    const accF = document.getElementById('filterAccount').value;
    const flagF = document.getElementById('filterFlag').value;
    const anomIds = new Set(metrics.anomalies.map(a => a.id));

    const filtered = state.transactions.filter(t => {
      if (!t.date.startsWith(state.monthKey)) return false;
      if (typeF !== 'all' && t.type !== typeF) return false;
      if (catF !== 'all' && `${t.type}:${t.category}` !== catF) return false;
      if (accF !== 'all' && t.account !== accF) return false;
      if (flagF === 'ai' && !t.aiParsed) return false;
      if (flagF === 'anomaly' && !anomIds.has(t.id)) return false;
      if (q) {
        const hay = `${t.note} ${t.amount} ${(t.tags || []).join(' ')} ${ZZ.getCategory(t.type, t.category).name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const expSum = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const incSum = filtered.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    document.getElementById('ledgerSummaryText').textContent =
      `共匹配 ${filtered.length} 笔账单 · 支出 ¥${fmtMoney(expSum)} · 收入 ¥${fmtMoney(incSum)}`;

    const container = document.getElementById('ledgerListContainer');
    if (!filtered.length) {
      container.innerHTML = `<div class="chart-empty" style="height:160px">当前筛选条件下没有匹配账单</div>`;
      return;
    }

    // 按日期分组
    const groups = {};
    for (const tx of filtered) {
      if (!groups[tx.date]) groups[tx.date] = [];
      groups[tx.date].push(tx);
    }
    const dates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    container.innerHTML = dates.map(date => {
      const list = groups[date];
      const dayExp = list.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const dayInc = list.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      return `
        <div class="tx-day-group">
          <div class="tx-day-head">
            <strong class="num">${date}</strong>
            <div class="tx-day-totals num">
              ${dayExp > 0 ? `<span>支出 ¥${fmtMoney(dayExp)}</span>` : ''}
              ${dayInc > 0 ? `<span style="color:var(--income)">收入 +¥${fmtMoney(dayInc)}</span>` : ''}
            </div>
          </div>
          ${list.map(tx => renderTxRowHtml(tx, anomIds.has(tx.id))).join('')}
        </div>
      `;
    }).join('');

    bindTxRowActions(container);
  }

  // ==================== 8. AI 多智能体视图 ====================
  async function runMultiAgent(metrics) {
    const btn = document.getElementById('runMultiAgentBtn');
    const noticeEl = document.getElementById('multiAgentNotice');
    btn.disabled = true;
    btn.innerHTML = `<span>三位智能体协同分析中...</span>`;
    noticeEl.textContent = '';

    try {
      const res = await ZZ.runMultiAgentDiagnosis(metrics, state.aiConfig);
      state.agentReports = res;
      if (res.fallbackNotice) noticeEl.textContent = res.fallbackNotice;
      renderAgentCards();
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>重新联合会诊</span>`;
    }
  }

  function renderAgentCards(metrics) {
    if (!state.agentReports && metrics) {
      state.agentReports = {
        engine: 'local',
        reports: ['classifier', 'auditor', 'planner'].map(id => ({
          ...ZZ.buildLocalAgentReport(id, metrics),
          source: 'local'
        }))
      };
    }
    const grid = document.getElementById('agentCardsGrid');
    if (!state.agentReports) return;

    grid.innerHTML = state.agentReports.reports.map(rep => {
      const meta = ZZ.AGENTS[rep.agentId];
      const sourceTag = rep.source === 'api' ? `大模型 ${escapeHtml(rep.model || '')}` : '本地定量引擎';
      return `
        <div class="agent-card">
          <div class="agent-head">
            <div class="agent-avatar" style="background:${meta.bg};color:${meta.color}">${meta.name.slice(0, 1)}</div>
            <div style="flex:1;min-width:0">
              <div class="agent-name">${meta.name}</div>
              <div class="agent-role">${meta.role}</div>
            </div>
            <span class="mini-tag ai">${sourceTag}</span>
          </div>
          <div class="agent-report-box">
            <div class="agent-report-title">${escapeHtml(rep.title)}</div>
            <div class="agent-report-summary">${escapeHtml(rep.summary)}</div>
            <ul class="agent-bullets">
              ${(rep.bullets || []).map(b => `<li>${escapeHtml(b)}</li>`).join('')}
            </ul>
            ${rep.metrics && rep.metrics.length ? `
              <div class="agent-metrics-row">
                ${rep.metrics.map(m => `<span class="agent-metric-chip">${escapeHtml(m.label)}<strong class="num">${escapeHtml(m.value)}</strong></span>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderChatMessages() {
    const box = document.getElementById('agentChatMessages');
    if (!state.chatHistory.length) {
      state.chatHistory.push({
        role: 'bot',
        agentId: 'planner',
        text: '你好！我们是「智账」多智能体财务协作小组（账目解析官 / 风控预算师 / 省钱规划师）。\n你可以点击上方快捷提问，或直接问我任何关于你当前账本的问题！'
      });
    }
    box.innerHTML = state.chatHistory.map(msg => {
      if (msg.role === 'user') {
        return `<div class="chat-msg user">${escapeHtml(msg.text)}</div>`;
      }
      const meta = ZZ.AGENTS[msg.agentId] || ZZ.AGENTS.planner;
      return `
        <div class="chat-msg bot">
          <div class="chat-sender" style="color:${meta.color}">
            <span>● ${meta.name}</span>
            <span style="font-weight:500;color:var(--text-muted)">(${meta.role}${msg.engine === 'api' ? ` · ${escapeHtml(msg.model)}` : ''})</span>
          </div>
          <div>${escapeHtml(msg.text)}</div>
        </div>
      `;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  async function handleSendAgentChat(presetQuestion) {
    const inputEl = document.getElementById('agentChatInput');
    const q = (presetQuestion || inputEl.value).trim();
    if (!q) return;
    inputEl.value = '';

    state.chatHistory.push({ role: 'user', text: q });
    renderChatMessages();

    const preferred = document.getElementById('agentSelect').value;
    const metrics = ZZ.analyzeFinances(state.transactions, state.budgets, state.goals, state.monthKey);
    const sendBtn = document.getElementById('agentChatSendBtn');
    sendBtn.disabled = true;
    sendBtn.textContent = '思考中...';

    try {
      const reply = await ZZ.askAgent(q, preferred, metrics, state.aiConfig);
      state.chatHistory.push({
        role: 'bot',
        agentId: reply.agentId,
        text: reply.text,
        engine: reply.engine,
        model: reply.model
      });
      renderChatMessages();
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = '发送';
    }
  }

  // ==================== 9. 统计与消费热力日历视图 ====================
  function renderAnalytics(metrics) {
    ZZ.Charts.renderHealthGauge(document.getElementById('healthGaugeContainer'), metrics.health);
    ZZ.Charts.renderMonthlyCompareChart(document.getElementById('monthlyCompareChart'), metrics.sixMonths);
    ZZ.Charts.renderSpendingCalendar(
      document.getElementById('spendingCalendarContainer'),
      state.monthKey,
      metrics.dailySeries,
      state.selectedCalendarDate,
      (dateStr) => {
        state.selectedCalendarDate = state.selectedCalendarDate === dateStr ? null : dateStr;
        renderAnalytics(metrics);
      }
    );

    const detailTitle = document.getElementById('calendarDetailTitle');
    const detailSub = document.getElementById('calendarDetailSub');
    const clearBtn = document.getElementById('clearCalendarDayBtn');
    const body = document.getElementById('calendarDetailBody');
    const anomIds = new Set(metrics.anomalies.map(a => a.id));

    if (state.selectedCalendarDate) {
      const dayTxs = state.transactions.filter(t => t.date === state.selectedCalendarDate);
      detailTitle.textContent = `${state.selectedCalendarDate} 账单透视`;
      detailSub.textContent = `当日共 ${dayTxs.length} 笔记录`;
      clearBtn.style.display = 'inline-flex';
      if (!dayTxs.length) {
        body.innerHTML = `<div class="chart-empty" style="height:150px">当天无消费记录，成功实现“零消费日”！</div>`;
      } else {
        body.innerHTML = dayTxs.map(tx => renderTxRowHtml(tx, anomIds.has(tx.id))).join('');
        bindTxRowActions(body);
      }
    } else {
      detailTitle.textContent = '单笔支出 Top 5 & 支付渠道分布';
      detailSub.textContent = '点击左侧日历任意日期可查看单日账单明细';
      clearBtn.style.display = 'none';

      const topHtml = metrics.topExpenses.length
        ? metrics.topExpenses.map((tx, i) => {
            const cat = ZZ.getCategory('expense', tx.category);
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-subtle);gap:10px">
                <div style="display:flex;align-items:center;gap:9px;min-width:0">
                  <span style="width:20px;height:20px;border-radius:6px;background:var(--bg-subtle);font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center">${i + 1}</span>
                  <div style="min-width:0">
                    <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(tx.note)}</div>
                    <div style="font-size:11.5px;color:var(--text-muted)">${tx.date} · ${cat.name}</div>
                  </div>
                </div>
                <strong class="num">¥${fmtMoney(tx.amount)}</strong>
              </div>
            `;
          }).join('')
        : `<div class="card-sub">本月暂无支出记录</div>`;

      const accHtml = metrics.accountBreakdown.length
        ? metrics.accountBreakdown.map(a => `
            <div style="margin-top:10px">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px">
                <span>${a.name}</span>
                <span class="num">¥${fmtMoney(a.amount)} (${a.pct.toFixed(1)}%)</span>
              </div>
              <div class="progress-track sm">
                <div class="progress-fill" style="width:${a.pct}%;background:${a.color}"></div>
              </div>
            </div>
          `).join('')
        : '';

      body.innerHTML = `
        <div style="margin-bottom:16px">${topHtml}</div>
        ${accHtml ? `<div style="font-weight:700;font-size:13.5px;margin-top:14px">支出渠道构成</div>${accHtml}` : ''}
      `;
    }
  }

  // ==================== 10. 预算与存钱心愿视图 ====================
  function renderBudgets(metrics) {
    document.getElementById('monthlyBudgetInput').value = state.budgets.monthlyTotal || 0;
    const pct = Math.min(100, Math.max(0, metrics.budgetUsagePct));
    const barCls = metrics.budgetUsagePct > 100 ? 'danger' : metrics.budgetUsagePct > 80 ? 'warn' : '';

    document.getElementById('totalBudgetOverview').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <div>已支出 <strong class="num" style="font-size:20px">¥${fmtMoney(metrics.totalExpense)}</strong> / 预算 <span class="num">¥${fmtMoney(metrics.monthlyBudget)}</span></div>
        <div class="num" style="font-weight:700;color:${metrics.budgetRemaining < 0 ? 'var(--expense)' : 'var(--brand-text)'}">
          ${metrics.budgetRemaining >= 0 ? `剩余可用 ¥${fmtMoney(metrics.budgetRemaining)}` : `已超支 ¥${fmtMoney(Math.abs(metrics.budgetRemaining))}`}（${metrics.budgetUsagePct}%）
        </div>
      </div>
      <div class="progress-track" style="height:11px">
        <div class="progress-fill ${barCls}" style="width:${pct}%"></div>
      </div>
    `;

    const spentByCat = {};
    for (const c of metrics.categoryBreakdown) spentByCat[c.id] = c.amount;

    const budgetCats = ZZ.EXPENSE_CATEGORIES.filter(c => c.id !== 'other');
    const listEl = document.getElementById('categoryBudgetList');
    listEl.innerHTML = budgetCats.map(cat => {
      const budgetVal = (state.budgets.categories && state.budgets.categories[cat.id]) || 0;
      const spent = spentByCat[cat.id] || 0;
      const ratio = budgetVal > 0 ? (spent / budgetVal) * 100 : 0;
      const cls = ratio > 100 ? 'danger' : ratio > 80 ? 'warn' : '';
      return `
        <div class="budget-item">
          <div class="budget-item-top">
            <div class="budget-cat-label">
              <span class="legend-dot" style="background:${cat.color}"></span>
              <span>${cat.name}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;font-size:12px">
              <span style="color:var(--text-muted)">上限 ¥</span>
              <input type="number" min="0" step="20" class="budget-edit-input cat-budget-input" data-cat="${cat.id}" value="${budgetVal}" />
            </div>
          </div>
          <div class="progress-track sm" style="margin-bottom:6px">
            <div class="progress-fill ${cls}" style="width:${Math.min(100, ratio)}%"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted)">
            <span class="num">已花 ¥${fmtMoney(spent)}</span>
            <span class="num" style="color:${ratio > 100 ? 'var(--expense)' : 'inherit'}">${budgetVal > 0 ? `${ratio.toFixed(0)}%` : '未设上限'}</span>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.cat-budget-input').forEach(inp => {
      inp.addEventListener('change', () => {
        const catId = inp.dataset.cat;
        const val = Math.max(0, Number(inp.value) || 0);
        state.budgets.categories = state.budgets.categories || {};
        state.budgets.categories[catId] = val;
        saveBudgets();
        renderAll();
        showToast(`已更新【${ZZ.getCategory('expense', catId).name}】月度预算为 ¥${val}`);
      });
    });

    // 心愿单
    const goalsEl = document.getElementById('goalsListContainer');
    if (!state.goals.length) {
      goalsEl.innerHTML = `<div class="chart-empty" style="height:140px">暂无存钱心愿，点击右上角创建一个目标吧！</div>`;
    } else {
      goalsEl.innerHTML = state.goals.map(g => {
        const pctG = g.target > 0 ? Math.min(100, (g.saved / g.target) * 100) : 0;
        const remain = Math.max(0, g.target - g.saved);
        return `
          <div class="goal-card">
            <div class="goal-top">
              <div>
                <strong>${escapeHtml(g.name)}</strong>
                <div style="font-size:12px;color:var(--text-muted)">目标日：${g.deadline} · 还差 ¥${fmtMoney(remain)}</div>
              </div>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-secondary btn-sm goal-add-btn" data-id="${g.id}">+ 存一笔</button>
                <button type="button" class="icon-btn goal-del-btn" data-id="${g.id}" style="width:30px;height:30px" title="删除">✕</button>
              </div>
            </div>
            <div class="progress-track" style="margin-bottom:6px">
              <div class="progress-fill" style="width:${pctG}%;background:${g.color || 'var(--brand)'}"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted)">
              <span class="num">已存 ¥${fmtMoney(g.saved)}</span>
              <span class="num">目标 ¥${fmtMoney(g.target)}（${pctG.toFixed(1)}%）</span>
            </div>
          </div>
        `;
      }).join('');

      goalsEl.querySelectorAll('.goal-add-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const g = state.goals.find(x => x.id === btn.dataset.id);
          if (!g) return;
          const raw = prompt(`向【${g.name}】存入多少元？`, '100');
          const val = parseFloat(raw);
          if (!isNaN(val) && val > 0) {
            g.saved = Number((g.saved + val).toFixed(2));
            saveGoals();
            renderAll();
            showToast(`已向【${g.name}】存入 ¥${fmtMoney(val)}！`);
          }
        });
      });

      goalsEl.querySelectorAll('.goal-del-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.goals = state.goals.filter(x => x.id !== btn.dataset.id);
          saveGoals();
          renderAll();
          showToast('已删除该存钱心愿');
        });
      });
    }
  }

  // ==================== 11. 设置与导入导出 ====================
  function syncSettingsForm() {
    const presetSel = document.getElementById('aiProviderPreset');
    if (!presetSel.options.length) {
      presetSel.innerHTML = Object.entries(ZZ.API_PRESETS)
        .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    }
    document.getElementById('aiModeSelect').value = state.aiConfig.mode || 'local';
    presetSel.value = state.aiConfig.provider || 'deepseek';
    document.getElementById('aiBaseUrlInput').value = state.aiConfig.baseUrl || '';
    document.getElementById('aiModelInput').value = state.aiConfig.model || '';
    document.getElementById('aiApiKeyInput').value = state.aiConfig.apiKey || '';
    document.getElementById('aiAnonymizeCheck').checked = state.aiConfig.anonymize !== false;
  }

  function exportCSV(list, filename) {
    const headers = ['日期', '类型', '分类', '金额', '账户', '备注', '标签'];
    const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = list.map(t => [
      t.date,
      t.type === 'income' ? '收入' : '支出',
      ZZ.getCategory(t.type, t.category).name,
      t.amount.toFixed(2),
      ZZ.getAccount(t.account).name,
      t.note,
      (t.tags || []).join(';')
    ].map(csvCell).join(','));

    const bom = '\uFEFF';
    const blob = new Blob([bom + [headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, filename);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseCSVLine(line) {
    const res = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { res.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
    }
    res.push(cur.trim());
    return res;
  }

  function handleImportCSV(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        showToast('CSV 文件为空或格式不正确');
        return;
      }
      const header = parseCSVLine(lines[0]);
      const idxDate = header.findIndex(h => /日期|时间|date/i.test(h));
      const idxType = header.findIndex(h => /类型|收支|type/i.test(h));
      const idxCat = header.findIndex(h => /分类|类别|category/i.test(h));
      const idxAmt = header.findIndex(h => /金额|amount|价格/i.test(h));
      const idxAcc = header.findIndex(h => /账户|方式|支付|account/i.test(h));
      const idxNote = header.findIndex(h => /备注|说明|商品|摘要|note/i.test(h));
      const idxTags = header.findIndex(h => /标签|tag/i.test(h));

      if (idxAmt === -1) {
        showToast('未在表头找到“金额”列，请参考 data/csv-template.csv 表头格式');
        return;
      }

      let imported = 0;
      let latestMonth = null;
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        const amtStr = (cols[idxAmt] || '').replace(/[¥￥,\s]/g, '');
        const amount = Math.abs(parseFloat(amtStr));
        if (isNaN(amount) || amount <= 0) continue;

        const rawDate = idxDate >= 0 ? cols[idxDate] : '';
        const dateMatch = rawDate.match(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
        const date = dateMatch
          ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`
          : ZZ.formatDate(new Date());

        const rawType = idxType >= 0 ? cols[idxType] : '';
        const note = (idxNote >= 0 ? cols[idxNote] : '') || (idxCat >= 0 ? cols[idxCat] : '导入账单');
        const type = /收入|income/i.test(rawType) ? 'income' : (/支出|expense/i.test(rawType) ? 'expense' : 'expense');

        // 优先匹配已有分类名称，未匹配则用本地 AI 语义解析补全分类
        const catPool = type === 'income' ? ZZ.INCOME_CATEGORIES : ZZ.EXPENSE_CATEGORIES;
        const rawCat = idxCat >= 0 ? cols[idxCat] : '';
        let catObj = catPool.find(c => c.name === rawCat || c.id === rawCat);
        let aiCategorized = false;
        if (!catObj) {
          const parsed = ZZ.parseLocally(`${note} ${amount}元`);
          const aiCat = parsed.items[0]?.category;
          catObj = ZZ.getCategory(type, aiCat);
          aiCategorized = true;
        }

        const rawAcc = idxAcc >= 0 ? cols[idxAcc] : '';
        const accObj = ZZ.ACCOUNTS.find(a => a.name === rawAcc || a.keywords.some(k => rawAcc.includes(k))) || ZZ.ACCOUNTS[0];
        const tags = idxTags >= 0 && cols[idxTags] ? cols[idxTags].split(/[;；,，]/).filter(Boolean) : [];
        if (aiCategorized && !tags.includes('AI自动归类')) tags.push('AI自动归类');

        state.transactions.unshift({
          id: `tx_csv_${Date.now()}_${i}`,
          date,
          type,
          category: catObj.id,
          amount: Number(amount.toFixed(2)),
          account: accObj.id,
          note: note.slice(0, 60),
          tags,
          aiParsed: aiCategorized,
          createdAt: Date.now() + i
        });
        latestMonth = date.slice(0, 7);
        imported++;
      }

      if (imported > 0) {
        saveTransactions();
        if (latestMonth) state.monthKey = latestMonth;
        state.agentReports = null;
        renderAll();
        showToast(`成功导入 ${imported} 笔 CSV 账单，已自动更新图表与统计！`);
      } else {
        showToast('未解析到可导入的有效账单行');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // ==================== 12. 手动账单弹窗 & 删除 ====================
  function populateModalCategories(type, selectedId) {
    const sel = document.getElementById('txCategorySelect');
    const list = type === 'income' ? ZZ.INCOME_CATEGORIES : ZZ.EXPENSE_CATEGORIES;
    sel.innerHTML = list.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    sel.value = selectedId && list.some(c => c.id === selectedId) ? selectedId : list[0].id;

    const accSel = document.getElementById('txAccountSelect');
    if (!accSel.options.length) {
      accSel.innerHTML = ZZ.ACCOUNTS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
    }
  }

  function setModalType(type, selectedCat) {
    state.modalType = type;
    document.getElementById('txTypeExpenseBtn').classList.toggle('active', type === 'expense');
    document.getElementById('txTypeIncomeBtn').classList.toggle('active', type === 'income');
    populateModalCategories(type, selectedCat);
  }

  function openTxModal(editId) {
    const modal = document.getElementById('txModal');
    const title = document.getElementById('txModalTitle');
    if (editId) {
      const tx = state.transactions.find(t => t.id === editId);
      if (!tx) return;
      title.textContent = '编辑账单';
      document.getElementById('txEditId').value = tx.id;
      setModalType(tx.type, tx.category);
      document.getElementById('txAmountInput').value = tx.amount;
      document.getElementById('txDateInput').value = tx.date;
      document.getElementById('txAccountSelect').value = tx.account;
      document.getElementById('txNoteInput').value = tx.note;
      document.getElementById('txTagsInput').value = (tx.tags || []).join(', ');
    } else {
      title.textContent = '手动记一笔';
      document.getElementById('txEditId').value = '';
      setModalType('expense');
      document.getElementById('txAmountInput').value = '';
      document.getElementById('txDateInput').value = ZZ.formatDate(new Date());
      document.getElementById('txAccountSelect').value = 'wechat';
      document.getElementById('txNoteInput').value = '';
      document.getElementById('txTagsInput').value = '';
    }
    modal.classList.add('open');
    document.getElementById('txAmountInput').focus();
  }

  function closeTxModal() {
    document.getElementById('txModal').classList.remove('open');
  }

  function deleteTransaction(id) {
    const idx = state.transactions.findIndex(t => t.id === id);
    if (idx === -1) return;
    const [removed] = state.transactions.splice(idx, 1);
    saveTransactions();
    state.agentReports = null;
    renderAll();

    showToast(`已删除“${removed.note}”（¥${fmtMoney(removed.amount)}）`, () => {
      state.transactions.push(removed);
      saveTransactions();
      state.agentReports = null;
      renderAll();
      showToast('已恢复该笔账单');
    });
  }

  // ==================== 13. 统一渲染调度 ====================
  function renderAll() {
    updateHeaderControls();
    const metrics = ZZ.analyzeFinances(state.transactions, state.budgets, state.goals, state.monthKey);

    if (state.view === 'dashboard') renderDashboard(metrics);
    else if (state.view === 'ledger') renderLedger(metrics);
    else if (state.view === 'agents') {
      renderAgentCards(metrics);
      renderChatMessages();
    } else if (state.view === 'analytics') renderAnalytics(metrics);
    else if (state.view === 'budgets') renderBudgets(metrics);
    else if (state.view === 'settings') syncSettingsForm();
  }

  // ==================== 14. 事件绑定与初始化 ====================
  function bindEvents() {
    // 导航切换
    document.querySelectorAll('#desktopNav .nav-btn, #mobileNav button').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('goToLedgerBtn').addEventListener('click', () => switchView('ledger'));
    document.getElementById('engineStatusPill').addEventListener('click', () => switchView('settings'));

    // 月份切换 & 主题切换
    document.getElementById('prevMonthBtn').addEventListener('click', () => shiftMonth(-1));
    document.getElementById('nextMonthBtn').addEventListener('click', () => shiftMonth(1));
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      renderAll();
    });

    // AI 一句话记账
    document.getElementById('aiParseBtn').addEventListener('click', handleAIParse);
    document.getElementById('aiQuickInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleAIParse();
    });
    document.querySelectorAll('.chip-btn[data-sample]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('aiQuickInput').value = btn.dataset.sample;
        handleAIParse();
      });
    });
    document.getElementById('aiCancelPreviewBtn').addEventListener('click', () => {
      state.pendingParsedItems = [];
      document.getElementById('aiPreviewBox').classList.remove('open');
    });
    document.getElementById('aiConfirmSaveBtn').addEventListener('click', confirmSaveParsedItems);
    setupVoiceInput();

    // 手动记账弹窗
    document.getElementById('openManualAddBtn').addEventListener('click', () => openTxModal(null));
    document.getElementById('ledgerAddBtn').addEventListener('click', () => openTxModal(null));
    document.getElementById('closeTxModalBtn').addEventListener('click', closeTxModal);
    document.getElementById('cancelTxModalBtn').addEventListener('click', closeTxModal);
    document.getElementById('txTypeExpenseBtn').addEventListener('click', () => setModalType('expense'));
    document.getElementById('txTypeIncomeBtn').addEventListener('click', () => setModalType('income'));
    document.getElementById('txModal').addEventListener('click', (e) => {
      if (e.target.id === 'txModal') closeTxModal();
    });

    document.getElementById('txForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = document.getElementById('txEditId').value;
      const amount = Number(parseFloat(document.getElementById('txAmountInput').value).toFixed(2));
      if (isNaN(amount) || amount <= 0) {
        showToast('请输入大于 0 的金额');
        return;
      }
      const date = document.getElementById('txDateInput').value;
      const category = document.getElementById('txCategorySelect').value;
      const account = document.getElementById('txAccountSelect').value;
      const note = document.getElementById('txNoteInput').value.trim();
      const tags = document.getElementById('txTagsInput').value
        .split(/[,，;；\s]+/).map(s => s.trim()).filter(Boolean);

      if (editId) {
        const tx = state.transactions.find(t => t.id === editId);
        if (tx) {
          Object.assign(tx, { type: state.modalType, amount, date, category, account, note, tags });
        }
        showToast('账单已更新');
      } else {
        state.transactions.unshift({
          id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date,
          type: state.modalType,
          category,
          amount,
          account,
          note,
          tags,
          aiParsed: false,
          createdAt: Date.now()
        });
        if (!date.startsWith(state.monthKey)) state.monthKey = date.slice(0, 7);
        showToast('已记入新账单');
      }

      saveTransactions();
      state.agentReports = null;
      closeTxModal();
      renderAll();
    });

    // 账单筛选与导出
    ['filterSearch', 'filterType', 'filterCategory', 'filterAccount', 'filterFlag'].forEach(id => {
      document.getElementById(id).addEventListener('input', () => renderAll());
      document.getElementById(id).addEventListener('change', () => renderAll());
    });
    document.getElementById('ledgerExportCsvBtn').addEventListener('click', () => {
      const monthList = state.transactions.filter(t => t.date.startsWith(state.monthKey));
      exportCSV(monthList, `智账_${state.monthKey}_账单明细.csv`);
      showToast(`已导出 ${state.monthKey} 共 ${monthList.length} 笔 CSV 账单`);
    });

    // 多智能体会诊与对话
    document.getElementById('runMultiAgentBtn').addEventListener('click', () => {
      const metrics = ZZ.analyzeFinances(state.transactions, state.budgets, state.goals, state.monthKey);
      runMultiAgent(metrics);
    });
    document.getElementById('agentChatSendBtn').addEventListener('click', () => handleSendAgentChat());
    document.getElementById('agentChatInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSendAgentChat();
    });
    document.querySelectorAll('.chat-q-chip').forEach(btn => {
      btn.addEventListener('click', () => handleSendAgentChat(btn.dataset.q));
    });

    // 日历返回排行
    document.getElementById('clearCalendarDayBtn').addEventListener('click', () => {
      state.selectedCalendarDate = null;
      renderAll();
    });

    // 预算与心愿
    document.getElementById('saveTotalBudgetBtn').addEventListener('click', () => {
      const val = Math.max(0, Number(document.getElementById('monthlyBudgetInput').value) || 0);
      state.budgets.monthlyTotal = val;
      saveBudgets();
      state.agentReports = null;
      renderAll();
      showToast(`月度总预算已更新为 ¥${val}`);
    });

    document.getElementById('openGoalModalBtn').addEventListener('click', () => {
      document.getElementById('goalForm').reset();
      const d = new Date();
      d.setMonth(d.getMonth() + 3);
      document.getElementById('goalDeadlineInput').value = ZZ.formatDate(d);
      document.getElementById('goalModal').classList.add('open');
    });
    const closeGoalModal = () => document.getElementById('goalModal').classList.remove('open');
    document.getElementById('closeGoalModalBtn').addEventListener('click', closeGoalModal);
    document.getElementById('cancelGoalModalBtn').addEventListener('click', closeGoalModal);
    document.getElementById('goalModal').addEventListener('click', (e) => {
      if (e.target.id === 'goalModal') closeGoalModal();
    });
    document.getElementById('goalForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('goalNameInput').value.trim();
      const target = Number(document.getElementById('goalTargetInput').value) || 0;
      const saved = Number(document.getElementById('goalSavedInput').value) || 0;
      const deadline = document.getElementById('goalDeadlineInput').value;
      if (!name || target <= 0) return;
      const colors = ['#0F766E', '#4F46E5', '#0EA5E9', '#D97706', '#EC4899'];
      state.goals.push({
        id: `goal_${Date.now()}`,
        name,
        target,
        saved,
        deadline,
        color: colors[state.goals.length % colors.length]
      });
      saveGoals();
      closeGoalModal();
      renderAll();
      showToast(`已创建存钱心愿【${name}】`);
    });

    // 设置：AI 模型配置
    document.getElementById('aiProviderPreset').addEventListener('change', (e) => {
      const preset = ZZ.API_PRESETS[e.target.value];
      if (preset && e.target.value !== 'custom') {
        document.getElementById('aiBaseUrlInput').value = preset.baseUrl;
        document.getElementById('aiModelInput').value = preset.model;
      }
    });

    document.getElementById('saveAiConfigBtn').addEventListener('click', () => {
      state.aiConfig = {
        mode: document.getElementById('aiModeSelect').value,
        provider: document.getElementById('aiProviderPreset').value,
        baseUrl: document.getElementById('aiBaseUrlInput').value.trim(),
        model: document.getElementById('aiModelInput').value.trim(),
        apiKey: document.getElementById('aiApiKeyInput').value.trim(),
        anonymize: document.getElementById('aiAnonymizeCheck').checked
      };
      saveAiConfig();
      state.agentReports = null;
      updateHeaderControls();
      document.getElementById('aiConfigStatus').textContent = '配置已安全保存至浏览器本地。';
      showToast('AI 引擎配置已保存');
    });

    document.getElementById('testAiApiBtn').addEventListener('click', async () => {
      const tempCfg = {
        baseUrl: document.getElementById('aiBaseUrlInput').value.trim(),
        model: document.getElementById('aiModelInput').value.trim(),
        apiKey: document.getElementById('aiApiKeyInput').value.trim()
      };
      const statusEl = document.getElementById('aiConfigStatus');
      statusEl.textContent = '正在测试云端大模型 API 连通性...';
      try {
        const reply = await ZZ.testAPIConnection(tempCfg);
        statusEl.textContent = `连接成功！模型响应：${reply}`;
        showToast('大模型 API 连通性测试通过！');
      } catch (err) {
        statusEl.textContent = `测试失败：${err.message}`;
      }
    });

    // 数据导入导出与重置
    document.getElementById('exportAllCsvBtn').addEventListener('click', () => {
      exportCSV(state.transactions, `智账_全部账单_${ZZ.formatDate(new Date())}.csv`);
      showToast(`已导出全部 ${state.transactions.length} 笔账单`);
    });

    document.getElementById('importCsvInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleImportCSV(file);
      e.target.value = '';
    });

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      const payload = {
        app: '智账 AI Ledger',
        exportedAt: new Date().toISOString(),
        transactions: state.transactions,
        budgets: state.budgets,
        goals: state.goals
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      triggerDownload(blob, `智账_完整备份_${ZZ.formatDate(new Date())}.json`);
      showToast('已导出 JSON 完整备份');
    });

    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!Array.isArray(data.transactions)) throw new Error('缺少 transactions 数组');
          state.transactions = data.transactions;
          if (data.budgets) state.budgets = data.budgets;
          if (Array.isArray(data.goals)) state.goals = data.goals;
          saveTransactions();
          saveBudgets();
          saveGoals();
          state.agentReports = null;
          renderAll();
          showToast(`备份恢复成功（共 ${state.transactions.length} 笔账单）`);
        } catch (err) {
          showToast(`备份文件无效：${err.message}`);
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    document.getElementById('clearAllDataBtn').addEventListener('click', () => {
      if (!confirm('确定清空全部账单、预算与心愿数据吗？建议先导出 JSON 或 CSV 备份。')) return;
      state.transactions = [];
      state.budgets = ZZ.getEmptyBudgets();
      state.goals = [];
      saveTransactions();
      saveBudgets();
      saveGoals();
      state.agentReports = null;
      renderAll();
      showToast('全部本地账本数据已清空');
    });
  }

  // 启动应用
  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    populateFilterDropdowns();
    bindEvents();
    renderAll();
  });
})(window.ZhiZhang);
