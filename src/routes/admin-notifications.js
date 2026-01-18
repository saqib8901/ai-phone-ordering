// src/routes/admin-notifications.js
// API routes for admin notification management

const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../middleware/auth');
const dbMulti = require('../lib/database-multitenant');

/**
 * GET /api/admin/notifications
 * Get admin notifications with optional filtering
 * Admin only
 */
router.get('/notifications', requireAdmin, (req, res) => {
  try {
    const { limit = '20', offset = '0', unreadOnly = 'false' } = req.query;

    const limitNum = parseInt(limit);
    const offsetNum = parseInt(offset);

    let notifications;

    if (unreadOnly === 'true') {
      notifications = dbMulti.getUnreadNotifications(limitNum);
    } else {
      notifications = dbMulti.getAllNotifications(limitNum);
    }

    // Apply offset manually since SQLite OFFSET requires LIMIT
    if (offsetNum > 0 && notifications.length > offsetNum) {
      notifications = notifications.slice(offsetNum);
    }

    console.log(`[Admin Notifications] Returned ${notifications.length} notifications (unreadOnly: ${unreadOnly})`);

    res.json({ notifications });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

/**
 * GET /api/admin/notifications/unread-count
 * Get count of unread notifications
 * Admin only
 */
router.get('/notifications/unread-count', requireAdmin, (req, res) => {
  try {
    const count = dbMulti.getUnreadNotificationCount();
    console.log(`[Admin Notifications] Unread count: ${count}`);
    res.json({ count });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

/**
 * GET /api/admin/notifications/:id
 * Get a specific notification by ID
 * Admin only
 */
router.get('/notifications/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const notifications = dbMulti.getAllNotifications(1000); // Get large set
    const notification = notifications.find(n => n.id === parseInt(id));

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ notification });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to get notification' });
  }
});

/**
 * PUT /api/admin/notifications/:id/mark-read
 * Mark a notification as read
 * Admin only
 */
router.put('/notifications/:id/mark-read', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const idNum = parseInt(id);

    dbMulti.markNotificationRead(idNum);
    console.log(`[Admin Notifications] Marked notification ${id} as read`);

    res.json({ success: true });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

/**
 * PUT /api/admin/notifications/mark-all-read
 * Mark all notifications as read
 * Admin only
 */
router.put('/notifications/mark-all-read', requireAdmin, (req, res) => {
  try {
    dbMulti.markAllNotificationsRead();
    console.log('[Admin Notifications] Marked all notifications as read');

    res.json({ success: true });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

/**
 * DELETE /api/admin/notifications/:id
 * Delete a notification (optional feature)
 * Admin only
 */
router.delete('/notifications/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const idNum = parseInt(id);

    // Manual delete since we don't have a delete function
    const db = require('../lib/database-multitenant').db;
    const stmt = db.prepare('DELETE FROM admin_notifications WHERE id = ?');
    stmt.run(idNum);

    console.log(`[Admin Notifications] Deleted notification ${id}`);

    res.json({ success: true });
  } catch (error) {
    console.error('[Admin Notifications] Error:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

module.exports = router;
