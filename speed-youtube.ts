(function () {
  function applySpeed(speed: number) {
    const videos = document.getElementsByTagName("video");
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      try {
        v.playbackRate = speed;
      } catch (e) {}
    }
  }

  // Read stored speed and apply
  function initFromStorage() {
    chrome.storage.sync.get(["playbackSpeed", "rate"], (result) => {
      const s = result.playbackSpeed || result.rate || 1;
      const speed = typeof s === "string" ? parseFloat(s) : s;
      if (!isNaN(speed) && speed !== 1) applySpeed(speed);
    });
  }

  // Listen for popup messages
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.action === "setSpeed") {
      applySpeed(Number(msg.speed) || 1);
      sendResponse && sendResponse({ ok: true });
    }
  });

  // Reapply when YouTube navigates between videos (SPA)
  window.addEventListener("yt-navigate-finish", () => {
    setTimeout(initFromStorage, 300);
  });

  // Also on popstate (back/forward)
  window.addEventListener("popstate", () => {
    setTimeout(initFromStorage, 300);
  });

  // Run on initial load
  if (document.readyState === "complete" || document.readyState === "interactive") {
    initFromStorage();
  } else {
    document.addEventListener("DOMContentLoaded", initFromStorage);
  }
})();