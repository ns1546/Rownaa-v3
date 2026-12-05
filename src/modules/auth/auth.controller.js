const authService = require('./auth.service');
const { getCookieOptions } = require('../../utils/cookieOptions');

function sanitizeSafeRedirect(raw) {
    if (!raw || typeof raw !== 'string') return null;
    if (/^[a-z0-9_-]+\.html(\?[^#]*)?(#.*)?$/i.test(raw) && !raw.includes('admin') && !raw.includes('owner')) {
        return raw;
    }
    return null;
}

class AuthController {
    async providers(req, res, next) {
        try {
            const info = await authService.getAuthProviders();
            res.json({ success: true, ...info });
        } catch (err) {
            next(err);
        }
    }

    async register(req, res, next) {
        try {
            const { name, username, email, password, role, phone } = req.body;
            const result = await authService.register({ name, username, email, password, role, phone });

            if (result.requiresEmailVerification) {
                return res.status(200).json({
                    success: true,
                    requiresEmailVerification: true,
                    emailSent: result.emailSent,
                    smtpConfigured: result.smtpConfigured,
                    message: 'Account created! Enter the 6-digit verification code sent to your email.',
                    role: result.user.role,
                    user: result.user
                });
            }

            res.cookie('token', result.token, getCookieOptions(req));
            res.json({
                success: true,
                requiresEmailVerification: false,
                message: 'Account registered successfully',
                role: result.user.role,
                user: result.user,
                token: result.token
            });
        } catch (err) {
            next(err);
        }
    }

    async verifyEmail(req, res, next) {
        try {
            const { user, token } = await authService.verifyEmail(req.body);
            res.cookie('token', token, getCookieOptions(req));
            res.json({
                success: true,
                message: 'Email verified successfully! You are now signed in.',
                role: user.role,
                user,
                token
            });
        } catch (err) {
            next(err);
        }
    }

    async resendVerification(req, res, next) {
        try {
            const result = await authService.resendVerificationCode(req.body);
            res.json(result);
        } catch (err) {
            next(err);
        }
    }

    async login(req, res, next) {
        try {
            const { username, password } = req.body;
            const { user, token } = await authService.login({ username, password });

            res.cookie('token', token, getCookieOptions(req));
            res.json({
                success: true,
                message: 'Authentication successful',
                role: user.role,
                user,
                token
            });
        } catch (err) {
            if (err.code === 'EMAIL_NOT_VERIFIED') {
                return res.status(403).json({
                    success: false,
                    code: 'EMAIL_NOT_VERIFIED',
                    email: err.email || null,
                    error: err.message
                });
            }
            next(err);
        }
    }

    async googleAuth(req, res, next) {
        try {
            const { user, token, isNewUser } = await authService.authenticateWithGoogleCredential(req.body);
            res.cookie('token', token, getCookieOptions(req));
            res.json({
                success: true,
                isNewUser,
                message: isNewUser ? 'Google account registered and signed in' : 'Signed in with Google',
                role: user.role,
                user,
                token
            });
        } catch (err) {
            next(err);
        }
    }

    async googleOAuthStart(req, res, next) {
        try {
            const role = req.query.role === 'owner' ? 'owner' : 'customer';
            const redirectPage = sanitizeSafeRedirect(req.query.redirect) || '';
            const { authUrl, signedState } = await authService.buildGoogleOAuthStartUrl({ role, redirectPage });
            res.cookie('oauth_state', signedState, getCookieOptions(req, 10 * 60 * 1000));
            res.redirect(302, authUrl);
        } catch (err) {
            next(err);
        }
    }

    async googleOAuthCallback(req, res, next) {
        const opts = getCookieOptions(req, 0);
        try {
            const expectedState = req.cookies?.oauth_state || '';
            res.clearCookie('oauth_state', {
                httpOnly: opts.httpOnly,
                secure: opts.secure,
                sameSite: opts.sameSite
            });
            const { user, token, redirectPage } = await authService.completeGoogleOAuthCallback({
                code: req.query.code,
                state: req.query.state,
                expectedState
            });
            res.cookie('token', token, getCookieOptions(req));
            const fallback = user.role === 'owner'
                ? 'owner-panel.html'
                : (user.role === 'admin'
                    ? 'admin-panel.html'
                    : (user.role === 'driver' ? 'driver-panel.html' : 'customer-panel.html'));
            const dest = sanitizeSafeRedirect(redirectPage) || fallback;
            res.redirect(302, `/${dest}`);
        } catch (err) {
            console.error('[Auth] Google OAuth callback failed:', err?.message || err);
            const safeReason = err.statusCode && err.statusCode < 500
                ? 'Google sign-in failed. Please verify your account or try again.'
                : 'Google sign-in service is temporarily unavailable.';
            res.redirect(302, `/login-sliding.html?oauthError=${encodeURIComponent(safeReason)}`);
        }
    }

    async me(req, res, next) {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, error: 'Not authenticated' });
            }
            const user = await authService.getProfile(req.user.userId);
            res.json({
                success: true,
                user
            });
        } catch (err) {
            next(err);
        }
    }

    async logout(req, res) {
        const opts = getCookieOptions(req);
        res.clearCookie('token', {
            httpOnly: opts.httpOnly,
            secure: opts.secure,
            sameSite: opts.sameSite
        });
        res.clearCookie('rownaa_token', {
            httpOnly: opts.httpOnly,
            secure: opts.secure,
            sameSite: opts.sameSite
        });
        res.json({
            success: true,
            message: 'Session closed successfully'
        });
    }

    async forgotPassword(req, res, next) {
        try {
            const result = await authService.requestPasswordReset(req.body?.identifier || req.body?.username || req.body?.email || req.body?.phone);
            res.json(result);
        } catch (err) {
            next(err);
        }
    }

    async resetPassword(req, res, next) {
        try {
            const result = await authService.resetPassword(req.body);
            res.json(result);
        } catch (err) {
            next(err);
        }
    }

    async changePassword(req, res, next) {
        try {
            const result = await authService.changePassword(req.user.userId, req.body);
            res.json(result);
        } catch (err) {
            next(err);
        }
    }
    async getBlockedLogins(req, res, next) {
        try {
            const blocked = authService.getBlockedLogins();
            res.json({ success: true, count: blocked.length, blocked });
        } catch (err) { next(err); }
    }

    async unblockLogin(req, res, next) {
        try {
            const target = req.body?.key || req.body?.identifier || req.params?.identifier || '';
            const result = authService.unblockLogin(target);
            if (typeof req.app?.locals?.clearAuthBuckets === 'function') {
                req.app.locals.clearAuthBuckets();
            }
            res.json({ success: true, message: 'Account restriction cleared.', ...result });
        } catch (err) { next(err); }
    }
}

module.exports = new AuthController();
