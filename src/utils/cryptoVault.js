const crypto = require('crypto');
const env = require('../config/env');

const PREFIX = 'enc:v1:';

function getKeyBuffer() {
    const secret = env.KYC_ENCRYPTION_KEY || env.JWT_SECRET;
    return crypto.createHash('sha256').update(String(secret)).digest();
}

function encryptField(plain, aadContext = '') {
    if (plain === null || plain === undefined || plain === '') return plain;
    const str = String(plain);
    if (str.startsWith(PREFIX)) return str; // Already encrypted

    const key = getKeyBuffer();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    if (aadContext) {
        cipher.setAAD(Buffer.from(String(aadContext), 'utf8'));
    }
    const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptField(value, aadContext = '') {
    if (value === null || value === undefined || value === '') return value;
    const str = String(value);
    if (!str.startsWith(PREFIX)) return str; // Legacy plaintext row

    try {
        const rest = str.slice(PREFIX.length);
        const [ivHex, tagHex, cipherHex] = rest.split(':');
        if (!ivHex || !tagHex || !cipherHex) return str;
        const key = getKeyBuffer();
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
        if (aadContext) {
            decipher.setAAD(Buffer.from(String(aadContext), 'utf8'));
        }
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(cipherHex, 'hex')),
            decipher.final()
        ]);
        return decrypted.toString('utf8');
    } catch (_) {
        // Fallback if AAD context differed on legacy edit, without crashing reads
        return '[Encrypted]';
    }
}

function maskSensitiveId(val, visibleTail = 4) {
    const plain = decryptField(val);
    if (!plain || plain === '[Encrypted]') return plain || '';
    const s = String(plain);
    if (s.length <= visibleTail) return '*'.repeat(s.length);
    return '*'.repeat(Math.max(4, s.length - visibleTail)) + s.slice(-visibleTail);
}

function encryptBuffer(buf) {
    const key = getKeyBuffer();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(buf), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([Buffer.from('RWNB1'), iv, tag, encrypted]);
}

function decryptBuffer(packed) {
    if (!Buffer.isBuffer(packed) || packed.length < 33 || packed.subarray(0, 5).toString('utf8') !== 'RWNB1') {
        throw new Error('Invalid encrypted backup header');
    }
    const iv = packed.subarray(5, 17);
    const tag = packed.subarray(17, 33);
    const body = packed.subarray(33);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKeyBuffer(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]);
}

module.exports = {
    encryptField,
    decryptField,
    maskSensitiveId,
    encryptBuffer,
    decryptBuffer
};
