'use strict';

// 读取同目录 .env（没有就用系统环境变量），不引第三方依赖。
const fs = require('fs');

function loadEnvFile(file) {
    let text;
    try {
        text = fs.readFileSync(file, 'utf8');
    } catch (error) {
        return {};
    }
    const loaded = {};
    text.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.charAt(0) === '#') return;
        const index = trimmed.indexOf('=');
        if (index <= 0) return;
        const key = trimmed.slice(0, index).trim();
        let value = trimmed.slice(index + 1).trim();
        if (value.length >= 2) {
            const first = value.charAt(0);
            const last = value.charAt(value.length - 1);
            if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
                value = value.slice(1, -1);
            }
        }
        loaded[key] = value;
        if (process.env[key] === undefined) process.env[key] = value;
    });
    return loaded;
}

module.exports = { loadEnvFile };
