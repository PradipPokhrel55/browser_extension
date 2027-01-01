(function () {
  const IS_YOUTUBE = /(^|\.)youtube\.com$/.test(location.hostname);
  const STYLE_ID = "yt-speed-adblock-style";
  const HIDE_CSS = `
    #player-ads,
    #masthead-ad,
    #panels ytd-ad-slot-renderer,
    ytd-ad-slot-renderer,
    ytd-in-feed-ad-layout-renderer,
    ytd-display-ad-renderer,
    ytd-promoted-sparkles-web-renderer,
    ytd-promoted-video-renderer,
    ytd-banner-promo-renderer,
    ytd-statement-banner-renderer,
    ytd-companion-slot-renderer,
    ytd-action-companion-ad-renderer,
    ytd-merch-shelf-renderer,
    .ytp-ad-module,
    .ytp-ad-overlay-container,
    .ytp-ad-image-overlay,
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer) {
      display: none !important;
    }
  `;

  const SKIP_SELECTORS = [
    ".ytp-skip-ad-button",
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-container button",
    "button[class*='ytp-ad-skip']",
  ].join(",");

  const CLOSE_SELECTORS = [
    ".ytp-ad-overlay-close-button",
    ".ytp-ad-overlay-close-container",
  ].join(",");

  let enabled = true;
  let timer: number | null = null;
  let adWasPlaying = false;
  let mutedByUs = false;
  let savedMuted = false;

  function ensureStyle(on: boolean) {
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!IS_YOUTUBE) {
      if (el) el.remove();
      return;
    }
    if (on) {
      if (!el) {
        el = document.createElement("style");
        el.id = STYLE_ID;
        el.textContent = HIDE_CSS;
        (document.head || document.documentElement).appendChild(el);
      }
    } else if (el) {
      el.remove();
    }
  }

  function getPlayer(): HTMLElement | null {
    return document.querySelector(".html5-video-player");
  }

  function getVideo(): HTMLVideoElement | null {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function isAdShowing(): boolean {
    const player = getPlayer();
    if (!player) return false;
    if (player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting")) return true;
    return !!document.querySelector(".ytp-ad-player-overlay, .ytp-ad-player-overlay-layout");
  }

  function skipAd() {
    const video = getVideo();
    if (video) {
      if (!video.muted && !mutedByUs) {
        savedMuted = video.muted;
        mutedByUs = true;
      }
      if (mutedByUs) video.muted = true;
      try {
        const skipBtn = document.querySelector(SKIP_SELECTORS) as HTMLElement | null;
        if (skipBtn) {
          skipBtn.click();
        } else if (isFinite(video.duration) && video.duration > 0.2) {
          video.currentTime = Math.max(0, video.duration - 0.1);
        }
      } catch (e) {}
    }
    const closeBtn = document.querySelector(CLOSE_SELECTORS) as HTMLElement | null;
    if (closeBtn) {
      try { closeBtn.click(); } catch (e) {}
    }
  }

  function restoreAudio() {
    const video = getVideo();
    if (video && mutedByUs) {
      video.muted = savedMuted;
      mutedByUs = false;
    }
  }

  function tick() {
    if (document.hidden) return;
    if (isAdShowing()) {
      adWasPlaying = true;
      skipAd();
    } else if (adWasPlaying) {
      adWasPlaying = false;
      restoreAudio();
    }
  }

  function start() {
    if (timer !== null) return;
    timer = window.setInterval(tick, 250);
    tick();
  }

  function stop() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    adWasPlaying = false;
    restoreAudio();
  }

  function setEnabled(on: boolean) {
    enabled = on;
    ensureStyle(on);
    if (on && IS_YOUTUBE) start();
    else stop();
  }

  chrome.storage.sync.get({ adblockEnabled: true }, (result) => {
    setEnabled(result.adblockEnabled !== false);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.adblockEnabled) {
      setEnabled(changes.adblockEnabled.newValue !== false);
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.action === "setAdblock") {
      setEnabled(!!msg.enabled);
      sendResponse && sendResponse({ ok: true, enabled });
    }
  });

  // Re-check right after YouTube swaps videos (SPA navigation)
  window.addEventListener("yt-navigate-finish", () => {
    if (enabled && IS_YOUTUBE) tick();
  });
})();
