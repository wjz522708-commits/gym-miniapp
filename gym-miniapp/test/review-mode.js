// 审核版验收的入口：临时把 config/mode.js 切成 review，跑完自动切回来。
// 用子进程跑，保证模块缓存是干净的（配置在 require 时就定下来了）。
//
//   node test/review-mode.js

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = path.join(__dirname, '..', 'config', 'mode.js');
const original = fs.readFileSync(CONFIG, 'utf8');

function writeMode(mode, demo) {
    let text = original;
    text = text.replace(/MODE:\s*'[a-z]+'/, `MODE: '${mode}'`);
    text = text.replace(/DEMO_LOGIN:\s*(true|false)/, `DEMO_LOGIN: ${demo}`);
    fs.writeFileSync(CONFIG, text, 'utf8');
}

let code = 0;
try {
    writeMode('review', true);
    execFileSync(process.execPath, [path.join(__dirname, 'review-flow.js')], { stdio: 'inherit' });
} catch (error) {
    code = typeof error.status === 'number' ? error.status : 1;
} finally {
    fs.writeFileSync(CONFIG, original, 'utf8');
    console.log('\n已恢复 config/mode.js 原配置');
}

process.exit(code);
