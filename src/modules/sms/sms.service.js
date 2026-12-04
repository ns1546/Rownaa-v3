const { randomUUID } = require('crypto');
const db = require('../../config/db');
const env = require('../../config/env');
const eventBus = require('../../infrastructure/eventBus');

const DUMMY_PHONES = new Set([
    '8801700000000',
    '8801712345678',
    '8801715998877',
    '8801711000000'
]);

const OTP_SMS_TYPES = new Set([
    'verification_otp',
    'password_reset_otp',
    'customer_otp',
    'otp'
]);

function normalizeBdPhone(raw) {
    if (!raw) return null;
    const digits = String(raw).replace(/[^\d]/g, '');
    let normalized = null;
    if (/^01[3-9]\d{8}$/.test(digits)) {
        normalized = `88${digits}`;
    } else if (/^8801[3-9]\d{8}$/.test(digits)) {
        normalized = digits;
    }
    if (!normalized || DUMMY_PHONES.has(normalized)) return null;
    return normalized;
}

class SmsService {
    constructor() {
        this.io = null;
    }

    setSocketIO(io) {
        this.io = io;
    }

    isConfigured() {
        const cfg = env.SMS || {};
        return Boolean(cfg.apiKey && cfg.senderId);
    }

    normalizeBdPhone(raw) {
        return normalizeBdPhone(raw);
    }

    async _sendViaGateway({ number, message }) {
        const cfg = env.SMS || {};
        const provider = String(cfg.provider || 'bulksmsbd').toLowerCase();
        const endpoint = cfg.baseUrl || 'http://bulksmsbd.net/api/smsapi';

        if (provider === 'bulksmsbd' || endpoint.includes('bulksmsbd')) {
            const body = new URLSearchParams({
                api_key: cfg.apiKey,
                type: 'text',
                number,
                senderid: cfg.senderId,
                message: String(message || '')
            });
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body.toString(),
                signal: AbortSignal.timeout(10000)
            });
            const rawText = await res.text();
            let parsed = null;
            try { parsed = JSON.parse(rawText); } catch (_) { }
            if (parsed && Number(parsed.response_code) === 202) {
                return { sent: true, status: 'Delivered', providerResponse: parsed };
            }
            if (!parsed && res.ok) {
                return { sent: true, status: 'Delivered', providerResponse: rawText };
            }
            const errCode = parsed?.response_code || res.status;
            const errMsg = parsed?.error_message || parsed?.success_message || rawText.slice(0, 120);
            return { sent: false, status: `Failed (${errCode})`, error: errMsg };
        }

        // Generic webhook fallback for other providers
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${cfg.apiKey}`
            },
            body: JSON.stringify({ to: number, senderId: cfg.senderId, message }),
            signal: AbortSignal.timeout(10000)
        });
        if (res.ok) {
            return { sent: true, status: 'Delivered' };
        }
        return { sent: false, status: `Failed (${res.status})`, error: `HTTP ${res.status}` };
    }

    async dispatch({ recipient, recipientRole = 'customer', message, type = 'verification_otp', bookingId = null, status = 'Delivered' }) {
        const id = `sms-${randomUUID().slice(0, 8)}`;
        const createdAt = new Date().toISOString();
        const cleanRole = String(recipientRole || 'customer').toLowerCase();
        const cleanType = String(type || '').toLowerCase();
        const normalizedPhone = normalizeBdPhone(recipient);
        let finalStatus = status;

        if (cleanRole !== 'customer') {
            // Policy: BulkSMSBD strictly serves Customers only (never Admin, Fleet Owner, or non-customer roles)
            finalStatus = 'Skipped (Customer-Only SMS)';
        } else if (!OTP_SMS_TYPES.has(cleanType)) {
            // Policy: BulkSMSBD strictly serves Customer OTP codes only (never booking/payment/admin alerts)
            finalStatus = 'Skipped (OTP-Only BulkSMS Policy)';
        } else if (env.NODE_ENV !== 'test') {
            if (!this.isConfigured()) {
                finalStatus = 'Logged (SMS Unconfigured)';
            } else if (!normalizedPhone) {
                finalStatus = 'Logged (No Valid BD Number)';
            } else {
                try {
                    const res = await this._sendViaGateway({ number: normalizedPhone, message });
                    finalStatus = res.status;
                    if (!res.sent) {
                        console.error(`[SMS GATEWAY] Failed [${type}] -> ${normalizedPhone}: ${res.error}`);
                    }
                } catch (err) {
                    finalStatus = `Failed (${err.message.slice(0, 40)})`;
                    console.error(`[SMS GATEWAY] Network error [${type}] -> ${normalizedPhone}:`, err.message);
                }
            }
        }

        const isOtpType = String(type || '').includes('otp');
        const loggedMessage = isOtpType
            ? String(message || '').replace(/\b\d{4,8}\b/g, '******')
            : message;

        await db.execute(
            `INSERT INTO sms_logs (id, recipient, recipientRole, message, type, bookingId, status, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, recipient || normalizedPhone || 'N/A', cleanRole, loggedMessage, type, bookingId, finalStatus, createdAt]
        );

        const record = {
            id,
            recipient: recipient || normalizedPhone || 'N/A',
            recipientRole: cleanRole,
            message: loggedMessage,
            type,
            bookingId,
            status: finalStatus,
            createdAt
        };

        if (env.NODE_ENV !== 'test') {
            console.log(`[SMS GATEWAY] [${finalStatus}] [${type}] to ${record.recipient} (${cleanRole})`);
        }

        await eventBus.publish('sms:dispatched', record, {
            room: 'admin',
            broadcastWs: true
        });

        return record;
    }

    async getLogs(limit = 50) {
        return await db.queryAll(
            'SELECT * FROM sms_logs ORDER BY createdAt DESC LIMIT ?',
            [limit]
        );
    }

    async notifyAdmin() {
        // Admin alerts are delivered inside the Admin Portal notification center (SMS disabled for Admin & Fleet Owners).
        return null;
    }
}

module.exports = new SmsService();
