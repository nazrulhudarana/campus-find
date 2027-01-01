const express = require('express');
const router = express.Router();
const {
  createItem,
  getItems,
  getItemById,
  getItemQrCode,
  verifySecurityPinAndReturn,
  updateItem,
  deleteItem
} = require('../controllers/itemController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { uploadItemPhotos } = require('../middleware/uploadMiddleware');

router.get('/', getItems);
router.get('/:id', getItemById);
router.get('/:id/qr', getItemQrCode);
router.post('/', protect, uploadItemPhotos.array('photos', 3), createItem);
router.put('/:id', protect, updateItem);
router.patch('/:id', protect, updateItem);
router.delete('/:id', protect, deleteItem);
router.post('/:id/verify-pin', protect, authorize('admin', 'security'), verifySecurityPinAndReturn);

module.exports = router;
