export default () => ({
  swaggerEnabled: process.env.SWAGGER_ENABLED?.trim().toLowerCase() === 'true',
  port: parseInt(process.env.PORT || process.env.BASE_PORT || '8080', 10),
  apiKey: process.env.API_KEY || '',
  rm: {
    baseUrl: (process.env.RM_BASE_URL || '').replace(/\/$/, ''),
    user: process.env.RM_BASE_USER || '',
    pass: process.env.RM_BASE_PASS || '',
  },
  // soap (padrão): RM direto via SOAP | sensedia: via API Sensedia
  asoBackend: process.env.ASO_BACKEND || 'soap',
  sensedia: {
    alya: {
      baseUrl: (process.env.SENSEDIA_ALYA_BASE_URL || '')
        .trim()
        .replace(/\/+$/, ''),
      clientId: process.env.SENSEDIA_ALYA_CLIENT_ID || '',
      clientSecret: process.env.SENSEDIA_ALYA_CLIENT_SECRET || '',
    },
    baseUrl: (process.env.SENSEDIA_BASE_URL || '').trim().replace(/\/$/, ''),
    clientId: process.env.SENSEDIA_CLIENT_ID || '',
    clientSecret: process.env.SENSEDIA_CLIENT_SECRET || '',
    // true: loga corpo enviado e resposta completa da Sensedia (dados de saúde; use só em teste)
    logBody: process.env.SENSEDIA_LOG_BODY?.trim().toLowerCase() === 'true',
  },
  proxyAllowedPrefixes: (process.env.PROXY_ALLOWED_PREFIXES || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean),
});
