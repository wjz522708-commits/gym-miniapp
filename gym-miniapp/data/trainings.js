// 训练计划：门店自有内容，动作与组数按常规训练逻辑编排，可按需替换。
const GOALS = ['全部', '增肌', '减脂', '塑形', '恢复'];

const TRAININGS = [
    {
        id: 't-full-body',
        name: '全身唤醒',
        subtitle: '第一次进馆就练这套',
        goal: '增肌',
        level: '入门',
        minutes: 30,
        kcal: 180,
        accent: '#4c8dff',
        equipment: ['哑铃', '龙门架'],
        desc: '把全身大肌群过一遍，动作简单、组间休息充足，适合刚办卡或停练很久之后重新开始。',
        moves: [
            { name: '高脚杯深蹲', sets: 3, reps: '12 次', rest: '60 秒', tip: '哑铃抱在胸前，下蹲到大腿接近平行，膝盖对准脚尖方向。' },
            { name: '哑铃卧推', sets: 3, reps: '10 次', rest: '60 秒', tip: '肩胛骨收紧贴凳，下放到底时肘部略低于躯干。' },
            { name: '坐姿划船', sets: 3, reps: '12 次', rest: '60 秒', tip: '先收肩胛再拉手，别用腰往后甩。' },
            { name: '哑铃罗马尼亚硬拉', sets: 3, reps: '10 次', rest: '75 秒', tip: '髋往后推，背部保持中立，感受大腿后侧拉伸。' },
            { name: '哑铃肩推', sets: 3, reps: '10 次', rest: '60 秒', tip: '核心收紧，不要塌腰借力。' },
            { name: '平板支撑', sets: 3, reps: '40 秒', rest: '45 秒', tip: '臀部夹紧，身体一条直线，宁可缩短时间也别塌腰。' },
        ],
    },
    {
        id: 't-hiit',
        name: 'HIIT 燃脂',
        subtitle: '20 分钟顶一小时慢跑',
        goal: '减脂',
        level: '进阶',
        minutes: 20,
        kcal: 260,
        accent: '#FF6B3D',
        equipment: ['战绳', '药球', '壶铃'],
        desc: '高强度间歇，心率拉到高位后短暂恢复，训练结束后仍会持续消耗。心肺基础较弱的话先做减脂循环。',
        moves: [
            { name: '战绳交替波浪', sets: 4, reps: '30 秒', rest: '30 秒', tip: '半蹲稳住重心，用手臂快速交替，别整个人上下弹。' },
            { name: '壶铃摆荡', sets: 4, reps: '15 次', rest: '30 秒', tip: '发力来自髋部铰链，不是用手臂提。' },
            { name: '药球砸地', sets: 4, reps: '12 次', rest: '30 秒', tip: '举过头顶后全身发力向下砸，落地时屈膝缓冲。' },
            { name: '波比跳', sets: 4, reps: '10 次', rest: '45 秒', tip: '累了可以去掉跳跃，改成走步起身。' },
            { name: '登山跑', sets: 4, reps: '30 秒', rest: '30 秒', tip: '肩膀在手腕正上方，髋部别上下起伏。' },
        ],
    },
    {
        id: 't-upper',
        name: '上肢推拉',
        subtitle: '胸背肩手臂分化训练',
        goal: '增肌',
        level: '进阶',
        minutes: 45,
        kcal: 240,
        accent: '#7EC8F0',
        equipment: ['杠铃', '龙门架', '哑铃'],
        desc: '推与拉交替编排，兼顾胸背厚度与肩部线条。组间休息给足，重量优先于次数。',
        moves: [
            { name: '杠铃卧推', sets: 4, reps: '8 次', rest: '120 秒', tip: '起杠后先稳住肩胛，下放到触胸再推起。' },
            { name: '引体向上 / 高位下拉', sets: 4, reps: '8–10 次', rest: '90 秒', tip: '拉不动就用助力带或换高位下拉，别靠甩身体。' },
            { name: '上斜哑铃卧推', sets: 3, reps: '10 次', rest: '90 秒', tip: '凳面 30 度左右，重点在上胸。' },
            { name: '坐姿绳索划船', sets: 3, reps: '12 次', rest: '75 秒', tip: '拉到腹部时停顿一秒，感受背部收紧。' },
            { name: '哑铃侧平举', sets: 3, reps: '15 次', rest: '60 秒', tip: '小重量多次数，抬到与肩同高即可。' },
            { name: '绳索下压', sets: 3, reps: '12 次', rest: '60 秒', tip: '大臂夹紧身体，只有小臂动。' },
            { name: '哑铃弯举', sets: 3, reps: '12 次', rest: '60 秒', tip: '下放阶段慢一点，别靠惯性甩。' },
        ],
    },
    {
        id: 't-legs',
        name: '下肢力量',
        subtitle: '腿和臀是全身发动机',
        goal: '增肌',
        level: '进阶',
        minutes: 45,
        kcal: 300,
        accent: '#B9A6F0',
        equipment: ['杠铃', '深蹲架', '腿举机'],
        desc: '以深蹲为主项，配合髋主导动作。练完第二天大概率会酸，建议安排在休息日前一天。',
        moves: [
            { name: '杠铃深蹲', sets: 4, reps: '6–8 次', rest: '150 秒', tip: '起杠前先收紧核心，全程保持背部中立。' },
            { name: '罗马尼亚硬拉', sets: 4, reps: '8 次', rest: '120 秒', tip: '杠铃贴腿下放，感觉到大腿后侧拉满再起身。' },
            { name: '腿举', sets: 3, reps: '12 次', rest: '90 秒', tip: '膝盖不要锁死，下放到 90 度左右。' },
            { name: '保加利亚分腿蹲', sets: 3, reps: '10 次 / 侧', rest: '90 秒', tip: '重心压在前脚，后脚只做支撑。' },
            { name: '坐姿腿屈伸', sets: 3, reps: '15 次', rest: '60 秒', tip: '顶峰收缩停一秒，慢慢放回。' },
            { name: '站姿提踵', sets: 4, reps: '20 次', rest: '45 秒', tip: '下放到最低点拉伸小腿，再顶到最高。' },
        ],
    },
    {
        id: 't-core',
        name: '核心稳定',
        subtitle: '15 分钟，腰不酸的秘密',
        goal: '塑形',
        level: '入门',
        minutes: 15,
        kcal: 90,
        accent: '#F0C46B',
        equipment: ['瑜伽垫', '药球'],
        desc: '不追求卷腹次数，重点在抗伸展和抗旋转。久坐腰酸的人每周做三次，两周就能感觉不一样。',
        moves: [
            { name: '死虫式', sets: 3, reps: '10 次 / 侧', rest: '40 秒', tip: '腰部始终贴地，对侧手脚缓慢伸出。' },
            { name: '侧平板支撑', sets: 3, reps: '30 秒 / 侧', rest: '40 秒', tip: '髋部顶高，身体一条直线，别塌腰。' },
            { name: '鸟狗式', sets: 3, reps: '10 次 / 侧', rest: '40 秒', tip: '伸出的手脚不要高过躯干，稳住不晃。' },
            { name: '药球俄罗斯转体', sets: 3, reps: '16 次', rest: '45 秒', tip: '转动来自胸椎，腰别跟着甩。' },
            { name: '臀桥', sets: 3, reps: '15 次', rest: '40 秒', tip: '顶到髋部完全伸展，停一秒再放下。' },
        ],
    },
    {
        id: 't-circuit',
        name: '减脂循环',
        subtitle: '器械区就能完成的燃脂',
        goal: '减脂',
        level: '入门',
        minutes: 35,
        kcal: 280,
        accent: '#F08CA8',
        equipment: ['跑步机', '哑铃', '划船机'],
        desc: '有氧和力量交替，心率保持在中等偏上。体重基数较大、或刚开始运动的人从这套入手更安全。',
        moves: [
            { name: '快走热身', sets: 1, reps: '5 分钟', rest: '—', tip: '坡度 6–8，速度以能说话但唱不了歌为准。' },
            { name: '哑铃高脚杯深蹲', sets: 3, reps: '15 次', rest: '45 秒', tip: '节奏放慢，下蹲 3 秒起身 1 秒。' },
            { name: '划船机', sets: 3, reps: '3 分钟', rest: '60 秒', tip: '腿—髋—手顺序发力，回程反过来。' },
            { name: '哑铃推举 + 深蹲组合', sets: 3, reps: '12 次', rest: '45 秒', tip: '一个动作里完成蹲和推，注意呼吸别憋气。' },
            { name: '坡度快走收尾', sets: 1, reps: '8 分钟', rest: '—', tip: '保持中等强度，让心率慢慢降下来。' },
        ],
    },
    {
        id: 't-stretch',
        name: '训练后拉伸',
        subtitle: '练完别急着走',
        goal: '恢复',
        level: '入门',
        minutes: 12,
        kcal: 40,
        accent: '#8FD9C4',
        equipment: ['瑜伽垫', '泡沫轴'],
        desc: '训练结束后做一遍，每个动作静态保持 30 秒，呼吸放慢。能明显减轻第二天的酸胀。',
        moves: [
            { name: '泡沫轴放松大腿前侧', sets: 1, reps: '60 秒 / 侧', rest: '—', tip: '压在酸点上停留，慢慢呼吸。' },
            { name: '泡沫轴放松背部', sets: 1, reps: '60 秒', rest: '—', tip: '避开腰椎，只滚胸椎段。' },
            { name: '站姿股四头肌拉伸', sets: 1, reps: '30 秒 / 侧', rest: '—', tip: '膝盖并拢，髋部往前顶。' },
            { name: '坐姿腘绳肌拉伸', sets: 1, reps: '30 秒 / 侧', rest: '—', tip: '背挺直，从髋部折叠而不是弓背。' },
            { name: '胸部门框拉伸', sets: 1, reps: '30 秒 / 侧', rest: '—', tip: '前臂贴门框，身体缓慢前移。' },
            { name: '婴儿式放松', sets: 1, reps: '60 秒', rest: '—', tip: '额头贴垫，手臂往前伸远，把呼吸放到后背。' },
        ],
    },
];

function trainingById(id) {
    return TRAININGS.filter((item) => item.id === id)[0] || null;
}

function trainingsByGoal(goal) {
    if (!goal || goal === '全部') return TRAININGS;
    return TRAININGS.filter((item) => item.goal === goal);
}

module.exports = { GOALS, TRAININGS, trainingById, trainingsByGoal };
