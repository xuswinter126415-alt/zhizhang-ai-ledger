/**
 * 智账 · AI 智能体记账助手
 * 日期工具与纯净空白账本初始配置（不含任何虚构演示账单）
 */
window.ZhiZhang = window.ZhiZhang || {};

(function (ZZ) {
  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function formatDate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function getRelativeDate(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return formatDate(d);
  }

  function getEmptyBudgets() {
    return {
      monthlyTotal: 0,
      categories: {}
    };
  }

  function getDefaultAIConfig() {
    return {
      mode: 'local', // 'local' | 'api'
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: '',
      anonymize: true
    };
  }

  ZZ.formatDate = formatDate;
  ZZ.getRelativeDate = getRelativeDate;
  ZZ.getEmptyBudgets = getEmptyBudgets;
  ZZ.getDefaultAIConfig = getDefaultAIConfig;
})(window.ZhiZhang);
