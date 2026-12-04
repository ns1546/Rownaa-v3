require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const INSECURE_DEFAULTS = new Set([
    'super_secret_local_dev_key_123',
    'super_secret_development_key',
    'ub3r_s3cur3_faang_l3v3l_k3y_9988776655',
    'cookie_secret_key_rownaa_456',
    'changeme',
    'secret'
]);

const JWT_SECRET = process.env.JWT_SECRET || (NODE_ENV === 'production' ? '' : 'super_secret_local_dev_key_123');
const COOKIE_SECRET = process.env.COOKIE_SECRET || (NODE_ENV === 'production' ? '' : 'cookie_secret_key_rownaa_456');
const KYC_ENCRYPTION_KEY = process.env.KYC_ENCRYPTION_KEY || (NODE_ENV === 'production' ? '' : 'dev_only_kyc_aes256_key_32chars_min!');

if (NODE_ENV === 'production') {
    if (!JWT_SECRET || JWT_SECRET.length < 32 || INSECURE_DEFAULTS.has(JWT_SECRET)) {
        throw new Error('[FATAL] Production startup blocked: JWT_SECRET must be set to a unique cryptographically strong secret (min 32 characters).');
    }
    if (!COOKIE_SECRET || COOKIE_SECRET.length < 32 || INSECURE_DEFAULTS.has(COOKIE_SECRET)) {
        throw new Error('[FATAL] Production startup blocked: COOKIE_SECRET must be set to a unique cryptographically strong secret (min 32 characters).');
    }
    if (!KYC_ENCRYPTION_KEY || KYC_ENCRYPTION_KEY.length < 32 || KYC_ENCRYPTION_KEY.startsWith('dev_only_')) {
        throw new Error('[FATAL] Production startup blocked: KYC_ENCRYPTION_KEY must be set to a unique secret (min 32 characters) for field-level KYC/NID encryption.');
    }
}

module.exports = {
    PORT: process.env.PORT || 3000,
    NODE_ENV,
    JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    COOKIE_SECRET,
    KYC_ENCRYPTION_KEY,
    BACKUP_DIR: process.env.BACKUP_DIR || './backups',
    BACKUP_INTERVAL_MINUTES: Math.max(5, parseInt(process.env.BACKUP_INTERVAL_MINUTES || '60', 10) || 60),
    BACKUP_RETENTION_COUNT: Math.max(3, parseInt(process.env.BACKUP_RETENTION_COUNT || '48', 10) || 48),
    DB_ENGINE: process.env.DB_ENGINE || (process.env.DATABASE_URL ? 'postgres' : 'sqlite'),
    TRUST_PROXY: process.env.TRUST_PROXY === '1' || NODE_ENV === 'production',
    APP_URL: process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS
        ? process.env.ALLOWED_ORIGINS.split(',')
        : ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://localhost:3000', 'http://127.0.0.1:3000'],
    MANUAL_PAYMENT: {
        bkashNumber: process.env.MANUAL_BKASH_NUMBER || '',
        nagadNumber: process.env.MANUAL_NAGAD_NUMBER || '',
        rocketNumber: process.env.MANUAL_ROCKET_NUMBER || '',
        bankAccount: process.env.MANUAL_BANK_ACCOUNT || ''
    },
    PAYMENT_GATEWAYS: {
        sslcommerz: {
            storeId: process.env.SSLCZ_STORE_ID || '',
            storePasswd: process.env.SSLCZ_STORE_PASSWD || '',
            isLive: process.env.SSLCZ_IS_LIVE === 'true'
        },
        bkash: {
            appKey: process.env.BKASH_APP_KEY || '',
            appSecret: process.env.BKASH_APP_SECRET || '',
            username: process.env.BKASH_USERNAME || '',
            password: process.env.BKASH_PASSWORD || '',
            baseUrl: process.env.BKASH_BASE_URL || 'https://tokenized.pay.bka.sh/v1.2.0-beta'
        },
        nagad: {
            merchantId: process.env.NAGAD_MERCHANT_ID || '',
            publicKey: process.env.NAGAD_PUBLIC_KEY || '',
            privateKey: process.env.NAGAD_PRIVATE_KEY || '',
            baseUrl: process.env.NAGAD_BASE_URL || 'https://api.mynagad.com/api/dfs'
        }
    },
    EMAIL: {
        host: process.env.SMTP_HOST || '',
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
        from: process.env.EMAIL_FROM || 'Rownaa Official <noreply@rownaa.com>'
    },
    GOOGLE_AUTH: {
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || ''
    },
    SMS: {
        provider: process.env.SMS_PROVIDER || 'bulksmsbd',
        apiKey: process.env.SMS_API_KEY || '',
        senderId: process.env.SMS_SENDER_ID || '',
        baseUrl: process.env.SMS_BASE_URL || 'http://bulksmsbd.net/api/smsapi',
        adminAlertPhone: process.env.ADMIN_ALERT_PHONE || ''
    }
};
