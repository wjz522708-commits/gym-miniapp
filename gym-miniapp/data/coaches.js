// 私教团队：门店固有资料。课时费为演示数据，正式运营前替换。
const SLOT_TIMES = ['10:00', '14:00', '16:00', '19:00', '20:30'];

const COACHES = [
    {
        id: 'c-chenye',
        name: '陈野',
        initial: '陈',
        title: '力量举 / 体态矫正',
        tags: ['深蹲硬拉', '体态评估', '力量进阶'],
        years: 10,
        cert: 'NSCA-CSCS / 国家一级健身指导员',
        price: 300,
        focus: '适合想系统练力量、或者练了很久动作还是不标准的人',
        bio: '十年力量训练教学，先把动作模式练对，再谈重量。带过 300 多位会员完成第一次标准硬拉。上课会用手机录动作，当场回放给你看问题在哪。',
        accent: '#BFC9B4',
        slots: SLOT_TIMES,
    },
    {
        id: 'c-zhoumu',
        name: '周牧',
        initial: '周',
        title: '运动康复 / 拉伸',
        tags: ['筋膜放松', '肩颈改善', '体态调整'],
        years: 9,
        cert: '运动康复师 / FMS 二级',
        price: 280,
        focus: '久坐办公、肩颈腰背长期不适的人优先找他',
        bio: '久坐人群的救星。先做评估再给动作，把肩颈和髋的紧张一点点松开。不主张一上来就上重量，先把身体能用的活动度找回来。',
        accent: '#BFD6D8',
        slots: SLOT_TIMES,
    },
    {
        id: 'c-linlan',
        name: '林岚',
        initial: '林',
        title: '瑜伽 / 呼吸训练',
        tags: ['流瑜伽', '呼吸控制', '柔韧提升'],
        years: 8,
        cert: 'RYT 500 认证 / 艾扬格进阶',
        price: 260,
        focus: '想改善柔韧、睡眠质量，或者不喜欢高强度训练的人',
        bio: '从 2016 年开始带课，擅长把呼吸节奏放进动作里，让零基础的会员也能稳稳完成一节课。课后会给一套 10 分钟的家庭练习。',
        accent: '#F2C7A8',
        slots: ['10:00', '14:00', '19:00'],
    },
    {
        id: 'c-sunan',
        name: '苏念',
        initial: '苏',
        title: '普拉提 / 产后修复',
        tags: ['普拉提', '核心稳定', '产后修复'],
        years: 7,
        cert: 'STOTT PILATES 全器械认证',
        price: 320,
        focus: '产后恢复、核心无力、想做低冲击训练的女性会员',
        bio: '注重细节和呼吸配合，擅长用小球、弹力带做小幅度但精准的控制训练。节奏不快，但每个动作都能找到该发力的地方。',
        accent: '#E7C7D2',
        slots: ['10:00', '16:00', '19:00'],
    },
    {
        id: 'c-hejia',
        name: '何嘉',
        initial: '何',
        title: '搏击 / 高强度间歇',
        tags: ['搏击操', 'HIIT', '爆发力'],
        years: 5,
        cert: '国家二级运动员 / Les Mills BODYCOMBAT',
        price: 260,
        focus: '想出汗、想释放压力、觉得器械训练太枯燥的人',
        bio: '运动员出身，课堂强度偏高但会给替代动作。想练体能又坚持不下来的人，跟着他上两节课基本就习惯了。',
        accent: '#C9C4E0',
        slots: ['14:00', '19:00', '20:30'],
    },
    {
        id: 'c-zhengkai',
        name: '郑凯',
        initial: '郑',
        title: '有氧耐力 / 减脂',
        tags: ['动感单车', '心肺耐力', '燃脂节奏'],
        years: 6,
        cert: 'Schwinn 单车教练认证',
        price: 240,
        focus: '以减脂为主要目标、需要有人盯强度和饮食的人',
        bio: '课堂节奏感很强，音乐一起就不容易掉队。减脂课会给一份简单可执行的饮食建议，不搞极端节食那一套。',
        accent: '#F5D6A0',
        slots: ['10:00', '16:00', '20:30'],
    },
];

// 新人第一次进店推荐的三位：覆盖「想练器械」「久坐肩颈」「零基础不想上强度」三条常见需求
const NEWBIE_PICKS = [
    { id: 'c-chenye', reason: '第一次摸器械，先把动作练对' },
    { id: 'c-zhoumu', reason: '久坐肩颈紧，先松再练' },
    { id: 'c-linlan', reason: '零基础、不想一上来就上强度' },
];

function coachById(id) {
    return COACHES.filter((item) => item.id === id)[0] || null;
}

function newbiePicks() {
    return NEWBIE_PICKS
        .map((pick) => {
            const coach = coachById(pick.id);
            return coach ? Object.assign({}, coach, { reason: pick.reason }) : null;
        })
        .filter(Boolean);
}

module.exports = { COACHES, SLOT_TIMES, coachById, newbiePicks };
