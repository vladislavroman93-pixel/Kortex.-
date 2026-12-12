function sendJson(res, status, data) {
  res.status(status).json(data);
}

function sendError(res, status, message) {
  res.status(status).json({ error: message });
}

module.exports = { sendJson, sendError };
