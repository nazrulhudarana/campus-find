const Claim = require('../models/Claim');
const Item = require('../models/Item');
const User = require('../models/User');
const { evaluateProofAnswers } = require('../services/matchingService');
const { saveCompressedDataUrl } = require('../services/storageService');
const { startMeetupReminderJob } = require('../services/meetupReminderService');
const { createNotification } = require('../services/notificationService');
const {
  sendMeetupScheduledEmail,
  sendHandoverCongratulationEmail
} = require('../utils/handoverMailer');
const {
  validateMeetupInput,
  validateStatusUpdateInput,
  validateHandoverInput
} = require('../validators/claimValidator');

const populateClaimById = (id) =>
  Claim.findById(id)
    .populate('item', 'title type locationName photos status')
    .populate('claimant', 'name studentId department email phone avatarUrl')
    .populate('founder', 'name studentId department email phone avatarUrl');

const markClaimMessagesDelivered = async (claims, viewerId) => {
  const uid = String(viewerId);
  const now = new Date();

  for (const claim of claims) {
    let changed = false;
    for (const msg of claim.messages || []) {
      if (String(msg.sender) !== uid && !msg.deliveredAt) {
        msg.deliveredAt = now;
        if (msg.deliveryStatus === 'sent') {
          msg.deliveryStatus = 'delivered';
        }
        changed = true;
      }
    }
    if (changed) {
      await claim.save();
    }
  }
};

const markMessagesDeliveredAndSeen = async (claims, viewerId) => {
  const uid = String(viewerId);
  const now = new Date();

  for (const claim of claims) {
    let changed = false;
    for (const msg of claim.messages || []) {
      if (String(msg.sender) !== uid) {
        if (!msg.deliveredAt) {
          msg.deliveredAt = now;
          changed = true;
        }
        if (msg.deliveryStatus !== 'seen') {
          msg.deliveryStatus = 'seen';
          msg.seenAt = now;
          changed = true;
        }
      }
    }

    if (changed) {
      await claim.save();
    }
  }
};

const createClaim = async (req, res) => {
  try {
    const { itemId, answers = [], note = '' } = req.body || {};
    if (!itemId) {
      return res.status(400).json({ success: false, message: 'Item ID is required' });
    }

    const item = await Item.findById(itemId);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    if (String(item.reporter) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: 'You cannot claim your own reported item.'
      });
    }

    const existingClaim = await Claim.findOne({
      item: item._id,
      claimant: req.user._id
    }).sort({ createdAt: -1 });

    if (existingClaim) {
      return res.status(400).json({
        success: false,
        message: 'You have already claimed this post. You cannot claim it again.',
        existingClaimId: existingClaim._id
      });
    }

    const questions =
      Array.isArray(item.proofQuestions) && item.proofQuestions.length > 0
        ? item.proofQuestions
        : item.proofQuestion
        ? [{ question: item.proofQuestion, expectedAnswer: '' }]
        : [{ question: 'Describe a unique mark or detail on this item.', expectedAnswer: '' }];

    const safeAnswers = Array.isArray(answers) ? answers : [];
    const { score, evaluated } = evaluateProofAnswers(questions, safeAnswers);

    const normalizedEvaluated = evaluated.map((ev) => ({
      ...ev,
      answer: String(ev.answer || '').trim() || 'Not provided'
    }));

    const initialMessages = [];
    if (String(note || '').trim()) {
      initialMessages.push({
        sender: req.user._id,
        senderName: req.user.name || 'Claimant',
        messageType: 'text',
        text: String(note).trim(),
        deliveryStatus: 'sent'
      });
    }

    const claim = await Claim.create({
      item: item._id,
      founder: item.reporter,
      claimant: req.user._id,
      proofAnswers: normalizedEvaluated,
      answerMatchScore: score,
      status: 'pending',
      chatLocked: false,
      messages: initialMessages
    });

    if (item.status === 'reported' || item.status === 'matched') {
      item.status = 'claimed';
      await item.save();
    }

    const populated = await populateClaimById(claim._id);

    await createNotification({
      recipient: item.reporter,
      actor: req.user._id,
      type: 'claim_created',
      title: `New Claim Request — ${item.title}`,
      message: `${req.user.name || 'A student'} submitted proof answers (${score}% match).`,
      item: item._id,
      claim: claim._id,
      link: `/chat.html?claimId=${claim._id}`,
      dedupeKey: `claim:created:${claim._id}`
    });

    return res.status(201).json({ success: true, claim: populated });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const getMyClaims = async (req, res) => {
  try {
    const uid = req.user._id;
    const claims = await Claim.find({
      $or: [{ founder: uid }, { claimant: uid }]
    })
      .populate('item', 'title type locationName photos status')
      .populate('claimant', 'name studentId department email phone avatarUrl')
      .populate('founder', 'name studentId department email phone avatarUrl')
      .sort({ updatedAt: -1 });

    if (String(req.query.markSeen || '').toLowerCase() === 'true') {
      await markMessagesDeliveredAndSeen(claims, uid);
    } else {
      await markClaimMessagesDelivered(claims, uid);
    }

    res.json({ success: true, claims });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getClaimById = async (req, res) => {
  try {
    const claim = await populateClaimById(req.params.id);
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Claim not found' });
    }

    const uid = String(req.user._id);
    const isParticipant =
      uid === String(claim.founder?._id || claim.founder) ||
      uid === String(claim.claimant?._id || claim.claimant);
    const isStaff = ['admin', 'security'].includes(req.user.role);

    if (!isParticipant && !isStaff) {
      return res.status(403).json({ success: false, message: 'Not part of this claim conversation' });
    }

    if (isParticipant && String(req.query.markSeen || '').toLowerCase() !== 'false') {
      await markMessagesDeliveredAndSeen([claim], uid);
    }

    res.json({ success: true, claim });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const addClaimMessage = async (req, res) => {
  try {
    const {
      text = '',
      messageType = 'text',
      compressedImage = '',
      location = null
    } = req.body || {};

    const claim = await Claim.findById(req.params.id);
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Claim not found' });
    }

    if (claim.chatLocked || claim.status === 'resolved') {
      return res.status(400).json({
        success: false,
        message: 'This handover is completed. Chat is locked and only history can be viewed.'
      });
    }

    const uid = String(req.user._id);
    const isParticipant = uid === String(claim.founder) || uid === String(claim.claimant);
    if (!isParticipant && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not part of this claim conversation' });
    }

    let imageUrl = '';
    if (compressedImage) {
      imageUrl = saveCompressedDataUrl(compressedImage);
    }

    const cleanText = String(text || '').trim();
    const isExplicitLocation =
      (messageType === 'location' || messageType === 'live_location') &&
      location &&
      Number.isFinite(Number(location.lat)) &&
      Number.isFinite(Number(location.lng));

    if (!cleanText && !imageUrl && !isExplicitLocation) {
      return res.status(400).json({
        success: false,
        message: 'Message text, compressed image, or shared location is required'
      });
    }

    if (isExplicitLocation && location.isLive && location.liveActive === false) {
      claim.messages.forEach((m) => {
        if (String(m.sender) === uid && m.messageType === 'live_location' && m.location?.liveActive) {
          m.location.liveActive = false;
          m.location.updatedAt = new Date();
        }
      });
      await claim.save();
      return res.json({ success: true, claim });
    }

    if (isExplicitLocation && location.isLive && location.liveActive) {
      const existingLive = [...claim.messages]
        .reverse()
        .find(
          (m) =>
            String(m.sender) === uid &&
            m.messageType === 'live_location' &&
            m.location?.liveActive
        );

      if (existingLive) {
        existingLive.location.lat = Number(location.lat);
        existingLive.location.lng = Number(location.lng);
        existingLive.location.label = String(location.label || 'Live Location').trim();
        existingLive.location.updatedAt = new Date();
        existingLive.deliveryStatus = 'delivered';
        existingLive.deliveredAt = new Date();
        await claim.save();
        return res.json({ success: true, claim });
      }
    }

    const resolvedType = imageUrl
      ? 'image'
      : isExplicitLocation
      ? location.isLive
        ? 'live_location'
        : 'location'
      : 'text';

    claim.messages.push({
      sender: req.user._id,
      senderName: req.user.name || 'User',
      messageType: resolvedType,
      text: cleanText,
      imageUrl,
      location: isExplicitLocation
        ? {
            lat: Number(location.lat),
            lng: Number(location.lng),
            label: String(
              location.label || (location.isLive ? 'Live Location' : 'Current Location')
            ).trim(),
            isLive: Boolean(location.isLive),
            liveActive: Boolean(location.isLive && location.liveActive !== false),
            updatedAt: new Date()
          }
        : undefined,
      deliveryStatus: 'delivered',
      deliveredAt: new Date()
    });

    if (claim.status === 'pending') {
      claim.status = 'conversation';
    }

    await claim.save();

    const otherParticipant =
      uid === String(claim.founder) ? claim.claimant : claim.founder;
    const msgPreview =
      cleanText ||
      (imageUrl ? 'Sent a photo' : isExplicitLocation ? 'Shared a location' : 'New message');
    const latestMsg = claim.messages[claim.messages.length - 1];
    const itemDoc = await Item.findById(claim.item).select('title').lean();

    await createNotification({
      recipient: otherParticipant,
      actor: req.user._id,
      type: 'claim_message',
      title: `New Message — ${itemDoc?.title || 'Claim Chat'}`,
      message: `${req.user.name || 'Participant'}: ${msgPreview}`,
      item: claim.item,
      claim: claim._id,
      link: `/chat.html?claimId=${claim._id}`,
      dedupeKey: `claim:msg:${claim._id}:${latestMsg?._id || Date.now()}`
    });

    res.json({ success: true, claim });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const setMeetupSchedule = async (req, res) => {
  try {
    const claim = await Claim.findById(req.params.id);
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Claim not found' });
    }

    if (claim.chatLocked || claim.status === 'resolved') {
      return res.status(400).json({ success: false, message: 'Handover is already completed' });
    }

    const uid = String(req.user._id);
    const isParticipant = uid === String(claim.founder) || uid === String(claim.claimant);
    if (!isParticipant && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const { error, value } = validateMeetupInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    claim.meetupPlan = {
      address: value.cleanAddress,
      meetupTime: value.parsedTime,
      reminderSent: false,
      reminderEmailSent: false,
      updatedBy: req.user._id
    };

    claim.messages.push({
      sender: req.user._id,
      senderName: 'Handover Schedule',
      messageType: 'system',
      text: `Meetup set at "${value.cleanAddress}" on ${value.parsedTime.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short'
      })}. Confirmation email sent & a reminder email will arrive 15 minutes before.`,
      deliveryStatus: 'delivered',
      deliveredAt: new Date()
    });

    await claim.save();

    const populated = await populateClaimById(claim._id);

    const meetupPeer =
      uid === String(claim.founder) ? claim.claimant : claim.founder;
    await createNotification({
      recipient: meetupPeer,
      actor: req.user._id,
      type: 'meetup_scheduled',
      title: `Meetup Scheduled — ${populated?.item?.title || 'Claim Item'}`,
      message: `Meetup set at "${value.cleanAddress}" on ${value.parsedTime.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short'
      })}.`,
      item: claim.item,
      claim: claim._id,
      link: `/chat.html?claimId=${claim._id}`,
      dedupeKey: `meetup:scheduled:${claim._id}:${value.parsedTime.getTime()}`
    });

    let mailResult = { sent: false, reason: 'SMTP not configured' };
    try {
      mailResult = await sendMeetupScheduledEmail({
        claim: populated,
        item: populated?.item,
        founder: populated?.founder,
        claimant: populated?.claimant
      });
    } catch (mailErr) {
      mailResult = { sent: false, reason: mailErr.message };
    }

    res.json({ success: true, claim: populated, mailResult });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const updateClaimStatus = async (req, res) => {
  try {
    const { error, value } = validateStatusUpdateInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const claim = await Claim.findById(req.params.id);
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Claim not found' });
    }

    const isFounder = String(claim.founder) === String(req.user._id);
    if (!isFounder && req.user.role !== 'admin') {
      return res
        .status(403)
        .json({ success: false, message: 'Only the founder can approve or reject a claim' });
    }

    if (value.status === 'approved') {
      if (claim.status === 'approved') {
        return res.status(400).json({
          success: false,
          message: 'This claim is already approved.'
        });
      }

      const alreadyApprovedForItem = await Claim.findOne({
        _id: { $ne: claim._id },
        item: claim.item,
        status: { $in: ['approved', 'resolved'] }
      });

      if (alreadyApprovedForItem) {
        return res.status(400).json({
          success: false,
          message: 'Another claim for this item has already been approved.'
        });
      }
    }

    claim.status = value.status;
    if (value.status === 'rejected') {
      claim.rejectionReason = value.cleanReason;
    }

    claim.messages.push({
      sender: req.user._id,
      senderName: 'System',
      messageType: 'system',
      text:
        value.status === 'approved'
          ? 'Claim approved! Set a meetup address and time below to proceed to handover.'
          : value.status === 'rejected'
          ? `Claim rejected. Reason: ${value.cleanReason}`
          : `Claim status updated to ${value.status}.`,
      deliveryStatus: 'delivered',
      deliveredAt: new Date()
    });
    await claim.save();

    const item = await Item.findById(claim.item);
    if (item && value.status === 'approved') {
      item.status = 'verified';
      await item.save();
    }

    if (value.status === 'approved' || value.status === 'rejected') {
      const itemTitle = item?.title || 'Reported Item';
      await createNotification({
        recipient: claim.claimant,
        actor: req.user._id,
        type: value.status === 'approved' ? 'claim_approved' : 'claim_rejected',
        title:
          value.status === 'approved'
            ? `Claim Approved — ${itemTitle}`
            : `Claim Rejected — ${itemTitle}`,
        message:
          value.status === 'approved'
            ? `Your claim for "${itemTitle}" was approved. Set a meetup schedule to collect your item.`
            : `Your claim for "${itemTitle}" was rejected: ${value.cleanReason}`,
        item: claim.item,
        claim: claim._id,
        link: `/chat.html?claimId=${claim._id}`,
        dedupeKey: `claim:${value.status}:${claim._id}`
      });
    }

    res.json({ success: true, claim });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const completeHandover = async (req, res) => {
  try {
    const claim = await populateClaimById(req.params.id);
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Claim not found' });
    }

    const isFounder = String(claim.founder?._id || claim.founder) === String(req.user._id);
    if (!isFounder && req.user.role !== 'admin') {
      return res
        .status(403)
        .json({ success: false, message: 'Only the founder can finalize handover proof' });
    }

    if (claim.status === 'resolved' || claim.chatLocked) {
      return res.status(400).json({
        success: false,
        message: 'This handover has already been completed.'
      });
    }

    if (claim.status !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Only an approved claim can be finalized for handover.'
      });
    }

    const { error, value } = validateHandoverInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const photoUrl = saveCompressedDataUrl(value.compressedPhoto);
    const completedAt = new Date();

    const handoverProof = {
      photoUrl,
      capturedViaCamera: true,
      confirmedRealPerson: true,
      recipientName: claim.claimant?.name || 'Verified Claimant',
      recipientStudentId: claim.claimant?.studentId || '',
      notes: value.notes,
      completedAt
    };

    const handoverMessage = {
      sender: req.user._id,
      senderName: 'Handover Completed',
      messageType: 'system',
      text: `Item handed over to ${claim.claimant?.name || 'claimant'} with live camera proof & identity confirmation. Chat is now read-only.`,
      deliveryStatus: 'seen',
      deliveredAt: completedAt,
      seenAt: completedAt
    };

    const finalizedClaim = await Claim.findOneAndUpdate(
      { _id: claim._id, status: 'approved', chatLocked: { $ne: true } },
      {
        $set: {
          handoverProof,
          status: 'resolved',
          chatLocked: true
        },
        $push: { messages: handoverMessage }
      },
      { new: true }
    )
      .populate('item', 'title type locationName photos status')
      .populate('claimant', 'name studentId department email phone')
      .populate('founder', 'name studentId department email phone');

    if (!finalizedClaim) {
      return res.status(409).json({
        success: false,
        message: 'This handover has already been completed.'
      });
    }

    const itemId = finalizedClaim.item?._id || finalizedClaim.item;
    const updatedItem = itemId
      ? await Item.findOneAndUpdate(
          { _id: itemId, status: { $ne: 'returned' } },
          { $set: { status: 'returned' } },
          { new: true }
        )
      : null;

    if (updatedItem) {
      await User.findByIdAndUpdate(finalizedClaim.founder?._id || finalizedClaim.founder, {
        $inc: { heroPoints: 25 }
      });
    }

    await createNotification({
      recipient: finalizedClaim.claimant?._id || finalizedClaim.claimant,
      actor: req.user._id,
      type: 'claim_resolved',
      title: `Handover Completed — ${finalizedClaim.item?.title || 'Campus Item'}`,
      message: `Handover for "${finalizedClaim.item?.title || 'your item'}" is complete and verified.`,
      item: finalizedClaim.item?._id || finalizedClaim.item,
      claim: finalizedClaim._id,
      link: `/chat.html?claimId=${finalizedClaim._id}`,
      dedupeKey: `claim:resolved:${finalizedClaim._id}`
    });

    let mailResult = { sent: false, reason: 'SMTP not configured' };
    try {
      mailResult = await sendHandoverCongratulationEmail({
        claim: finalizedClaim,
        item: finalizedClaim.item,
        founder: finalizedClaim.founder,
        claimant: finalizedClaim.claimant
      });
    } catch (mailErr) {
      mailResult = { sent: false, reason: mailErr.message };
    }

    res.json({ success: true, claim: finalizedClaim, mailResult });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = {
  createClaim,
  getMyClaims,
  getClaimById,
  addClaimMessage,
  setMeetupSchedule,
  updateClaimStatus,
  completeHandover,
  startMeetupReminderJob
};
