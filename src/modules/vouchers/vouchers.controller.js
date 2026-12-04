const vouchersService = require('./vouchers.service');

class VouchersController {
    async listActivePublic(req, res, next) {
        try {
            const vouchers = await vouchersService.listActivePublic();
            res.json({ success: true, count: vouchers.length, vouchers });
        } catch (err) { next(err); }
    }

    async validateVoucher(req, res, next) {
        try {
            const { code, service, amount } = req.body || {};
            const evaluation = await vouchersService.evaluateVoucher(code, {
                service: service || '',
                amount: Number(amount || 0),
                userId: req.user?.userId || null
            });
            if (!evaluation.valid) {
                return res.status(400).json({ success: false, valid: false, error: evaluation.error, discountAmount: 0 });
            }
            res.json({
                success: true,
                valid: true,
                voucher: evaluation.voucher,
                discountAmount: evaluation.discountAmount
            });
        } catch (err) { next(err); }
    }

    async listAllAdmin(req, res, next) {
        try {
            const vouchers = await vouchersService.listAllAdmin();
            res.json({ success: true, count: vouchers.length, vouchers });
        } catch (err) { next(err); }
    }

    async createVoucher(req, res, next) {
        try {
            const voucher = await vouchersService.createVoucher(req.body, req.user);
            res.status(201).json({ success: true, voucher });
        } catch (err) { next(err); }
    }

    async updateVoucher(req, res, next) {
        try {
            const voucher = await vouchersService.updateVoucher(req.params.id, req.body, req.user);
            res.json({ success: true, voucher });
        } catch (err) { next(err); }
    }

    async toggleVoucher(req, res, next) {
        try {
            const voucher = await vouchersService.toggleVoucher(req.params.id, req.body?.isActive, req.user);
            res.json({ success: true, voucher });
        } catch (err) { next(err); }
    }

    async deleteVoucher(req, res, next) {
        try {
            await vouchersService.deleteVoucher(req.params.id, req.user);
            res.json({ success: true, message: 'Voucher deleted' });
        } catch (err) { next(err); }
    }
}

module.exports = new VouchersController();
