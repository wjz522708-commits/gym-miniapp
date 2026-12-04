'use strict';

// APIv3 回调解密：AES-256-GCM，key 是 APIv3 密钥（32 字节），
// 密文 base64 的末 16 字节是 authTag，其余是密文，associated_data 参与 AAD。
const crypto = require('crypto');

function decryptResource(apiV3Key, resource) {
    const key = Buffer.from(String(apiV3Key || ''), 'utf8');
    if (key.length !== 32) {
        throw new Error('APIv3 密钥必须是 32 位');
    }
    const data = Buffer.from(String(resource.ciphertext || ''), 'base64');
    if (data.length <= 16) {
        throw new Error('密文长度异常');
    }
    const authTag = data.subarray(data.length - 16);
    const payload = data.subarray(0, data.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(String(resource.nonce || ''), 'utf8'));
    decipher.setAuthTag(authTag);
    decipher.setAAD(Buffer.from(String(resource.associated_data || ''), 'utf8'));
    const plain = Buffer.concat([decipher.update(payload), decipher.final()]).toString('utf8');
    return JSON.parse(plain);
}

// 测试与本地联调用：按官方格式加密一段明文
function encryptResource(apiV3Key, plainObject, associatedData, nonce) {
    const key = Buffer.from(String(apiV3Key), 'utf8');
    const iv = Buffer.from(nonce || crypto.randomBytes(6).toString('hex'), 'utf8');
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(associatedData || '', 'utf8'));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(plainObject), 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return {
        algorithm: 'AEAD_AES_256_GCM',
        ciphertext: Buffer.concat([encrypted, authTag]).toString('base64'),
        associated_data: associatedData || '',
        nonce: iv.toString('utf8'),
        original_type: 'transaction',
    };
}

module.exports = { decryptResource, encryptResource };
