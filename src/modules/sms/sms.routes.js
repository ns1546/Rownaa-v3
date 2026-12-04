const express = require('express');
const smsController = require('./sms.controller');
const { authGuard, requireRole } = require('../../middlewares/authGuard');
const { validate } = require('../../middlewares/validator');
const { smsDispatchSchema } = require('../../../shared/validations');

const router = express.Router();

router.get('/logs', authGuard, requireRole('admin'), (req, res, next) => smsController.getLogs(req, res, next));
router.post('/dispatch', authGuard, requireRole('admin'), validate(smsDispatchSchema), (req, res, next) => smsController.dispatch(req, res, next));

module.exports = router;
