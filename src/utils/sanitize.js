/**
 * Strip HTML/script tags and unsafe control characters from plain-text user fields
 * (e.g., customer names) so raw code or XSS payloads are never stored as names.
 */
function sanitizePlainText(input, fallback = '') {
    if (input === null || input === undefined) return fallback;
    let clean = String(input)
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
        .replace(/<[^>]*>/g, '')
        .replace(/[<>]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    return clean || fallback;
}

module.exports = { sanitizePlainText };
