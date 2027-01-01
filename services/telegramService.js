const getBotToken = () => String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const getBotUsername = () => String(process.env.TELEGRAM_BOT_USERNAME || '').trim();

const isTelegramConfigured = () => Boolean(getBotToken());

const sendTelegramMessage = async (chatId, text) => {
  const token = getBotToken();
  const cleanChatId = String(chatId || '').trim();
  const cleanText = String(text || '').trim();

  if (!token) {
    return {
      sent: false,
      configured: false,
      reason: 'TELEGRAM_BOT_TOKEN not configured'
    };
  }

  if (!cleanChatId || !cleanText) {
    return {
      sent: false,
      configured: true,
      reason: 'Missing chatId or message text'
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cleanChatId,
        text: cleanText,
        disable_web_page_preview: true
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return {
        sent: false,
        configured: true,
        reason: data.description || `Telegram HTTP ${res.status}`
      };
    }
    return { sent: true, configured: true, messageId: data.result?.message_id };
  } catch (err) {
    return { sent: false, configured: true, reason: err.message };
  }
};

const notifyUserTelegram = async (user, text) => {
  if (!user || !user.telegramChatId) {
    return { sent: false, configured: isTelegramConfigured(), reason: 'No telegramChatId on user' };
  }
  return sendTelegramMessage(user.telegramChatId, text);
};

module.exports = {
  getBotUsername,
  isTelegramConfigured,
  sendTelegramMessage,
  notifyUserTelegram
};
