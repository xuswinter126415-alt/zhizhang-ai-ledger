/**
 * 智账 · AI 智能体记账助手
 * 自研零依赖交互式 SVG 可视化组件库（离线可用，清晰锐利）
 */
window.ZhiZhang = window.ZhiZhang || {};

(function (ZZ) {
  function fmtMoney(n) {
    return Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== 1. 支出分类环形图 ====================
  function renderDonutChart(container, breakdown, totalExpense) {
    if (!container) return;
    if (!breakdown || !breakdown.length || totalExpense <= 0) {
      container.innerHTML = `<div class="chart-empty">本月暂无支出数据，记录一笔后即刻生成分类占比图</div>`;
      return;
    }

    const size = 210;
    const stroke = 26;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const cx = size / 2;
    const cy = size / 2;

    let offset = 0;
    const slices = breakdown.map((item, idx) => {
      const ratio = item.amount / totalExpense;
      const segLen = Math.max(2, ratio * circumference - (breakdown.length > 1 ? 2.5 : 0));
      const dashArray = `${segLen} ${circumference - segLen}`;
      const dashOffset = -offset;
      offset += ratio * circumference;
      return { ...item, idx, dashArray, dashOffset };
    });

    const svgSlices = slices.map(s => `
      <circle
        class="donut-slice"
        data-idx="${s.idx}"
        cx="${cx}" cy="${cy}" r="${radius}"
        fill="none"
        stroke="${s.color}"
        stroke-width="${stroke}"
        stroke-dasharray="${s.dashArray}"
        stroke-dashoffset="${s.dashOffset}"
        transform="rotate(-90 ${cx} ${cy})"
      />
    `).join('');

    const legendItems = slices.slice(0, 7).map(s => `
      <div class="donut-legend-row" data-idx="${s.idx}">
        <span class="legend-dot" style="background:${s.color}"></span>
        <span class="legend-name">${escapeHtml(s.name)}</span>
        <span class="legend-pct">${s.pct.toFixed(1)}%</span>
        <span class="legend-amt num">¥${fmtMoney(s.amount)}</span>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="donut-layout">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 ${size} ${size}" class="donut-svg" aria-label="支出分类占比图">
            <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="var(--border-subtle)" stroke-width="${stroke}" />
            ${svgSlices}
          </svg>
          <div class="donut-center">
            <div class="donut-center-label" id="donutCenterLabel">本月总支出</div>
            <div class="donut-center-val num" id="donutCenterVal">¥${fmtMoney(totalExpense)}</div>
            <div class="donut-center-sub" id="donutCenterSub">${breakdown.length} 个消费分类</div>
          </div>
        </div>
        <div class="donut-legend">${legendItems}</div>
      </div>
    `;

    const labelEl = container.querySelector('#donutCenterLabel');
    const valEl = container.querySelector('#donutCenterVal');
    const subEl = container.querySelector('#donutCenterSub');
    const sliceEls = container.querySelectorAll('.donut-slice');
    const rowEls = container.querySelectorAll('.donut-legend-row');

    const highlight = (idx) => {
      const s = slices[idx];
      if (!s) return;
      sliceEls.forEach(el => {
        el.style.opacity = Number(el.dataset.idx) === idx ? '1' : '0.32';
        el.style.strokeWidth = Number(el.dataset.idx) === idx ? `${stroke + 4}` : `${stroke}`;
      });
      rowEls.forEach(el => el.classList.toggle('active', Number(el.dataset.idx) === idx));
      labelEl.textContent = s.name;
      valEl.textContent = `¥${fmtMoney(s.amount)}`;
      subEl.textContent = `占比 ${s.pct.toFixed(1)}%`;
    };

    const reset = () => {
      sliceEls.forEach(el => { el.style.opacity = '1'; el.style.strokeWidth = `${stroke}`; });
      rowEls.forEach(el => el.classList.remove('active'));
      labelEl.textContent = '本月总支出';
      valEl.textContent = `¥${fmtMoney(totalExpense)}`;
      subEl.textContent = `${breakdown.length} 个消费分类`;
    };

    sliceEls.forEach(el => {
      el.addEventListener('mouseenter', () => highlight(Number(el.dataset.idx)));
      el.addEventListener('mouseleave', reset);
    });
    rowEls.forEach(el => {
      el.addEventListener('mouseenter', () => highlight(Number(el.dataset.idx)));
      el.addEventListener('mouseleave', reset);
    });
  }

  // ==================== 2. 每日支出趋势图（带日均预算警戒线与悬浮提示） ====================
  function renderDailyTrendChart(container, dailySeries, dailyBudgetLine) {
    if (!container) return;
    if (!dailySeries || !dailySeries.length) {
      container.innerHTML = `<div class="chart-empty">暂无趋势数据</div>`;
      return;
    }

    const hasAny = dailySeries.some(d => d.expense > 0);
    if (!hasAny) {
      container.innerHTML = `<div class="chart-empty">本月暂无支出记录，记一笔即可点亮收支趋势曲线</div>`;
      return;
    }

    const W = 560;
    const H = 220;
    const padL = 46;
    const padR = 16;
    const padT = 22;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVal = Math.max(
      ...dailySeries.map(d => d.expense),
      dailyBudgetLine || 0,
      50
    ) * 1.15;

    const n = dailySeries.length;
    const barGap = plotW / n;
    const barW = Math.max(5, Math.min(14, barGap * 0.62));

    const yOf = (val) => padT + plotH - (val / maxVal) * plotH;

    // Y轴网格线（4档）
    const gridTicks = [0, 0.33, 0.66, 1].map(r => maxVal * r);
    const gridLines = gridTicks.map(v => {
      const y = yOf(v);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="3 3" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" class="chart-axis-text">¥${Math.round(v)}</text>
      `;
    }).join('');

    // 日均预算参考线
    let refLine = '';
    if (dailyBudgetLine && dailyBudgetLine > 0) {
      const refY = yOf(dailyBudgetLine);
      refLine = `
        <line x1="${padL}" y1="${refY}" x2="${W - padR}" y2="${refY}" stroke="#F59E0B" stroke-width="1.4" stroke-dasharray="5 4" />
        <text x="${W - padR}" y="${refY - 5}" text-anchor="end" class="chart-ref-label">日均预算 ¥${dailyBudgetLine.toFixed(0)}</text>
      `;
    }

    // 柱状 + 趋势平滑点
    const bars = dailySeries.map((d, i) => {
      const cx = padL + i * barGap + barGap / 2;
      const h = (d.expense / maxVal) * plotH;
      const y = padT + plotH - h;
      const isOver = dailyBudgetLine > 0 && d.expense > dailyBudgetLine * 1.8;
      const fill = d.expense === 0 ? 'transparent' : (isOver ? '#F43F5E' : '#0F766E');
      const showLabel = d.day === 1 || (d.day % 5 === 0 && (n - d.day) >= 3) || d.day === n;
      return `
        <g class="trend-col" data-idx="${i}">
          <rect x="${cx - barGap / 2}" y="${padT}" width="${barGap}" height="${plotH}" fill="transparent" />
          <rect class="trend-bar" x="${cx - barW / 2}" y="${y}" width="${barW}" height="${Math.max(0, h)}" rx="3" fill="${fill}" opacity="0.88" />
          ${showLabel ? `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="chart-axis-text">${d.day}日</text>` : ''}
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="trend-wrap">
        <div class="chart-tooltip" id="trendTooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" class="trend-svg" preserveAspectRatio="xMidYMid meet">
          ${gridLines}
          ${refLine}
          ${bars}
        </svg>
      </div>
    `;

    const tooltip = container.querySelector('#trendTooltip');
    const wrap = container.querySelector('.trend-wrap');
    container.querySelectorAll('.trend-col').forEach(col => {
      col.addEventListener('mouseenter', (e) => {
        const d = dailySeries[Number(col.dataset.idx)];
        tooltip.innerHTML = `
          <div class="tt-date">${d.date}</div>
          <div class="tt-row">支出 <strong class="num">¥${fmtMoney(d.expense)}</strong></div>
          ${d.income > 0 ? `<div class="tt-row tt-inc">收入 <strong class="num">+¥${fmtMoney(d.income)}</strong></div>` : ''}
          <div class="tt-sub">共 ${d.count} 笔账单</div>
        `;
        tooltip.classList.add('visible');
        const bar = col.querySelector('.trend-bar');
        if (bar) bar.style.opacity = '1';
      });
      col.addEventListener('mousemove', (e) => {
        const rect = wrap.getBoundingClientRect();
        let x = e.clientX - rect.left + 12;
        if (x + 150 > rect.width) x = e.clientX - rect.left - 156;
        const y = Math.max(6, e.clientY - rect.top - 52);
        tooltip.style.transform = `translate(${x}px, ${y}px)`;
      });
      col.addEventListener('mouseleave', () => {
        tooltip.classList.remove('visible');
        const bar = col.querySelector('.trend-bar');
        if (bar) bar.style.opacity = '0.88';
      });
    });
  }

  // ==================== 3. 近6个月收支对比柱状图 ====================
  function renderMonthlyCompareChart(container, sixMonths) {
    if (!container) return;
    if (!sixMonths || !sixMonths.some(m => m.income > 0 || m.expense > 0)) {
      container.innerHTML = `<div class="chart-empty">暂无历史收支记录，记账后自动生成近 6 个月收支对比柱状图</div>`;
      return;
    }
    const W = 540;
    const H = 220;
    const padL = 48;
    const padR = 16;
    const padT = 26;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVal = Math.max(...sixMonths.flatMap(m => [m.income, m.expense]), 500) * 1.15;
    const yOf = v => padT + plotH - (v / maxVal) * plotH;
    const groupW = plotW / sixMonths.length;
    const barW = Math.min(20, groupW * 0.28);

    const gridLines = [0, 0.5, 1].map(r => {
      const v = maxVal * r;
      const y = yOf(v);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="3 3" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" class="chart-axis-text">¥${Math.round(v)}</text>
      `;
    }).join('');

    const groups = sixMonths.map((m, i) => {
      const cx = padL + i * groupW + groupW / 2;
      const hInc = (m.income / maxVal) * plotH;
      const hExp = (m.expense / maxVal) * plotH;
      return `
        <g class="mc-group" data-idx="${i}">
          <rect x="${cx - groupW / 2}" y="${padT}" width="${groupW}" height="${plotH}" fill="transparent" />
          <rect x="${cx - barW - 2}" y="${padT + plotH - hInc}" width="${barW}" height="${Math.max(0, hInc)}" rx="4" fill="#10B981" opacity="0.85" />
          <rect x="${cx + 2}" y="${padT + plotH - hExp}" width="${barW}" height="${Math.max(0, hExp)}" rx="4" fill="#F43F5E" opacity="0.85" />
          <text x="${cx}" y="${H - 8}" text-anchor="middle" class="chart-axis-text">${m.label}</text>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="mc-legend">
        <span><i style="background:#10B981"></i>收入</span>
        <span><i style="background:#F43F5E"></i>支出</span>
      </div>
      <div class="trend-wrap">
        <div class="chart-tooltip" id="mcTooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" class="trend-svg">
          ${gridLines}
          ${groups}
        </svg>
      </div>
    `;

    const tooltip = container.querySelector('#mcTooltip');
    const wrap = container.querySelector('.trend-wrap');
    container.querySelectorAll('.mc-group').forEach(g => {
      g.addEventListener('mouseenter', () => {
        const m = sixMonths[Number(g.dataset.idx)];
        tooltip.innerHTML = `
          <div class="tt-date">${m.monthKey}</div>
          <div class="tt-row tt-inc">收入 <strong class="num">+¥${fmtMoney(m.income)}</strong></div>
          <div class="tt-row">支出 <strong class="num">-¥${fmtMoney(m.expense)}</strong></div>
          <div class="tt-sub">结余 <strong class="num">${m.balance >= 0 ? '+' : ''}¥${fmtMoney(m.balance)}</strong></div>
        `;
        tooltip.classList.add('visible');
      });
      g.addEventListener('mousemove', (e) => {
        const rect = wrap.getBoundingClientRect();
        let x = e.clientX - rect.left + 12;
        if (x + 155 > rect.width) x = e.clientX - rect.left - 160;
        tooltip.style.transform = `translate(${x}px, ${Math.max(4, e.clientY - rect.top - 58)}px)`;
      });
      g.addEventListener('mouseleave', () => tooltip.classList.remove('visible'));
    });
  }

  // ==================== 4. 消费热力日历 ====================
  function renderSpendingCalendar(container, monthKey, dailySeries, selectedDate, onSelectDate) {
    if (!container) return;
    const [year, month] = monthKey.split('-').map(Number);
    const firstDow = new Date(year, month - 1, 1).getDay(); // 0 = Sun
    const startOffset = (firstDow + 6) % 7; // 周一开始

    const maxExp = Math.max(...dailySeries.map(d => d.expense), 1);
    const levelOf = (amt) => {
      if (amt <= 0) return 0;
      const r = amt / maxExp;
      if (r < 0.2) return 1;
      if (r < 0.45) return 2;
      if (r < 0.75) return 3;
      return 4;
    };

    const headers = ['一', '二', '三', '四', '五', '六', '日']
      .map(d => `<div class="cal-head">${d}</div>`).join('');

    const blanks = Array.from({ length: startOffset }, () => `<div class="cal-cell empty"></div>`).join('');

    const cells = dailySeries.map(d => {
      const lvl = levelOf(d.expense);
      const isSelected = selectedDate === d.date;
      return `
        <button type="button" class="cal-cell lvl-${lvl} ${isSelected ? 'selected' : ''}" data-date="${d.date}">
          <span class="cal-day">${d.day}</span>
          ${d.expense > 0 ? `<span class="cal-exp num">-${Math.round(d.expense)}</span>` : '<span class="cal-exp muted"></span>'}
          ${d.income > 0 ? `<span class="cal-inc num">+${Math.round(d.income)}</span>` : ''}
        </button>
      `;
    }).join('');

    container.innerHTML = `
      <div class="cal-grid">
        ${headers}
        ${blanks}
        ${cells}
      </div>
      <div class="cal-legend">
        <span>消费热度：</span>
        <i class="lvl-0"></i>无
        <i class="lvl-1"></i>轻度
        <i class="lvl-2"></i>适中
        <i class="lvl-3"></i>偏高
        <i class="lvl-4"></i>峰值
      </div>
    `;

    container.querySelectorAll('.cal-cell[data-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof onSelectDate === 'function') onSelectDate(btn.dataset.date);
      });
    });
  }

  // ==================== 5. 财务健康度评分环 ====================
  function renderHealthGauge(container, health) {
    if (!container || !health) return;
    const isEmpty = health.total === null || health.total === undefined;
    const score = isEmpty ? 0 : health.total;
    const color = isEmpty ? 'var(--text-muted)' : (score >= 85 ? '#059669' : score >= 70 ? '#0F766E' : score >= 55 ? '#D97706' : '#E11D48');
    const r = 52;
    const c = 2 * Math.PI * r;
    const filled = (score / 100) * c;

    const bars = health.breakdown.map(b => {
      const pct = Math.round((b.score / b.max) * 100);
      return `
        <div class="health-dim">
          <div class="health-dim-head">
            <span>${b.label}</span>
            <span class="num">${isEmpty ? '-' : b.score}/${b.max}</span>
          </div>
          <div class="progress-track sm">
            <div class="progress-fill" style="width:${pct}%; background:${color}"></div>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="health-layout">
        <div class="health-ring-wrap">
          <svg viewBox="0 0 132 132" class="health-svg">
            <circle cx="66" cy="66" r="${r}" fill="none" stroke="var(--border-subtle)" stroke-width="11" />
            <circle cx="66" cy="66" r="${r}" fill="none" stroke="${color}" stroke-width="11"
              stroke-linecap="round"
              stroke-dasharray="${filled} ${c - filled}"
              transform="rotate(-90 66 66)" />
          </svg>
          <div class="health-ring-center">
            <div class="health-score num" style="color:${color}">${isEmpty ? '--' : score}</div>
            <div class="health-grade">${health.grade}</div>
          </div>
        </div>
        <div class="health-dims">${bars}</div>
      </div>
    `;
  }

  ZZ.Charts = {
    fmtMoney,
    escapeHtml,
    renderDonutChart,
    renderDailyTrendChart,
    renderMonthlyCompareChart,
    renderSpendingCalendar,
    renderHealthGauge
  };
})(window.ZhiZhang);
