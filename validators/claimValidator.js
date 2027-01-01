const VALID_CLAIM_STATUSES = ['conversation', 'approved', 'rejected'];

const validateMeetupInput = (body = {}) => {
  const cleanAddress = String(body.address || '').trim();
  const parsedTime = body.meetupTime ? new Date(body.meetupTime) : null;

  if (!cleanAddress || !parsedTime || Number.isNaN(parsedTime.getTime())) {
    return { error: 'Both meetup address and valid date/time are required' };
  }

  return { value: { cleanAddress, parsedTime } };
};

const validateStatusUpdateInput = (body = {}) => {
  const { status, reason = '' } = body;
  if (!VALID_CLAIM_STATUSES.includes(status)) {
    return { error: 'Invalid claim status' };
  }

  const cleanReason = String(reason || '').trim();
  if (status === 'rejected' && cleanReason.length < 3) {
    return { error: 'A clear rejection reason is required before rejecting a claim.' };
  }

  return { value: { status, cleanReason } };
};

const validateHandoverInput = (body = {}) => {
  const {
    compressedPhoto = '',
    capturedViaCamera = false,
    confirmedRealPerson = false,
    notes = ''
  } = body;

  if (!compressedPhoto || !capturedViaCamera) {
    return { error: 'Live camera photo capture is mandatory before completing handover.' };
  }

  if (!confirmedRealPerson) {
    return {
      error: 'Please confirm that you are handing over to the real person from the chat.'
    };
  }

  return {
    value: {
      compressedPhoto,
      notes: String(notes || '').trim()
    }
  };
};

module.exports = {
  validateMeetupInput,
  validateStatusUpdateInput,
  validateHandoverInput
};
