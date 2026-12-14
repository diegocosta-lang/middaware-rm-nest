export default () => ({
  port: parseInt(process.env.PORT || process.env.BASE_PORT || '8080', 10),
  apiKey: process.env.API_KEY || '',
  rm: {
    baseUrl: (process.env.RM_BASE_URL || '').replace(/\/$/, ''),
    user: process.env.RM_BASE_USER || '',
    pass: process.env.RM_BASE_PASS || '',
  },
  proxyAllowedPrefixes: (process.env.PROXY_ALLOWED_PREFIXES || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean),
});
