function getCookieOptions(req, maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
    const xfProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const isHttps = Boolean(req && (req.secure || xfProto === 'https'));
    return {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        maxAge: maxAgeMs
    };
}

module.exports = { getCookieOptions };
