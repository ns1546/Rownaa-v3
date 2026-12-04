const notificationsService = require('./notifications.service');
const { AppError } = require('../../middlewares/errorHandler');

class NotificationsController {
    _resolveTargetUserId(req, candidateUserId) {
        if (req.user.role === 'admin') {
            if (candidateUserId && candidateUserId !== req.user.userId && candidateUserId !== 'admin') {
                return candidateUserId;
            }
            return [req.user.userId, 'admin'];
        }
        return req.user.userId;
    }

    async getMyNotifications(req, res, next) {
        try {
            const userId = this._resolveTargetUserId(req, req.query.userId);
            const filters = {
                fromDate: req.query.fromDate,
                toDate: req.query.toDate,
                type: req.query.type,
                status: req.query.status,
                search: req.query.search,
                limit: req.query.limit
            };
            const data = await notificationsService.getUserNotifications(userId, filters);
            res.json({ success: true, ...data });
        } catch (err) {
            next(err);
        }
    }

    async create(req, res, next) {
        try {
            const requestedUserId = req.body?.userId;
            if (req.user.role !== 'admin' && requestedUserId && requestedUserId !== req.user.userId) {
                throw new AppError('Forbidden: Cannot create notifications for another user.', 403);
            }
            const targetUserId = req.user.role === 'admin'
                ? (requestedUserId || req.user.userId)
                : req.user.userId;
            const notif = await notificationsService.createNotification({
                userId: targetUserId,
                title: req.body.title,
                message: req.body.message,
                type: req.body.type || 'info'
            });
            res.status(201).json({ success: true, notification: notif });
        } catch (err) {
            next(err);
        }
    }

    async markRead(req, res, next) {
        try {
            const userId = this._resolveTargetUserId(req, req.body?.userId);
            await notificationsService.markRead(req.params.id, userId);
            res.json({ success: true, message: 'Notification marked as read' });
        } catch (err) {
            next(err);
        }
    }

    async markAllRead(req, res, next) {
        try {
            const userId = this._resolveTargetUserId(req, req.body?.userId);
            await notificationsService.markAllRead(userId);
            res.json({ success: true, message: 'All notifications marked as read' });
        } catch (err) {
            next(err);
        }
    }

    async deleteOne(req, res, next) {
        try {
            const userId = this._resolveTargetUserId(req, req.query?.userId || req.body?.userId);
            const deleted = await notificationsService.deleteOne(req.params.id, userId);
            res.json({ success: true, deleted, message: deleted ? 'Notification deleted' : 'Notification not found' });
        } catch (err) {
            next(err);
        }
    }

    async clear(req, res, next) {
        try {
            const userId = this._resolveTargetUserId(req, req.query?.userId || req.body?.userId);
            const filters = {
                fromDate: req.query?.fromDate || req.body?.fromDate,
                toDate: req.query?.toDate || req.body?.toDate,
                type: req.query?.type || req.body?.type,
                status: req.query?.status || req.body?.status
            };
            const deletedCount = await notificationsService.clear(userId, filters);
            res.json({ success: true, deletedCount, message: `Deleted ${deletedCount} notification(s)` });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new NotificationsController();
