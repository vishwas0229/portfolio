const baseHeaders = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin"
};

// Frontend and API share one loopback origin. No cross-origin access is needed.
function json(statusCode, body, event, extraHeaders = {}) {
  const headers = { ...baseHeaders, ...extraHeaders };
  const multiValueHeaders = {};
  if (Array.isArray(headers["set-cookie"])) {
    multiValueHeaders["set-cookie"] = headers["set-cookie"];
    delete headers["set-cookie"];
  }
  return {
    statusCode,
    headers,
    ...(Object.keys(multiValueHeaders).length ? { multiValueHeaders } : {}),
    body: JSON.stringify(body)
  };
}

function options(event) {
  return { statusCode: 204, headers: baseHeaders, body: "" };
}

module.exports = { json, options };
