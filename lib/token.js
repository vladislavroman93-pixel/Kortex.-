const crypto = require('crypto');

// В Vercel должна быть переменная TOKEN_SECRET
const SECRET = process.env.TOKEN_SECRET || 'default_secret_change_me';
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней

function createToken(uid) {
  const exp = Date.now() + TTL_MS;
  const payload = `${uid}.${exp}`;
  const hmac = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  return `${exp}.${hmac}`;
}

function verifyToken(uid, token) {
  if (!uid || !token) return false;
  
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [exp, hmac] = parts;
  
  // Проверка срока действия
  if (Date.now() > parseInt(exp, 10)) return false;

  // Проверка подписи
  const payload = `${uid}.${exp}`;
  const expectedHmac = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');

  // Безопасное сравнение
  return crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(expectedHmac));
}

module.exports = { createToken, verifyToken };
