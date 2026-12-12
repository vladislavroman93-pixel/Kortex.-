const { Redis } = require('@upstash/redis');

// Инициализация Redis (Vercel сам подставит эти переменные)
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// Тарифы из твоей инструкции
const PLANS = {
  free: { tokens: 30000, memory: 20, price: 0, think: false },
  light: { tokens: 150000, memory: 50, price: 149, think: false },
  pro: { tokens: 200000, memory: 100, price: 299, think: true },
  ultra: { tokens: 500000, memory: 200, price: 599, think: true },
};

// Модели PlusVibe
const MODELS = {
  flash: 'deepseek-v4.1-flash',
  pro: 'deepseek-v4-pro-0813'
};

// Получить текущий тариф пользователя
async function getUserPlan(uid) {
  const plan = await redis.get(`plan:${uid}`);
  return plan || 'free';
}

// Записать тариф (используется при оплате)
async function setUserPlan(uid, planName) {
  await redis.set(`plan:${uid}`, planName);
}

// Получить потраченные токены за сегодня
async function getUsage(uid) {
  const today = new Date().toISOString().split('T')[0];
  const usage = await redis.get(`usage:${uid}:${today}`);
  return parseInt(usage, 10) || 0;
}

// Добавить потраченные токены
async function addUsage(uid, tokens) {
  const today = new Date().toISOString().split('T')[0];
  const key = `usage:${uid}:${today}`;
  await redis.incrby(key, tokens);
  // Автоудаление ключа через 48 часов, чтобы база не забивалась
  await redis.expire(key, 172800); 
}

// Проверка идемпотентности вебхука (защита от двойного списания)
async function isProcessed(opId) {
  const exists = await redis.get(`op:${opId}`);
  if (exists) return true;
  await redis.set(`op:${opId}`, '1', { ex: 86400 }); // храним 1 день
  return false;
}

// Rate Limit (20 запросов в минуту)
async function checkRateLimit(uid) {
  const minute = Math.floor(Date.now() / 60000);
  const key = `rl:${uid}:${minute}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 60);
  return count <= 20;
}

module.exports = {
  PLANS,
  MODELS,
  getUserPlan,
  setUserPlan,
  getUsage,
  addUsage,
  isProcessed,
  checkRateLimit
};
