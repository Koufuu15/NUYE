import { defineConfig } from 'wxt';
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: 'NUYE AI',
    description: 'Look up technical terms and review your learning history.',
    permissions: ['contextMenus', 'sidePanel', 'storage'],
    // TODO(NUYE): Replace with actual API origin; add identity only when auth is implemented.
    host_permissions: ['https://api.nuye.example/*'],
  },
});
