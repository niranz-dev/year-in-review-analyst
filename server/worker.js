/** Cloudflare Worker entry point. Cloudflare serves the page; this answers /api/*. */
import { DurableObject } from 'cloudflare:workers';
import { handleApi } from './api.js';
import { createGemini, isConnected, MODELS } from './gemini.js';
import { admit, LONGEST_WINDOW, visitorFrom } from './rate-limit.js';
import { createSessions } from './session.js';
import { createTasks, TASK_NAMES } from './tasks.js';

/**
 * Counts one visitor's requests. Cloudflare runs a single copy for each visitor, so the count
 * is exact. It holds request times only, and deletes them an hour after the last request.
 */
export class Visitor extends DurableObject {
  async admit(kind) {
    const now = Date.now();
    const { allowed, times } = admit(await this.ctx.storage.get(kind) ?? [], now, kind);
    await this.ctx.storage.put(kind, times);
    await this.ctx.storage.setAlarm(now + LONGEST_WINDOW);
    return allowed;
  }

  alarm() {
    return this.ctx.storage.deleteAll();
  }
}

const CHECK_EVERY_MS = 60_000;
let lastConnected = 0;

/**
 * Every visit asks whether Gemini is reachable. If it was a moment ago, that answer is reused.
 * Each running copy of the Worker remembers its own, so a new copy simply checks once more.
 */
async function connected(apiKey) {
  if (Date.now() - lastConnected < CHECK_EVERY_MS) return true;
  const reachable = await isConnected(apiKey).catch(() => false);
  if (reachable) lastConnected = Date.now();
  return reachable;
}

export default {
  fetch(request, env) {
    return handleApi(request, {
      taskNames: TASK_NAMES,
      tasksFor: (choice, onAnswer) => createTasks(createGemini(env.OPENROUTER_API_KEY, { choice, onAnswer })),
      sessions: createSessions({ username: env.LOGIN_USER, password: env.LOGIN_PASSWORD, secret: env.SESSION_KEY }),
      isAllowed: (address, kind) => env.VISITORS.getByName(visitorFrom(address)).admit(kind),
      status: async () => ({ connected: await connected(env.OPENROUTER_API_KEY), models: MODELS }),
    });
  },
};
