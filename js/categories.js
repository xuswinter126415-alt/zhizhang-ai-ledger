/**
 * 智账 · AI 智能体记账助手
 * 分类体系、支付账户、SVG 图标库与智能分类语义词典
 */
window.ZhiZhang = window.ZhiZhang || {};

(function (ZZ) {
  const ICONS = {
    food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
    drink: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" x2="6" y1="2" y2="4"/><line x1="10" x2="10" y1="2" y2="4"/><line x1="14" x2="14" y1="2" y2="4"/></svg>',
    transport: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>',
    shopping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    study: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h6"/><path d="M8 11h8"/></svg>',
    entertainment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M6 12h4"/><path d="M8 10v4"/><circle cx="15" cy="11" r="1"/><circle cx="17" cy="13" r="1"/></svg>',
    housing: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    medical: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/></svg>',
    social: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    digital: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>',
    other: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    allowance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>',
    salary: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/></svg>',
    scholarship: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    invest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
    refund: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>'
  };

  const EXPENSE_CATEGORIES = [
    {
      id: 'food',
      name: '餐饮美食',
      color: '#F97316',
      bg: '#FFF7ED',
      essential: true,
      icon: ICONS.food,
      keywords: [
        ['食堂', 5], ['外卖', 5], ['美团', 4], ['饿了么', 4], ['早餐', 5], ['早饭', 5],
        ['午饭', 5], ['午餐', 5], ['晚饭', 5], ['晚餐', 5], ['夜宵', 5], ['宵夜', 5],
        ['麻辣烫', 5], ['火锅', 5], ['烧烤', 5], ['盖浇饭', 5], ['面条', 4], ['拉面', 5],
        ['米线', 5], ['炒菜', 4], ['快餐', 4], ['麦当劳', 5], ['肯德基', 5], ['KFC', 5],
        ['汉堡', 5], ['披萨', 5], ['寿司', 5], ['烤肉', 5], ['包子', 4], ['煎饼', 4],
        ['饺子', 4], ['便当', 4], ['盒饭', 4], ['吃饭', 5], ['干饭', 5], ['餐厅', 4],
        ['饭店', 4], ['菜市场', 4], ['买菜', 5], ['水果', 3], ['沙拉', 4], ['轻食', 4],
        ['粉', 2], ['面', 2], ['饭', 3], ['餐', 3]
      ]
    },
    {
      id: 'drink',
      name: '饮品零食',
      color: '#EC4899',
      bg: '#FDF2F8',
      essential: false,
      icon: ICONS.drink,
      keywords: [
        ['奶茶', 6], ['瑞幸', 6], ['星巴克', 6], ['库迪', 6], ['霸王茶姬', 6], ['喜茶', 6],
        ['蜜雪冰城', 6], ['古茗', 6], ['茶百道', 6], ['一点点', 5], ['沪上阿姨', 6], ['咖啡', 6],
        ['拿铁', 6], ['美式', 5], ['生椰', 5], ['果茶', 5], ['饮料', 5], ['可乐', 5],
        ['矿泉水', 4], ['零食', 5], ['薯片', 5], ['面包', 4], ['蛋糕', 5], ['甜品', 5],
        ['冰淇淋', 5], ['雪糕', 5], ['酸奶', 4], ['牛奶', 4], ['坚果', 4], ['辣条', 5],
        ['巧克力', 5], ['饼干', 5], ['罗森', 3], ['全家', 3], ['711', 3], ['便利店', 3],
        ['小卖部', 4]
      ]
    },
    {
      id: 'transport',
      name: '交通出行',
      color: '#0EA5E9',
      bg: '#F0F9FF',
      essential: true,
      icon: ICONS.transport,
      keywords: [
        ['地铁', 6], ['公交', 6], ['打车', 6], ['滴滴', 6], ['高德打车', 6], ['网约车', 6],
        ['出租车', 6], ['高铁', 6], ['火车票', 6], ['火车', 5], ['12306', 6], ['动车', 6],
        ['机票', 6], ['飞机', 5], ['单车', 5], ['哈啰', 5], ['美团单车', 6], ['青桔', 5],
        ['共享单车', 6], ['电动车', 5], ['充电', 3], ['加油', 6], ['停车', 5], ['过路费', 6],
        ['交通卡', 6], ['乘车码', 6], ['车票', 5], ['校车', 5], ['通勤', 5]
      ]
    },
    {
      id: 'study',
      name: '学习办公',
      color: '#4F46E5',
      bg: '#EEF2FF',
      essential: true,
      icon: ICONS.study,
      keywords: [
        ['教材', 6], ['书', 3], ['买书', 6], ['打印', 6], ['复印', 6], ['文具', 6],
        ['笔', 3], ['笔记本', 5], ['考研', 6], ['四六级', 6], ['报名费', 6], ['考试', 5],
        ['网课', 6], ['课程', 5], ['资料', 5], ['论文', 6], ['查重', 6], ['知网', 6],
        ['GPT', 6], ['ChatGPT', 6], ['Claude', 6], ['API', 5], ['云服务器', 6], ['域名', 5],
        ['软件', 4], ['WPS', 5], ['Notion', 5], ['百度网盘', 5], ['题库', 6], ['实验', 4],
        ['培训', 5], ['自习室', 6]
      ]
    },
    {
      id: 'shopping',
      name: '服饰购物',
      color: '#8B5CF6',
      bg: '#F5F3FF',
      essential: false,
      icon: ICONS.shopping,
      keywords: [
        ['淘宝', 5], ['京东', 4], ['拼多多', 5], ['得物', 6], ['唯品会', 5], ['衣服', 6],
        ['外套', 6], ['卫衣', 6], ['裤子', 6], ['鞋子', 6], ['运动鞋', 6], ['球鞋', 6],
        ['护肤', 6], ['化妆品', 6], ['口红', 6], ['洗面奶', 6], ['防晒', 5], ['洗发水', 5],
        ['日用品', 5], ['纸巾', 5], ['抽纸', 5], ['洗衣液', 5], ['超市', 4], ['快递', 4],
        ['盲盒', 5], ['包包', 5], ['帽子', 5], ['袜子', 5], ['优衣库', 6], ['商场', 4],
        ['购物', 5], ['网购', 5]
      ]
    },
    {
      id: 'entertainment',
      name: '休闲娱乐',
      color: '#14B8A6',
      bg: '#F0FDFA',
      essential: false,
      icon: ICONS.entertainment,
      keywords: [
        ['电影', 6], ['电影票', 6], ['猫眼', 5], ['淘票票', 5], ['游戏', 6], ['Steam', 6],
        ['充值', 4], ['点券', 6], ['皮肤', 5], ['王者', 5], ['原神', 6], ['崩铁', 6],
        ['KTV', 6], ['剧本杀', 6], ['密室', 6], ['桌游', 6], ['台球', 6], ['网吧', 6],
        ['网咖', 6], ['演唱会', 6], ['展览', 5], ['门票', 5], ['旅游', 6], ['景区', 6],
        ['视频会员', 6], ['B站', 5], ['大会员', 6], ['腾讯视频', 6], ['爱奇艺', 6], ['网易云', 6],
        ['QQ音乐', 6], ['Spotify', 6], ['健身', 5], ['球馆', 5], ['羽毛球', 5], ['游泳', 5]
      ]
    },
    {
      id: 'housing',
      name: '居住水电',
      color: '#64748B',
      bg: '#F8FAFC',
      essential: true,
      icon: ICONS.housing,
      keywords: [
        ['房租', 7], ['租房', 7], ['水费', 6], ['电费', 6], ['水电', 6], ['宿舍', 5],
        ['寝室', 5], ['话费', 6], ['流量', 6], ['宽带', 6], ['校园网', 6], ['网费', 6],
        ['物业', 6], ['燃气', 6], ['暖气', 6], ['洗衣机', 5], ['洗衣', 4], ['烘干', 5],
        ['热水', 5], ['充水卡', 6], ['充电费', 6], ['床品', 5]
      ]
    },
    {
      id: 'social',
      name: '社交人情',
      color: '#F59E0B',
      bg: '#FFFBEB',
      essential: false,
      icon: ICONS.social,
      keywords: [
        ['聚餐', 6], ['请客', 6], ['AA', 5], ['平摊', 5], ['礼物', 6], ['生日', 6],
        ['红包', 6], ['份子钱', 7], ['转账给', 4], ['社团', 5], ['班费', 6], ['团建', 6],
        ['约会', 6], ['鲜花', 6], ['送礼', 6], ['伴手礼', 6]
      ]
    },
    {
      id: 'medical',
      name: '医疗健康',
      color: '#EF4444',
      bg: '#FEF2F2',
      essential: true,
      icon: ICONS.medical,
      keywords: [
        ['医院', 7], ['看病', 7], ['挂号', 7], ['药店', 7], ['买药', 7], ['感冒药', 7],
        ['校医院', 7], ['体检', 6], ['牙科', 7], ['洗牙', 6], ['配镜', 6], ['眼镜', 5],
        ['隐形眼镜', 6], ['医保', 6], ['口罩', 5], ['创可贴', 6], ['保健', 5], ['维生素', 5]
      ]
    },
    {
      id: 'digital',
      name: '数码电器',
      color: '#0284C7',
      bg: '#F0F9FF',
      essential: false,
      icon: ICONS.digital,
      keywords: [
        ['手机', 6], ['耳机', 6], ['AirPods', 6], ['键盘', 6], ['鼠标', 6], ['充电宝', 6],
        ['数据线', 6], ['手机壳', 6], ['贴膜', 6], ['电脑', 6], ['平板', 6], ['iPad', 6],
        ['U盘', 6], ['硬盘', 6], ['路由器', 6], ['吹风机', 6], ['台灯', 5], ['维修', 5]
      ]
    },
    {
      id: 'other',
      name: '其他支出',
      color: '#94A3B8',
      bg: '#F1F5F9',
      essential: false,
      icon: ICONS.other,
      keywords: [
        ['理发', 5], ['剪头发', 5], ['杂项', 5], ['其他', 3], ['手续费', 5]
      ]
    }
  ];

  const INCOME_CATEGORIES = [
    {
      id: 'allowance',
      name: '生活费',
      color: '#10B981',
      bg: '#ECFDF5',
      icon: ICONS.allowance,
      keywords: [
        ['生活费', 7], ['父母', 6], ['爸妈', 6], ['家里打钱', 7], ['零花钱', 6], ['家人转账', 6]
      ]
    },
    {
      id: 'salary',
      name: '兼职实习',
      color: '#059669',
      bg: '#ECFDF5',
      icon: ICONS.salary,
      keywords: [
        ['工资', 7], ['薪水', 7], ['实习', 6], ['兼职', 7], ['家教', 7], ['稿费', 7],
        ['劳务', 7], ['助研', 7], ['助教', 7], ['勤工助学', 7], ['发薪', 7], ['外包', 6],
        ['接单', 6], ['设计费', 6]
      ]
    },
    {
      id: 'scholarship',
      name: '奖助补贴',
      color: '#0D9488',
      bg: '#F0FDFA',
      icon: ICONS.scholarship,
      keywords: [
        ['奖学金', 8], ['助学金', 8], ['补助', 7], ['补贴', 7], ['奖金', 7], ['竞赛奖', 7],
        ['评奖', 6], ['津贴', 7]
      ]
    },
    {
      id: 'invest',
      name: '理财收益',
      color: '#16A34A',
      bg: '#F0FDF4',
      icon: ICONS.invest,
      keywords: [
        ['利息', 7], ['余额宝', 7], ['理财', 7], ['基金', 6], ['分红', 7], ['收益', 6],
        ['股票', 6]
      ]
    },
    {
      id: 'refund',
      name: '退款转卖',
      color: '#22C55E',
      bg: '#F0FDF4',
      icon: ICONS.refund,
      keywords: [
        ['退款', 8], ['退货', 7], ['闲鱼', 7], ['转卖', 7], ['二手', 6], ['报销', 7],
        ['AA收款', 7], ['返现', 7], ['还钱', 6], ['红包收入', 6], ['中奖', 6]
      ]
    },
    {
      id: 'other_income',
      name: '其他收入',
      color: '#34D399',
      bg: '#ECFDF5',
      icon: ICONS.other,
      keywords: [
        ['收入', 3], ['收款', 4], ['进账', 5], ['到账', 5], ['赚了', 5]
      ]
    }
  ];

  const ACCOUNTS = [
    { id: 'wechat', name: '微信支付', color: '#07C160', keywords: ['微信', 'wx', '零钱', '微信支付'] },
    { id: 'alipay', name: '支付宝', color: '#1677FF', keywords: ['支付宝', '花呗', '余额宝', 'zfb'] },
    { id: 'campus', name: '校园一卡通', color: '#0F766E', keywords: ['校园卡', '饭卡', '一卡通', '水卡'] },
    { id: 'bank', name: '银行卡', color: '#475569', keywords: ['银行卡', '储蓄卡', '信用卡', '招行', '工行', '建行', '农行', '中行', '卡里'] },
    { id: 'cash', name: '现金', color: '#D97706', keywords: ['现金', '纸币', '钞票'] }
  ];

  function getCategory(type, id) {
    const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    return list.find(c => c.id === id) || list[list.length - 1];
  }

  function getAccount(id) {
    return ACCOUNTS.find(a => a.id === id) || ACCOUNTS[0];
  }

  ZZ.ICONS = ICONS;
  ZZ.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
  ZZ.INCOME_CATEGORIES = INCOME_CATEGORIES;
  ZZ.ACCOUNTS = ACCOUNTS;
  ZZ.getCategory = getCategory;
  ZZ.getAccount = getAccount;
})(window.ZhiZhang);
