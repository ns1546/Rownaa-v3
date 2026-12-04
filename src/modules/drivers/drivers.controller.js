const driversService = require('./drivers.service');
const driverActivityService = require('./driverActivity.service');

class DriversController {
    async getAll(req, res, next) {
        try {
            const status = req.query.status || null;
            const drivers = await driversService.getAllDrivers(status, req.user);
            res.json({
                success: true,
                count: drivers.length,
                drivers
            });
        } catch (err) {
            next(err);
        }
    }

    async getById(req, res, next) {
        try {
            const driver = await driversService.getDriverById(req.params.id, req.user);
            res.json({ success: true, driver });
        } catch (err) {
            next(err);
        }
    }

    async getFullProfile(req, res, next) {
        try {
            const profile = await driverActivityService.getDriverFullProfile(req.params.id, req.user);
            res.json({ success: true, profile });
        } catch (err) {
            next(err);
        }
    }

    async addNote(req, res, next) {
        try {
            const activity = await driverActivityService.addAdminNote(req.params.id, req.body?.note, req.user);
            res.status(201).json({ success: true, activity });
        } catch (err) {
            next(err);
        }
    }

    async applyPublic(req, res, next) {
        try {
            const result = await driversService.applyPublic(req.body);
            res.status(201).json({
                success: true,
                message: 'Driver application submitted successfully and is pending admin review.',
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    async register(req, res, next) {
        try {
            const created = await driversService.registerDriver(req.body, req.user);
            res.status(201).json({
                success: true,
                message: 'Driver registered successfully',
                driver: created
            });
        } catch (err) {
            next(err);
        }
    }

    async updateStatus(req, res, next) {
        try {
            const { status } = req.body;
            const updated = await driversService.updateStatus(req.params.id, status, req.user);
            res.json({
                success: true,
                message: `Driver status updated to ${status}`,
                driver: updated
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new DriversController();
