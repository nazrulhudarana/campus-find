const VALID_APPLICATION_FIELDS = ['name', 'dateOfBirth', 'department'];
const VALID_REVIEW_ACTIONS = ['approve', 'reject'];

const validateChangePasswordInput = (body = {}) => {
  const { currentPassword = '', newPassword = '' } = body;
  if (!currentPassword || !newPassword) {
    return { error: 'Current password and new password are both required' };
  }

  if (String(newPassword).length < 6) {
    return { error: 'New password must be at least 6 characters' };
  }

  return { value: { currentPassword, newPassword } };
};

const validateProfileChangeApplicationInput = (body = {}, file) => {
  const { field = '', requestedValue = '', reason = '' } = body;

  if (!VALID_APPLICATION_FIELDS.includes(field)) {
    return { error: 'Application field must be name, dateOfBirth, or department' };
  }

  const cleanValue = String(requestedValue || '').trim();
  if (!cleanValue) {
    return { error: 'Requested new value is required' };
  }

  if (!file) {
    return { error: 'Student ID card photo is required for admin approval' };
  }

  return {
    value: {
      field,
      requestedValue: cleanValue,
      reason: String(reason || '').trim()
    }
  };
};

const validateReviewApplicationInput = (body = {}) => {
  const { action = '', adminNote = '' } = body;
  if (!VALID_REVIEW_ACTIONS.includes(action)) {
    return { error: 'Action must be approve or reject' };
  }

  return {
    value: {
      action,
      adminNote: String(adminNote || '').trim()
    }
  };
};

module.exports = {
  validateChangePasswordInput,
  validateProfileChangeApplicationInput,
  validateReviewApplicationInput
};
