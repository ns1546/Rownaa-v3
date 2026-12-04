const express = require('express');
const usersController = require('./users.controller');
const { authGuard, requireRole } = require('../../middlewares/authGuard');
const { validate } = require('../../middlewares/validator');
const {
    updateProfileSchema,
    payoutMethodSchema,
    customerNoteSchema,
    updateUserStatusSchema,
    updateUserRoleSchema,
    assignUserPasswordSchema,
    createStaffSchema,
    toggleStaffStatusSchema
} = require('../../../shared/validations');

const router = express.Router();

router.get('/health', (req, res) => res.json({ status: 'ok', service: 'users-service' }));

// Self-service authenticated profile & payout endpoints
router.get('/profile', authGuard, (req, res, next) => usersController.getProfile(req, res, next));
router.put('/profile', authGuard, validate(updateProfileSchema), (req, res, next) => usersController.updateProfile(req, res, next));
router.put('/payout-methods', authGuard, validate(payoutMethodSchema), (req, res, next) => usersController.savePayoutMethod(req, res, next));

// Admin-only CRM & Partner management
router.get('/all', authGuard, requireRole('admin'), (req, res, next) => usersController.getAllUsers(req, res, next));
router.get('/customers', authGuard, requireRole('admin'), (req, res, next) => usersController.getCustomers(req, res, next));
router.get('/customers/:id/profile', authGuard, requireRole('admin'), (req, res, next) => usersController.getCustomerFullProfile(req, res, next));
router.post('/customers/:id/notes', authGuard, requireRole('admin'), validate(customerNoteSchema), (req, res, next) => usersController.addCustomerNote(req, res, next));
router.get('/owners', authGuard, requireRole('admin'), (req, res, next) => usersController.getOwners(req, res, next));
router.get('/registrations', authGuard, requireRole('admin'), (req, res, next) => usersController.getRegistrations(req, res, next));
router.put('/:id/status', authGuard, requireRole('admin'), validate(updateUserStatusSchema), (req, res, next) => usersController.updateStatus(req, res, next));
router.put('/:id/role', authGuard, requireRole('admin'), validate(updateUserRoleSchema), (req, res, next) => usersController.updateUserRole(req, res, next));
router.put('/:id/password', authGuard, requireRole('admin'), validate(assignUserPasswordSchema), (req, res, next) => usersController.assignUserPassword(req, res, next));

// Admin-only Enterprise Staff Access Control
router.get('/staff', authGuard, requireRole('admin'), (req, res, next) => usersController.listStaff(req, res, next));
router.post('/staff', authGuard, requireRole('admin'), validate(createStaffSchema), (req, res, next) => usersController.createStaff(req, res, next));
router.patch('/staff/:id/status', authGuard, requireRole('admin'), validate(toggleStaffStatusSchema), (req, res, next) => usersController.toggleStaffStatus(req, res, next));
router.delete('/staff/:id', authGuard, requireRole('admin'), (req, res, next) => usersController.deleteStaff(req, res, next));
router.delete('/:id', authGuard, requireRole('admin'), (req, res, next) => usersController.deleteUser(req, res, next));

module.exports = router;
