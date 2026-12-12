const { verifyToken } = require('../lib/token');
const { getUserPlan, getUsage, addUsage, checkRateLimit, MODELS, PLANS } = require('../lib/store');
const { sendError } = require('../lib/http');
const { setCors } = require('../lib/cors');

module.exports = async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method Not Allowed');
  }

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 401, 'Unauthorized');
    }

    const [uid, token] = authHeader.replace('Bearer ', '').split('.');
    if (!verifyToken(uid, token)) {
      return sendError(res, 401, 'Invalid token');
    }

    // Проверка Rate Limit (20 запросов в минуту)
    const allowed = await checkRateLimit(uid);
    if (!allowed) {
      return sendError(res, 503, 'Too Many Requests');
    }

    // Тестовый режим
    if (req.query.test === '1') {
      return res.status(200).json({ reply: 'Тест ОК' });
    }

    const body = req.body || {};
    const messages = body.messages || [];
    const useThink = body.think === true;
    const useSearch = body.search === true;

    // Получаем тариф и лимиты
    const planName = await getUserPlan(uid);
    const plan = PLANS[planName] || PLANS.free;
    
    // Проверка на "Рассуждение" (доступно только на Pro и Ultra)
    if (useThink && !plan.think) {
      return sendError(res, 403, 'Think mode not available for your plan');
    }

    // Проверка остатка токенов
    const usedTokens = await getUsage(uid);
    if (usedTokens >= plan.tokens) {
      return sendError(res, 429, 'Token limit exceeded');
    }

    // Выбор модели
    const model = useThink ? MODELS.pro : MODELS.flash;

    // Отправляем стрим
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const response = await fetch('https://api.plusvibe.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        stream: true
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('PlusVibe error:', response.status, errorText);
      res.write(`data: ${JSON.stringify({ error: 'Upstream error' })}\n\n`);
      return res.end();
    }

    let totalTokens = 0;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      res.write(chunk);

      // Подсчет токенов (очень грубо, по длине символов)
      const lines = chunk.split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.choices && data.choices[0].delta && data.choices[0].delta.content) {
              totalTokens += data.choices[0].delta.content.length;
            }
          } catch (e) {}
        }
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();

    // Записываем потраченные токены в базу
    if (totalTokens > 0) {
      await addUsage(uid, totalTokens);
    }

  } catch (error) {
    console.error('Chat error:', error);
    if (!res.headersSent) {
      return sendError(res, 500, 'Internal Server Error');
    } else {
      res.end();
    }
  }
};
