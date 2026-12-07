var CONTEXTS = ['page', 'frame', 'selection', 'link', 'image', 'editable'];
var PAGE_URLS = ['http://*/*', 'https://*/*', 'file://*/*'];
var menusReady = false;
var creatingMenus = false;
var pendingVisible = false;
var frameInside = {};

function setMenuVisible(visible) {
  pendingVisible = !!visible;
  if (!menusReady) return;
  chrome.contextMenus.update('tp-xlsx', { visible: pendingVisible }, function () {
    void chrome.runtime.lastError;
  });
}

function installMenus() {
  if (creatingMenus) return;
  creatingMenus = true;
  menusReady = false;
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: 'tp-xlsx',
      title: '下载表格为 Excel',
      contexts: CONTEXTS,
      documentUrlPatterns: PAGE_URLS,
      visible: false
    });
    menusReady = true;
    creatingMenus = false;
    setMenuVisible(pendingVisible);
  });
}

function anyFrameInside(tabId) {
  var prefix = String(tabId) + ':';
  return Object.keys(frameInside).some(function (key) {
    return key.indexOf(prefix) === 0 && frameInside[key];
  });
}

installMenus();
chrome.runtime.onInstalled.addListener(installMenus);
chrome.runtime.onStartup.addListener(installMenus);

chrome.runtime.onMessage.addListener(function (message, sender) {
  if (!message || message.type !== 'tp-context-target' || !sender.tab) return;
  var key = sender.tab.id + ':' + (sender.frameId || 0);
  frameInside[key] = !!message.inside;
  setMenuVisible(anyFrameInside(sender.tab.id));
});

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (!tab || tab.id == null) return;
  chrome.tabs.sendMessage(tab.id, {
    type: 'tp-context-action',
    action: info.menuItemId
  }, { frameId: info.frameId });
});
