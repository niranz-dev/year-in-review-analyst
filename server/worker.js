/** Cloudflare Worker entry point. Cloudflare serves the page; this answers /api/*. */
import { handleApi } from './api.js';
import { createGemini, MODELS } from './gemini.js';
import { createTasks } from './tasks.js';

export default {
  fetch(request, env) {
    return handleApi(request, {
      tasks: createTasks(createGemini(env.OPENROUTER_API_KEY)),
      limiter: env.LIMITER,
      model: MODELS[0],
    });
  },
};
