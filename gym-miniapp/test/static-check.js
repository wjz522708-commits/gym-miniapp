// 静态检查：WXML 标签闭合、事件方法存在、图片引用存在、组件声明完整
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const problems = [];

function read(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function walk(dir, out) {
    fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach((item) => {
        const rel = dir + '/' + item.name;
        if (item.isDirectory()) walk(rel, out);
        else out.push(rel);
    });
    return out;
}

const files = walk('pages', []).concat(walk('components', []));

/* 1. 事件绑定必须有同名方法 */
files.filter((f) => f.endsWith('.wxml')).forEach((wxml) => {
    const js = wxml.replace(/\.wxml$/, '.js');
    if (!fs.existsSync(path.join(ROOT, js))) return;
    const source = read(js);
    const markup = read(wxml);
    const handlers = new Set();
    const re = /(?:bind|catch)(?::)?[a-z]+="([A-Za-z_$][\w$]*)"/g;
    let match;
    while ((match = re.exec(markup)) !== null) handlers.add(match[1]);
    handlers.forEach((name) => {
        const defined = new RegExp('(^|[\\s,{])' + name + '\\s*[:(]', 'm').test(source);
        if (!defined) problems.push(`${wxml} 绑定了 ${name}，但 ${js} 里没有这个方法`);
    });
});

/* 2. 标签栈闭合 */
files.filter((f) => f.endsWith('.wxml')).forEach((wxml) => {
    const markup = read(wxml).replace(/<!--[\s\S]*?-->/g, '');
    const stack = [];
    const re = /<\/?([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g;
    let match;
    while ((match = re.exec(markup)) !== null) {
        const tag = match[1];
        const closing = match[0].startsWith('</');
        const selfClose = match[3] === '/';
        if (closing) {
            const top = stack.pop();
            if (top !== tag) problems.push(`${wxml} 标签不匹配：期望 </${top}>，实际 </${tag}>`);
        } else if (!selfClose) {
            stack.push(tag);
        }
    }
    if (stack.length > 0) problems.push(`${wxml} 未闭合标签：${stack.join(',')}`);
});

/* 3. 图片引用存在 */
files.filter((f) => f.endsWith('.wxml')).forEach((wxml) => {
    const markup = read(wxml);
    const re = /\/assets\/img\/([A-Za-z0-9_-]+)\.png/g;
    let match;
    while ((match = re.exec(markup)) !== null) {
        const target = path.join(ROOT, 'assets/img', match[1] + '.png');
        if (!fs.existsSync(target)) problems.push(`${wxml} 引用了不存在的图片 assets/img/${match[1]}.png`);
    }
});

/* 4. 组件四件套 + json 声明 */
files.filter((f) => f.endsWith('.wxml') && f.startsWith('components/')).forEach((wxml) => {
    const base = wxml.replace(/\.wxml$/, '');
    ['.js', '.json', '.wxss'].forEach((ext) => {
        if (!fs.existsSync(path.join(ROOT, base + ext))) problems.push(`${base}${ext} 缺失`);
    });
    const json = JSON.parse(read(base + '.json'));
    if (json.component !== true) problems.push(`${base}.json 没有声明 component: true`);
});

/* 5. 页面四件套 */
walk('pages', []).filter((f) => f.endsWith('.wxml')).forEach((wxml) => {
    const base = wxml.replace(/\.wxml$/, '');
    ['.js', '.json', '.wxss'].forEach((ext) => {
        if (!fs.existsSync(path.join(ROOT, base + ext))) problems.push(`${base}${ext} 缺失`);
    });
});

/* 6. app.json 页面与标签栏一致 */
const appJson = JSON.parse(read('app.json'));
appJson.tabBar.list.forEach((item) => {
    if (appJson.pages.indexOf(item.pagePath) < 0) problems.push(`tabBar 页面 ${item.pagePath} 不在 pages 中`);
});
const tabBarJs = read('custom-tab-bar/index.js');
const tabCount = (tabBarJs.match(/pagePath:/g) || []).length;
if (tabCount !== appJson.tabBar.list.length) {
    problems.push(`自定义标签栏 ${tabCount} 项与 app.json ${appJson.tabBar.list.length} 项不一致`);
}

if (problems.length === 0) {
    console.log('静态检查通过：' + files.length + ' 个文件，无问题');
} else {
    console.log('发现 ' + problems.length + ' 个问题：');
    problems.forEach((item) => console.log(' - ' + item));
    process.exit(1);
}
