const Claim = require('../models/Claim');
const { sendMeetupReminderEmail } = require('../utils/handoverMailer');
const { createNotification } = require('./notificationService');

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const POLL_INTERVAL_MS = 60 * 1000;

let reminderIntervalHandle = null;

const processDueMeetupReminders = async () => {
  const now = new Date();
  const nowMs = now.getTime();

  const dueClaims = await Claim.find({
    status: 'approved',
    chatLocked: { $ne: true },
    'meetupPlan.meetupTime': { $ne: null },
    'meetupPlan.reminderEmailSent': { $ne: true }
  })
    .populate('item', 'title type locationName photos status')
    .populate('claimant', 'name studentId department email phone')
    .populate('founder', 'name studentId department email phone');

  for (const claim of dueClaims) {
    const targetMs = new Date(claim.meetupPlan.meetupTime).getTime();
    if (Number.isNaN(targetMs)) continue;

    const diffMs = targetMs - nowMs;
    if (diffMs > 0 && diffMs <= FIFTEEN_MINUTES_MS) {
      try {
        await sendMeetupReminderEmail({
          claim,
          item: claim.item,
          founder: claim.founder,
          claimant: claim.claimant
        });
      } catch (mailErr) {
        console.error('15-min reminder mail error:', mailErr.message);
      }

      claim.meetupPlan.reminderEmailSent = true;
      claim.meetupPlan.reminderSent = true;
      claim.messages.push({
        sender: claim.founder?._id || claim.founder,
        senderName: '15-Min Reminder',
        messageType: 'reminder',
        text: `15-minute reminder email sent for meetup at "${claim.meetupPlan.address || 'Campus Spot'}" (${new Date(
          claim.meetupPlan.meetupTime
        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`,
        deliveryStatus: 'delivered',
        deliveredAt: now
      });

      await claim.save();

      const itemTitle = claim.item?.title || 'Campus Item';
      const meetupLabel = claim.meetupPlan.address || 'Campus Spot';
      const timeLabel = new Date(claim.meetupPlan.meetupTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      const tsKey = new Date(claim.meetupPlan.meetupTime).getTime();

      await Promise.all(
        [claim.founder?._id || claim.founder, claim.claimant?._id || claim.claimant]
          .filter(Boolean)
          .map((recipientId) =>
            createNotification({
              recipient: recipientId,
              type: 'meetup_reminder',
              title: `15-Min Meetup Reminder — ${itemTitle}`,
              message: `Your handover meetup at "${meetupLabel}" starts at ${timeLabel}.`,
              item: claim.item?._id || claim.item,
              claim: claim._id,
              link: `/chat.html?claimId=${claim._id}`,
              dedupeKey: `meetup:reminder:${claim._id}:${tsKey}`
            })
          )
      );
    }
  }
};

const startMeetupReminderJob = () => {
  if (reminderIntervalHandle) return;
  processDueMeetupReminders().catch(() => {});
  reminderIntervalHandle = setInterval(() => {
    processDueMeetupReminders().catch(() => {});
  }, POLL_INTERVAL_MS);
};

module.exports = {
  processDueMeetupReminders,
  startMeetupReminderJob
};
