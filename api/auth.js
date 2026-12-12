const crypto = require('crypto');
const { createToken } = require('../lib/token');
const { sendJson, sendError } = require('../lib/http');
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
    const uid = 'u' + crypto.randomBytes(12).toString('hex');
    const token = createToken(uid);
    
    return sendJson(res, 200, { uid, token });
  } catch (error) {
    console.error('Auth error:', error);
    return sendError(res, 500, 'Internal Server Error');
  }
};
