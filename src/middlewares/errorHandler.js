class AppError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
        this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

const errorHandler = (err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({ success: false, status: 'fail', error: 'Malformed JSON request payload.' });
    }

    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error';

    if (process.env.NODE_ENV !== 'test') {
        console.error(`[Error] ${req.method} ${req.url} -> ${err.statusCode} - ${err.message}`);
    }

    const isProd = process.env.NODE_ENV === 'production';
    const rawMsg = String(err.message || '');
    const leaksInternal = /(SQLITE_|ECONNREFUSED|ENOTFOUND|\/var\/|\/root\/|[A-Z]:\\\\|stack|at\s+\w+\s*\()/i.test(rawMsg);
    const safeMessage = (isProd && ((err.statusCode >= 500 && !err.isOperational) || leaksInternal))
        ? (err.statusCode >= 500 ? 'Internal server error' : 'Request could not be processed securely.')
        : rawMsg;

    res.status(err.statusCode).json({
        success: false,
        status: err.status,
        error: safeMessage,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};

module.exports = {
    AppError,
    errorHandler
};
