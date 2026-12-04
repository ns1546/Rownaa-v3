const { randomUUID } = require('crypto');
const nodemailer = require('nodemailer');
const db = require('../config/db');
const env = require('../config/env');

function escapeHtml(str) {
    return String(str || '').replace(/[&<>'"]/g, t => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[t] || t));
}

class EmailService {
    constructor() {
        this._transporter = null;
    }

    isConfigured() {
        const cfg = env.EMAIL;
        return Boolean(cfg.host && cfg.user && cfg.pass);
    }

    _getTransporter() {
        if (!this.isConfigured()) return null;
        if (this._transporter) return this._transporter;
        const cfg = env.EMAIL;
        this._transporter = nodemailer.createTransport({
            host: cfg.host,
            port: cfg.port || 587,
            secure: Boolean(cfg.secure),
            auth: {
                user: cfg.user,
                pass: cfg.pass
            }
        });
        return this._transporter;
    }

    async _logEmail(recipient, subject, purpose, status, errorMessage = null) {
        try {
            const redactedSubject = String(subject || '').replace(/\b\d{4,8}\b/g, '******');
            await db.execute(
                `INSERT INTO email_logs (id, recipient, subject, purpose, status, errorMessage, createdAt)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    `eml-${randomUUID().slice(0, 10)}`,
                    recipient,
                    redactedSubject,
                    purpose,
                    status,
                    errorMessage,
                    new Date().toISOString()
                ]
            );
        } catch (err) {
            if (env.NODE_ENV !== 'test') {
                console.warn('[EmailService] Failed to write email_logs:', err.message);
            }
        }
    }

    async sendMail({ to, subject, html, text, purpose = 'general' }) {
        const recipient = String(to || '').trim();
        if (!recipient || !recipient.includes('@')) {
            return { sent: false, reason: 'invalid_recipient' };
        }

        const transporter = this._getTransporter();
        if (!transporter) {
            await this._logEmail(recipient, subject, purpose, 'Logged (SMTP Unconfigured)');
            if (env.NODE_ENV === 'development') {
                console.log(`[EmailService][DEV LOG] To: ${recipient} | Subject: ${subject}\n${text || ''}`);
            }
            return { sent: false, smtpConfigured: false, reason: 'smtp_not_configured' };
        }

        try {
            await transporter.sendMail({
                from: env.EMAIL.from,
                to: recipient,
                subject,
                text,
                html
            });
            await this._logEmail(recipient, subject, purpose, 'Delivered');
            return { sent: true, smtpConfigured: true };
        } catch (err) {
            await this._logEmail(recipient, subject, purpose, 'Failed', err.message);
            if (env.NODE_ENV !== 'test') {
                console.error('[EmailService] SMTP delivery error:', err.message);
            }
            return { sent: false, smtpConfigured: true, reason: err.message };
        }
    }

    async sendVerificationCode({ email, name, code }) {
        const safeName = escapeHtml(name || 'Customer');
        const safeCode = escapeHtml(code);
        const subject = 'Rownaa Account Verification Code';
        const text = `Hello ${name || 'Customer'},\n\nYour Rownaa account verification code is: ${code}\nThis code expires in 15 minutes.\n\nIf you did not create a Rownaa account, please ignore this email.\n\n— Rownaa Official Team`;
        const html = `
            <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#111315;color:#f5f5f7;border-radius:12px;">
                <h2 style="margin:0 0 12px;color:#d4ff00;">Rownaa Mobility</h2>
                <p style="margin:0 0 16px;color:#d4d4d8;">Hello ${safeName},</p>
                <p style="margin:0 0 16px;color:#d4d4d8;">Use the 6-digit verification code below to verify your Rownaa account:</p>
                <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:18px;background:#1c1f24;border:1px solid #2e333b;border-radius:10px;color:#ffffff;margin-bottom:18px;">
                    ${safeCode}
                </div>
                <p style="margin:0;font-size:13px;color:#9ca3af;">This verification code expires in 15 minutes. Never share this code with anyone.</p>
            </div>
        `;
        return await this.sendMail({ to: email, subject, html, text, purpose: 'email_verification' });
    }

    async sendPasswordResetCode({ email, name, code }) {
        const safeName = escapeHtml(name || 'Customer');
        const safeCode = escapeHtml(code);
        const subject = 'Rownaa Password Reset Code';
        const text = `Hello ${name || 'Customer'},\n\nWe received a request to reset your Rownaa password.\nYour 6-digit password reset code is: ${code}\nThis code expires in 15 minutes.\n\nIf you did not request a password reset, you can safely ignore this message.\n\n— Rownaa Official Security Team`;
        const html = `
            <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#111315;color:#f5f5f7;border-radius:12px;">
                <h2 style="margin:0 0 12px;color:#d4ff00;">Rownaa Password Reset</h2>
                <p style="margin:0 0 16px;color:#d4d4d8;">Hello ${safeName},</p>
                <p style="margin:0 0 16px;color:#d4d4d8;">Enter the 6-digit code below to set a new password for your Rownaa account:</p>
                <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:18px;background:#1c1f24;border:1px solid #2e333b;border-radius:10px;color:#ffffff;margin-bottom:18px;">
                    ${safeCode}
                </div>
                <p style="margin:0;font-size:13px;color:#9ca3af;">This code is valid for 15 minutes. If you did not request a reset, ignore this email.</p>
            </div>
        `;
        return await this.sendMail({ to: email, subject, html, text, purpose: 'password_reset' });
    }
}

module.exports = new EmailService();
