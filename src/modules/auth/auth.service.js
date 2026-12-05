const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { randomUUID, randomInt } = crypto;
const authRepo = require('./auth.repository');
const db = require('../../config/db');
const env = require('../../config/env');
const { AppError } = require('../../middlewares/errorHandler');
const { sanitizePlainText } = require('../../utils/sanitize');
const customerActivityService = require('../users/customerActivity.service');
const emailService = require('../../infrastructure/emailService');
const smsService = require('../sms/sms.service');
const platformService = require('../platform/platform.service');
const notificationsService = require('../notifications/notifications.service');
const cache = require('../../infrastructure/cache');
const eventBus = require('../../infrastructure/eventBus');

const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const DEFAULT_LOGIN_MAX_FAILURES = 5;
const DEFAULT_LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const BCRYPT_COST = env.NODE_ENV === 'production' ? 12 : 10;
// Precomputed dummy bcrypt hash for constant-time user-miss password checks
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const loginFailuresMap = new Map();
const consumedOAuthNonces = new Map();

function markOAuthNonceConsumed(nonce, expMs) {
    if (!nonce) return false;
    const now = Date.now();
    for (const [k, exp] of consumedOAuthNonces.entries()) {
        if (now > exp) consumedOAuthNonces.delete(k);
    }
    if (consumedOAuthNonces.has(nonce)) return false;
    consumedOAuthNonces.set(nonce, Number(expMs) || (now + 10 * 60 * 1000));
    return true;
}

function getLoginLockState(identifier) {
    const key = String(identifier || '').trim().toLowerCase();
    if (!key) return null;
    const entry = loginFailuresMap.get(key);
    if (!entry) return null;
    if (entry.lockUntil && Date.now() < entry.lockUntil) return entry;
    if (entry.resetAt && Date.now() > entry.resetAt) {
        loginFailuresMap.delete(key);
        return null;
    }
    return entry;
}

function recordFailedLogin(keyInput, maxFailures = DEFAULT_LOGIN_MAX_FAILURES, lockoutMs = DEFAULT_LOGIN_LOCKOUT_MS, meta = {}) {
    const key = String(keyInput || '').trim().toLowerCase();
    if (!key) return;
    while (loginFailuresMap.size >= 10000) {
        const oldest = loginFailuresMap.keys().next().value;
        if (!oldest) break;
        loginFailuresMap.delete(oldest);
    }
    const now = Date.now();
    const safeMax = Math.max(1, Math.min(100, Number(maxFailures) || DEFAULT_LOGIN_MAX_FAILURES));
    const safeLockMs = Math.max(60 * 1000, Math.min(24 * 60 * 60 * 1000, Number(lockoutMs) || DEFAULT_LOGIN_LOCKOUT_MS));
    const entry = getLoginLockState(key) || {
        key,
        identifier: meta.identifier || key,
        userId: meta.userId || null,
        name: meta.name || null,
        email: meta.email || null,
        role: meta.role || null,
        count: 0,
        maxAttempts: safeMax,
        resetAt: now + safeLockMs,
        lockUntil: 0,
        lastAttemptAt: now
    };
    entry.count += 1;
    entry.maxAttempts = safeMax;
    entry.lastAttemptAt = now;
    entry.resetAt = now + safeLockMs;
    if (meta.identifier) entry.identifier = meta.identifier;
    if (meta.userId) entry.userId = meta.userId;
    if (meta.name) entry.name = meta.name;
    if (meta.email) entry.email = meta.email;
    if (meta.role) entry.role = meta.role;
    if (entry.count >= safeMax) {
        entry.lockUntil = now + safeLockMs;
    }
    loginFailuresMap.set(key, entry);
}

function clearFailedLogins(identifier) {
    const key = String(identifier || '').trim().toLowerCase();
    if (key) loginFailuresMap.delete(key);
}

function hashOtp(email, purpose, code) {
    return crypto
        .createHmac('sha256', env.JWT_SECRET)
        .update(`${String(email).trim().toLowerCase()}:${purpose}:${String(code).trim()}`)
        .digest('hex');
}

function safeCompareHex(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function generateNumericCode() {
    return String(randomInt(100000, 1000000));
}

function isEmailFormat(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
}

class AuthService {
    async getAuthProviders() {
        const settings = await platformService.getSettings();
        const authCfg = settings.auth || {};
        const googleConfigured = Boolean(env.GOOGLE_AUTH.clientId);
        return {
            googleEnabled: googleConfigured && authCfg.googleSignInEnabled !== false,
            googleConfigured,
            googleClientId: env.GOOGLE_AUTH.clientId || null,
            googleOAuthCodeEnabled: Boolean(env.GOOGLE_AUTH.clientId && env.GOOGLE_AUTH.clientSecret) && authCfg.googleSignInEnabled !== false,
            emailVerificationEnabled: authCfg.requireEmailVerification !== false,
            smtpConfigured: emailService.isConfigured(),
            smsConfigured: smsService.isConfigured()
        };
    }

    async _issueAndSendOtp({ userId, role = 'customer', email = null, phone = null, name, purpose }) {
        const isCustomer = String(role || 'customer').toLowerCase() === 'customer';
        const cleanEmail = email ? String(email).trim().toLowerCase() : '';
        const cleanPhone = (isCustomer && phone) ? String(phone).trim() : '';
        const otpTarget = (cleanEmail && isEmailFormat(cleanEmail)) ? cleanEmail : cleanPhone;
        if (!otpTarget) {
            throw new AppError('A valid email address or mobile number is required to send verification code.', 400);
        }

        const code = generateNumericCode();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

        await authRepo.createOtp({
            id: `otp-${randomUUID().slice(0, 10)}`,
            userId,
            email: otpTarget,
            purpose,
            codeHash: hashOtp(otpTarget, purpose, code),
            expiresAt,
            createdAt: now.toISOString()
        });

        let delivery = { sent: false, smtpConfigured: emailService.isConfigured() };
        if (cleanEmail && isEmailFormat(cleanEmail)) {
            delivery = purpose === 'password_reset'
                ? await emailService.sendPasswordResetCode({ email: cleanEmail, name, code })
                : await emailService.sendVerificationCode({ email: cleanEmail, name, code });
        }

        // Send 6-digit OTP via SMS strictly for Customer role (never Admin or Fleet Owner)
        if (isCustomer && cleanPhone && smsService.isConfigured()) {
            const smsMsg = purpose === 'password_reset'
                ? `Rownaa Password Reset Code: ${code}. Valid for 15 minutes.`
                : `Rownaa Verification Code: ${code}. Enter this 6-digit code to verify your account.`;
            const smsRes = await smsService.dispatch({
                recipient: cleanPhone,
                recipientRole: 'customer',
                message: smsMsg,
                type: purpose === 'password_reset' ? 'password_reset_otp' : 'verification_otp'
            }).catch(() => null);
            if (smsRes && smsRes.status === 'Delivered') {
                delivery.smsSent = true;
            }
        }

        return { delivery, expiresAt };
    }

    async _verifyOtpOrThrow(email, purpose, code) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        const otp = await authRepo.findLatestActiveOtp(cleanEmail, purpose);
        if (!otp) {
            throw new AppError('Verification code not found or already used. Please request a new code.', 400);
        }
        if ((otp.attempts || 0) >= OTP_MAX_ATTEMPTS) {
            throw new AppError('Too many failed attempts. Please request a new verification code.', 429);
        }
        if (new Date(otp.expiresAt).getTime() <= Date.now()) {
            throw new AppError('Verification code has expired. Please request a new code.', 400);
        }

        const expectedHash = hashOtp(cleanEmail, purpose, code);
        if (!safeCompareHex(otp.codeHash, expectedHash)) {
            await authRepo.incrementOtpAttempts(otp.id);
            throw new AppError('Invalid verification code. Please check your email and try again.', 400);
        }

        await authRepo.markOtpUsed(otp.id);
        return otp;
    }

    async register({ name, username, email, password, role = 'customer', phone }) {
        const cleanUsername = String(username || '').trim();
        const existing = await authRepo.findByUsername(cleanUsername);
        if (existing) {
            throw new AppError('A user with this username already exists.', 400);
        }

        const rawEmail = String(email || '').trim();
        const resolvedEmail = rawEmail
            ? rawEmail.toLowerCase()
            : (isEmailFormat(cleanUsername) ? cleanUsername.toLowerCase() : null);

        if (resolvedEmail) {
            const emailOwner = await authRepo.findByEmail(resolvedEmail);
            if (emailOwner) {
                throw new AppError('An account with this email address already exists.', 400);
            }
        }

        const settings = await platformService.getSettings();
        const isCustomer = String(role || 'customer').toLowerCase() === 'customer';
        const canDeliverOtp = emailService.isConfigured() || smsService.isConfigured();
        const requireEmailVerification = isCustomer && Boolean(resolvedEmail) && settings.auth?.requireEmailVerification !== false && (env.NODE_ENV !== 'production' || canDeliverOtp);

        const safeName = sanitizePlainText(name, 'Customer');
        const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);
        const id = role === 'owner' ? `biz-${randomUUID().slice(0, 8)}` : `cust-${randomUUID().slice(0, 8)}`;
        const status = role === 'owner' ? 'pending' : 'approved';
        const createdAt = new Date().toISOString();

        const user = await authRepo.create({
            id,
            name: safeName,
            username: cleanUsername,
            email: resolvedEmail,
            password: hashedPassword,
            role,
            status,
            phone,
            emailVerified: requireEmailVerification ? 0 : 1,
            authProvider: 'local',
            createdAt
        });

        if (role === 'customer') {
            await customerActivityService.recordActivity({
                customerId: id,
                activityType: 'ACCOUNT_CREATED',
                title: 'Customer Account Registered',
                description: `Registered as ${safeName} (${resolvedEmail || cleanUsername})`,
                status: requireEmailVerification ? 'Pending Email Verification' : 'Active',
                actorId: id,
                actorRole: 'customer'
            });
        }
        notificationsService.createNotification({
            userId: 'admin',
            title: `New ${role === 'owner' ? 'Fleet Owner' : 'User'} Registered`,
            message: `${safeName} (${resolvedEmail || phone || cleanUsername}) just registered.`,
            type: 'registration'
        }).catch(() => {});

        if (requireEmailVerification) {
            const { delivery } = await this._issueAndSendOtp({
                userId: user.id,
                role: user.role,
                email: resolvedEmail,
                phone,
                name: safeName,
                purpose: 'email_verification'
            });
            if (!delivery.sent && !delivery.smsSent) {
                // External SMTP/SMS delivery failed or unconfigured — keep registration unblocked with immediate session
                console.warn('[Auth] OTP delivery unavailable during registration; issuing direct session for user:', user.id);
                await db.execute('UPDATE users SET emailVerified = 1 WHERE id = ?', [user.id]).catch(() => { });
                await db.execute('DELETE FROM otp_codes WHERE userId = ?', [user.id]).catch(() => { });
                const verifiedUser = { ...user, emailVerified: 1 };
                const token = this.generateToken(verifiedUser);
                return { user: verifiedUser, token, requiresEmailVerification: false };
            }
            return {
                user,
                token: null,
                requiresEmailVerification: true,
                emailSent: Boolean(delivery.sent),
                smsSent: Boolean(delivery.smsSent),
                smtpConfigured: delivery.smtpConfigured !== false
            };
        }

        const token = this.generateToken(user);
        return { user, token, requiresEmailVerification: false };
    }

    async verifyEmail({ identifier, email, code }) {
        const lookup = email || identifier;
        const user = await authRepo.findByIdentifier(lookup);
        if (!user) {
            throw new AppError('Invalid verification code or account.', 400);
        }
        const targetEmail = user.email || (isEmailFormat(user.username) ? user.username : null);
        if (!targetEmail) {
            throw new AppError('Invalid verification code or account.', 400);
        }

        await this._verifyOtpOrThrow(targetEmail, 'email_verification', code);
        const verifiedUser = await authRepo.markEmailVerified(user.id, targetEmail);

        await customerActivityService.recordActivity({
            customerId: user.id,
            activityType: 'EMAIL_VERIFIED',
            title: 'Email Verified',
            description: `Verified email ${targetEmail} via 6-digit OTP`,
            status: 'Verified',
            actorId: user.id,
            actorRole: user.role
        });

        const token = this.generateToken(verifiedUser);
        return { user: verifiedUser, token };
    }

    async resendVerificationCode({ identifier, email }) {
        const genericMsg = 'If an eligible unverified account matches that email, a new verification code has been dispatched.';
        const lookup = email || identifier;
        const user = await authRepo.findByIdentifier(lookup);
        if (!user || String(user.role || 'customer').toLowerCase() !== 'customer' || user.emailVerified) {
            return {
                success: true,
                message: genericMsg
            };
        }

        const targetEmail = user.email || (isEmailFormat(user.username) ? user.username : null);
        if (!targetEmail) {
            return { success: true, message: genericMsg };
        }

        const latest = await authRepo.findLatestActiveOtp(targetEmail, 'email_verification');
        if (latest && (Date.now() - new Date(latest.createdAt).getTime()) < OTP_RESEND_COOLDOWN_MS) {
            throw new AppError('Please wait 45 seconds before requesting another verification code.', 429);
        }

        const { delivery } = await this._issueAndSendOtp({
            userId: user.id,
            role: user.role,
            email: targetEmail,
            phone: user.phone || null,
            name: user.name,
            purpose: 'email_verification'
        });

        return {
            success: true,
            emailSent: Boolean(delivery.sent),
            smsSent: Boolean(delivery.smsSent),
            smtpConfigured: delivery.smtpConfigured !== false,
            message: delivery.smsSent && !delivery.sent
                ? 'A new 6-digit verification code has been sent via SMS.'
                : 'A new 6-digit verification code has been sent to your email.'
        };
    }

    async login({ username, password }) {
        const settings = await platformService.getSettings();
        const maxLoginAttempts = Math.max(1, Math.min(100, Number(settings.auth?.maxLoginAttempts ?? DEFAULT_LOGIN_MAX_FAILURES)));
        const lockoutMinutes = Math.max(1, Math.min(1440, Number(settings.auth?.loginLockoutMinutes ?? 15)));
        const lockoutMs = lockoutMinutes * 60 * 1000;

        const cleanId = String(username || '').trim();
        const user = await authRepo.findByIdentifier(cleanId);
        const lockKey = user?.id ? `user:${user.id}` : cleanId;
        const lockState = getLoginLockState(lockKey) || getLoginLockState(cleanId);
        if (lockState && lockState.lockUntil && Date.now() < lockState.lockUntil) {
            const minsLeft = Math.max(1, Math.ceil((lockState.lockUntil - Date.now()) / 60000));
            throw new AppError(`Too many failed login attempts (${maxLoginAttempts} max). Account restricted for ${minsLeft} minute(s).`, 429);
        }

        if (!user) {
            await bcrypt.compare(String(password || ''), DUMMY_BCRYPT_HASH);
            recordFailedLogin(cleanId, maxLoginAttempts, lockoutMs, { identifier: cleanId });
            throw new AppError('Invalid credentials', 400);
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            recordFailedLogin(lockKey, maxLoginAttempts, lockoutMs, {
                identifier: user.email || user.username || cleanId,
                userId: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            });
            throw new AppError('Invalid credentials', 400);
        }

        clearFailedLogins(lockKey);
        clearFailedLogins(cleanId);
        if (user.username) clearFailedLogins(user.username);
        if (user.email) clearFailedLogins(user.email);
        if (user.phone) clearFailedLogins(user.phone);

        const st = String(user.status || '').toLowerCase();
        if (st === 'deactivated' || st === 'suspended' || st === 'rejected') {
            throw new AppError('Your account has been deactivated. Please contact an administrator.', 403);
        }

        const isCustomer = String(user.role || 'customer').toLowerCase() === 'customer';
        const targetEmail = user.email || (isEmailFormat(user.username) ? user.username : null);
        if (isCustomer && targetEmail && (user.emailVerified === 0 || user.emailVerified === false) && settings.auth?.requireEmailVerification !== false) {
            const err = new AppError('Please verify your email address with the 6-digit code sent to your inbox before signing in.', 403);
            err.code = 'EMAIL_NOT_VERIFIED';
            err.email = targetEmail;
            throw err;
        }

        let payoutMethods = [];
        if (user.payoutMethodsJson) {
            try { payoutMethods = JSON.parse(user.payoutMethodsJson); } catch (_) { payoutMethods = []; }
        }
        const safeUser = {
            id: user.id,
            name: user.name,
            username: user.username,
            email: user.email || null,
            emailVerified: user.emailVerified === undefined || user.emailVerified === null ? true : Boolean(user.emailVerified),
            authProvider: user.authProvider || 'local',
            role: user.role,
            status: user.status,
            phone: user.phone || null,
            zones: user.zones || 'Dhaka',
            avatar: user.avatar || null,
            tokenVersion: Number(user.tokenVersion || 1),
            payoutMethods
        };

        const token = this.generateToken(safeUser);
        return { user: safeUser, token };
    }

    async changePassword(userId, { currentPassword, newPassword }) {
        if (!currentPassword || !newPassword || String(newPassword).length < 6) {
            throw new AppError('Current password and a new password (min 6 characters) are required.', 400);
        }
        const user = await db.queryOne('SELECT id, password FROM users WHERE id = ?', [userId]);
        if (!user) throw new AppError('User not found', 404);

        const isValid = await bcrypt.compare(String(currentPassword), user.password);
        if (!isValid) {
            throw new AppError('Current password is incorrect.', 400);
        }

        const hashed = await bcrypt.hash(String(newPassword), BCRYPT_COST);
        await db.execute(
            'UPDATE users SET password = ?, tokenVersion = COALESCE(tokenVersion, 1) + 1 WHERE id = ?',
            [hashed, userId]
        );
        await cache.del(`auth:user:${userId}`);
        eventBus.publish('session:revoked', { userId, reason: 'password_changed' }, { room: `user_${userId}`, broadcastWs: true });
        return { success: true, message: 'Password updated successfully.' };
    }

    async requestPasswordReset(identifier) {
        const clean = String(identifier || '').trim();
        if (!clean) throw new AppError('Please provide your registered phone number or email.', 400);
        const user = await authRepo.findByIdentifier(clean);

        if (user) {
            const isCustomer = String(user.role || 'customer').toLowerCase() === 'customer';
            const targetEmail = user.email || (isEmailFormat(user.username) ? user.username : null);
            const targetPhone = isCustomer ? (user.phone || (!isEmailFormat(user.username) ? user.username : null)) : null;
            const otpKey = (targetEmail && isEmailFormat(targetEmail)) ? targetEmail : targetPhone;
            if (otpKey) {
                const latest = await authRepo.findLatestActiveOtp(otpKey, 'password_reset');
                if (latest && (Date.now() - new Date(latest.createdAt).getTime()) < OTP_RESEND_COOLDOWN_MS) {
                    throw new AppError('Please wait 45 seconds before requesting another password reset code.', 429);
                }
            }
            if (targetEmail || (isCustomer && targetPhone && smsService.isConfigured())) {
                await this._issueAndSendOtp({
                    userId: user.id,
                    role: user.role,
                    email: targetEmail,
                    phone: targetPhone,
                    name: user.name,
                    purpose: 'password_reset'
                });
            }
        }
        return {
            success: true,
            message: 'If an account matches that phone/email, a 6-digit password reset code has been dispatched.'
        };
    }

    async resetPassword({ identifier, email, code, newPassword }) {
        const lookup = email || identifier;
        const user = await authRepo.findByIdentifier(lookup);
        if (!user) {
            throw new AppError('Invalid reset code or account.', 400);
        }
        const targetEmail = user.email || (isEmailFormat(user.username) ? user.username : null);
        const targetPhone = user.phone || (!isEmailFormat(user.username) ? user.username : null);
        const otpKey = targetEmail || targetPhone;
        if (!otpKey) {
            throw new AppError('Invalid reset code or account.', 400);
        }

        await this._verifyOtpOrThrow(otpKey, 'password_reset', code);
        const hashed = await bcrypt.hash(String(newPassword), BCRYPT_COST);
        await db.execute(
            'UPDATE users SET password = ?, emailVerified = 1, tokenVersion = COALESCE(tokenVersion, 1) + 1 WHERE id = ?',
            [hashed, user.id]
        );
        await cache.del(`auth:user:${user.id}`);
        eventBus.publish('session:revoked', { userId: user.id, reason: 'password_reset' }, { room: `user_${user.id}`, broadcastWs: true });

        await customerActivityService.recordActivity({
            customerId: user.id,
            activityType: 'PASSWORD_RESET',
            title: 'Password Reset Completed',
            description: `Password reset via 6-digit email verification code (${targetEmail})`,
            status: 'Active',
            actorId: user.id,
            actorRole: user.role
        });

        return {
            success: true,
            message: 'Password has been reset successfully. You can now log in with your new password.'
        };
    }

    async _verifyGoogleIdToken(credential) {
        if (!env.GOOGLE_AUTH.clientId) {
            throw new AppError('Google Sign-In is not configured on this server (missing GOOGLE_CLIENT_ID in .env).', 503);
        }
        const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
            signal: AbortSignal.timeout(10000)
        });
        const info = await res.json().catch(() => ({}));
        if (!res.ok || !info.sub || !info.email) {
            throw new AppError('Google token verification failed. Please try signing in again.', 401);
        }
        if (info.aud !== env.GOOGLE_AUTH.clientId) {
            throw new AppError('Google token audience mismatch.', 401);
        }
        if (info.email_verified !== true && info.email_verified !== 'true') {
            throw new AppError('Your Google email address must be verified before signing in.', 403);
        }
        return {
            sub: info.sub,
            email: String(info.email).trim().toLowerCase(),
            name: sanitizePlainText(info.name || info.email.split('@')[0], 'Customer')
        };
    }

    async _findOrProvisionGoogleUser(profile, requestedRole = 'customer') {
        let user = await authRepo.findByGoogleId(profile.sub);
        if (!user) {
            user = await authRepo.findByEmail(profile.email);
        }
        if (!user) {
            user = await authRepo.findByUsername(profile.email);
        }

        if (user) {
            const st = String(user.status || '').toLowerCase();
            if (st === 'deactivated' || st === 'suspended' || st === 'rejected') {
                throw new AppError('Your account has been deactivated. Please contact an administrator.', 403);
            }
            if (String(user.role || '').toLowerCase() === 'admin') {
                const settings = await platformService.getSettings();
                if (settings.auth?.googleAdminSignInEnabled === false) {
                    throw new AppError('Google Sign-In for Admin accounts is disabled in Admin Settings.', 403);
                }
            }
            const safeUser = await authRepo.linkGoogleAccount(user.id, profile.sub, profile.email);
            return { user: safeUser, isNewUser: false };
        }

        const role = requestedRole === 'owner' ? 'owner' : 'customer';
        const id = role === 'owner' ? `biz-${randomUUID().slice(0, 8)}` : `cust-${randomUUID().slice(0, 8)}`;
        const status = role === 'owner' ? 'pending' : 'approved';
        const randomPassHash = await bcrypt.hash(randomUUID() + crypto.randomBytes(16).toString('hex'), BCRYPT_COST);

        const created = await authRepo.create({
            id,
            name: profile.name,
            username: profile.email,
            email: profile.email,
            password: randomPassHash,
            role,
            status,
            phone: null,
            emailVerified: 1,
            authProvider: 'google',
            googleId: profile.sub,
            createdAt: new Date().toISOString()
        });

        await customerActivityService.recordActivity({
            customerId: created.id,
            activityType: 'GOOGLE_SIGNUP',
            title: 'Account Created via Google',
            description: `Signed up via Google OAuth (${profile.email})`,
            status: 'Active',
            actorId: created.id,
            actorRole: created.role
        });
        notificationsService.createNotification({
            userId: 'admin',
            title: 'New User Signed Up (Google)',
            message: `${profile.name} (${profile.email}) joined via Google.`,
            type: 'registration'
        }).catch(() => {});

        return { user: created, isNewUser: true };
    }

    async authenticateWithGoogleCredential({ credential, role = 'customer' }) {
        const settings = await platformService.getSettings();
        if (settings.auth?.googleSignInEnabled === false) {
            throw new AppError('Google Sign-In is currently disabled by administrator.', 403);
        }
        const profile = await this._verifyGoogleIdToken(credential);
        const { user, isNewUser } = await this._findOrProvisionGoogleUser(profile, role);
        const token = this.generateToken(user);
        return { user, token, isNewUser };
    }

    async buildGoogleOAuthStartUrl({ role = 'customer', redirectPage = '' }) {
        const settings = await platformService.getSettings();
        if (settings.auth?.googleSignInEnabled === false) {
            throw new AppError('Google Sign-In is currently disabled by administrator.', 403);
        }
        if (!env.GOOGLE_AUTH.clientId || !env.GOOGLE_AUTH.clientSecret) {
            throw new AppError('Google OAuth redirect requires both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.', 503);
        }
        const appBase = String(env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
        const redirectUri = `${appBase}/api/auth/google/callback`;
        const nonce = crypto.randomBytes(12).toString('hex');
        const iat = Date.now();
        const exp = iat + 10 * 60 * 1000;
        const statePayload = JSON.stringify({ role: role === 'owner' ? 'owner' : 'customer', redirectPage, nonce, iat, exp });
        const stateB64 = Buffer.from(statePayload).toString('base64url');
        const sig = crypto.createHmac('sha256', env.JWT_SECRET).update(stateB64).digest('base64url');
        const signedState = `${stateB64}.${sig}`;

        const params = new URLSearchParams({
            client_id: env.GOOGLE_AUTH.clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: 'openid email profile',
            access_type: 'online',
            prompt: 'select_account',
            state: signedState
        });

        return {
            authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
            signedState
        };
    }

    _decodeVerifiedTokenFromGoogleExchange(idToken) {
        try {
            const parts = String(idToken || '').split('.');
            if (parts.length !== 3) return null;
            const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
            const validIss = payload.iss === 'accounts.google.com' || payload.iss === 'https://accounts.google.com';
            if (!validIss || payload.aud !== env.GOOGLE_AUTH.clientId || !payload.sub || !payload.email) {
                return null;
            }
            if (payload.exp && (Number(payload.exp) * 1000 < Date.now() - 60000)) {
                return null;
            }
            if (payload.email_verified !== true && payload.email_verified !== 'true') {
                throw new AppError('Your Google email address must be verified before signing in.', 403);
            }
            return {
                sub: payload.sub,
                email: String(payload.email).trim().toLowerCase(),
                name: sanitizePlainText(payload.name || payload.email.split('@')[0], 'Customer')
            };
        } catch (err) {
            if (err instanceof AppError) throw err;
            return null;
        }
    }

    async completeGoogleOAuthCallback({ code, state, expectedState }) {
        if (!env.GOOGLE_AUTH.clientId || !env.GOOGLE_AUTH.clientSecret) {
            throw new AppError('Google OAuth is not configured on this server.', 503);
        }
        if (!code || !state) {
            throw new AppError('Invalid OAuth state parameter.', 400);
        }
        // If browser returned the oauth_state cookie, enforce exact match; if first-visit 302 dropped cookie, verify HMAC + exp + single-use nonce
        if (expectedState && state !== expectedState) {
            throw new AppError('Invalid OAuth state parameter.', 400);
        }
        const [stateB64, sig] = String(state).split('.');
        const expectedSig = crypto.createHmac('sha256', env.JWT_SECRET).update(stateB64 || '').digest('base64url');
        if (!sig || sig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
            throw new AppError('Tampered OAuth state signature.', 401);
        }
        let parsedState = null;
        try {
            parsedState = JSON.parse(Buffer.from(stateB64, 'base64url').toString('utf8'));
        } catch (_) {
            throw new AppError('Invalid OAuth state payload.', 400);
        }
        if (parsedState.exp && Date.now() > Number(parsedState.exp)) {
            throw new AppError('OAuth login session expired. Please try again.', 401);
        }
        if (parsedState.nonce && !markOAuthNonceConsumed(parsedState.nonce, parsedState.exp)) {
            throw new AppError('OAuth login token already used. Please sign in again.', 401);
        }
        const settings = await platformService.getSettings();
        if (settings.auth?.googleSignInEnabled === false) {
            throw new AppError('Google Sign-In is currently disabled by administrator.', 403);
        }
        const appBase = String(env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
        const redirectUri = `${appBase}/api/auth/google/callback`;

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: env.GOOGLE_AUTH.clientId,
                client_secret: env.GOOGLE_AUTH.clientSecret,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code'
            }).toString(),
            signal: AbortSignal.timeout(10000)
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.id_token) {
            throw new AppError(tokenData.error_description || 'Failed to exchange Google authorization code.', 401);
        }

        const profile = this._decodeVerifiedTokenFromGoogleExchange(tokenData.id_token)
            || await this._verifyGoogleIdToken(tokenData.id_token);
        const { user } = await this._findOrProvisionGoogleUser(profile, parsedState.role || 'customer');
        const token = this.generateToken(user);
        return { user, token, redirectPage: parsedState.redirectPage || '' };
    }

    async getProfile(userId) {
        const user = await authRepo.findById(userId);
        if (!user) {
            throw new AppError('User profile not found', 404);
        }
        return user;
    }

    getBlockedLogins() {
        const now = Date.now();
        const out = [];
        for (const [k, entry] of loginFailuresMap.entries()) {
            if (entry.lockUntil && now < entry.lockUntil) {
                out.push({
                    key: k,
                    identifier: entry.identifier || k,
                    userId: entry.userId || null,
                    name: entry.name || null,
                    email: entry.email || null,
                    role: entry.role || null,
                    attempts: entry.count,
                    maxAttempts: entry.maxAttempts,
                    lockedUntil: new Date(entry.lockUntil).toISOString(),
                    minutesLeft: Math.max(1, Math.ceil((entry.lockUntil - now) / 60000))
                });
            } else if (entry.resetAt && now > entry.resetAt) {
                loginFailuresMap.delete(k);
            }
        }
        return out;
    }

    unblockLogin(targetKey) {
        const needle = String(targetKey || '').trim().toLowerCase();
        if (!needle) return { cleared: 0 };
        let cleared = 0;
        for (const [k, entry] of loginFailuresMap.entries()) {
            const matches =
                k === needle ||
                String(entry.identifier || '').toLowerCase() === needle ||
                String(entry.userId || '').toLowerCase() === needle ||
                String(entry.email || '').toLowerCase() === needle;
            if (matches) {
                loginFailuresMap.delete(k);
                cleared += 1;
            }
        }
        return { cleared };
    }

    generateToken(user) {
        return jwt.sign(
            {
                userId: user.id,
                username: user.username,
                email: user.email || null,
                role: user.role,
                name: user.name,
                tv: Number(user.tokenVersion || 1)
            },
            JWT_SECRET_VALUE(),
            { expiresIn: env.JWT_EXPIRES_IN }
        );
    }
}

function JWT_SECRET_VALUE() {
    return env.JWT_SECRET;
}

module.exports = new AuthService();
