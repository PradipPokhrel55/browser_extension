const select = document.getElementById("speed") as HTMLSelectElement;
const versionElement = document.getElementById("version") as HTMLElement;
const adblockToggle = document.getElementById("adblock") as HTMLInputElement | null;
const adblockHint = document.getElementById("adblockHint") as HTMLElement | null;

// Load and display version
if (versionElement) {
  const manifest = chrome.runtime.getManifest();
  versionElement.textContent = `v${manifest.version}`;
}

// Load saved speed
chrome.storage.sync.get({ rate: "1", playbackSpeed: "1", adblockEnabled: true }, (result) => {
  const speed = result.playbackSpeed || result.rate || "1";
  select.value = speed;
  if (adblockToggle) {
    adblockToggle.checked = result.adblockEnabled !== false;
  }
  setRulesetEnabled(result.adblockEnabled !== false);
  updateAdblockHint();
});

// When user picks a speed, save it and notify content script
select.addEventListener("change", () => {
  const rate = select.value;

  // Save to both keys for compatibility
  chrome.storage.sync.set({
    rate: rate,
    playbackSpeed: rate,
  });

  // Send message to content script to update speed and indicator
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab && tab.id && isWebPage(tab)) {
      chrome.tabs.sendMessage(
        tab.id,
        { action: "setSpeed", speed: parseFloat(rate) },
        () => void chrome.runtime.lastError
      );

      // Also run the script directly as fallback
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id },
          func: setPlaybackRate,
          args: [parseFloat(rate)],
        },
        () => void chrome.runtime.lastError
      );
    }
  });
});

// Ad blocking toggle
function setRulesetEnabled(enabled: boolean): void {
  const dnr = (chrome as any).declarativeNetRequest;
  if (!dnr || typeof dnr.updateEnabledRulesets !== "function") return;
  const options = enabled
    ? { enableRulesetIds: ["adblock"] }
    : { disableRulesetIds: ["adblock"] };
  try {
    dnr.updateEnabledRulesets(options);
  } catch (e) {}
}

function updateAdblockHint(): void {
  if (!adblockHint || !adblockToggle) return;
  adblockHint.textContent = adblockToggle.checked
    ? "Blocks ad requests and skips in-player ads."
    : "Ad blocking is off. Reload the page to restore ad requests.";
}

if (adblockToggle) {
  adblockToggle.addEventListener("change", () => {
    const enabled = adblockToggle.checked;
    chrome.storage.sync.set({ adblockEnabled: enabled });
    setRulesetEnabled(enabled);
    updateAdblockHint();

    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab && tab.id && isWebPage(tab)) {
        chrome.tabs.sendMessage(tab.id, { action: "setAdblock", enabled }, () => {
          // Ignore errors on tabs without the content script
          void chrome.runtime.lastError;
        });
      }
    });
  });
}

// Content scripts can only run on regular http(s) pages, not chrome:// or the Web Store
function isWebPage(tab: chrome.tabs.Tab): boolean {
  const url = tab.url || tab.pendingUrl || "";
  return /^https?:/i.test(url);
}

function setPlaybackRate(rate: number): void {
  const apply = (v: HTMLVideoElement) => {
    v.playbackRate = rate;
  };
  document.querySelectorAll<HTMLVideoElement>("video").forEach(apply);
}
