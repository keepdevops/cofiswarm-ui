/**
 * CRA dev-server proxy — same routes as deploy/nginx.conf. Use when running `npm start`
 * instead of the Docker UI (:8026). Every backend port comes from one table: the env var the
 * deploy uses, else the documented port table. (rag/orchestrate were stale at 8001/3003 —
 * ~/cofiswarmdev's ports — after they moved to 8019/8025.)
 */
const { createProxyMiddleware } = require('http-proxy-middleware');

const host = process.env.COFISWARM_BACKEND_HOST || '127.0.0.1';
const port = (envVar, documented) => Number(process.env[envVar]) || documented;
const PORTS = {
  rag: port('COFISWARM_RAG_PORT', 8019),
  orchestrate: port('COFISWARM_ORCH_PORT', 8025),
  configure: port('COFISWARM_CONFIGURE_PORT', 8017),
  registry: port('COFISWARM_AGENT_REGISTRY_PORT', 8012),
  slotManager: port('COFISWARM_SLOT_MANAGER_PORT', 8013),
  dispatch: port('COFISWARM_DISPATCH_PORT', 8010),
};
const target = name => `http://${host}:${PORTS[name]}`;

module.exports = function setupProxy(app) {
  app.use('/rag', createProxyMiddleware({
    target: target('rag'),
    changeOrigin: true,
    pathRewrite: { '^/rag': '' },
  }));
  app.use('/api/configure', createProxyMiddleware({
    target: target('configure'),
    changeOrigin: true,
  }));
  app.use('/api/orchestrate', createProxyMiddleware({
    target: target('orchestrate'),
    changeOrigin: true,
  }));
  app.use(['/api/modes', '/api/agents'], createProxyMiddleware({
    target: target('registry'),
    changeOrigin: true,
  }));
  app.use('/api/pressure', createProxyMiddleware({
    target: target('slotManager'),
    changeOrigin: true,
  }));
  app.use('/api/mlx/stream', createProxyMiddleware({
    target: target('dispatch'),
    changeOrigin: true,
    pathRewrite: { '^/api/mlx/stream': '/api/architect/stream' },
  }));
  app.use('/api/mlx', createProxyMiddleware({
    target: target('dispatch'),
    changeOrigin: true,
  }));
  app.use('/api', createProxyMiddleware({
    target: target('dispatch'),
    changeOrigin: true,
  }));
};
