import { defineConfig } from 'vite';

export function pagesBase(env) {
  if (env.PAGES_BASE_PATH) {
    const path = env.PAGES_BASE_PATH.replace(/^\/+|\/+$/g, '');
    return path ? '/' + path + '/' : '/';
  }
  if (env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY) {
    const [owner, repo] = env.GITHUB_REPOSITORY.split('/');
    if (repo) return repo.toLowerCase() === owner.toLowerCase() + '.github.io' ? '/' : '/' + encodeURIComponent(repo) + '/';
  }
  return './';
}

export default defineConfig({ base: pagesBase(process.env) });
