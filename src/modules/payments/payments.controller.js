const paymentsService = require('./payments.service');

class PaymentsController {
    async getMethods(req, res, next) {
        try {
            const methods = await paymentsService.getAvailableMethods();
            res.json({ success: true, ...methods });
        } catch (err) {
            next(err);
        }
    }

    async list(req, res, next) {
        try {
            const payments = await paymentsService.listPayments(req.query, req.user);
            res.json({ success: true, count: payments.length, payments });
        } catch (err) {
            next(err);
        }
    }

    async submitManual(req, res, next) {
        try {
            const result = await paymentsService.submitManualPayment(req.body, req.user);
            res.status(201).json({ success: true, ...result });
        } catch (err) {
            next(err);
        }
    }

    async verifyManual(req, res, next) {
        try {
            const result = await paymentsService.verifyManualPayment(req.params.id, req.body, req.user);
            res.json({ success: true, ...result });
        } catch (err) {
            next(err);
        }
    }

    async initGateway(req, res, next) {
        try {
            const clientIp = req.ip || '127.0.0.1';
            const result = await paymentsService.initGatewayPayment(req.body, req.user, clientIp);
            res.status(201).json({ success: true, ...result });
        } catch (err) {
            next(err);
        }
    }

    async callback(req, res, next) {
        try {
            const { provider, outcome } = req.params;
            const info = await paymentsService.handleGatewayCallback(provider, outcome, req.query, req.body);
            const target = `/${info.returnPage}.html?payment=${encodeURIComponent(info.result)}&bookingId=${encodeURIComponent(info.bookingId || '')}&paymentId=${encodeURIComponent(info.paymentId || '')}`;
            res.redirect(302, target);
        } catch (err) {
            next(err);
        }
    }

    async ipn(req, res, next) {
        try {
            const result = await paymentsService.handleGatewayIpn(req.params.provider, req.body);
            res.json({ success: true, ...result });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new PaymentsController();
