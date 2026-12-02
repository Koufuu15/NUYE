export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.create({ id: 'nuye-lookup', title: 'NUYE AIで調べる', contexts: ['selection'] });
  });
  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== 'nuye-lookup' || !tab?.id || !info.selectionText?.trim()) return;
    const term = info.selectionText.trim().slice(0, 300);
    // Open directly from the user gesture, before awaiting storage.
    void browser.sidePanel.open({ tabId: tab.id }).catch(console.error);
    void browser.storage.local.set({ [`nuyeRequest:${tab.id}`]: { term, id: crypto.randomUUID() } }).catch(console.error);
  });
});
