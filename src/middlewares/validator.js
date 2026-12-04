const { AppError } = require('./errorHandler');

const validate = (schema) => (req, res, next) => {
    try {
        const parsed = schema.parse(req.body);
        req.body = parsed;
        next();
    } catch (err) {
        const list = err.issues || err.errors;
        if (Array.isArray(list) && list.length > 0) {
            const issues = list.map(e => `${(e.path || []).join('.') || 'body'}: ${e.message}`).join(', ');
            return next(new AppError(`Validation Error: ${issues}`, 400));
        }
        return next(new AppError(err.message || 'Validation failed', 400));
    }
};

module.exports = {
    validate
};
