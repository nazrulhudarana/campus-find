const appConfig = require('../config/appConfig');

const parseProofQuestions = (rawQuestions) => {
  let parsed = [];
  if (Array.isArray(rawQuestions)) {
    parsed = rawQuestions;
  } else if (typeof rawQuestions === 'string' && rawQuestions.trim()) {
    try {
      const arr = JSON.parse(rawQuestions);
      if (Array.isArray(arr)) parsed = arr;
    } catch (_) {}
  }

  return parsed
    .map((q) => ({
      question: String(q?.question || '').trim(),
      expectedAnswer: String(q?.expectedAnswer || '').trim()
    }))
    .filter((q) => q.question.length > 0);
};

const parseCoordinates = (body = {}) => {
  const { lat: defaultLat, lng: defaultLng } = appConfig.defaultCoordinates;
  const rawLat = body['coordinates.lat'] ?? body.coordinates?.lat ?? body.lat ?? defaultLat;
  const rawLng = body['coordinates.lng'] ?? body.coordinates?.lng ?? body.lng ?? defaultLng;

  return {
    lat: Number.isFinite(Number(rawLat)) ? Number(rawLat) : defaultLat,
    lng: Number.isFinite(Number(rawLng)) ? Number(rawLng) : defaultLng
  };
};

const buildLocationName = (body = {}) => {
  const locParts = [
    body.locationName || body.locationLabel || body.building || 'SEU Campus',
    body.room
  ].filter(Boolean);
  return locParts.join(' — ').trim() || 'SEU Campus';
};

const parseEventDate = (body = {}) => {
  const rawDate = body.eventDate || body.incidentDate;
  const parsedDate = rawDate ? new Date(rawDate) : new Date();
  return Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
};

const parseSecurityDrop = (body = {}) => {
  const dropAtSecurity =
    body.dropAtSecurity === true ||
    String(body.dropAtSecurity || '').toLowerCase() === 'true';

  let rawPin = String(body.securityPin || '').trim();
  if (dropAtSecurity && !/^[0-9]{4}$/.test(rawPin)) {
    rawPin = String(Math.floor(1000 + Math.random() * 9000));
  }
  const securityPin = /^[0-9]{4}$/.test(rawPin) ? rawPin : null;
  const hasSecurityDrop = Boolean(dropAtSecurity || securityPin);

  return { securityPin, hasSecurityDrop };
};

const validateCreateItemInput = (body = {}) => {
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const category = String(body.category || 'General').trim();
  const type = body.type === 'found' ? 'found' : 'lost';

  if (!title) {
    return { error: 'Item title is required' };
  }
  if (!description) {
    return { error: 'Item description is required' };
  }

  const cleanQuestions = parseProofQuestions(body.proofQuestions);
  const primaryQuestion =
    String(body.proofQuestion || '').trim() ||
    (cleanQuestions[0] ? cleanQuestions[0].question : '');

  if (type === 'found' && !primaryQuestion) {
    return {
      error: 'At least one proof question is required for found items to verify claimants'
    };
  }

  const coordinates = parseCoordinates(body);
  const locationName = buildLocationName(body);
  const eventDate = parseEventDate(body);
  const { securityPin, hasSecurityDrop } = parseSecurityDrop(body);

  return {
    value: {
      type,
      title,
      category,
      description,
      eventDate,
      locationName,
      coordinates,
      proofQuestion: primaryQuestion,
      proofQuestions: cleanQuestions,
      status: hasSecurityDrop && type === 'found' ? 'at_security_desk' : 'reported',
      dropAtSecurity: hasSecurityDrop,
      securityPin,
      securityDroppedAt: hasSecurityDrop ? new Date() : null
    }
  };
};

module.exports = {
  parseProofQuestions,
  parseCoordinates,
  buildLocationName,
  parseEventDate,
  parseSecurityDrop,
  validateCreateItemInput
};
