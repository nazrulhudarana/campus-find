const express = require('express');
const authRoutes = require('./authRoutes');
const itemRoutes = require('./itemRoutes');
const claimRoutes = require('./claimRoutes');
const adminRoutes = require('./adminRoutes');
const profileRoutes = require('./profileRoutes');
const notificationRoutes = require('./notificationRoutes');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', app: 'CampusFind' });
});

router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/claims', claimRoutes);
router.use('/admin', adminRoutes);
router.use('/profile', profileRoutes);
router.use('/notifications', notificationRoutes);

module.exports = router;
