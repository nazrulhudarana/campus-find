const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { uploadProfileAsset } = require('../middleware/uploadMiddleware');
const {
  getMyProfile,
  updateBasicProfile,
  uploadProfileAvatar,
  uploadProfileCover,
  changeMyPassword,
  submitProfileChangeApplication,
  reviewProfileChangeApplication
} = require('../controllers/profileController');

const router = express.Router();

router.get('/me', protect, getMyProfile);
router.patch('/basic', protect, updateBasicProfile);
router.post('/avatar', protect, uploadProfileAsset.single('avatar'), uploadProfileAvatar);
router.post('/cover', protect, uploadProfileAsset.single('cover'), uploadProfileCover);
router.patch('/password', protect, changeMyPassword);
router.post(
  '/change-request',
  protect,
  uploadProfileAsset.single('idCardPhoto'),
  submitProfileChangeApplication
);
router.patch(
  '/:userId/change-request/:requestId',
  protect,
  reviewProfileChangeApplication
);

module.exports = router;
