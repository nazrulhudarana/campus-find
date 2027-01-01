const Item = require('../models/Item');
const User = require('../models/User');
const Claim = require('../models/Claim');

const sanitizeAdminItem = (it) => {
  const obj = typeof it.toObject === 'function' ? it.toObject() : { ...it };
  const hasSecurityPin = Boolean(obj.securityPin);
  delete obj.securityPin;
  if (Array.isArray(obj.proofQuestions)) {
    obj.proofQuestions = obj.proofQuestions.map((q) => ({
      _id: q._id,
      question: q.question
    }));
  }
  return { ...obj, hasSecurityPin };
};

const getLeaderboard = async (req, res) => {
  try {
    const heroes = await User.find({ isBlocked: false })
      .select('name studentId department heroPoints role')
      .sort({ heroPoints: -1 })
      .limit(15);

    res.json({ success: true, heroes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getDashboardStats = async (req, res) => {
  try {
    const [total, matched, pending, resolved] = await Promise.all([
      Item.countDocuments({ isModerated: false }),
      Item.countDocuments({ isModerated: false, status: 'matched' }),
      Item.countDocuments({ isModerated: false, status: { $in: ['reported', 'at_security_desk'] } }),
      Item.countDocuments({ isModerated: false, status: 'returned' })
    ]);

    res.json({
      success: true,
      stats: { total, matched, pending, resolved }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getAdminItems = async (req, res) => {
  try {
    const items = await Item.find()
      .populate('reporter', 'name studentId department email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      items: items.map(sanitizeAdminItem)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const moderateItem = async (req, res) => {
  try {
    const { isModerated } = req.body;
    const item = await Item.findByIdAndUpdate(
      req.params.id,
      { $set: { isModerated: Boolean(isModerated) } },
      { new: true }
    );

    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    res.json({ success: true, item: sanitizeAdminItem(item) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getAllClaimsAdmin = async (req, res) => {
  try {
    const claims = await Claim.find()
      .populate('item', 'title type locationName status')
      .populate('claimant', 'name studentId department email')
      .populate('founder', 'name studentId department email')
      .sort({ createdAt: -1 });

    res.json({ success: true, claims });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getProfileChangeRequestsAdmin = async (req, res) => {
  try {
    const users = await User.find({ 'profileChangeRequests.0': { $exists: true } })
      .select('name studentId email department profileChangeRequests')
      .lean();

    const requests = [];
    for (const u of users) {
      for (const r of u.profileChangeRequests || []) {
        requests.push({
          userId: u._id,
          userName: u.name,
          studentId: u.studentId,
          email: u.email,
          department: u.department,
          requestId: r._id,
          field: r.field,
          currentValue: r.currentValue,
          requestedValue: r.requestedValue,
          idCardPhotoUrl: r.idCardPhotoUrl,
          reason: r.reason || '',
          status: r.status || 'pending',
          adminNote: r.adminNote || '',
          createdAt: r.createdAt,
          reviewedAt: r.reviewedAt
        });
      }
    }

    requests.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

    res.json({ success: true, requests });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getLeaderboard,
  getDashboardStats,
  getAdminItems,
  moderateItem,
  getAllClaimsAdmin,
  getProfileChangeRequestsAdmin
};
