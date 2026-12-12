/**
 * Vercel serverless function: everything under /api/* is rewritten here
 * (see vercel.json). The real handler lives in the compiled NestJS app so
 * TypeScript decorator metadata is preserved by `tsc`.
 */
const serverless = require('../apps/api/dist/serverless.js');

module.exports = serverless.default ?? serverless;
