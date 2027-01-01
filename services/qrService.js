const QRCode = require('qrcode');

const buildItemQrPayload = (item) =>
  JSON.stringify({
    app: 'CampusFind',
    id: String(item._id),
    type: item.type,
    title: item.title,
    locationName: item.locationName || 'SEU Campus'
  });

const generateItemQrDataUrl = async (item) => {
  const payload = buildItemQrPayload(item);
  const qrDataUrl = await QRCode.toDataURL(payload, {
    width: 280,
    margin: 2,
    color: {
      dark: '#082B59',
      light: '#FFFFFF'
    }
  });
  return { payload, qrDataUrl };
};

module.exports = {
  buildItemQrPayload,
  generateItemQrDataUrl
};
