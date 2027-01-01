const mongoose = require('mongoose');

const profileChangeRequestSchema = new mongoose.Schema(
  {
    field: {
      type: String,
      enum: ['name', 'dateOfBirth', 'department'],
      required: true
    },
    currentValue: { type: String, default: '' },
    requestedValue: { type: String, required: true, trim: true },
    idCardPhotoUrl: { type: String, required: true },
    reason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },
    adminNote: { type: String, default: '' },
    reviewedAt: { type: Date }
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    department: {
      type: String,
      required: true,
      trim: true
    },
    batch: {
      type: String,
      required: true,
      trim: true
    },
    dateOfBirth: {
      type: String,
      required: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      minlength: 6
    },
    role: {
      type: String,
      enum: ['student', 'security', 'admin'],
      default: 'student'
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    avatarUrl: {
      type: String,
      default: ''
    },
    coverUrl: {
      type: String,
      default: ''
    },
    telegramHandle: {
      type: String,
      trim: true,
      default: ''
    },
    telegramChatId: {
      type: String,
      trim: true,
      default: ''
    },
    heroPoints: {
      type: Number,
      default: 0
    },
    isBlocked: {
      type: Boolean,
      default: false
    },
    profileChangeRequests: {
      type: [profileChangeRequestSchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);