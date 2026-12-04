#!/usr/bin/env node
// 一键切换运行模式。
//
//   node tools/mode.js full     完整商业版（C）：价格、收银台、订单、支付链路
//   node tools/mode.js review   个人主体审核版（A）：无交易，演示登录，给审核员
//   node tools/mode.js online   个人主体上线版：无交易，真实手机号登录
//
// 只改 gym-miniapp/config/mode.js 两行，其余代码不动。

const fs = require('fs');
const path = require('path');

const CONFIG = path.join(__dirname, '..', 'gym-miniapp', 'config', 'mode.js');

const PRESETS = {
    full: {
        MODE: 'full',
        DEMO_LOGIN: false,
        title: '完整商业版',
        desc: '会员卡价格、收银台、订单、微信支付链路全部可用。用于自用、体验版，或个体户主体认证后上线。',
    },
    review: {
        MODE: 'review',
        DEMO_LOGIN: true,
        title: '个人主体审核版',
        desc: '不出现价格与交易入口；登录走演示通道（任意手机号 + 任意 6 位数字），数据留在本机。',
    },
    online: {
        MODE: 'review',
        DEMO_LOGIN: false,
        title: '个人主体上线版',
        desc: '不出现价格与交易入口；登录走真实短信，数据存云端。审核通过后切到这个模式再发布。',
    },
};

function read() {
    return fs.readFileSync(CONFIG, 'utf8');
}

function current() {
    const text = read();
    const modeMatch = text.match(/MODE:\s*'([a-z]+)'/);
    const demoMatch = text.match(/DEMO_LOGIN:\s*(true|false)/);
    const mode = modeMatch ? modeMatch[1] : '?';
    const demo = demoMatch ? demoMatch[1] === 'true' : false;
    if (mode === 'full') return 'full';
    return demo ? 'review' : 'online';
}

function apply(name) {
    const preset = PRESETS[name];
    let text = read();
    text = text.replace(/MODE:\s*'[a-z]+'/, `MODE: '${preset.MODE}'`);
    text = text.replace(/DEMO_LOGIN:\s*(true|false)/, `DEMO_LOGIN: ${preset.DEMO_LOGIN}`);
    fs.writeFileSync(CONFIG, text, 'utf8');
    return preset;
}

function main() {
    const target = (process.argv[2] || '').trim();

    if (!target || target === 'status') {
        const now = current();
        const preset = PRESETS[now];
        console.log(`当前模式：${now}  ${preset ? preset.title : ''}`);
        if (preset) console.log(preset.desc);
        console.log('');
        console.log('可切换：');
        Object.keys(PRESETS).forEach((key) => {
            console.log(`  node tools/mode.js ${key.padEnd(7)} ${PRESETS[key].title}`);
        });
        return;
    }

    if (!PRESETS[target]) {
        console.error(`未知模式：${target}`);
        console.error('可用：' + Object.keys(PRESETS).join(' / '));
        process.exitCode = 1;
        return;
    }

    const preset = apply(target);
    console.log(`已切换到 ${target} —— ${preset.title}`);
    console.log(preset.desc);
    console.log('');
    console.log('下一步：重新编译预览，或在微信开发者工具里点「编译」。');
}

main();
