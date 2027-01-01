const {
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead
} = require('../services/notificationService');

const listMyNotifications = async (req, res) => {
  try {
    const unreadOnly = String(req.query.unreadOnly || '').toLowerCase() === 'true';
    const limit = Number(req.query.limit || 50);

    const data = await getUserNotifications(req.user._id, { unreadOnly, limit });
    return res.json({ success: true, ...data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getMyUnreadCount = async (req, res) => {
  try {
    const unreadCount = await getUnreadNotificationCount(req.user._id);
    return res.json({ success: true, unreadCount });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const markOneAsRead = async (req, res) => {
  try {
    const result = await markNotificationRead(req.user._id, req.params.id);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const markAllAsRead = async (req, res) => {
  try {
    const result = await markAllNotificationsRead(req.user._id);
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  listMyNotifications,
  getMyUnreadCount,
  markOneAsRead,
  markAllAsRead
};
