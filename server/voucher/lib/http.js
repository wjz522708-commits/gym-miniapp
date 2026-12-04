'use strict';

// 极简 JSON / 表单请求封装，不引第三方依赖，方便直接丢到任何 Node 环境跑。
const https = require('https');
const { URL } = require('url');

function send(options, payload) {
    return new Promise((resolve, reject) => {
        const target = new URL(options.url);
        const body = payload ? (typeof payload === 'string' ? payload : JSON.stringify(payload)) : null;
        const headers = Object.assign({}, options.headers);
        if (body) headers['content-length'] = Buffer.byteLength(body);

        const req = https.request(
            {
                hostname: target.hostname,
                path: target.pathname + target.search,
                method: options.method || 'GET',
                headers: headers,
                timeout: options.timeout || 15000,
            },
            (res) => {
                let raw = '';
                res.setEncoding('utf8');
                res.on('data', (chunk) => {
                    raw += chunk;
                });
                res.on('end', () => {
                    let parsed = null;
                    try {
                        parsed = JSON.parse(raw);
                    } catch (error) {
                        parsed = null;
                    }
                    resolve({ status: res.statusCode, body: parsed, raw: raw });
                });
            }
        );
        req.on('timeout', () => req.destroy(new Error('上游接口超时')));
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

function json(url, payload, headers, method) {
    return send(
        {
            url: url,
            method: method || (payload ? 'POST' : 'GET'),
            headers: Object.assign({ 'content-type': 'application/json' }, headers || {}),
        },
        payload
    );
}

function form(url, params, headers) {
    const body = new URLSearchParams(params).toString();
    return send(
        {
            url: url,
            method: 'POST',
            headers: Object.assign(
                { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(body) },
                headers || {}
            ),
        },
        body
    );
}

module.exports = { send, json, form };
