const Notification = require('../models/Notification');
const Claim = require('../models/Claim');
const Item = require('../models/Item');
const User = require('../models/User');
const { isTelegramConfigured, notifyUserTelegram } = require('./telegramService');

const TELEGRAM_ALERT_TYPES = new Set([
  'match',
  'claim_created',
  'claim_approved',
  'meetup_reminder'
]);

const createNotification = async ({
  recipient,
  actor = null,
  type = 'system',
  title,
  message,
  item = null,
  claim = null,
  link = '',
  dedupeKey,
  createdAt = null
}) => {
  if (!recipient || !title || !message) return null;
  if (actor && String(recipient) === String(actor) && type !== 'meetup_reminder' && type !== 'match') {
    return null;
  }

  try {
    if (dedupeKey) {
      const existing = await Notification.findOne({ recipient, dedupeKey }).lean();
      if (existing) return existing;
    }

    const doc = {
      recipient,
      actor,
      type,
      title: String(title).trim(),
      message: String(message).trim(),
      item: item || null,
      claim: claim || null,
      link: String(link || '').trim(),
      isRead: false
    };
    if (dedupeKey) doc.dedupeKey = dedupeKey;
    if (createdAt) doc.createdAt = createdAt;

    const created = await Notification.create(doc);

    if (isTelegramConfigured() && TELEGRAM_ALERT_TYPES.has(type)) {
      User.findById(recipient)
        .select('telegramChatId')
        .lean()
        .then((u) => {
          if (u?.telegramChatId) {
            return notifyUserTelegram(u, `[CampusFind] ${doc.title}\n${doc.message}`);
          }
          return null;
        })
        .catch(() => {});
    }

    return created;
  } catch (err) {
    if (err && err.code === 11000) return null;
    console.error('[Notification Error]', err.message);
    return null;
  }
};

const formatFieldLabel = (field) => {
  if (field === 'dateOfBirth') return 'Date of Birth';
  if (field === 'department') return 'Department';
  return 'Full Name';
};

const syncDerivedNotificationsForUser = async (userId) => {
  if (!userId) return;
  const uid = String(userId);

  try {
    const [claims, userItems, userDoc] = await Promise.all([
      Claim.find({ $or: [{ founder: userId }, { claimant: userId }] })
        .populate('item', 'title locationName')
        .populate('claimant', 'name')
        .populate('founder', 'name')
        .sort({ updatedAt: -1 })
        .limit(40)
        .lean(),
      Item.find({ reporter: userId, 'matchedItems.0': { $exists: true } })
        .select('title locationName matchedItems updatedAt createdAt')
        .sort({ updatedAt: -1 })
        .limit(20)
        .lean(),
      User.findById(userId).select('profileChangeRequests').lean()
    ]);

    const ops = [];

    for (const claim of claims) {
      const claimId = String(claim._id);
      const itemTitle = claim.item?.title || 'Reported Item';
      const founderId = String(claim.founder?._id || claim.founder || '');
      const claimantId = String(claim.claimant?._id || claim.claimant || '');
      const isFounder = founderId === uid;
      const isClaimant = claimantId === uid;
      const chatLink = `/chat.html?claimId=${claimId}`;

      if (isFounder && claim.status === 'pending') {
        ops.push(
          createNotification({
            recipient: userId,
            actor: claim.claimant?._id || claim.claimant,
            type: 'claim_created',
            title: `New Claim Request — ${itemTitle}`,
            message: `${claim.claimant?.name || 'A student'} submitted proof answers (${claim.answerMatchScore ?? 0}% match).`,
            item: claim.item?._id || claim.item,
            claim: claim._id,
            link: chatLink,
            dedupeKey: `claim:created:${claimId}`,
            createdAt: claim.createdAt
          })
        );
      }

      if (isClaimant && claim.status === 'approved') {
        ops.push(
          createNotification({
            recipient: userId,
            actor: claim.founder?._id || claim.founder,
            type: 'claim_approved',
            title: `Claim Approved — ${itemTitle}`,
            message: `Your claim for "${itemTitle}" was approved. Set a meetup schedule to collect your item.`,
            item: claim.item?._id || claim.item,
            claim: claim._id,
            link: chatLink,
            dedupeKey: `claim:approved:${claimId}`,
            createdAt: claim.updatedAt
          })
        );
      }

      if (isClaimant && claim.status === 'rejected') {
        ops.push(
          createNotification({
            recipient: userId,
            actor: claim.founder?._id || claim.founder,
            type: 'claim_rejected',
            title: `Claim Rejected — ${itemTitle}`,
            message: `Your claim for "${itemTitle}" was rejected${claim.rejectionReason ? `: ${claim.rejectionReason}` : '.'}`,
            item: claim.item?._id || claim.item,
            claim: claim._id,
            link: chatLink,
            dedupeKey: `claim:rejected:${claimId}`,
            createdAt: claim.updatedAt
          })
        );
      }

      if (isClaimant && claim.status === 'resolved') {
        ops.push(
          createNotification({
            recipient: userId,
            actor: claim.founder?._id || claim.founder,
            type: 'claim_resolved',
            title: `Handover Completed — ${itemTitle}`,
            message: `Handover for "${itemTitle}" has been completed and verified.`,
            item: claim.item?._id || claim.item,
            claim: claim._id,
            link: chatLink,
            dedupeKey: `claim:resolved:${claimId}`,
            createdAt: claim.handoverProof?.completedAt || claim.updatedAt
          })
        );
      }

      if (claim.meetupPlan?.meetupTime && claim.meetupPlan?.address) {
        const updatedBy = String(claim.meetupPlan.updatedBy || '');
        const tsKey = new Date(claim.meetupPlan.meetupTime).getTime();
        if (updatedBy && updatedBy !== uid) {
          ops.push(
            createNotification({
              recipient: userId,
              actor: claim.meetupPlan.updatedBy,
              type: 'meetup_scheduled',
              title: `Meetup Scheduled — ${itemTitle}`,
              message: `Meetup set at "${claim.meetupPlan.address}" on ${new Date(
                claim.meetupPlan.meetupTime
              ).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`,
              item: claim.item?._id || claim.item,
              claim: claim._id,
              link: chatLink,
              dedupeKey: `meetup:scheduled:${claimId}:${tsKey}`,
              createdAt: claim.updatedAt
            })
          );
        }

        if (claim.meetupPlan.reminderSent || claim.meetupPlan.reminderEmailSent) {
          ops.push(
            createNotification({
              recipient: userId,
              type: 'meetup_reminder',
              title: `15-Min Meetup Reminder — ${itemTitle}`,
              message: `Meetup at "${claim.meetupPlan.address}" starts soon.`,
              item: claim.item?._id || claim.item,
              claim: claim._id,
              link: chatLink,
              dedupeKey: `meetup:reminder:${claimId}:${tsKey}`,
              createdAt: claim.updatedAt
            })
          );
        }
      }

      const unseenIncoming = (claim.messages || []).filter(
        (m) =>
          String(m.sender?._id || m.sender || '') !== uid &&
          m.messageType !== 'system' &&
          m.messageType !== 'reminder' &&
          m.deliveryStatus !== 'seen'
      );
      if (unseenIncoming.length > 0) {
        const latest = unseenIncoming[unseenIncoming.length - 1];
        const preview =
          latest.text ||
          (latest.imageUrl ? 'Sent a photo' : latest.location ? 'Shared a location' : 'New message');
        ops.push(
          createNotification({
            recipient: userId,
            actor: latest.sender?._id || latest.sender,
            type: 'claim_message',
            title: `New Message — ${itemTitle}`,
            message: `${latest.senderName || 'Participant'}: ${preview}`,
            item: claim.item?._id || claim.item,
            claim: claim._id,
            link: chatLink,
            dedupeKey: `claim:msg:${claimId}:${latest._id || new Date(latest.createdAt || Date.now()).getTime()}`,
            createdAt: latest.createdAt || claim.updatedAt
          })
        );
      }
    }

    for (const item of userItems) {
      const count = Array.isArray(item.matchedItems) ? item.matchedItems.length : 0;
      if (count > 0) {
        ops.push(
          createNotification({
            recipient: userId,
            type: 'match',
            title: `Potential Match Found — ${item.title || 'Item'}`,
            message: `${count} potential match${count === 1 ? '' : 'es'} detected near ${item.locationName || 'SEU Campus'}.`,
            item: item._id,
            link: `/?view=search&q=${encodeURIComponent(item.title || '')}`,
            dedupeKey: `item:match:${item._id}:${count}`,
            createdAt: item.updatedAt || item.createdAt
          })
        );
      }
    }

    const changeRequests = Array.isArray(userDoc?.profileChangeRequests)
      ? userDoc.profileChangeRequests
      : [];
    for (const reqItem of changeRequests) {
      if (reqItem.status === 'approved' || reqItem.status === 'rejected') {
        const label = formatFieldLabel(reqItem.field);
        const approved = reqItem.status === 'approved';
        ops.push(
          createNotification({
            recipient: userId,
            type: approved ? 'profile_change_approved' : 'profile_change_rejected',
            title: `${label} Change ${approved ? 'Approved' : 'Rejected'}`,
            message: approved
              ? `Your request to update ${label} to "${reqItem.requestedValue}" was approved.${
                  reqItem.adminNote ? ` Note: ${reqItem.adminNote}` : ''
                }`
              : `Your request to update ${label} was rejected.${
                  reqItem.adminNote ? ` Reason: ${reqItem.adminNote}` : ''
                }`,
            link: '/?view=profile',
            dedupeKey: `profile:change:${reqItem._id}:${reqItem.status}`,
            createdAt: reqItem.reviewedAt || reqItem.updatedAt || reqItem.createdAt
          })
        );
      }
    }

    if (ops.length > 0) {
      await Promise.all(ops);
    }
  } catch (err) {
    console.error('[Notification Sync Error]', err.message);
  }
};

const getUserNotifications = async (userId, { unreadOnly = false, limit = 50 } = {}) => {
  await syncDerivedNotificationsForUser(userId);

  const filter = { recipient: userId };
  if (unreadOnly) filter.isRead = false;

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));

  const [notifications, unreadCount, total] = await Promise.all([
    Notification.find(filter)
      .populate('item', 'title type locationName status')
      .populate('claim', 'status answerMatchScore')
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean(),
    Notification.countDocuments({ recipient: userId, isRead: false }),
    Notification.countDocuments({ recipient: userId })
  ]);

  return { notifications, unreadCount, total };
};

const getUnreadNotificationCount = async (userId) => {
  await syncDerivedNotificationsForUser(userId);
  return Notification.countDocuments({ recipient: userId, isRead: false });
};

const markNotificationRead = async (userId, notificationId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!notification) return null;

  const unreadCount = await Notification.countDocuments({ recipient: userId, isRead: false });
  return { notification, unreadCount };
};

const markAllNotificationsRead = async (userId) => {
  await Notification.updateMany(
    { recipient: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { unreadCount: 0 };
};

module.exports = {
  createNotification,
  syncDerivedNotificationsForUser,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead
};
