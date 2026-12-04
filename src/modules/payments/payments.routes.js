const express = require('express');
const paymentsController = require('./payments.controller');
const { authGuard, requireRole } = require('../../middlewares/authGuard');
const { validate } = require('../../middlewares/validator');
const {
    manualPaymentSubmitSchema,
    verifyManualPaymentSchema,
    gatewayInitSchema
} = require('../../../shared/validations');

const router = express.Router();

// Public payment method & gateway configuration availability (never returns secrets)
router.get('/methods', (req, res, next) => paymentsController.getMethods(req, res, next));

// Customer & Admin payment ledger
router.get('/', authGuard, requireRole('customer', 'admin'), (req, res, next) => paymentsController.list(req, res, next));

// Manual Payment Flow (Cash on Completion + Manual bKash/Nagad/Rocket/Bank proof)
router.post('/manual', authGuard, requireRole('customer', 'admin'), validate(manualPaymentSubmitSchema), (req, res, next) => paymentsController.submitManual(req, res, next));
router.patch('/manual/:id/verify', authGuard, requireRole('admin'), validate(verifyManualPaymentSchema), (req, res, next) => paymentsController.verifyManual(req, res, next));

// Automated Payment Gateway Flow (SSLCommerz / bKash / Nagad)
router.post('/gateway/init', authGuard, requireRole('customer', 'admin'), validate(gatewayInitSchema), (req, res, next) => paymentsController.initGateway(req, res, next));

// Gateway Callbacks & IPN Webhooks (verified server-to-server with gateway validator/execute API)
router.get('/callback/:provider/:outcome', (req, res, next) => paymentsController.callback(req, res, next));
router.post('/callback/:provider/:outcome', (req, res, next) => paymentsController.callback(req, res, next));
router.post('/ipn/:provider', (req, res, next) => paymentsController.ipn(req, res, next));

module.exports = router;
