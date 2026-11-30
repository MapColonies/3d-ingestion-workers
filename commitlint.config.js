const EXTRA_SCOPES = ['release', 'deps', 'global', 'helm', 'ci'];

/** @type {import('@commitlint/types').UserConfig} */
module.exports = {
  extends: ['@map-colonies/commitlint-config'],
  rules: {
    'scope-enum': async (ctx) => {
      const { default: pnpmScopes } = await import('@commitlint/config-pnpm-scopes');
      const [level, condition, workspaceScopes] = await pnpmScopes.rules['scope-enum'](ctx);
      return [level, condition, [...workspaceScopes.filter((scope) => scope !== 'global'), ...EXTRA_SCOPES]];
    },
  },
};
