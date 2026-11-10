const { getDefaultConfig } = require('expo/metro-config');
const { createApiRelay } = require('./dev/api-relay.cjs');

const config = getDefaultConfig(__dirname);
const original = config.server.enhanceMiddleware;
const port = Number(process.env.SO_V2_API_PORT || process.env.PORT || 4100);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid v2 API port.');
config.server.enhanceMiddleware = (middleware, server) => {
  const metro = original ? original(middleware, server) : middleware;
  const relay = createApiRelay(port);
  return (req, res, next) => relay(req, res, () => metro(req, res, next));
};
module.exports = config;
