const Item = require('../models/Item');
const User = require('../models/User');
const Claim = require('../models/Claim');
const { findItemMatches } = require('../services/matchingService');
const { validateCreateItemInput } = require('../validators/itemValidator');

const sanitizePublicItem = (rawItem) => {
  if (!rawItem) return rawItem;
  const obj = typeof rawItem.toObject === 'function' ? rawItem.toObject() : { ...rawItem };
  delete obj.securityPin;
  if (Array.isArray(obj.proofQuestions)) {
    obj.proofQuestions = obj.proofQuestions.map((q) => {
      if (!q || typeof q !== 'object') return q;
      const sanitized = { question: q.question };
      if (q._id) sanitized._id = q._id;
      return sanitized;
    });
  }
  return obj;
};

const buildItemClaimStats = (claims = []) => {
  const statsMap = new Map();
  for (const c of claims) {
    const key = String(c.item);
    if (!statsMap.has(key)) {
      statsMap.set(key, {
        claimCount: 0,
        rejectedCount: 0,
        approvedCount: 0,
        approvedRecipientName: ''
      });
    }
    const entry = statsMap.get(key);
    entry.claimCount += 1;
    if (c.status === 'rejected') entry.rejectedCount += 1;
    if (c.status === 'approved' || c.status === 'resolved') {
      entry.approvedCount += 1;
      if (!entry.approvedRecipientName && c.claimant?.name) {
        entry.approvedRecipientName = c.claimant.name;
      }
    }
  }
  return statsMap;
};

const createItem = async (req, res) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required to submit a report'
      });
    }

    const { error, value } = validateCreateItemInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const photos = Array.isArray(req.files)
      ? req.files.map((file) => `/uploads/${file.filename}`)
      : [];

    const item = new Item({
      reporter: req.user._id,
      ...value,
      photos
    });

    await item.save();

    let formattedMatches = [];
    try {
      const result = await findItemMatches(item, Item);
      if (result.matches.length > 0) {
        item.matchedItems = result.matches.map((m) => ({ item: m.item._id, score: m.score }));
        if (item.status !== 'at_security_desk') {
          item.status = 'matched';
        }
        await item.save();
        formattedMatches = result.formattedMatches;
      }
    } catch (_) {}

    return res.status(201).json({
      success: true,
      item,
      matches: formattedMatches
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

const getItems = async (req, res) => {
  try {
    const { type, category, q, status } = req.query;
    const filter = {};

    if (type && ['lost', 'found'].includes(type)) {
      filter.type = type;
    }
    if (category && category !== 'all') {
      filter.category = category;
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (q && String(q).trim()) {
      const regex = new RegExp(String(q).trim(), 'i');
      filter.$or = [
        { title: regex },
        { description: regex },
        { locationName: regex },
        { category: regex }
      ];
    }

    const rawItems = await Item.find(filter)
      .populate('reporter', 'name studentId department avatarUrl')
      .sort({ createdAt: -1 })
      .lean();

    const itemIds = rawItems.map((it) => it._id);
    const claims = itemIds.length
      ? await Claim.find({ item: { $in: itemIds } })
          .populate('claimant', 'name studentId')
          .select('item status claimant')
          .lean()
      : [];

    const statsMap = buildItemClaimStats(claims);

    const items = rawItems.map((it) => {
      const safeItem = sanitizePublicItem(it);
      const st = statsMap.get(String(it._id)) || {
        claimCount: 0,
        rejectedCount: 0,
        approvedCount: 0,
        approvedRecipientName: ''
      };
      const hasApprovedClaim =
        st.approvedCount > 0 || it.status === 'verified' || it.status === 'returned';
      return {
        ...safeItem,
        claimCount: st.claimCount,
        rejectedCount: st.rejectedCount,
        approvedCount: st.approvedCount,
        hasApprovedClaim,
        approvedRecipientName: st.approvedRecipientName || 'Verified Claimant',
        displayStatus: hasApprovedClaim ? 'approved' : it.status
      };
    });

    res.json({ success: true, items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getItemById = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id).populate(
      'reporter',
      'name studentId department avatarUrl'
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }
    res.json({ success: true, item: sanitizePublicItem(item) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getItemQrCode = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id).select('title type locationName status');
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }
    const payload = JSON.stringify({
      id: item._id,
      type: item.type,
      title: item.title
    });
    res.json({ success: true, item, payload });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const verifySecurityPinAndReturn = async (req, res) => {
  try {
    const { pin } = req.body || {};
    const cleanPin = String(pin || '').trim();
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    if (item.status === 'returned') {
      return res.status(400).json({ success: false, message: 'This item has already been returned' });
    }

    if (!item.dropAtSecurity && item.status !== 'at_security_desk') {
      return res.status(400).json({
        success: false,
        message: 'This item is not registered for Security Desk handover'
      });
    }

    if (!item.securityPin || String(item.securityPin) !== cleanPin) {
      return res.status(400).json({ success: false, message: 'Invalid 4-digit security PIN' });
    }

    const updatedItem = await Item.findOneAndUpdate(
      { _id: item._id, status: { $ne: 'returned' }, securityPin: cleanPin },
      { $set: { status: 'returned' } },
      { new: true }
    );

    if (!updatedItem) {
      return res.status(409).json({ success: false, message: 'This item has already been returned' });
    }

    if (updatedItem.reporter) {
      await User.findByIdAndUpdate(updatedItem.reporter, { $inc: { heroPoints: 25 } });
    }

    res.json({
      success: true,
      message: 'PIN verified and item marked as returned',
      item: sanitizePublicItem(updatedItem)
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const updateItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const isOwner = String(item.reporter) === String(req.user._id);
    const isStaff = ['admin', 'security'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this item' });
    }

    const allowedUpdates = [
      'title',
      'category',
      'description',
      'locationName',
      'status',
      'proofQuestion',
      'proofQuestions'
    ];
    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        item[field] = req.body[field];
      }
    });

    await item.save();
    res.json({ success: true, item });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const deleteItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const isOwner = String(item.reporter) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this item' });
    }

    await item.deleteOne();
    res.json({ success: true, message: 'Item deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createItem,
  getItems,
  getItemById,
  getItemQrCode,
  verifySecurityPinAndReturn,
  updateItem,
  deleteItem
};
