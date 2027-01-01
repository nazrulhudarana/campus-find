const fs = require('fs');
const nodemailer = require('nodemailer');
const appConfig = require('../config/appConfig');

const LOGO_PATH = appConfig.paths.logo;

let cachedTransporter = null;

const getMailConfig = () => {
  const host = String(process.env.SMTP_HOST || process.env.EMAIL_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
  const user = String(process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
  const pass = String(
    process.env.SMTP_PASS || process.env.EMAIL_PASS || process.env.SMTP_APP_PASSWORD || ''
  )
    .replace(/\s+/g, '')
    .trim();
  const from = String(
    process.env.SMTP_FROM ||
      process.env.MAIL_FROM ||
      process.env.EMAIL_FROM ||
      `"CampusFind" <${user || 'nazrulhudarana@gmail.com'}>`
  ).trim();

  return { host, port, user, pass, from };
};

const getTransporter = ({ useCache = true } = {}) => {
  const { host, port, user, pass } = getMailConfig();
  if (!host || !user || !pass) {
    return null;
  }

  if (useCache && cachedTransporter) {
    return cachedTransporter;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });

  if (useCache) {
    cachedTransporter = transporter;
  }

  return transporter;
};

const resetCachedTransporter = () => {
  cachedTransporter = null;
};

const getLogoAttachment = () => {
  if (fs.existsSync(LOGO_PATH)) {
    return [
      {
        filename: 'logo.png',
        path: LOGO_PATH,
        cid: 'campusfindlogo'
      }
    ];
  }
  return [];
};

const hasBrandLogo = () => fs.existsSync(LOGO_PATH);

const renderEmailFooter = () => {
  const iconStyle =
    'display:inline-block;width:36px;height:36px;line-height:36px;text-align:center;border-radius:999px;background:#1e293b;border:1px solid rgba(255,255,255,0.22);margin:0 5px;text-decoration:none;';

  return `
    <tr>
      <td style="background:#07041c;padding:24px 20px;text-align:center;color:#e2e8f0;">
        <div style="margin-bottom:14px;">
          <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook" style="${iconStyle}">
            <img src="https://cdn-icons-png.flaticon.com/512/733/733547.png" alt="Facebook" width="17" height="17" style="vertical-align:middle;border:0;" />
          </a>
          <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram" style="${iconStyle}">
            <img src="https://cdn-icons-png.flaticon.com/512/2111/2111463.png" alt="Instagram" width="17" height="17" style="vertical-align:middle;border:0;" />
          </a>
          <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" style="${iconStyle}">
            <img src="https://cdn-icons-png.flaticon.com/512/3536/3536505.png" alt="LinkedIn" width="17" height="17" style="vertical-align:middle;border:0;" />
          </a>
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="GitHub" style="${iconStyle}">
            <img src="https://cdn-icons-png.flaticon.com/512/733/733553.png" alt="GitHub" width="17" height="17" style="vertical-align:middle;border:0;filter:invert(1);" />
          </a>
        </div>

        <div style="font-size:13.5px;font-weight:800;color:#ffffff;margin-bottom:4px;">
          CampusFind by <span style="color:#fb923c;">Nazrul Huda</span>
        </div>
        <div style="font-size:12px;color:#cbd5e1;margin-bottom:8px;">
          <a href="mailto:nazrulhudarana@gmail.com" style="color:#f8fafc;text-decoration:none;">nazrulhudarana@gmail.com</a>
        </div>
        <div style="font-size:11px;color:#94a3b8;">
          &copy; 2026 CampusFind • Southeast University (@seu.edu.bd)
        </div>
      </td>
    </tr>
  `;
};

module.exports = {
  LOGO_PATH,
  getMailConfig,
  getTransporter,
  resetCachedTransporter,
  getLogoAttachment,
  hasBrandLogo,
  renderEmailFooter
};
