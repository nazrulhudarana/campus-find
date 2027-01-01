const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  listMyNotifications,
  getMyUnreadCount,
  markOneAsRead,
  markAllAsRead
} = require('../controllers/notificationController');

const router = express.Router();

router.get('/', protect, listMyNotifications);
router.get('/unread-count', protect, getMyUnreadCount);
router.patch('/read-all', protect, markAllAsRead);
router.patch('/:id/read', protect, markOneAsRead);

module.exports = router;
