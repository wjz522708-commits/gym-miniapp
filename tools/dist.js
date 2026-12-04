#!/usr/bin/env node
// 导出两套可以直接导入微信开发者工具的工程：
//
//   node tools/dist.js
//     dist/full/gym-miniapp     完整商业版（C）
//     dist/review/gym-miniapp   个人主体审核版（A）
//
// 两份代码内容一致，只有 config/mode.js 不同。
// 导入方式：微信开发者工具 → 导入项目 → 选对应的 gym-miniapp 目录。

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'gym-miniapp');
const DIST = path.join(ROOT, 'dist');

const SKIP_DIRS = new Set(['node_modules', 'test', 'raw']);
const SKIP_EXT = new Set(['.py', '.md']);

const VARIANTS = [
    { name: 'full', mode: 'full', demo: false, title: '完整商业版' },
    { name: 'review', mode: 'review', demo: true, title: '个人主体审核版' },
];

function shouldCopy(from) {
    const base = path.basename(from);
    if (SKIP_DIRS.has(base)) return false;
    if (SKIP_EXT.has(path.extname(base))) return false;
    return true;
}

function dirSize(dir) {
    let total = 0;
    const walk = (current) => {
        fs.readdirSync(current, { withFileTypes: true }).forEach((entry) => {
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) walk(full);
            else total += fs.statSync(full).size;
        });
    };
    walk(dir);
    return total;
}

function human(bytes) {
    if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)}M`;
    return `${Math.round(bytes / 1024)}K`;
}

function writeMode(file, mode, demo) {
    let text = fs.readFileSync(file, 'utf8');
    text = text.replace(/MODE:\s*'[a-z]+'/, `MODE: '${mode}'`);
    text = text.replace(/DEMO_LOGIN:\s*(true|false)/, `DEMO_LOGIN: ${demo}`);
    fs.writeFileSync(file, text, 'utf8');
}

function main() {
    if (!fs.existsSync(SRC)) {
        console.error('找不到 gym-miniapp 目录');
        process.exitCode = 1;
        return;
    }

    // 不整目录删除：沙箱环境下 rmSync 可能被拦。逐个覆盖写入即可，
    // cpSync 的 recursive 会覆盖同名文件，残留的旧文件不影响运行。
    VARIANTS.forEach((variant) => {
        const target = path.join(DIST, variant.name, 'gym-miniapp');
        fs.mkdirSync(target, { recursive: true });
        fs.cpSync(SRC, target, { recursive: true, filter: shouldCopy });
        writeMode(path.join(target, 'config', 'mode.js'), variant.mode, variant.demo);
        console.log(`✓ dist/${variant.name}/gym-miniapp   ${variant.title}   ${human(dirSize(target))}`);
    });

    console.log('');
    console.log('导入：微信开发者工具 → 导入项目 → 选上面某个 gym-miniapp 目录');
    console.log('注意：dist 只是导出快照，改代码请改 gym-miniapp 再重新导出。');
}

main();
