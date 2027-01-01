const express = require('express');
const router = express.Router();
const {
  getLeaderboard,
  getDashboardStats,
  getAdminItems,
  moderateItem,
  getAllClaimsAdmin,
  getProfileChangeRequestsAdmin
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/leaderboard', getLeaderboard);
router.get('/stats', getDashboardStats);
router.get('/items', protect, authorize('admin', 'security'), getAdminItems);
router.get('/claims', protect, authorize('admin', 'security'), getAllClaimsAdmin);
router.get(
  '/profile-change-requests',
  protect,
  authorize('admin'),
  getProfileChangeRequestsAdmin
);
router.put('/items/:id/moderate', protect, authorize('admin', 'security'), moderateItem);

module.exports = router;
