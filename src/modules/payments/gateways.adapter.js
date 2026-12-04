const crypto = require('crypto');
const env = require('../../config/env');

function isConfiguredSSLCommerz() {
    const cfg = env.PAYMENT_GATEWAYS.sslcommerz;
    return Boolean(cfg.storeId && cfg.storePasswd);
}

function isConfiguredBkash() {
    const cfg = env.PAYMENT_GATEWAYS.bkash;
    return Boolean(cfg.appKey && cfg.appSecret && cfg.username && cfg.password);
}

function isConfiguredNagad() {
    const cfg = env.PAYMENT_GATEWAYS.nagad;
    return Boolean(cfg.merchantId && cfg.publicKey && cfg.privateKey);
}

function normalizePem(raw, type) {
    if (!raw) return '';
    const trimmed = String(raw).replace(/\\n/g, '\n').trim();
    if (trimmed.includes('-----BEGIN')) return trimmed;
    const header = type === 'public' ? '-----BEGIN PUBLIC KEY-----' : '-----BEGIN PRIVATE KEY-----';
    const footer = type === 'public' ? '-----END PUBLIC KEY-----' : '-----END PRIVATE KEY-----';
    return `${header}\n${trimmed}\n${footer}`;
}

async function parseJsonSafe(res, label) {
    if (res && typeof res.text !== 'function' && typeof res.json === 'function') {
        return await res.json();
    }
    const raw = await res.text();
    try {
        return JSON.parse(raw);
    } catch (_) {
        throw new Error(`${label} returned invalid JSON (HTTP ${res.status}): ${String(raw).slice(0, 120)}`);
    }
}

class GatewaysAdapter {
    getStatus() {
        return {
            sslcommerz: {
                id: 'sslcommerz',
                label: 'SSLCommerz (Cards, bKash, Nagad, Bank)',
                configured: isConfiguredSSLCommerz(),
                isLive: env.PAYMENT_GATEWAYS.sslcommerz.isLive,
                missingEnv: isConfiguredSSLCommerz() ? [] : ['SSLCZ_STORE_ID', 'SSLCZ_STORE_PASSWD']
            },
            bkash: {
                id: 'bkash',
                label: 'bKash Tokenized Checkout',
                configured: isConfiguredBkash(),
                baseUrl: env.PAYMENT_GATEWAYS.bkash.baseUrl,
                missingEnv: isConfiguredBkash() ? [] : ['BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_USERNAME', 'BKASH_PASSWORD']
            },
            nagad: {
                id: 'nagad',
                label: 'Nagad Payment Gateway',
                configured: isConfiguredNagad(),
                baseUrl: env.PAYMENT_GATEWAYS.nagad.baseUrl,
                missingEnv: isConfiguredNagad() ? [] : ['NAGAD_MERCHANT_ID', 'NAGAD_PUBLIC_KEY', 'NAGAD_PRIVATE_KEY']
            }
        };
    }

    isConfigured(provider) {
        if (provider === 'sslcommerz') return isConfiguredSSLCommerz();
        if (provider === 'bkash') return isConfiguredBkash();
        if (provider === 'nagad') return isConfiguredNagad();
        return false;
    }

    async initSSLCommerz(params) {
        const cfg = env.PAYMENT_GATEWAYS.sslcommerz;
        const apiUrl = cfg.isLive
            ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
            : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';

        const form = new URLSearchParams({
            store_id: cfg.storeId,
            store_passwd: cfg.storePasswd,
            total_amount: Number(params.amount).toFixed(2),
            currency: params.currency || 'BDT',
            tran_id: params.tranId,
            success_url: params.successUrl,
            fail_url: params.failUrl,
            cancel_url: params.cancelUrl,
            ipn_url: params.ipnUrl,
            shipping_method: 'NO',
            product_name: (params.productName || 'Rownaa Chauffeur Booking').slice(0, 120),
            product_category: 'Transportation',
            product_profile: 'general',
            cus_name: (params.customerName || 'Valued Customer').slice(0, 50),
            cus_email: params.customerEmail || 'customer@rownaa.com',
            cus_add1: (params.pickupLocation || 'Dhaka').slice(0, 50),
            cus_city: 'Dhaka',
            cus_country: 'Bangladesh',
            cus_phone: (params.customerPhone || '01700000000').slice(0, 20)
        });

        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
            signal: AbortSignal.timeout(15000)
        });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        if (!res.ok || data.status !== 'SUCCESS' || !data.GatewayPageURL) {
            throw new Error(data.failedreason || 'SSLCommerz session initialization failed');
        }
        return {
            gatewayUrl: data.GatewayPageURL,
            sessionKey: data.sessionkey || params.tranId,
            raw: data
        };
    }

    async validateSSLCommerz({ valId }) {
        const cfg = env.PAYMENT_GATEWAYS.sslcommerz;
        const base = cfg.isLive
            ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
            : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';

        const url = `${base}?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(cfg.storeId)}&store_passwd=${encodeURIComponent(cfg.storePasswd)}&format=json`;
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        const validStatuses = ['VALID', 'VALIDATED'];
        const valid = res.ok && validStatuses.includes(String(data.status || '').toUpperCase());
        return {
            valid,
            tranId: data.tran_id || null,
            valId: data.val_id || valId,
            bankTranId: data.bank_tran_id || null,
            amount: Number(data.amount) || 0,
            currency: data.currency || 'BDT',
            cardType: data.card_type || null,
            raw: data
        };
    }

    async _grantBkashToken() {
        const cfg = env.PAYMENT_GATEWAYS.bkash;
        const baseUrl = cfg.baseUrl.replace(/\/$/, '');
        const res = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                username: cfg.username,
                password: cfg.password
            },
            body: JSON.stringify({
                app_key: cfg.appKey,
                app_secret: cfg.appSecret
            }),
            signal: AbortSignal.timeout(15000)
        });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        if (!res.ok || !data.id_token) {
            throw new Error(data.statusMessage || data.msg || 'bKash token grant failed');
        }
        return data.id_token;
    }

    async initBkash(params) {
        const cfg = env.PAYMENT_GATEWAYS.bkash;
        const baseUrl = cfg.baseUrl.replace(/\/$/, '');
        const idToken = await this._grantBkashToken();

        const res = await fetch(`${baseUrl}/tokenized/checkout/create`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                Authorization: idToken,
                'X-APP-Key': cfg.appKey
            },
            body: JSON.stringify({
                mode: '0011',
                payerReference: (params.customerPhone || params.customerId || '01700000000').replace(/\s+/g, ''),
                callbackURL: params.callbackUrl,
                amount: Number(params.amount).toFixed(2),
                currency: 'BDT',
                intent: 'sale',
                merchantInvoiceNumber: params.tranId
            }),
            signal: AbortSignal.timeout(15000)
        });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        if (!res.ok || data.statusCode !== '0000' || !data.bkashURL) {
            throw new Error(data.statusMessage || 'bKash checkout creation failed');
        }
        return {
            gatewayUrl: data.bkashURL,
            sessionKey: data.paymentID,
            raw: data
        };
    }

    async executeBkash({ paymentId }) {
        const cfg = env.PAYMENT_GATEWAYS.bkash;
        const baseUrl = cfg.baseUrl.replace(/\/$/, '');
        const idToken = await this._grantBkashToken();

        const res = await fetch(`${baseUrl}/tokenized/checkout/execute`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                Authorization: idToken,
                'X-APP-Key': cfg.appKey
            },
            body: JSON.stringify({ paymentID: paymentId }),
            signal: AbortSignal.timeout(15000)
        });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        const valid = res.ok && data.statusCode === '0000' && data.transactionStatus === 'Completed';
        return {
            valid,
            tranId: data.merchantInvoiceNumber || null,
            valId: data.paymentID || paymentId,
            bankTranId: data.trxID || null,
            amount: Number(data.amount) || 0,
            currency: data.currency || 'BDT',
            raw: data
        };
    }

    async initNagad(params) {
        const cfg = env.PAYMENT_GATEWAYS.nagad;
        const baseUrl = cfg.baseUrl.replace(/\/$/, '');
        const orderId = params.tranId.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const dateTime = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
        const challenge = crypto.randomBytes(16).toString('hex');

        const sensitiveObj = {
            merchantId: cfg.merchantId,
            datetime: dateTime,
            orderId,
            challenge
        };
        const pubPem = normalizePem(cfg.publicKey, 'public');
        const privPem = normalizePem(cfg.privateKey, 'private');

        const encryptedSensitive = crypto.publicEncrypt(
            { key: pubPem, padding: crypto.constants.RSA_PKCS1_PADDING },
            Buffer.from(JSON.stringify(sensitiveObj), 'utf8')
        ).toString('base64');

        const signature = crypto.sign('RSA-SHA256', Buffer.from(JSON.stringify(sensitiveObj), 'utf8'), privPem).toString('base64');

        const initRes = await fetch(`${baseUrl}/check-out/initialize/${encodeURIComponent(cfg.merchantId)}/${encodeURIComponent(orderId)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-KM-Api-Version': 'v-0.2.0',
                'X-KM-IP-V4': params.clientIp || '127.0.0.1',
                'X-KM-Client-Type': 'PC_WEB'
            },
            body: JSON.stringify({
                accountNumber: cfg.merchantId,
                dateTime,
                sensitiveData: encryptedSensitive,
                signature
            }),
            signal: AbortSignal.timeout(15000)
        });
        const initData = await parseJsonSafe(initRes, 'Nagad Initialize');
        if (!initRes.ok || !initData.sensitiveData || !initData.signature) {
            throw new Error(initData.message || 'Nagad initialization failed');
        }

        const decrypted = JSON.parse(
            crypto.privateDecrypt(
                { key: privPem, padding: crypto.constants.RSA_PKCS1_PADDING },
                Buffer.from(initData.sensitiveData, 'base64')
            ).toString('utf8')
        );

        const orderSensitive = {
            merchantId: cfg.merchantId,
            orderId,
            currencyCode: '050',
            amount: Number(params.amount).toFixed(2),
            challenge: decrypted.challenge
        };
        const orderEnc = crypto.publicEncrypt(
            { key: pubPem, padding: crypto.constants.RSA_PKCS1_PADDING },
            Buffer.from(JSON.stringify(orderSensitive), 'utf8')
        ).toString('base64');
        const orderSig = crypto.sign('RSA-SHA256', Buffer.from(JSON.stringify(orderSensitive), 'utf8'), privPem).toString('base64');

        const compRes = await fetch(`${baseUrl}/check-out/complete/${encodeURIComponent(decrypted.paymentReferenceId)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-KM-Api-Version': 'v-0.2.0',
                'X-KM-IP-V4': params.clientIp || '127.0.0.1',
                'X-KM-Client-Type': 'PC_WEB'
            },
            body: JSON.stringify({
                sensitiveData: orderEnc,
                signature: orderSig,
                merchantCallbackURL: params.callbackUrl,
                additionalMerchantInfo: { bookingId: params.bookingId }
            }),
            signal: AbortSignal.timeout(15000)
        });
        const compData = await parseJsonSafe(compRes, 'Nagad Complete');
        if (!compRes.ok || !compData.callBackUrl) {
            throw new Error(compData.message || 'Nagad order completion failed');
        }
        return {
            gatewayUrl: compData.callBackUrl,
            sessionKey: decrypted.paymentReferenceId,
            raw: compData
        };
    }

    async verifyNagad({ paymentRefId }) {
        const cfg = env.PAYMENT_GATEWAYS.nagad;
        const baseUrl = cfg.baseUrl.replace(/\/$/, '');
        const res = await fetch(`${baseUrl}/verify/payment/${encodeURIComponent(paymentRefId)}`, {
            method: 'GET',
            headers: { 'X-KM-Api-Version': 'v-0.2.0' },
            signal: AbortSignal.timeout(15000)
        });
        const data = await parseJsonSafe(res, 'SSLCommerz');
        const valid = res.ok && String(data.status || '').toLowerCase() === 'success';
        return {
            valid,
            tranId: data.orderId || null,
            valId: data.paymentRefId || paymentRefId,
            bankTranId: data.issuerPaymentRefNo || data.paymentRefId || null,
            amount: Number(data.amount) || 0,
            currency: 'BDT',
            raw: data
        };
    }
}

module.exports = new GatewaysAdapter();
