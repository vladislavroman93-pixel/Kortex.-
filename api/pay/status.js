const { verifyToken } = require('../../lib/token');
const { getUserPlan, PLANS } = require('../../lib/store');
const { sendJson, sendError } = require('../../lib/http');
const { setCors } = require('../../lib/cors');

module.exports = async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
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

    const planName = await getUserPlan(uid);
    const plan = PLANS[planName] || PLANS.free;

    return sendJson(res, 200, {
      plan: planName,
      tokens: plan.tokens,
      memory: plan.memory,
      think: plan.think
    });
  } catch (error) {
    console.error('Status error:', error);
    return sendError(res, 500, 'Internal Server Error');
  }
};
