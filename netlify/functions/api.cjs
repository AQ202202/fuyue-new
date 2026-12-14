// Function-specific defaults. Explicit Netlify environment variables still take precedence.
process.env.BATTLE_BOOK_AGENT_ENABLED ??= 'true'
process.env.AGENT_OUTPUT_MODE ??= 'compact'
process.env.AGENT_TIMEOUT_MS ??= '42000'

const serverless = require('../../yueyue-server/node_modules/serverless-http')
const { app, initializeStorage } = require('../../yueyue-server/src/server')

let ready
const handler = serverless(app)
exports.handler = async (event, context) => {
  if (!ready) ready = initializeStorage().catch((error) => { ready = undefined; throw error })
  await ready
  if (event.path.startsWith('/.netlify/functions/api/')) {
    event.path = event.path.replace('/.netlify/functions/api/', '/api/')
  }
  return handler(event, context)
}
