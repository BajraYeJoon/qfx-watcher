/**
 * Cloudflare Worker: triggers QFX watcher GitHub Actions every 2 minutes.
 *
 * Deploy (dashboard):
 * 1. Cloudflare dashboard -> Workers & Pages -> Create -> Worker -> name it e.g. qfx-trigger
 * 2. Replace code with this file. Deploy.
 * 3. Worker Settings -> Variables and Secrets -> Add secret:
 *    GH_TOKEN = fine-grained GitHub token (Actions: Read and write, repo: BajraYeJoon/qfx-watcher)
 * 4. Worker Settings -> Triggers -> Cron Triggers -> Add cron: *\/2 * * * *
 *
 * Free tier: 144 calls/day. Way under limit.
 */

const REPO = 'BajraYeJoon/qfx-watcher';
const WORKFLOW = 'qfx-watch.yml';

export default {
  async scheduled(event, env, ctx) {
    const url = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${env.GH_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'qfx-trigger-worker',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    console.log('dispatch', event.cron, res.status);
    if (!res.ok) {
      console.error('dispatch failed', res.status, await res.text());
    }
  },

  // Manual health check: visit worker URL -> "ok". POST /trigger -> dispatch now (needs ?token= match).
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/health') return new Response('ok');
    if (u.pathname === '/trigger') {
      if (!env.TRIGGER_SECRET || u.searchParams.get('token') !== env.TRIGGER_SECRET) {
        return new Response('unauthorized', { status: 401 });
      }
      const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
        method: 'POST',
        headers: {
          'Accept': 'application/vnd.github+json',
          'Authorization': `Bearer ${env.GH_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'qfx-trigger-worker',
        },
        body: JSON.stringify({ ref: 'main' }),
      });
      return new Response('dispatch status ' + res.status, { status: res.ok ? 200 : 502 });
    }
    return new Response('qfx trigger worker');
  },
};