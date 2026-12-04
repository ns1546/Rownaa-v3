const express = require('express');
const reviewsController = require('./reviews.controller');
const { optionalAuth, authGuard, requireRole } = require('../../middlewares/authGuard');
const { validate } = require('../../middlewares/validator');
const { createReviewSchema, respondReviewSchema } = require('../../../shared/validations');

const router = express.Router();

router.get('/metrics', (req, res, next) => reviewsController.getMetrics(req, res, next));
router.get('/experience-metrics', (req, res, next) => reviewsController.getMetrics(req, res, next));
router.get('/', optionalAuth, (req, res, next) => reviewsController.getAll(req, res, next));
router.get('/:id', optionalAuth, (req, res, next) => reviewsController.getById(req, res, next));
router.get('/booking/:bookingId', optionalAuth, (req, res, next) => reviewsController.getByBookingId(req, res, next));
router.post('/', authGuard, validate(createReviewSchema), (req, res, next) => reviewsController.create(req, res, next));
router.patch('/:id/respond', authGuard, requireRole('admin'), validate(respondReviewSchema), (req, res, next) => reviewsController.respond(req, res, next));
router.post('/:id/respond', authGuard, requireRole('admin'), validate(respondReviewSchema), (req, res, next) => reviewsController.respond(req, res, next));

module.exports = router;
