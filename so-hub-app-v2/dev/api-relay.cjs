const http = require('node:http');

// Development-only relay. The upstream is always loopback, never a caller-supplied URL.
function createApiRelay(port = 4100) {
  return (req, res, next) => {
    const path = req.url || '/';
    if (path !== '/api/v2' && !path.startsWith('/api/v2/')) return next();
    const upstream = http.request({
      hostname: '127.0.0.1', port, path, method: req.method,
      headers: { ...req.headers, host: `127.0.0.1:${port}`, connection: 'close' },
    }, (response) => {
      res.writeHead(response.statusCode || 502, response.headers);
      response.pipe(res);
    });
    upstream.setTimeout(10000, () => upstream.destroy(new Error('API timeout')));
    upstream.on('error', () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: 'The development API is unavailable. Start so-api-v2 on port ' + port + '.' }));
    });
    req.on('aborted', () => upstream.destroy());
    res.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
    req.pipe(upstream);
  };
}
module.exports = { createApiRelay };
