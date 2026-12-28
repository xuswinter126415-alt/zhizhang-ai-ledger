/**
 * 智账 · AI 智能体记账助手
 * 核心 AI 引擎模块：
 * 1. 中文自然语言多笔账单语义解析（相对日期、多笔拆分、AA均摊计算、收支意图、加权分类与置信度）
 * 2. 财务定量分析与统计异常检测（Z-Score、线性月末预测、恩格尔系数、拿铁因子、健康度评分）
 * 3. 多智能体财务协作引擎（账目解析官 / 风控预算师 / 省钱规划师），支持本地离线引擎与云端 OpenAI 兼容大模型 API 双模式
 */
window.ZhiZhang = window.ZhiZhang || {};

(function (ZZ) {
  const AGENTS = {
    classifier: {
      id: 'classifier',
      name: '账目解析官',
      role: '语义分类与消费画像 Agent',
      badge: 'NLP / 分类',
      color: '#4F46E5',
      bg: '#EEF2FF',
      desc: '负责自然语言拆单、消费结构画像、刚需/弹性归类与高频微消费（拿铁因子）识别。'
    },
    auditor: {
      id: 'auditor',
      name: '风控预算师',
      role: '预算预警与异常检测 Agent',
      badge: '风控 / 预测',
      color: '#D97706',
      bg: '#FFFBEB',
      desc: '基于 Z-Score 统计模型检测异常大额支出，执行线性月末消费预测与恩格尔系数评估。'
    },
    planner: {
      id: 'planner',
      name: '省钱规划师',
      role: '储蓄优化与目标达成 Agent',
      badge: '规划 / 建议',
      color: '#0F766E',
      bg: '#F0FDFA',
      desc: '结合你的真实结余与心愿目标，推演可执行降本方案并动态规划下月分类预算。'
    }
  };

  const API_PRESETS = {
    deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    qwen: { label: '通义千问 (DashScope)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    zhipu: { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    kimi: { label: 'Moonshot Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    siliconflow: { label: '硅基流动 SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    custom: { label: '自定义 OpenAI 兼容接口', baseUrl: '', model: '' }
  };

  // ==================== 1. 中文数字与日期工具 ====================
  const CN_NUM_MAP = {
    '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
    '五': 5, '六': 6, '七': 7, '八': 8, '九': 9
  };

  function chineseToNumber(str) {
    if (!str) return NaN;
    if (/^\d+(\.\d+)?$/.test(str)) return parseFloat(str);
    if (str.length === 1 && CN_NUM_MAP[str] !== undefined) return CN_NUM_MAP[str];

    let total = 0;
    let current = 0;
    let hasUnit = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (CN_NUM_MAP[ch] !== undefined) {
        current = CN_NUM_MAP[ch];
      } else if (ch === '十') {
        hasUnit = true;
        total += (current === 0 ? 1 : current) * 10;
        current = 0;
      } else if (ch === '百') {
        hasUnit = true;
        total += (current === 0 ? 1 : current) * 100;
        current = 0;
      } else if (ch === '千') {
        hasUnit = true;
        total += (current === 0 ? 1 : current) * 1000;
        current = 0;
      } else if (ch === '万') {
        hasUnit = true;
        total = (total + current) * 10000;
        current = 0;
      } else {
        return NaN;
      }
    }
    if (!hasUnit && str.length > 1) return NaN;
    // 处理如 "三百五" -> 350, "两千五" -> 2500
    if (current > 0 && str.length >= 2) {
      const prev = str[str.length - 2];
      if (prev === '百') return total + current * 10;
      if (prev === '千') return total + current * 100;
      if (prev === '万') return total + current * 1000;
    }
    return total + current;
  }

  function extractDate(text, fallbackDate) {
    const now = new Date();
    const today = ZZ.formatDate(now);

    // YYYY-MM-DD / YYYY/MM/DD / YYYY年M月D日
    let m = text.match(/(20\d{2})[-/年](\d{1,2})[-/月](\d{1,2})[日号]?/);
    if (m) {
      const d = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
      return { date: d, matched: m[0], explicit: true };
    }

    // M月D日 / M月D号
    m = text.match(/(\d{1,2})月(\d{1,2})[日号]/);
    if (m) {
      const month = parseInt(m[1], 10);
      const day = parseInt(m[2], 10);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        let year = now.getFullYear();
        const candidate = new Date(year, month - 1, day);
        if (candidate.getTime() - now.getTime() > 45 * 86400000) year -= 1;
        return {
          date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          matched: m[0],
          explicit: true
        };
      }
    }

    if (/大前天/.test(text)) return { date: ZZ.getRelativeDate(3), matched: '大前天', explicit: true };
    if (/前天|前晚/.test(text)) return { date: ZZ.getRelativeDate(2), matched: text.match(/前天|前晚/)[0], explicit: true };
    if (/昨天|昨晚|昨日/.test(text)) return { date: ZZ.getRelativeDate(1), matched: text.match(/昨天|昨晚|昨日/)[0], explicit: true };
    if (/今天|今日|今晚|刚才|刚刚|今早|中午|早上|晚上/.test(text)) {
      const hit = text.match(/今天|今日|今晚|刚才|刚刚|今早|中午|早上|晚上/)[0];
      // 中午/早上/晚上若句子已有继承日期（如“昨天晚上”）则不覆盖
      if (/^(中午|早上|晚上)$/.test(hit) && fallbackDate) {
        return { date: fallbackDate, matched: hit, explicit: false };
      }
      return { date: today, matched: hit, explicit: /^(今天|今日|今晚|刚才|刚刚|今早)$/.test(hit) };
    }

    // 上周X / 周X（按中国习惯周一为一周起点）
    m = text.match(/(上)?(?:周|星期)([一二三四五六日天])/);
    if (m) {
      const isoMap = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
      const isoTarget = isoMap[m[2]];
      const rawDow = now.getDay();
      const isoCur = rawDow === 0 ? 7 : rawDow;
      let diff;
      if (m[1] === '上') {
        diff = isoCur - isoTarget + 7;
      } else {
        diff = isoCur - isoTarget;
        if (diff < 0) diff += 7;
      }
      return { date: ZZ.getRelativeDate(diff), matched: m[0], explicit: true };
    }

    return { date: fallbackDate || today, matched: null, explicit: false };
  }

  function extractAccount(text, fallbackAccount) {
    const lower = text.toLowerCase();
    for (const acc of ZZ.ACCOUNTS) {
      for (const kw of acc.keywords) {
        if (lower.includes(kw.toLowerCase())) {
          return { account: acc.id, matched: kw, explicit: true };
        }
      }
    }
    return { account: fallbackAccount || 'wechat', matched: null, explicit: false };
  }

  // ==================== 2. 智能多笔拆句与自然语言解析 ====================
  function isModifierOnlyClause(clause) {
    const trimmed = clause.trim();
    if (!trimmed) return true;
    // 纯AA分摊说明，如 "4人AA"、"四个人平摊"、"微信支付"、"用支付宝付的"
    if (/^(?:共|一共)?(?:\d+|[两二三四五六七八九十])个?人?(?:AA|aa|平摊|均摊|分摊)$/.test(trimmed)) return true;
    if (/^(?:AA|aa|平摊|均摊|分摊)(?:\d+|[两二三四五六七八九十])?个?人?$/.test(trimmed)) return true;
    if (/^(?:用|走的?|刷)?(?:微信|微信支付|支付宝|花呗|校园卡|饭卡|银行卡|现金)(?:支付|付的|付款|转账|刷卡)?$/.test(trimmed)) return true;
    // 不包含任何数字或金额词的纯补充修饰短语
    if (!/\d/.test(trimmed) && !/[一二两三四五六七八九十百千万][块元毛]/.test(trimmed) && trimmed.length <= 10) return true;
    return false;
  }

  function smartSplitClauses(rawText) {
    const normalized = rawText.replace(/\r\n/g, '\n').trim();
    // 先按强分隔符拆分
    const rough = normalized
      .split(/[;；。\n]+|\s*(?:另外|顺便|还有|然后|以及|接着|再加上)\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    const clauses = [];
    for (const seg of rough) {
      const parts = seg.split(/[，,]+/).map(s => s.trim()).filter(Boolean);
      for (const part of parts) {
        if (clauses.length > 0 && isModifierOnlyClause(part)) {
          clauses[clauses.length - 1] += '，' + part;
        } else {
          clauses.push(part);
        }
      }
    }
    return clauses.length ? clauses : [normalized];
  }

  function extractAmountAndAA(clause) {
    let working = clause;
    let peopleCount = null;
    let aaMatched = null;
    let perCapitaMode = false;

    // 检测 AA 人数（先剥离，防止将人数误识别为金额）
    const aaPatterns = [
      /(?:一共|总共|共)?(\d+|[两二三四五六七八九十])个?人(?:AA|aa|平摊|均摊|分摊|一起AA)/,
      /(?:AA|aa|平摊|均摊|分摊)(?:给|成)?(\d+|[两二三四五六七八九十])个?人/,
      /和(?:室友|同学|朋友)(\d+|[两二三四五六七八九十])个?人(?:AA|aa|平摊|均摊)/
    ];
    for (const reg of aaPatterns) {
      const m = working.match(reg);
      if (m) {
        const n = chineseToNumber(m[1]);
        if (n >= 2 && n <= 50) {
          peopleCount = n;
          aaMatched = m[0];
          working = working.replace(m[0], ' ');
          break;
        }
      }
    }

    // 检测“人均XX”
    const perCapitaMatch = working.match(/人均\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*[元块]?/);
    if (perCapitaMatch) {
      perCapitaMode = true;
      const val = parseFloat(perCapitaMatch[1]);
      return {
        amount: Number(val.toFixed(2)),
        rawAmount: val,
        peopleCount,
        aaNote: `人均 ¥${val.toFixed(2)}`,
        matched: perCapitaMatch[0]
      };
    }

    // 剥离日期数字避免把日期误识为金额
    const cleanForMoney = working
      .replace(/20\d{2}[-/年]\d{1,2}[-/月]\d{1,2}[日号]?/g, ' ')
      .replace(/\d{1,2}月\d{1,2}[日号]/g, ' ')
      .replace(/\d{1,2}[:：]\d{2}/g, ' ')
      .replace(/12306/g, ' 铁路 ')
      .replace(/711/g, ' 便利店 ');

    let rawAmount = null;
    let matchedStr = null;

    // 1) "18块5" / "36元8" 格式
    let m = cleanForMoney.match(/(\d+)[块元](\d)(?:毛|角)?/);
    if (m) {
      rawAmount = parseFloat(`${m[1]}.${m[2]}`);
      matchedStr = m[0];
    }

    // 2) 明确带货币符号或单位的数字：¥18.5 / 18.5元 / 花了25 / 收入2000
    if (rawAmount === null) {
      m = cleanForMoney.match(/(?:[¥￥]\s*(\d+(?:\.\d{1,2})?))|(?:(\d+(?:\.\d{1,2})?)\s*(?:元|块钱|块|RMB|rmb))/);
      if (m) {
        rawAmount = parseFloat(m[1] || m[2]);
        matchedStr = m[0];
      }
    }

    // 3) 动词后紧跟数字：花了18.5 / 买了9.9 / 消费42 / 支付30 / 充值50 / 转账100
    if (rawAmount === null) {
      m = cleanForMoney.match(/(?:花了|消费|支付|付了|买了|用了|扣了|充值|交了|给了|收了|收到|收入|到账|赚了|进账|退款|报销|卖了|转来|发了)\s*(\d+(?:\.\d{1,2})?)/);
      if (m) {
        rawAmount = parseFloat(m[1]);
        matchedStr = m[0];
      }
    }

    // 4) 中文数字金额：二十五块 / 两百元 / 三百五块
    if (rawAmount === null) {
      m = cleanForMoney.match(/([一二两三四五六七八九十百千万]{1,6})\s*(?:块钱|块|元)/);
      if (m) {
        const val = chineseToNumber(m[1]);
        if (!isNaN(val) && val > 0) {
          rawAmount = val;
          matchedStr = m[0];
        }
      }
    }

    // 5) 兜底提取子句中最后一个独立数值（中文口语常把金额放句尾，如 "瑞幸9.9"、"滴滴打车36.8"）
    if (rawAmount === null) {
      const nums = [...cleanForMoney.matchAll(/(\d+(?:\.\d{1,2})?)/g)];
      if (nums.length > 0) {
        const last = nums[nums.length - 1];
        rawAmount = parseFloat(last[1]);
        matchedStr = last[0];
      }
    }

    if (rawAmount === null || isNaN(rawAmount) || rawAmount <= 0) {
      return null;
    }

    let finalAmount = rawAmount;
    let aaNote = null;
    if (peopleCount && peopleCount >= 2 && !perCapitaMode) {
      finalAmount = Number((rawAmount / peopleCount).toFixed(2));
      aaNote = `总额 ¥${rawAmount.toFixed(2)} ÷ ${peopleCount}人AA = ¥${finalAmount.toFixed(2)}`;
    }

    return {
      amount: Number(finalAmount.toFixed(2)),
      rawAmount: Number(rawAmount.toFixed(2)),
      peopleCount,
      aaNote,
      matched: matchedStr
    };
  }

  function detectType(clause) {
    const incomeStrong = [
      '收入', '进账', '到账', '收到', '收款', '赚了', '挣了', '工资', '薪水', '发薪',
      '兼职', '家教', '稿费', '劳务', '助研', '助教', '勤工助学', '奖学金', '助学金',
      '补助', '补贴', '奖金', '生活费', '家里打钱', '爸妈转', '父母转', '退款', '退货',
      '报销', '返现', '理财收益', '利息', '分红', '闲鱼卖', '闲鱼出', '转卖', '二手卖出',
      '还我钱', 'AA收款', '收到红包'
    ];
    const expenseStrong = [
      '花了', '消费', '买了', '支付', '付了', '用了', '充值', '交了', '打车', '吃饭',
      '外卖', '食堂', '奶茶', '咖啡', '电影', '门票', '房租', '电费', '网费', '聚餐',
      '请客', '送礼', '发红包', '转给', '买药', '挂号', '打印'
    ];

    let inScore = 0;
    let outScore = 0;
    const inHits = [];
    const outHits = [];

    for (const kw of incomeStrong) {
      if (clause.includes(kw)) { inScore += 4; inHits.push(kw); }
    }
    for (const kw of expenseStrong) {
      if (clause.includes(kw)) { outScore += 3; outHits.push(kw); }
    }

    if (inScore > outScore) {
      return { type: 'income', reason: `命中收入语义词：${inHits.slice(0, 3).join('、')}` };
    }
    return {
      type: 'expense',
      reason: outHits.length ? `命中支出语义词：${outHits.slice(0, 3).join('、')}` : '默认识别为日常消费支出'
    };
  }

  function classifyCategory(clause, type) {
    const cats = type === 'income' ? ZZ.INCOME_CATEGORIES : ZZ.EXPENSE_CATEGORIES;
    const lower = clause.toLowerCase();
    let best = { id: cats[cats.length - 1].id, score: 0, hits: [] };
    let secondScore = 0;

    for (const cat of cats) {
      let score = 0;
      const hits = [];
      for (const [kw, weight] of cat.keywords) {
        if (lower.includes(kw.toLowerCase())) {
          score += weight;
          hits.push(kw);
        }
      }
      if (score > best.score) {
        secondScore = best.score;
        best = { id: cat.id, score, hits };
      } else if (score > secondScore) {
        secondScore = score;
      }
    }

    // 计算可解释置信度（0.55 ~ 0.98）
    let confidence = 0.56;
    if (best.score > 0) {
      const margin = best.score - secondScore;
      confidence = Math.min(0.98, 0.72 + best.score * 0.025 + margin * 0.015);
    }

    return {
      category: best.id,
      confidence: Math.round(confidence * 100),
      matchedKeywords: best.hits.slice(0, 4)
    };
  }

  function generateSmartTags(item) {
    const tags = [];
    if (item.type === 'expense') {
      const cat = ZZ.getCategory('expense', item.category);
      if (item.aaNote) tags.push('AA分摊');
      if (item.amount >= 200) tags.push('大额支出');
      else if (item.amount <= 25 && (item.category === 'drink' || item.category === 'entertainment')) tags.push('高频小额');
      tags.push(cat.essential ? '刚需' : '弹性');
    } else {
      if (item.category === 'salary') tags.push('兼职增收');
      else if (item.category === 'scholarship') tags.push('奖助激励');
      else if (item.category === 'allowance') tags.push('固定收入');
      else if (item.category === 'refund') tags.push('回血');
      else tags.push('日常收入');
    }
    return [...new Set(tags)];
  }

  function buildCleanNote(clause, amountInfo, dateInfo, accountInfo) {
    let note = clause;
    if (dateInfo.matched && dateInfo.explicit) note = note.replace(dateInfo.matched, '');
    if (amountInfo.matched) note = note.replace(amountInfo.matched, '');
    if (accountInfo.matched) {
      note = note.replace(new RegExp(`[，,]?(?:用|通过|走的?|刷|转到|转入|存到|存入|存进|存|打到|退回|收到)?${accountInfo.matched}(?:支付|付款|付的|转账|刷卡|了)?`, 'gi'), '');
    }
    note = note
      .replace(/(?:花了|消费了?|支付了?|付了|用了|扣了|共花|一共|总共|顺便|另外|刚|刚才|买了一?[杯份个件条双本张]?)/g, '')
      .replace(/^[，,、。\s]+|[，,、。\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (note.length < 2) {
      note = clause.trim();
    }
    if (amountInfo.aaNote && !note.includes('AA')) {
      note = `${note}（${amountInfo.aaNote}）`;
    }
    return note.slice(0, 60);
  }

  function parseLocally(text) {
    const trimmed = (text || '').trim();
    if (!trimmed) return { items: [], engine: 'local', rawText: text };

    // 句子级别先提取默认日期与支付账户，方便多笔共享上下文
    const globalDate = extractDate(trimmed, null);
    const globalAccount = extractAccount(trimmed, null);
    const clauses = smartSplitClauses(trimmed);

    const items = [];
    for (const clause of clauses) {
      const amountInfo = extractAmountAndAA(clause);
      if (!amountInfo) continue;

      const dateInfo = extractDate(clause, globalDate.explicit ? globalDate.date : null);
      const accountInfo = extractAccount(clause, globalAccount.explicit ? globalAccount.account : null);
      const typeInfo = detectType(clause);
      const catInfo = classifyCategory(clause, typeInfo.type);
      const note = buildCleanNote(clause, amountInfo, dateInfo, accountInfo);

      const draft = {
        date: dateInfo.date,
        type: typeInfo.type,
        category: catInfo.category,
        amount: amountInfo.amount,
        account: accountInfo.account,
        note,
        aiParsed: true,
        aaNote: amountInfo.aaNote,
        confidence: catInfo.confidence,
        reasoning: {
          clause,
          dateTrace: dateInfo.matched ? `识别“${dateInfo.matched}” → ${dateInfo.date}` : `默认当日 ${dateInfo.date}`,
          typeTrace: typeInfo.reason,
          amountTrace: amountInfo.aaNote || `提取金额 ¥${amountInfo.amount.toFixed(2)}`,
          categoryTrace: catInfo.matchedKeywords.length
            ? `关键词 [${catInfo.matchedKeywords.join(', ')}] → ${ZZ.getCategory(typeInfo.type, catInfo.category).name}（置信度 ${catInfo.confidence}%）`
            : `语义兜底归类为 ${ZZ.getCategory(typeInfo.type, catInfo.category).name}（置信度 ${catInfo.confidence}%）`,
          accountTrace: accountInfo.matched ? `识别“${accountInfo.matched}” → ${ZZ.getAccount(accountInfo.account).name}` : `默认账户：${ZZ.getAccount(accountInfo.account).name}`
        }
      };
      draft.tags = generateSmartTags(draft);
      items.push(draft);
    }

    return { items, engine: 'local', rawText: text };
  }

  async function callLLMChat(config, messages, temperature = 0.3) {
    if (!config || !config.apiKey || !config.baseUrl || !config.model) {
      throw new Error('请先在“系统与AI配置”中完整填写 API 地址、模型名称与 API Key。');
    }
    const endpoint = config.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages,
        temperature
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`API 请求失败 (HTTP ${res.status}): ${errText.slice(0, 180) || res.statusText}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('模型返回内容为空，请检查模型名称与接口兼容性。');
    return content.trim();
  }

  async function parseNaturalLanguage(text, config) {
    if (config && config.mode === 'api' && config.apiKey) {
      try {
        const today = ZZ.formatDate(new Date());
        const expCats = ZZ.EXPENSE_CATEGORIES.map(c => `${c.id}(${c.name})`).join(', ');
        const incCats = ZZ.INCOME_CATEGORIES.map(c => `${c.id}(${c.name})`).join(', ');
        const accounts = ZZ.ACCOUNTS.map(a => `${a.id}(${a.name})`).join(', ');
        const prompt = `你是专业的中文智能记账解析器。今天日期是 ${today}。
请将用户的自然语言拆分为1笔或多笔结构化账单，严格只输出一个JSON数组，不要包含任何markdown代码块或额外文字。
如果涉及AA分摊（如240元4人AA），请自动计算个人应付金额并写在note和aaNote中。
字段规范：
- date: "YYYY-MM-DD"
- type: "expense" 或 "income"
- category: 支出可选 [${expCats}]；收入可选 [${incCats}]
- amount: 正数，保留两位小数
- account: 可选 [${accounts}]，默认 "wechat"
- note: 简洁消费/收入说明
- confidence: 60-99整数
- aaNote: 如有AA分摊写明计算过程，否则 null
- reason: 一句话解释分类和金额推理过程`;

        const raw = await callLLMChat(config, [
          { role: 'system', content: prompt },
          { role: 'user', content: text }
        ], 0.1);

        const jsonMatch = raw.match(/\[[\s\S]*\]/);
        if (!jsonMatch) throw new Error('模型未返回有效JSON数组');
        const parsed = JSON.parse(jsonMatch[0]);
        if (!Array.isArray(parsed) || !parsed.length) throw new Error('未解析出账单');

        const items = parsed.filter(x => Number(x.amount) > 0).map(x => {
          const type = x.type === 'income' ? 'income' : 'expense';
          const cat = ZZ.getCategory(type, x.category).id;
          const acc = ZZ.getAccount(x.account).id;
          const draft = {
            date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : today,
            type,
            category: cat,
            amount: Number(Number(x.amount).toFixed(2)),
            account: acc,
            note: String(x.note || text).slice(0, 60),
            aiParsed: true,
            aaNote: x.aaNote || null,
            confidence: Math.min(99, Math.max(60, Number(x.confidence) || 92)),
            reasoning: {
              clause: text,
              dateTrace: `大模型提取日期 → ${x.date || today}`,
              typeTrace: type === 'income' ? '大模型判定为收入' : '大模型判定为支出',
              amountTrace: x.aaNote || `提取金额 ¥${Number(x.amount).toFixed(2)}`,
              categoryTrace: `${x.reason || '语义分类'} → ${ZZ.getCategory(type, cat).name}`,
              accountTrace: `账户：${ZZ.getAccount(acc).name}`
            }
          };
          draft.tags = generateSmartTags(draft);
          return draft;
        });

        if (items.length) {
          return { items, engine: 'api', model: config.model, rawText: text };
        }
      } catch (err) {
        const fallback = parseLocally(text);
        fallback.fallbackNotice = `云端大模型调用失败（${err.message}），已自动无缝切换至本地智能语义引擎完成解析。`;
        return fallback;
      }
    }
    return parseLocally(text);
  }

  // ==================== 3. 定量财务分析与统计异常检测 ====================
  function getMonthKey(dateStr) {
    return (dateStr || '').slice(0, 7);
  }

  function getPrevMonthKey(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function getRecentMonthKeys(monthKey, count = 6) {
    const [y, m] = monthKey.split('-').map(Number);
    const res = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1);
      res.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return res;
  }

  function analyzeFinances(transactions, budgets, goals, monthKey) {
    const monthTxs = transactions.filter(t => getMonthKey(t.date) === monthKey);
    const expenses = monthTxs.filter(t => t.type === 'expense');
    const incomes = monthTxs.filter(t => t.type === 'income');

    const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
    const totalIncome = incomes.reduce((s, t) => s + t.amount, 0);
    const balance = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.max(-100, (balance / totalIncome) * 100) : 0;

    // 计算该月已过天数（历史月按整月算，当前月按今日算）
    const [year, month] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let elapsedDays = daysInMonth;
    if (monthKey === currentMonthKey) {
      elapsedDays = Math.max(1, now.getDate());
    } else if (monthKey > currentMonthKey) {
      elapsedDays = 1;
    }

    const dailyAvg = totalExpense / elapsedDays;
    const projectedMonthExpense = monthKey === currentMonthKey
      ? dailyAvg * daysInMonth
      : totalExpense;

    // 分类统计
    const catMap = {};
    for (const t of expenses) {
      catMap[t.category] = (catMap[t.category] || 0) + t.amount;
    }
    const categoryBreakdown = Object.entries(catMap)
      .map(([id, amount]) => {
        const meta = ZZ.getCategory('expense', id);
        const budget = (budgets.categories && budgets.categories[id]) || 0;
        return {
          id,
          name: meta.name,
          color: meta.color,
          bg: meta.bg,
          essential: meta.essential,
          amount: Number(amount.toFixed(2)),
          pct: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
          budget,
          budgetPct: budget > 0 ? (amount / budget) * 100 : 0,
          overBudget: budget > 0 && amount > budget
        };
      })
      .sort((a, b) => b.amount - a.amount);

    // 刚需 vs 弹性
    const essentialAmount = categoryBreakdown.filter(c => c.essential).reduce((s, c) => s + c.amount, 0);
    const discretionaryAmount = totalExpense - essentialAmount;
    const essentialRatio = totalExpense > 0 ? (essentialAmount / totalExpense) * 100 : 0;

    // 恩格尔系数（餐饮美食占总支出比例）
    const foodAmount = catMap.food || 0;
    const drinkAmount = catMap.drink || 0;
    const engelStrict = totalExpense > 0 ? (foodAmount / totalExpense) * 100 : 0;
    const engelWithDrink = totalExpense > 0 ? ((foodAmount + drinkAmount) / totalExpense) * 100 : 0;

    // 拿铁因子（<= 30元 非刚需高频微消费，如饮品零食/娱乐/小额网购）
    const latteTxs = expenses.filter(t =>
      t.amount <= 30 && (t.category === 'drink' || t.category === 'entertainment' || (t.tags || []).includes('高频小额'))
    );
    const latteTotal = latteTxs.reduce((s, t) => s + t.amount, 0);

    // Z-Score 异常大额消费检测
    const sampleAmounts = expenses.length >= 5
      ? expenses.map(t => t.amount)
      : transactions.filter(t => t.type === 'expense').slice(0, 40).map(t => t.amount);
    let mean = 0;
    let std = 0;
    if (sampleAmounts.length >= 3) {
      mean = sampleAmounts.reduce((a, b) => a + b, 0) / sampleAmounts.length;
      const variance = sampleAmounts.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / sampleAmounts.length;
      std = Math.sqrt(variance);
    }
    const anomalies = expenses
      .map(t => {
        const z = std > 1 ? (t.amount - mean) / std : 0;
        const multiple = mean > 0 ? t.amount / mean : 1;
        return { ...t, zScore: Number(z.toFixed(2)), multiple: Number(multiple.toFixed(1)) };
      })
      .filter(t => (t.zScore >= 1.65 && t.amount >= 100) || (t.multiple >= 3.8 && t.amount >= 150))
      .sort((a, b) => b.zScore - a.zScore);

    // 预算完成度
    const monthlyBudget = Number(budgets.monthlyTotal) || 0;
    const budgetUsagePct = monthlyBudget > 0 ? (totalExpense / monthlyBudget) * 100 : 0;
    const budgetRemaining = monthlyBudget - totalExpense;
    const overBudgetCategories = categoryBreakdown.filter(c => c.overBudget);

    // 上月对比（环比）
    const prevKey = getPrevMonthKey(monthKey);
    const prevExpenses = transactions.filter(t => t.type === 'expense' && getMonthKey(t.date) === prevKey);
    const prevTotalExpense = prevExpenses.reduce((s, t) => s + t.amount, 0);
    const momChangePct = prevTotalExpense > 0 ? ((totalExpense - prevTotalExpense) / prevTotalExpense) * 100 : null;

    // 渠道分布
    const accountBreakdown = ZZ.ACCOUNTS.map(acc => {
      const amt = expenses.filter(t => t.account === acc.id).reduce((s, t) => s + t.amount, 0);
      return {
        ...acc,
        amount: Number(amt.toFixed(2)),
        pct: totalExpense > 0 ? (amt / totalExpense) * 100 : 0
      };
    }).filter(a => a.amount > 0).sort((a, b) => b.amount - a.amount);

    // 每日收支汇总（用于趋势图和消费热力日历）
    const dailyMap = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${monthKey}-${String(d).padStart(2, '0')}`;
      dailyMap[key] = { date: key, day: d, expense: 0, income: 0, count: 0 };
    }
    for (const t of monthTxs) {
      if (dailyMap[t.date]) {
        if (t.type === 'expense') dailyMap[t.date].expense += t.amount;
        else dailyMap[t.date].income += t.amount;
        dailyMap[t.date].count += 1;
      }
    }
    const dailySeries = Object.values(dailyMap);

    // 近6个月趋势
    const sixMonths = getRecentMonthKeys(monthKey, 6).map(mk => {
      const mList = transactions.filter(t => getMonthKey(t.date) === mk);
      const exp = mList.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const inc = mList.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      return {
        monthKey: mk,
        label: `${Number(mk.slice(5))}月`,
        expense: Number(exp.toFixed(2)),
        income: Number(inc.toFixed(2)),
        balance: Number((inc - exp).toFixed(2))
      };
    });

    // 财务健康评分（0-100，透明四维度加权；无账单时不虚构评分）
    let health;
    if (monthTxs.length === 0) {
      health = {
        total: null,
        grade: '暂无数据',
        breakdown: [
          { label: '预算控制力', score: 0, max: 30 },
          { label: '储蓄结余率', score: 0, max: 25 },
          { label: '消费结构健康', score: 0, max: 25 },
          { label: '支出平稳度', score: 0, max: 20 }
        ]
      };
    } else {
      let budgetScore = 24;
      if (monthlyBudget > 0) {
        if (budgetUsagePct <= 80) budgetScore = 30;
        else if (budgetUsagePct <= 100) budgetScore = Math.round(30 - (budgetUsagePct - 80) * 0.45);
        else budgetScore = Math.max(4, Math.round(21 - (budgetUsagePct - 100) * 0.4));
      }
      const savingsScore = totalIncome > 0
        ? Math.min(25, Math.max(0, Math.round((savingsRate / 30) * 25)))
        : (totalExpense === 0 ? 20 : 12);
      const structureScore = totalExpense > 0
        ? Math.min(25, Math.max(8, Math.round(25 - Math.max(0, (100 - essentialRatio) - 45) * 0.4 - Math.max(0, engelStrict - 55) * 0.3)))
        : 22;
      const stabilityScore = Math.max(6, 20 - anomalies.length * 4 - overBudgetCategories.length * 2);
      const healthScore = Math.min(100, Math.max(0, budgetScore + savingsScore + structureScore + stabilityScore));
      health = {
        total: healthScore,
        grade: healthScore >= 85 ? '优秀' : healthScore >= 70 ? '良好' : healthScore >= 55 ? '需关注' : '警戒',
        breakdown: [
          { label: '预算控制力', score: budgetScore, max: 30 },
          { label: '储蓄结余率', score: savingsScore, max: 25 },
          { label: '消费结构健康', score: structureScore, max: 25 },
          { label: '支出平稳度', score: stabilityScore, max: 20 }
        ]
      };
    }

    const topExpenses = [...expenses].sort((a, b) => b.amount - a.amount).slice(0, 5);

    return {
      monthKey,
      daysInMonth,
      elapsedDays,
      txCount: monthTxs.length,
      expenseCount: expenses.length,
      incomeCount: incomes.length,
      totalExpense: Number(totalExpense.toFixed(2)),
      totalIncome: Number(totalIncome.toFixed(2)),
      balance: Number(balance.toFixed(2)),
      savingsRate: Number(savingsRate.toFixed(1)),
      dailyAvg: Number(dailyAvg.toFixed(2)),
      projectedMonthExpense: Number(projectedMonthExpense.toFixed(2)),
      monthlyBudget,
      budgetUsagePct: Number(budgetUsagePct.toFixed(1)),
      budgetRemaining: Number(budgetRemaining.toFixed(2)),
      categoryBreakdown,
      overBudgetCategories,
      essentialAmount: Number(essentialAmount.toFixed(2)),
      discretionaryAmount: Number(discretionaryAmount.toFixed(2)),
      essentialRatio: Number(essentialRatio.toFixed(1)),
      engelStrict: Number(engelStrict.toFixed(1)),
      engelWithDrink: Number(engelWithDrink.toFixed(1)),
      latteCount: latteTxs.length,
      latteTotal: Number(latteTotal.toFixed(2)),
      meanExpense: Number(mean.toFixed(2)),
      stdExpense: Number(std.toFixed(2)),
      anomalies,
      prevTotalExpense: Number(prevTotalExpense.toFixed(2)),
      momChangePct: momChangePct !== null ? Number(momChangePct.toFixed(1)) : null,
      accountBreakdown,
      dailySeries,
      sixMonths,
      topExpenses,
      goals: goals || [],
      health
    };
  }

  // ==================== 4. 多智能体财务协作引擎 ====================
  function buildLocalAgentReport(agentId, metrics, userQuestion = '') {
    const m = metrics;
    const top1 = m.categoryBreakdown[0];
    const top2 = m.categoryBreakdown[1];

    if (m.expenseCount === 0 && m.incomeCount === 0) {
      return {
        agentId,
        title: `${AGENTS[agentId].name} · 暂无当月账单`,
        summary: `当前所选月份（${m.monthKey}）还没有真实记账记录。你可以在顶部“AI 一句话记账”或点击“记一笔”录入消费后，我再为你进行精准分析。`,
        bullets: ['支持一句话同时记录多笔账单，例如“食堂吃面16元，瑞幸咖啡9.9元”。', '支持自动计算 AA 聚餐分摊，例如“昨晚聚餐240元4人AA”。'],
        metrics: []
      };
    }

    if (agentId === 'classifier') {
      const topAccount = m.accountBreakdown[0];
      const bullets = [];
      if (top1) {
        bullets.push(`支出占比最高为【${top1.name}】（¥${top1.amount.toFixed(2)}，占 ${top1.pct.toFixed(1)}%）${top2 ? `，其次为【${top2.name}】（¥${top2.amount.toFixed(2)}，占 ${top2.pct.toFixed(1)}%）` : ''}。`);
      }
      bullets.push(`刚需消费 ¥${m.essentialAmount.toFixed(2)}（${m.essentialRatio}%），弹性/享受型消费 ¥${m.discretionaryAmount.toFixed(2)}（${(100 - m.essentialRatio).toFixed(1)}%）。${m.essentialRatio < 50 ? '弹性支出占比偏高，具备较明显压缩空间。' : '整体以必要开支为主，结构较为理性。'}`);
      if (m.latteCount > 0) {
        bullets.push(`检测到 ${m.latteCount} 笔“拿铁因子”高频微消费（单笔≤¥30的饮品/零食/轻娱乐），合计 ¥${m.latteTotal.toFixed(2)}，按年折算约 ¥${(m.latteTotal * 12).toFixed(0)}。`);
      } else {
        bullets.push(`本月未检测到明显高频小额“拿铁因子”消费，日常克制力出色。`);
      }
      if (topAccount) {
        bullets.push(`主要支付渠道为【${topAccount.name}】，占比 ${topAccount.pct.toFixed(1)}%（¥${topAccount.amount.toFixed(2)}）。`);
      }

      return {
        agentId,
        title: `消费画像与语义结构报告（${m.monthKey}）`,
        summary: `已审计本月全部 ${m.txCount} 笔账单（支出 ${m.expenseCount} 笔 / 收入 ${m.incomeCount} 笔），消费重心集中在 ${top1 ? top1.name : '暂无'}，财务结构健康得分 ${m.health.breakdown[2].score}/${m.health.breakdown[2].max}。`,
        bullets,
        metrics: [
          { label: '刚需占比', value: `${m.essentialRatio}%` },
          { label: '拿铁因子', value: `¥${m.latteTotal.toFixed(0)} (${m.latteCount}笔)` },
          { label: '第一大类', value: top1 ? `${top1.name} ${top1.pct.toFixed(0)}%` : '-' }
        ]
      };
    }

    if (agentId === 'auditor') {
      const bullets = [];
      const budgetStatus = m.monthlyBudget > 0
        ? (m.projectedMonthExpense > m.monthlyBudget
          ? `按当前日均 ¥${m.dailyAvg.toFixed(2)} 线性推算，月末预计总支出 ¥${m.projectedMonthExpense.toFixed(2)}，可能超出总预算（¥${m.monthlyBudget}）约 ¥${(m.projectedMonthExpense - m.monthlyBudget).toFixed(0)}！建议未来每日支出控制在 ¥${Math.max(0, m.budgetRemaining / Math.max(1, m.daysInMonth - m.elapsedDays)).toFixed(1)} 以内。`
          : `按日均 ¥${m.dailyAvg.toFixed(2)} 线性预测，月末预计总支出 ¥${m.projectedMonthExpense.toFixed(2)}，处于总预算（¥${m.monthlyBudget}）安全区间内，预计可结余预算 ¥${(m.monthlyBudget - m.projectedMonthExpense).toFixed(0)}。`)
        : `当前尚未设定月度总预算，建议先设置合理上限以便启用风险预警。`;
      bullets.push(budgetStatus);

      if (m.anomalies.length > 0) {
        const a0 = m.anomalies[0];
        bullets.push(`Z-Score 统计异常检测触发（均值 μ=¥${m.meanExpense}，标准差 σ=¥${m.stdExpense}）：共发现 ${m.anomalies.length} 笔显著大额异常，最突出为 ${a0.date}【${a0.note}】¥${a0.amount.toFixed(2)}（Z=${a0.zScore}，达单笔均值的 ${a0.multiple} 倍）。`);
      } else {
        bullets.push(`Z-Score 异常检测未发现显著离群大额消费（均值 ¥${m.meanExpense}，波动平稳），单笔支出分布健康。`);
      }

      bullets.push(`恩格尔系数（纯餐饮/总支出）为 ${m.engelStrict}%（若计入饮品零食为 ${m.engelWithDrink}%）。${m.engelStrict > 55 ? '餐饮占比偏高，说明其余开支较少或外卖频率偏高。' : '餐饮支出在总消费中占比处于合理区间。'}`);

      if (m.overBudgetCategories.length > 0) {
        bullets.push(`分类超支告警：${m.overBudgetCategories.map(c => `${c.name}（已花 ¥${c.amount} / 预算 ¥${c.budget}）`).join('、')}。`);
      }

      return {
        agentId,
        title: `风控审计与月末预测报告（${m.monthKey}）`,
        summary: `综合财务健康评分 ${m.health.total}/100（${m.health.grade}）。当前已消耗总预算 ${m.budgetUsagePct}%，检测到 ${m.anomalies.length} 笔异常大额记录与 ${m.overBudgetCategories.length} 个超支分类。`,
        bullets,
        metrics: [
          { label: '月末预测支出', value: `¥${m.projectedMonthExpense.toFixed(0)}` },
          { label: '异常大额', value: `${m.anomalies.length} 笔` },
          { label: '恩格尔系数', value: `${m.engelStrict}%` }
        ]
      };
    }

    // planner Agent
    const elasticCats = m.categoryBreakdown.filter(c => !c.essential).slice(0, 3);
    const elasticSum = elasticCats.reduce((s, c) => s + c.amount, 0);
    const savePotential = Number((elasticSum * 0.25 + m.latteTotal * 0.35).toFixed(0));
    const activeGoal = (m.goals || []).find(g => g.saved < g.target);
    const bullets = [];

    if (elasticCats.length > 0) {
      bullets.push(`“What-If”省钱推演：若将前几项弹性支出（${elasticCats.map(c => c.name).join('、')}，合计 ¥${elasticSum.toFixed(0)}）适度压缩 25%，并把饮品高频小额减少 1/3，每月可额外省下约 ¥${Math.max(40, savePotential)}。`);
    } else {
      bullets.push(`当前弹性支出非常克制，开源（如兼职、助研、二手回血）比单纯节流更能提升结余。`);
    }

    if (activeGoal) {
      const gap = activeGoal.target - activeGoal.saved;
      const currentMonthlySave = Math.max(150, m.balance > 0 ? m.balance * 0.5 : 200);
      const baseMonths = Math.ceil(gap / currentMonthlySave);
      const boostedMonths = Math.ceil(gap / (currentMonthlySave + Math.max(50, savePotential)));
      bullets.push(`心愿目标加速测算：【${activeGoal.name}】距目标还差 ¥${gap.toFixed(0)}。按当前节奏约需 ${baseMonths} 个月；采纳上述优化后可缩短至约 ${boostedMonths} 个月达成！`);
    }

    // 推荐下月预算微调
    const suggestedTotal = m.totalIncome > 0
      ? Math.round(Math.min(m.monthlyBudget || m.totalIncome * 0.75, m.totalIncome * 0.72) / 50) * 50
      : Math.round((m.projectedMonthExpense * 0.9) / 50) * 50;
    bullets.push(`下月预算建议：推荐设定总预算 ¥${Math.max(600, suggestedTotal)}，采用“50% 刚需保障 + 30% 弹性生活 + 20% 强制储蓄”法则，每月发生活费/收入当日优先划转 ¥${Math.round(Math.max(200, (m.totalIncome || 2000) * 0.2))} 至心愿账户。`);

    if (userQuestion && /省\s*(\d+)/.test(userQuestion)) {
      const targetSave = parseInt(userQuestion.match(/省\s*(\d+)/)[1], 10);
      bullets.unshift(`针对你提出的“省下 ¥${targetSave}”目标：建议拆解为 3 项动作——① 饮品零食每周限 2 次（省约 ¥${Math.round(targetSave * 0.25)}）；② 弹性购物设置 48 小时冷静期（省约 ¥${Math.round(targetSave * 0.45)}）；③ 外卖改食堂或校内自提（省约 ¥${Math.round(targetSave * 0.3)}）。`);
    }

    return {
      agentId,
      title: `个性化省钱方案与目标路径（${m.monthKey}）`,
      summary: `本月当前结余 ¥${m.balance.toFixed(2)}（储蓄率 ${m.savingsRate}%）。通过结构化降本推演，为你挖掘出约 ¥${Math.max(40, savePotential)}/月 的无痛节流空间。`,
      bullets,
      metrics: [
        { label: '本月储蓄率', value: `${m.savingsRate}%` },
        { label: '可挖掘月省', value: `¥${Math.max(40, savePotential)}` },
        { label: '建议下月预算', value: `¥${Math.max(600, suggestedTotal)}` }
      ]
    };
  }

  function buildAnonymizedContext(metrics, anonymize = true) {
    const topCats = metrics.categoryBreakdown.slice(0, 6)
      .map(c => `${c.name}: ¥${c.amount} (${c.pct.toFixed(1)}%, 预算¥${c.budget || '未设'})`).join('; ');
    const anomDesc = metrics.anomalies.slice(0, 3)
      .map(a => `${a.date} ${ZZ.getCategory('expense', a.category).name}${anonymize ? '' : `(${a.note})`} ¥${a.amount} (Z=${a.zScore})`).join('; ') || '无';
    const goalsDesc = (metrics.goals || [])
      .map(g => `${g.name}(已存¥${g.saved}/目标¥${g.target})`).join('; ') || '无';

    return `账本统计周期: ${metrics.monthKey}（已过${metrics.elapsedDays}/${metrics.daysInMonth}天）
总支出: ¥${metrics.totalExpense} | 总收入: ¥${metrics.totalIncome} | 结余: ¥${metrics.balance} | 储蓄率: ${metrics.savingsRate}%
月度预算: ¥${metrics.monthlyBudget} (已用${metrics.budgetUsagePct}%) | 日均支出: ¥${metrics.dailyAvg} | 线性预测月末支出: ¥${metrics.projectedMonthExpense}
分类明细: ${topCats || '暂无'}
刚需占比: ${metrics.essentialRatio}% | 恩格尔系数: ${metrics.engelStrict}% | 拿铁因子(高频微消费): ${metrics.latteCount}笔共¥${metrics.latteTotal}
Z-Score异常大额: ${anomDesc}
上月总支出: ¥${metrics.prevTotalExpense} | 环比变化: ${metrics.momChangePct !== null ? metrics.momChangePct + '%' : '无数据'}
存钱目标: ${goalsDesc}
财务健康评分: ${metrics.health.total !== null ? `${metrics.health.total}/100 (${metrics.health.grade})` : '暂无数据'}`;
  }

  async function runMultiAgentDiagnosis(metrics, config) {
    const order = ['classifier', 'auditor', 'planner'];
    if (config && config.mode === 'api' && config.apiKey) {
      const ctx = buildAnonymizedContext(metrics, config.anonymize !== false);
      try {
        const results = await Promise.all(order.map(async (agentId) => {
          const agent = AGENTS[agentId];
          const localFallback = buildLocalAgentReport(agentId, metrics);
          const sysPrompt = `你是智账多智能体系统中的【${agent.name}】（${agent.role}）。${agent.desc}
请严格基于用户提供的真实账本统计数据进行分析，禁止编造不存在的数据或金额。
请用简洁、有洞察力的中文输出 JSON 对象（不要markdown代码块）：
{"title":"不超过18字标题","summary":"2句核心结论","bullets":["3-4条具体可执行且带准确数据的要点"]}`;
          const raw = await callLLMChat(config, [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `请基于以下脱敏账本统计出具你的专业智能体报告：\n${ctx}` }
          ], 0.4);
          const match = raw.match(/\{[\s\S]*\}/);
          if (!match) return { ...localFallback, source: 'local' };
          const parsed = JSON.parse(match[0]);
          return {
            agentId,
            title: parsed.title || localFallback.title,
            summary: parsed.summary || localFallback.summary,
            bullets: Array.isArray(parsed.bullets) && parsed.bullets.length ? parsed.bullets : localFallback.bullets,
            metrics: localFallback.metrics,
            source: 'api',
            model: config.model
          };
        }));
        return { reports: results, engine: 'api', model: config.model };
      } catch (err) {
        return {
          reports: order.map(id => ({ ...buildLocalAgentReport(id, metrics), source: 'local' })),
          engine: 'local',
          fallbackNotice: `云端大模型调用失败（${err.message}），已自动切换至本地多智能体定量引擎生成精准报告。`
        };
      }
    }

    return {
      reports: order.map(id => ({ ...buildLocalAgentReport(id, metrics), source: 'local' })),
      engine: 'local'
    };
  }

  function routeQuestionToAgent(question, preferredAgent) {
    if (preferredAgent && preferredAgent !== 'auto' && AGENTS[preferredAgent]) {
      return preferredAgent;
    }
    if (/异常|大额|超支|预算|恩格尔|风险|预测|月末|健康|评分/.test(question)) return 'auditor';
    if (/省钱|存钱|目标|下月|规划|建议|怎么省|结余|攒钱/.test(question)) return 'planner';
    return 'classifier';
  }

  async function askAgent(question, preferredAgent, metrics, config) {
    const agentId = routeQuestionToAgent(question, preferredAgent);
    const agent = AGENTS[agentId];

    if (config && config.mode === 'api' && config.apiKey) {
      try {
        const ctx = buildAnonymizedContext(metrics, config.anonymize !== false);
        const reply = await callLLMChat(config, [
          {
            role: 'system',
            content: `你是智账多智能体记账系统中的【${agent.name}】（${agent.role}）。${agent.desc}
请严格基于下方账本真实数据回答用户提问，禁止编造数字，回答控制在 220 字以内，条理清晰。`
          },
          {
            role: 'user',
            content: `【我的账本数据】\n${ctx}\n\n【我的问题】\n${question}`
          }
        ], 0.45);
        return { agentId, text: reply, engine: 'api', model: config.model };
      } catch (err) {
        const local = answerLocally(question, agentId, metrics);
        return {
          agentId,
          text: local + `\n\n（注：云端 API 调用失败：${err.message}，以上由本地智能体定量引擎实时计算生成。）`,
          engine: 'local'
        };
      }
    }

    return { agentId, text: answerLocally(question, agentId, metrics), engine: 'local' };
  }

  function answerLocally(question, agentId, metrics) {
    const m = metrics;
    if (m.txCount === 0) {
      return `当前月份（${m.monthKey}）暂无账单数据，先记几笔真实账单或导入你的 CSV 账单，我就能严格依据你的账本数据回答问题啦！`;
    }
    if (/花哪|去哪|占比|最大|排行|最多/.test(question)) {
      const top3 = m.categoryBreakdown.slice(0, 3)
        .map((c, i) => `${i + 1}. ${c.name}：¥${c.amount.toFixed(2)}（占比 ${c.pct.toFixed(1)}%）`).join('\n');
      const topTx = m.topExpenses[0];
      return `本月（${m.monthKey}）累计支出 ¥${m.totalExpense.toFixed(2)}，支出前三分类为：\n${top3}\n\n单笔最高消费是 ${topTx ? `${topTx.date} 的“${topTx.note}”（¥${topTx.amount.toFixed(2)}）` : '暂无'}。`;
    }
    if (/异常|大额|离群|z-score|风控/i.test(question)) {
      if (!m.anomalies.length) {
        return `我对本月 ${m.expenseCount} 笔支出做了 Z-Score 统计审计（均值 ¥${m.meanExpense}，标准差 ¥${m.stdExpense}），未发现显著离群的异常大额消费，消费节奏很平稳！`;
      }
      const list = m.anomalies.slice(0, 3)
        .map(a => `• ${a.date}【${a.note}】¥${a.amount.toFixed(2)}（Z=${a.zScore}，为均值的 ${a.multiple} 倍）`).join('\n');
      return `Z-Score 异常检测共标记 ${m.anomalies.length} 笔显著大额消费（均值 ¥${m.meanExpense}，σ=¥${m.stdExpense}）：\n${list}\n\n建议复盘是否为必要一次性开支，并在预算中单列弹性缓冲。`;
    }
    if (/恩格尔|吃饭|餐饮|奶茶|拿铁/.test(question)) {
      return `本月餐饮美食支出 ¥${(m.categoryBreakdown.find(c => c.id === 'food')?.amount || 0).toFixed(2)}，纯恩格尔系数为 ${m.engelStrict}%（若含饮品零食则为 ${m.engelWithDrink}%）。此外检测到 ${m.latteCount} 笔高频小额“拿铁因子”消费共 ¥${m.latteTotal.toFixed(2)}，若每周少点 2 杯饮品，一学期即可省下约 ¥320+。`;
    }
    if (/上月|环比|对比|变化/.test(question)) {
      if (m.momChangePct === null) return `上个月暂无支出记录，暂时无法计算月度环比变化。`;
      const dir = m.momChangePct >= 0 ? `上升 ${m.momChangePct}%` : `下降 ${Math.abs(m.momChangePct)}%`;
      return `本月总支出 ¥${m.totalExpense.toFixed(2)}，上月总支出 ¥${m.prevTotalExpense.toFixed(2)}，环比${dir}。按日均 ¥${m.dailyAvg} 线性推算，月末预计总支出 ¥${m.projectedMonthExpense.toFixed(2)}。`;
    }

    const report = buildLocalAgentReport(agentId, metrics, question);
    return `${report.summary}\n\n${report.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')}`;
  }

  async function testAPIConnection(config) {
    const reply = await callLLMChat(config, [
      { role: 'user', content: '请只回复“连接成功”四个字。' }
    ], 0);
    return reply;
  }

  ZZ.AGENTS = AGENTS;
  ZZ.API_PRESETS = API_PRESETS;
  ZZ.parseNaturalLanguage = parseNaturalLanguage;
  ZZ.parseLocally = parseLocally;
  ZZ.analyzeFinances = analyzeFinances;
  ZZ.buildLocalAgentReport = buildLocalAgentReport;
  ZZ.runMultiAgentDiagnosis = runMultiAgentDiagnosis;
  ZZ.askAgent = askAgent;
  ZZ.testAPIConnection = testAPIConnection;
})(window.ZhiZhang);
