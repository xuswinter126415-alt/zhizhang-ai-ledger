/**
 * 智账 · AI 智能体记账助手
 * 脱敏演示数据集生成（动态锚定至当前月份，确保任意时间打开都拥有丰富完整的当月及近3月图表）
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

  function getMonthDate(monthOffset, day) {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    const safeDay = Math.min(Math.max(1, day), maxDay);
    target.setDate(safeDay);
    return formatDate(target);
  }

  function generateDemoTransactions() {
    const now = new Date();
    const todayDay = now.getDate();
    const clampCurrentDay = (d) => Math.min(d, todayDay);

    const list = [];
    let seq = 1001;
    const add = (date, type, category, amount, note, account, tags = [], aiParsed = false) => {
      list.push({
        id: `tx_${seq++}`,
        date,
        type,
        category,
        amount: Number(amount.toFixed(2)),
        note,
        account,
        tags,
        aiParsed,
        createdAt: new Date(date + 'T12:00:00').getTime() + seq
      });
    };

    // === 当月数据（锚定到今天之前，确保日期真实自然） ===
    add(getMonthDate(0, 1), 'income', 'allowance', 2000, '本月生活费到账', 'bank', ['固定收入']);
    add(getMonthDate(0, 1), 'expense', 'housing', 30, '宿舍校园网月费', 'alipay', ['刚需']);
    add(getMonthDate(0, 2), 'expense', 'food', 14.5, '一食堂早餐豆浆包子+午餐盖浇饭', 'campus', ['刚需']);
    add(getMonthDate(0, 2), 'expense', 'drink', 9.9, '瑞幸生椰拿铁', 'wechat', ['高频小额'], true);
    add(getMonthDate(0, Math.min(3, todayDay)), 'expense', 'study', 42.8, '人工智能导论参考书与笔记打印', 'alipay', ['刚需', '学习投资'], true);
    add(getMonthDate(0, Math.min(4, todayDay)), 'expense', 'food', 26.5, '食堂麻辣香锅+酸奶', 'campus', ['刚需']);
    add(getMonthDate(0, Math.min(5, todayDay)), 'expense', 'transport', 12, '地铁往返市中心图书馆', 'alipay', ['刚需']);
    add(getMonthDate(0, Math.min(5, todayDay)), 'expense', 'drink', 16, '霸王茶姬伯牙绝弦', 'wechat', ['高频小额'], true);

    if (todayDay >= 6) {
      add(getMonthDate(0, 6), 'expense', 'food', 32, '外卖黄焖鸡米饭+加餐', 'wechat', ['弹性']);
      add(getMonthDate(0, 7), 'expense', 'housing', 50, '宿舍电费均摊充值', 'alipay', ['刚需', 'AA分摊'], true);
      add(getMonthDate(0, 8), 'income', 'salary', 360, '周末高中数学兼职家教', 'wechat', ['兼职增收'], true);
      add(getMonthDate(0, 8), 'expense', 'social', 68, '小组讨论后4人AA聚餐（总计272元）', 'wechat', ['AA分摊'], true);
      add(getMonthDate(0, 9), 'expense', 'food', 19.5, '二食堂自选套餐', 'campus', ['刚需']);
      add(getMonthDate(0, 9), 'expense', 'drink', 9.9, '库迪咖啡柚见美式', 'wechat', ['高频小额']);
    }
    if (todayDay >= 11) {
      add(getMonthDate(0, 10), 'expense', 'shopping', 129, '淘宝购入秋冬基础款卫衣', 'alipay', ['弹性']);
      add(getMonthDate(0, 11), 'expense', 'food', 24, '食堂牛肉拉面+晚餐鸡蛋灌饼', 'campus', ['刚需']);
      add(getMonthDate(0, 12), 'expense', 'entertainment', 45, '猫眼电影票《星际穿越》重映', 'wechat', ['弹性'], true);
      add(getMonthDate(0, 13), 'expense', 'drink', 15, '蜜雪冰城+便利店零食', 'wechat', ['高频小额']);
      add(getMonthDate(0, 14), 'expense', 'study', 25, 'API 调试额度与论文排版资料', 'alipay', ['学习投资']);
      add(getMonthDate(0, 15), 'expense', 'food', 28.5, '校园美食街石锅拌饭', 'wechat', ['刚需']);
    }
    if (todayDay >= 17) {
      add(getMonthDate(0, 16), 'expense', 'digital', 399, '京东购入降噪蓝牙耳机（替换坏掉的旧耳机）', 'alipay', ['大额支出'], true);
      add(getMonthDate(0, 17), 'expense', 'food', 21, '食堂三餐打卡', 'campus', ['刚需']);
      add(getMonthDate(0, 18), 'expense', 'transport', 28.6, '滴滴打车去高新区参加讲座', 'wechat', ['弹性'], true);
      add(getMonthDate(0, 19), 'income', 'refund', 85, '闲鱼出掉闲置旧教材', 'alipay', ['二手回血'], true);
      add(getMonthDate(0, 20), 'expense', 'food', 23.5, '二食堂鸡排饭+水果捞', 'campus', ['刚需']);
      add(getMonthDate(0, 20), 'expense', 'drink', 18, '喜茶烤黑糖波波牛乳', 'wechat', ['高频小额']);
    }
    if (todayDay >= 22) {
      add(getMonthDate(0, 21), 'expense', 'medical', 34.5, '校医院药房买感冒颗粒与维生素C', 'campus', ['刚需']);
      add(getMonthDate(0, 22), 'expense', 'food', 27, '外卖轻食沙拉+晚饭小馄饨', 'wechat', ['刚需']);
      add(getMonthDate(0, 23), 'expense', 'shopping', 56.8, '拼多多购入纸巾、洗衣液等日用品', 'wechat', ['刚需']);
      add(getMonthDate(0, 24), 'expense', 'entertainment', 25, 'B站大会员月卡续费', 'alipay', ['弹性']);
      add(getMonthDate(0, 25), 'expense', 'food', 22, '一食堂麻辣烫+酸梅汤', 'campus', ['刚需']);
      add(getMonthDate(0, 25), 'expense', 'drink', 9.9, '瑞幸标准美式', 'wechat', ['高频小额'], true);
    }
    // 确保最近两天一定有记录，方便演示
    add(getRelativeDate(1), 'expense', 'food', 18.5, '食堂午饭滑蛋鸡肉饭', 'campus', ['刚需'], true);
    add(getRelativeDate(1), 'expense', 'transport', 4, '共享单车+地铁通勤', 'alipay', ['刚需']);
    add(getRelativeDate(0), 'expense', 'food', 16.5, '一食堂清汤牛肉面', 'campus', ['刚需'], true);
    add(getRelativeDate(0), 'expense', 'drink', 9.9, '瑞幸拿铁提神写代码', 'wechat', ['高频小额'], true);

    // === 上个月数据（用于近6个月/月度对比分析） ===
    add(getMonthDate(-1, 1), 'income', 'allowance', 2000, '上月生活费', 'bank', ['固定收入']);
    add(getMonthDate(-1, 12), 'income', 'scholarship', 800, '院级学科竞赛三等奖奖金', 'bank', ['奖助激励']);
    add(getMonthDate(-1, 20), 'income', 'salary', 420, '助研整理实验数据补贴', 'bank', ['兼职增收']);
    add(getMonthDate(-1, 3), 'expense', 'food', 385, '上月前半月食堂与餐饮汇总', 'campus', ['刚需']);
    add(getMonthDate(-1, 18), 'expense', 'food', 362, '上月后半月食堂与外卖汇总', 'wechat', ['刚需']);
    add(getMonthDate(-1, 7), 'expense', 'drink', 136, '咖啡奶茶与宿舍零食', 'wechat', ['高频小额']);
    add(getMonthDate(-1, 9), 'expense', 'study', 118, '专业课教材与资料打印', 'alipay', ['学习投资']);
    add(getMonthDate(-1, 11), 'expense', 'shopping', 268, '双十一囤日用品与运动裤', 'alipay', ['弹性']);
    add(getMonthDate(-1, 15), 'expense', 'transport', 94, '地铁公交及往返高铁票', 'alipay', ['刚需']);
    add(getMonthDate(-1, 21), 'expense', 'entertainment', 120, '和同学羽毛球馆+剧本杀', 'wechat', ['弹性']);
    add(getMonthDate(-1, 24), 'expense', 'housing', 78, '校园网及宿舍电费', 'alipay', ['刚需']);
    add(getMonthDate(-1, 26), 'expense', 'social', 110, '室友生日AA聚餐与礼物', 'wechat', ['AA分摊']);

    // === 两个月前数据 ===
    add(getMonthDate(-2, 1), 'income', 'allowance', 2000, '月度生活费', 'bank', ['固定收入']);
    add(getMonthDate(-2, 16), 'income', 'salary', 300, '校园活动摄影兼职', 'wechat', ['兼职增收']);
    add(getMonthDate(-2, 10), 'expense', 'food', 710, '月度餐饮与食堂消费', 'campus', ['刚需']);
    add(getMonthDate(-2, 12), 'expense', 'drink', 112, '饮品咖啡与水果', 'wechat', ['高频小额']);
    add(getMonthDate(-2, 14), 'expense', 'shopping', 195, '换季衣物与日用补货', 'alipay', ['弹性']);
    add(getMonthDate(-2, 18), 'expense', 'study', 86, '英语六级真题与文具', 'alipay', ['学习投资']);
    add(getMonthDate(-2, 20), 'expense', 'transport', 65, '市内公共交通', 'alipay', ['刚需']);
    add(getMonthDate(-2, 22), 'expense', 'entertainment', 88, '电影票与音乐会员', 'wechat', ['弹性']);
    add(getMonthDate(-2, 25), 'expense', 'housing', 68, '网费话费与宿舍电费', 'alipay', ['刚需']);

    // === 三个月前数据 ===
    add(getMonthDate(-3, 1), 'income', 'allowance', 2000, '月度生活费', 'bank', ['固定收入']);
    add(getMonthDate(-3, 14), 'expense', 'food', 680, '月度食堂与餐饮消费', 'campus', ['刚需']);
    add(getMonthDate(-3, 15), 'expense', 'drink', 95, '奶茶与零食', 'wechat', ['高频小额']);
    add(getMonthDate(-3, 17), 'expense', 'study', 165, '新学期教材费', 'alipay', ['学习投资']);
    add(getMonthDate(-3, 19), 'expense', 'shopping', 310, '开学生活用品采购', 'alipay', ['刚需']);
    add(getMonthDate(-3, 21), 'expense', 'transport', 142, '返校火车票与市内交通', 'alipay', ['刚需']);
    add(getMonthDate(-3, 24), 'expense', 'housing', 75, '话费校园网', 'alipay', ['刚需']);

    return list.sort((a, b) => (b.date.localeCompare(a.date)) || (b.createdAt - a.createdAt));
  }

  function getDefaultBudgets() {
    return {
      monthlyTotal: 1600,
      categories: {
        food: 650,
        drink: 120,
        transport: 120,
        study: 150,
        shopping: 200,
        entertainment: 120,
        housing: 100,
        social: 140
      }
    };
  }

  function getDefaultGoals() {
    return [
      {
        id: 'goal_1',
        name: '假期结伴旅行基金',
        target: 2500,
        saved: 1180,
        deadline: getMonthDate(4, 1),
        color: '#0F766E'
      },
      {
        id: 'goal_2',
        name: 'AI 开发与考证备用金',
        target: 1000,
        saved: 620,
        deadline: getMonthDate(2, 15),
        color: '#4F46E5'
      },
      {
        id: 'goal_3',
        name: '应急安全垫（3个月生活底线）',
        target: 3000,
        saved: 1450,
        deadline: getMonthDate(8, 1),
        color: '#0EA5E9'
      }
    ];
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
  ZZ.generateDemoTransactions = generateDemoTransactions;
  ZZ.getDefaultBudgets = getDefaultBudgets;
  ZZ.getDefaultGoals = getDefaultGoals;
  ZZ.getDefaultAIConfig = getDefaultAIConfig;
})(window.ZhiZhang);
