const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const { saveUploadedAsset } = require('../services/storageService');
const { createNotification } = require('../services/notificationService');
const {
  validateChangePasswordInput,
  validateProfileChangeApplicationInput,
  validateReviewApplicationInput
} = require('../validators/profileValidator');

const getMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const uid = user._id;
    const [myItems, myClaims] = await Promise.all([
      Item.find({ reporter: uid }).lean(),
      Claim.find({ $or: [{ claimant: uid }, { founder: uid }] }).lean()
    ]);

    const submittedClaims = myClaims.filter((c) => String(c.claimant) === String(uid));
    const founderClaims = myClaims.filter((c) => String(c.founder) === String(uid));
    const approvedCount = myClaims.filter((c) =>
      ['approved', 'resolved'].includes(c.status)
    ).length;
    const rejectedCount = myClaims.filter((c) => c.status === 'rejected').length;

    const stats = {
      totalPosts: myItems.length,
      lostPosts: myItems.filter((i) => i.type === 'lost').length,
      foundPosts: myItems.filter((i) => i.type === 'found').length,
      totalClaims: submittedClaims.length,
      incomingClaims: founderClaims.length,
      approvedCount,
      rejectedCount,
      heroPoints: user.heroPoints ?? 0
    };

    return res.json({ success: true, user, stats });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const updateBasicProfile = async (req, res) => {
  try {
    const { phone = '', batch = '' } = req.body || {};
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (String(phone || '').trim()) {
      user.phone = String(phone).trim();
    }
    user.batch = String(batch || '').trim();

    await user.save();
    const safeUser = await User.findById(user._id).select('-password');

    return res.json({
      success: true,
      message: 'Contact & batch info updated',
      user: safeUser
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const uploadProfileAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a profile image' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.avatarUrl = saveUploadedAsset(req.file, 'avatars');
    await user.save();
    const safeUser = await User.findById(user._id).select('-password');

    return res.json({
      success: true,
      message: 'Profile picture updated!',
      avatarUrl: user.avatarUrl,
      user: safeUser
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const uploadProfileCover = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a cover image' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.coverUrl = saveUploadedAsset(req.file, 'covers');
    await user.save();
    const safeUser = await User.findById(user._id).select('-password');

    return res.json({
      success: true,
      message: 'Cover photo updated!',
      coverUrl: user.coverUrl,
      user: safeUser
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const changeMyPassword = async (req, res) => {
  try {
    const { error, value } = validateChangePasswordInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || typeof user.password !== 'string' || !user.password) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const matched = await bcrypt.compare(String(value.currentPassword), user.password);
    if (!matched) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(String(value.newPassword), salt);
    await user.save();

    return res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const submitProfileChangeApplication = async (req, res) => {
  try {
    const { error, value } = validateProfileChangeApplicationInput(req.body || {}, req.file);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const idCardPhotoUrl = saveUploadedAsset(req.file, 'verifications');
    const currentValMap = {
      name: user.name || '',
      dateOfBirth: user.dateOfBirth || 'Not set',
      department: user.department || 'Not set'
    };

    user.profileChangeRequests.unshift({
      field: value.field,
      currentValue: currentValMap[value.field],
      requestedValue: value.requestedValue,
      idCardPhotoUrl,
      reason: value.reason,
      status: 'pending'
    });

    await user.save();
    const safeUser = await User.findById(user._id).select('-password');

    return res.status(201).json({
      success: true,
      message: 'Application submitted with Student ID card proof. Awaiting admin approval.',
      user: safeUser
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const reviewProfileChangeApplication = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const { userId, requestId } = req.params;
    const { error, value } = validateReviewApplicationInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Target user not found' });
    }

    const reqItem = targetUser.profileChangeRequests.id(requestId);
    if (!reqItem) {
      return res.status(404).json({ success: false, message: 'Change application not found' });
    }

    if (value.action === 'approve') {
      if (reqItem.field === 'name') targetUser.name = reqItem.requestedValue;
      if (reqItem.field === 'dateOfBirth') targetUser.dateOfBirth = reqItem.requestedValue;
      if (reqItem.field === 'department') targetUser.department = reqItem.requestedValue;
      reqItem.status = 'approved';
    } else {
      reqItem.status = 'rejected';
    }

    reqItem.adminNote = value.adminNote;
    reqItem.reviewedAt = new Date();

    await targetUser.save();

    const fieldLabel =
      reqItem.field === 'dateOfBirth'
        ? 'Date of Birth'
        : reqItem.field === 'department'
        ? 'Department'
        : 'Full Name';
    const isApproved = reqItem.status === 'approved';
    await createNotification({
      recipient: targetUser._id,
      actor: req.user._id,
      type: isApproved ? 'profile_change_approved' : 'profile_change_rejected',
      title: `${fieldLabel} Change ${isApproved ? 'Approved' : 'Rejected'}`,
      message: isApproved
        ? `Your application to update ${fieldLabel} to "${reqItem.requestedValue}" was approved.${
            reqItem.adminNote ? ` Note: ${reqItem.adminNote}` : ''
          }`
        : `Your application to update ${fieldLabel} was rejected.${
            reqItem.adminNote ? ` Reason: ${reqItem.adminNote}` : ''
          }`,
      link: '/?view=profile',
      dedupeKey: `profile:change:${reqItem._id}:${reqItem.status}`
    });

    const safeUser = await User.findById(targetUser._id).select('-password');

    return res.json({
      success: true,
      message: `Application ${reqItem.status}`,
      user: safeUser
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = {
  getMyProfile,
  updateBasicProfile,
  uploadProfileAvatar,
  uploadProfileCover,
  changeMyPassword,
  submitProfileChangeApplication,
  reviewProfileChangeApplication
};
