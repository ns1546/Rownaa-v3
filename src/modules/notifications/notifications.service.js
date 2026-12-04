const { randomUUID } = require('crypto');
const notificationsRepo = require('./notifications.repository');
const eventBus = require('../../infrastructure/eventBus');

class NotificationsService {
    async getUserNotifications(userId, filters = {}) {
        const notifications = await notificationsRepo.findByUserId(userId, filters);
        const unreadCount = await notificationsRepo.countUnread(userId);
        return { notifications, unreadCount };
    }

    async createNotification({ userId, title, message, type = 'info' }) {
        const id = `notif-${randomUUID().slice(0, 8)}`;
        const createdAt = new Date().toISOString();
        const created = await notificationsRepo.create({ id, userId, title, message, type, createdAt });
        try {
            const room = userId === 'admin' ? 'admin' : `user_${userId}`;
            eventBus.publish('notification:new', created, { room, broadcastWs: true });
        } catch (_) {}
        return created;
    }

    async markRead(id, userId) {
        return await notificationsRepo.markAsRead(id, userId);
    }

    async markAllRead(userId) {
        return await notificationsRepo.markAllAsRead(userId);
    }

    async deleteOne(id, userId) {
        return await notificationsRepo.deleteOne(id, userId);
    }

    async clear(userId, filters = {}) {
        return await notificationsRepo.clearAll(userId, filters);
    }
}

module.exports = new NotificationsService();
