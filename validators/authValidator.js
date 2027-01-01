const SEU_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@seu\.edu\.bd$/i;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

const normalizePhone = (phone) => String(phone || '').replace(/[\s()-]/g, '').trim();

const validateSignupInput = (body = {}) => {
  const {
    name,
    studentId,
    email,
    department,
    batch,
    dateOfBirth,
    phone,
    password,
    telegramHandle,
    telegramChatId
  } = body;

  if (
    !name ||
    !studentId ||
    !email ||
    !department ||
    !batch ||
    !dateOfBirth ||
    !phone ||
    !password
  ) {
    return {
      error:
        'Name, Student ID, @seu.edu.bd Email, Department, Batch, Date of Birth, WhatsApp Phone Number, and Password are required'
    };
  }

  const cleanEmail = String(email).toLowerCase().trim();
  if (!SEU_EMAIL_REGEX.test(cleanEmail)) {
    return { error: 'Please use your valid @seu.edu.bd university email address' };
  }

  const cleanDept = String(department).trim();
  const cleanBatch = String(batch).trim();
  const cleanDob = String(dateOfBirth).trim();
  if (!cleanDept || !cleanBatch || !cleanDob) {
    return { error: 'Department, Batch, and Date of Birth cannot be empty' };
  }

  const cleanPhone = normalizePhone(phone);
  if (!PHONE_REGEX.test(cleanPhone)) {
    return { error: 'Please enter a valid WhatsApp phone number (10–15 digits)' };
  }

  if (String(password).length < 6) {
    return { error: 'Password must be at least 6 characters' };
  }

  return {
    value: {
      name: String(name).trim(),
      studentId: String(studentId).trim(),
      email: cleanEmail,
      department: cleanDept,
      batch: cleanBatch,
      dateOfBirth: cleanDob,
      phone: cleanPhone,
      password: String(password),
      telegramHandle: String(telegramHandle || '').trim().replace(/^@/, ''),
      telegramChatId: String(telegramChatId || '').trim()
    }
  };
};

const validateLoginInput = (body = {}) => {
  const { identifier, password, rememberMe = false } = body;
  if (!identifier || !password) {
    return { error: '@seu.edu.bd email or Student ID and password are required' };
  }

  const cleanId = String(identifier).trim();
  if (cleanId.includes('@') && !SEU_EMAIL_REGEX.test(cleanId.toLowerCase())) {
    return { error: 'Only @seu.edu.bd emails are allowed' };
  }

  return {
    value: {
      cleanId,
      password: String(password),
      rememberMe: Boolean(rememberMe)
    }
  };
};

const validateForgotPasswordInput = (body = {}) => {
  const { email } = body;
  if (!email) {
    return { error: '@seu.edu.bd email is required' };
  }

  const cleanEmail = String(email).toLowerCase().trim();
  if (!SEU_EMAIL_REGEX.test(cleanEmail)) {
    return { error: 'Only @seu.edu.bd email addresses are allowed' };
  }

  return { value: { cleanEmail } };
};

const validateResetPasswordInput = (body = {}) => {
  const { email, otp, newPassword } = body;
  if (!email || !otp || !newPassword) {
    return { error: 'Email, 6-digit OTP, and new password are required' };
  }

  if (String(newPassword).length < 6) {
    return { error: 'New password must be at least 6 characters' };
  }

  return {
    value: {
      cleanEmail: String(email).toLowerCase().trim(),
      otp: String(otp).trim(),
      newPassword: String(newPassword)
    }
  };
};

const validateProfileUpdateInput = (body = {}) => {
  const { name, department, batch, dateOfBirth, phone, telegramHandle, telegramChatId } = body;
  const updates = {};

  if (name !== undefined) updates.name = String(name).trim();
  if (department !== undefined) updates.department = String(department).trim();
  if (batch !== undefined) updates.batch = String(batch).trim();
  if (dateOfBirth !== undefined) updates.dateOfBirth = String(dateOfBirth).trim();
  if (phone !== undefined) {
    const cleanPhone = normalizePhone(phone);
    if (!PHONE_REGEX.test(cleanPhone)) {
      return { error: 'Please enter a valid phone number' };
    }
    updates.phone = cleanPhone;
  }
  if (telegramHandle !== undefined) {
    updates.telegramHandle = String(telegramHandle).trim().replace(/^@/, '');
  }
  if (telegramChatId !== undefined) {
    updates.telegramChatId = String(telegramChatId).trim();
  }

  return { value: updates };
};

module.exports = {
  SEU_EMAIL_REGEX,
  PHONE_REGEX,
  normalizePhone,
  validateSignupInput,
  validateLoginInput,
  validateForgotPasswordInput,
  validateResetPasswordInput,
  validateProfileUpdateInput
};
