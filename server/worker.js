/** Cloudflare Worker entry point. Cloudflare serves the page; this answers /api/*. */
import { DurableObject } from 'cloudflare:workers';
import { handleApi } from './api.js';
import { createGemini, isConnected, MODELS } from './gemini.js';
import { admit, LONGEST_WINDOW, visitorFrom } from './rate-limit.js';
import { createSessions } from './session.js';
import { createTasks } from './tasks.js';

/**
 * Counts one visitor's requests. Cloudflare runs a single copy for each visitor, so the count
 * is exact. It holds request times only, and deletes them an hour after the last request.
 */
export class Visitor extends DurableObject {
  async admit() {
    const now = Date.now();
    const { allowed, times } = admit(await this.ctx.storage.get('times') ?? [], now);
    await this.ctx.storage.put('times', times);
    await this.ctx.storage.setAlarm(now + LONGEST_WINDOW);
    return allowed;
  }

  alarm() {
    return this.ctx.storage.deleteAll();
  }
}

export default {
  fetch(request, env) {
    return handleApi(request, {
      tasksFor: (choice, onAnswer) => createTasks(createGemini(env.OPENROUTER_API_KEY, { choice, onAnswer })),
      sessions: createSessions({ username: env.LOGIN_USER, password: env.LOGIN_PASSWORD, secret: env.SESSION_KEY }),
      isAllowed: (address) => env.VISITORS.getByName(visitorFrom(address)).admit(),
      status: async () => ({ connected: await isConnected(env.OPENROUTER_API_KEY).catch(() => false), models: MODELS }),
    });
  },
};
