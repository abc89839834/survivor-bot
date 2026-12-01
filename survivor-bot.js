(() => {
  if (window.__survivorAutoBotUI) {
    window.__survivorAutoBotUI.remove();
  }
  if (window.__survivorSpeedUI) {
    window.__survivorSpeedUI.remove();
  }
  if (window.__silverRateTimer) {
    clearInterval(window.__silverRateTimer);
    window.__silverRateTimer = null;
  }

  const REPLAY_TARGET_TEXT = '再戰';
  const RETURN_TOWN_TEXT = '返回揚州主城';
  const STATION_BTN_ID = 'btn-town-battle';
  const STATION_BTN_TEXT = '驛站長・出擊';
  const TOWER_BTN_PREFIX = '★ 登塔挑戰【死守雁門關・';

  const FLOOR_MODE_HIGHEST = 'highest';
  const FLOOR_MIN = 1;
  const FLOOR_MAX = 301;
  const FLOOR_STEP = 5;
  const DEFAULT_FLOOR = 41;
  const HIGHEST_FLOOR_DETECT_DELAY_MS = 2000;

  const WASD_SEQUENCE = ['W', 'A', 'S', 'D', 'W', 'S', 'A', 'W', 'D', 'S'];
  const MIN_WASD_HOLD_MS = 500;
  const DEFAULT_WASD_HOLD_MS = 1000;

  const MIN_SPACE_INTERVAL_MS = 100;
  const DEFAULT_SPACE_INTERVAL_MS = 500;
  const KEY_REPEAT_MS = 120;

  // 主城（快節奏 1000ms）與副本（低耗電 5000ms）
  const TOWN_SCAN_INTERVAL_MS = 1000;
  const DUNGEON_SCAN_INTERVAL_MS = 5000;
  const TOWN_CLICK_COOLDOWN_MS = 1000;
  const TOWN_ENTRY_DELAY_MS = 1000;
  const REPLAY_CLICK_COOLDOWN_MS = 5000;
  const REPLAY_DELAY_MS = 5000;

  const SPEED_OPTIONS = [
    ...Array.from({ length: 11 }, (_, i) => Number((1 + i * 0.1).toFixed(2))),
    2.25,
    2.5,
    2.75,
    3
  ];

  const KEY_SPECS = {
    W: { key: 'w', code: 'KeyW', keyCode: 87, which: 87 },
    A: { key: 'a', code: 'KeyA', keyCode: 65, which: 65 },
    S: { key: 's', code: 'KeyS', keyCode: 83, which: 83 },
    D: { key: 'd', code: 'KeyD', keyCode: 68, which: 68 },
    SPACE: { key: ' ', code: 'Space', keyCode: 32, which: 32 }
  };

  // --- 碼表變速器狀態與 API 備份 ---
  let speedEnabled = false;
  let speedMultiplier = 1;

  const origRAF = window.requestAnimationFrame.bind(window);
  const origPerfNow = performance.now.bind(performance);
  const origDateNow = Date.now.bind(Date);
  const origTimeout = window.setTimeout.bind(window);
  const origInterval = window.setInterval.bind(window);

  const getActiveSpeed = () => (speedEnabled ? speedMultiplier : 1.0);

  let lastRawTs = null;
  let virtualTs = null;

  const mapTimestamp = (rawTs) => {
    const rate = getActiveSpeed();
    if (lastRawTs === null) {
      lastRawTs = rawTs;
      virtualTs = rawTs;
      return virtualTs;
    }
    const delta = Math.max(0, rawTs - lastRawTs);
    virtualTs += delta * rate;
    lastRawTs = rawTs;
    return virtualTs;
  };

  let lastRealPerf = origPerfNow();
  let virtualPerf = lastRealPerf;

  let lastRealDate = origDateNow();
  let virtualDate = lastRealDate;

  const syncClocks = () => {
    const nowPerf = origPerfNow();
    const rate = getActiveSpeed();
    virtualPerf += (nowPerf - lastRealPerf) * rate;
    lastRealPerf = nowPerf;

    const nowDate = origDateNow();
    virtualDate += (nowDate - lastRealDate) * rate;
    lastRealDate = nowDate;
  };

  const applySpeedHooks = () => {
    syncClocks();
    lastRawTs = null;

    window.requestAnimationFrame = (cb) =>
      origRAF((rawTs) => {
        cb(mapTimestamp(rawTs));
      });

    performance.now = () => {
      syncClocks();
      return virtualPerf;
    };

    Date.now = () => {
      syncClocks();
      return Math.floor(virtualDate);
    };

    window.setTimeout = (fn, delay, ...args) => {
      const d = Number(delay) || 0;
      return origTimeout(fn, d / getActiveSpeed(), ...args);
    };

    window.setInterval = (fn, delay, ...args) => {
      const d = Number(delay) || 0;
      return origInterval(fn, d / getActiveSpeed(), ...args);
    };
  };

  const restoreSpeedOriginals = () => {
    syncClocks();
    lastRawTs = null;
    window.requestAnimationFrame = origRAF;
    performance.now = origPerfNow;
    Date.now = origDateNow;
    window.setTimeout = origTimeout;
    window.setInterval = origInterval;
  };

  // --- 每分鐘銀兩計算模組 ---
  const parseHudSeconds = () => {
    const el = document.querySelector('#hud-timer');
    if (!el) return null;
    const match = el.textContent.trim().match(/(\d+):(\d{2})/);
    if (!match) return null;
    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  };

  const parseHudSilver = () => {
    const el = document.querySelector('#hud-silver');
    if (!el) return null;
    const match = el.textContent.match(/銀兩[：:]\s*([\d,]+)/);
    if (!match) return null;
    return parseInt(match[1].replace(/,/g, ''), 10);
  };

  const formatWanSilver = (num) => {
    const n = Math.floor(Number(num) || 0);
    if (n < 10000) {
      return `${n}`;
    }
    const wan = Math.floor(n / 10000);
    const remainder = n % 10000;
    return remainder === 0 ? `${wan}萬` : `${wan}萬${remainder}`;
  };

  const getSilverRateText = () => {
    const seconds = parseHudSeconds();
    const silver = parseHudSilver();

    if (seconds === null || silver === null || seconds <= 0) {
      return '0銀兩/每分鐘';
    }

    const perMinute = Math.floor((silver / seconds) * 60);
    return `${formatWanSilver(perMinute)}銀兩/每分鐘`;
  };

  const updateSilverRateHud = () => {
    const silverEl = document.querySelector('#hud-silver');
    if (!silverEl) return;

    let rateEl = document.querySelector('#hud-silver-per-min');
    if (!rateEl) {
      rateEl = document.createElement('div');
      rateEl.id = 'hud-silver-per-min';
      rateEl.className = 'hud-silver';
      if (silverEl.parentNode) {
        silverEl.parentNode.insertBefore(rateEl, silverEl.nextSibling);
      }
    }
    rateEl.textContent = getSilverRateText();
  };

  let silverRateTimer = origInterval(updateSilverRateHud, 500);
  window.__silverRateTimer = silverRateTimer;

  // --- Eruda 控制台整合（隱藏原生齒輪浮窗，由面板按鈕直接切換顯示/隱藏） ---
  let erudaVisible = false;
  let erudaLoading = false;
  let erudaTargetWin = null;
  let erudaTargetDoc = null;

  const getTargetContext = () => {
    let win =
      window.__xjHost?.contentWindow ||
      document.querySelector('iframe')?.contentWindow ||
      window;
    let doc = document;
    try {
      if (win && win.document) {
        doc = win.document;
      }
    } catch (_) {
      win = window;
      doc = document;
    }
    return { win, doc };
  };

  const hideErudaEntryButton = (win, doc) => {
    try {
      const entryBtn = win.eruda?._entryBtn;
      if (entryBtn && typeof entryBtn.hide === 'function') {
        entryBtn.hide();
      }
      const entryDom =
        doc?.querySelector('.eruda-entry-btn') ||
        document.querySelector('.eruda-entry-btn');
      if (entryDom) {
        entryDom.style.setProperty('display', 'none', 'important');
      }
    } catch (_) {}
  };

  const setErudaVisibility = (show) => {
    const { win, doc } = getTargetContext();
    erudaTargetWin = win;
    erudaTargetDoc = doc;
    if (!win.eruda) return;

    hideErudaEntryButton(win, doc);
    if (show) {
      win.eruda.show();
      erudaVisible = true;
    } else {
      win.eruda.hide();
      erudaVisible = false;
    }
    renderErudaButton();
  };

  const toggleErudaConsole = async () => {
    if (erudaLoading) return;
    const { win, doc } = getTargetContext();
    erudaTargetWin = win;
    erudaTargetDoc = doc;

    if (!win.eruda) {
      erudaLoading = true;
      renderErudaButton();
      try {
        await new Promise((resolve, reject) => {
          const script = doc.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/eruda';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Eruda 載入失敗'));
          (doc.head || doc.documentElement).appendChild(script);
        });
        win.eruda?.init();
        hideErudaEntryButton(win, doc);
        setErudaVisibility(true);
      } catch (err) {
        console.error(err);
      } finally {
        erudaLoading = false;
        renderErudaButton();
      }
      return;
    }

    setErudaVisibility(!erudaVisible);
  };

  const destroyErudaConsole = () => {
    try {
      const win = erudaTargetWin || getTargetContext().win;
      if (win?.eruda && typeof win.eruda.destroy === 'function') {
        win.eruda.destroy();
      }
      const rootEl =
        erudaTargetDoc?.querySelector('#eruda') ||
        document.querySelector('#eruda');
      if (rootEl) {
        rootEl.remove();
      }
    } catch (_) {}
    erudaVisible = false;
    erudaTargetWin = null;
    erudaTargetDoc = null;
  };

  // --- 掛機機器人狀態 ---
  let townAutoPref = false;
  let spaceEnabled = true;
  let wasdEnabled = true;
  let replayEnabled = true;

  let floorSelection = String(DEFAULT_FLOOR);
  let stepHoldMs = DEFAULT_WASD_HOLD_MS;
  let spaceIntervalMs = DEFAULT_SPACE_INTERVAL_MS;

  let spaceRunning = false;
  let wasdRunning = false;

  let spaceRepeatTimer = null;
  let isSpaceDown = false;

  let wasdRepeatTimer = null;
  let wasdStepTimer = null;
  let wasdIndex = 0;
  let activeWasdKey = null;

  let replayDelayTimer = null;
  let replayCountdownInterval = null;
  let pendingReplayUntil = 0;
  let clickCount = 0;
  let lastReplayClickAt = 0;

  let townWaitTimer = null;
  let townWaitCountdownInterval = null;
  let townReadyAt = 0;
  let highestFloorDelayTimer = null;
  let highestFloorReadyAt = 0;
  let wasInTown = false;
  let clickedFloorInTown = false;
  let clickedTowerInTown = false;
  let lastTownActionAt = 0;

  let mainLoopTimer = null;
  let currentScanIntervalMs = 0;

  const normalizeText = (str) =>
    (str || '')
      .replace(/[★•◆\s\n\r]+/g, '')
      .trim();

  const sanitizeWasdHoldMs = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return MIN_WASD_HOLD_MS;
    return Math.max(MIN_WASD_HOLD_MS, Math.round(num));
  };

  const sanitizeSpaceIntervalMs = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return MIN_SPACE_INTERVAL_MS;
    return Math.max(MIN_SPACE_INTERVAL_MS, Math.round(num));
  };

  const isHighestFloorMode = () => floorSelection === FLOOR_MODE_HIGHEST;

  const getTargetFloorLabel = () =>
    isHighestFloorMode() ? '當前最高層' : `第 ${Number(floorSelection) || DEFAULT_FLOOR} 層起`;

  const getKeyTargets = () => {
    const targets = [window, document];
    if (document.activeElement && document.activeElement !== document.body) {
      targets.push(document.activeElement);
    }
    document.querySelectorAll('canvas').forEach((c) => targets.push(c));
    return [...new Set(targets)];
  };

  const makeKeyEvent = (type, spec, repeat = false) =>
    new KeyboardEvent(type, {
      key: spec.key,
      code: spec.code,
      keyCode: spec.keyCode,
      which: spec.which,
      charCode: type === 'keypress' ? spec.keyCode : 0,
      repeat,
      bubbles: true,
      cancelable: true
    });

  const emitDown = (spec, repeat = false) => {
    const ev = makeKeyEvent('keydown', spec, repeat);
    getKeyTargets().forEach((el) => {
      try {
        el.dispatchEvent(ev);
      } catch (_) {}
    });
  };

  const emitUp = (spec) => {
    const ev = makeKeyEvent('keyup', spec, false);
    getKeyTargets().forEach((el) => {
      try {
        el.dispatchEvent(ev);
      } catch (_) {}
    });
  };

  const isRenderedOnScreen = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 4 || rect.height <= 4) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) < 0.05
    ) {
      return false;
    }
    return true;
  };

  const isActuallyInteractable = (el) => {
    if (!isRenderedOnScreen(el)) return false;
    const rect = el.getBoundingClientRect();
    if (
      rect.bottom <= 0 ||
      rect.right <= 0 ||
      rect.top >= window.innerHeight ||
      rect.left >= window.innerWidth
    ) {
      return false;
    }

    let cur = el;
    while (cur && cur instanceof Element) {
      const style = window.getComputedStyle(cur);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        parseFloat(style.opacity) < 0.1 ||
        style.pointerEvents === 'none'
      ) {
        return false;
      }
      cur = cur.parentElement;
    }

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const topEl = document.elementFromPoint(centerX, centerY);
    if (!topEl) return false;

    return el === topEl || el.contains(topEl);
  };

  const findRenderedMatch = (predicate, selectors = 'button, [role="button"]') => {
    const nodes = Array.from(document.querySelectorAll(selectors));
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!isRenderedOnScreen(el)) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;

      const text = normalizeText(el.innerText || el.textContent || '');
      if (text && predicate(text, el)) {
        return el;
      }
    }
    return null;
  };

  const dispatchFullClick = (el) => {
    if (!el) return;
    const targetButton = el.closest('button, [role="button"], a') || el;
    try {
      targetButton.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    } catch (_) {}

    try {
      targetButton.focus?.();
    } catch (_) {}

    const rect = targetButton.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: cx,
      clientY: cy
    };

    const span = targetButton.querySelector('span');
    const targets = [...new Set([span, targetButton, el].filter(Boolean))];

    targets.forEach((node) => {
      node.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerId: 1 }));
      node.dispatchEvent(new MouseEvent('mousedown', opts));
      node.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 1 }));
      node.dispatchEvent(new MouseEvent('mouseup', opts));
      node.dispatchEvent(new MouseEvent('click', opts));
    });

    if (typeof targetButton.click === 'function') {
      targetButton.click();
    }
  };

  const findStationButton = () => {
    const byId = document.getElementById(STATION_BTN_ID);
    if (byId && isRenderedOnScreen(byId) && !byId.disabled) {
      return byId;
    }
    const targetNorm = normalizeText(STATION_BTN_TEXT);
    return findRenderedMatch((text) => text.includes(targetNorm), 'button, [role="button"], a');
  };

  const findHighestFloorButton = () => {
    const nodes = Array.from(document.querySelectorAll('button, [role="button"]'));
    let bestBtn = null;
    let maxFloor = -Infinity;

    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!isRenderedOnScreen(el)) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;

      const text = normalizeText(el.innerText || el.textContent || '');
      const match = text.match(/^第(\d+)層起$/);
      if (!match) continue;

      const floorNum = Number(match[1]);
      if (Number.isFinite(floorNum) && floorNum > maxFloor) {
        maxFloor = floorNum;
        bestBtn = el;
      }
    }

    return bestBtn;
  };

  const findSelectedFloorButton = () => {
    if (isHighestFloorMode()) {
      return findHighestFloorButton();
    }
    const targetFloor = Number(floorSelection) || DEFAULT_FLOOR;
    const floorText = `第 ${targetFloor} 層起`;
    const targetNorm = normalizeText(floorText);
    return findRenderedMatch((text) => text === targetNorm, 'button, [role="button"]');
  };

  const findTowerCandidate = () => {
    const prefixNorm = normalizeText(TOWER_BTN_PREFIX);
    return findRenderedMatch(
      (text) => text.startsWith(prefixNorm) || text.includes(prefixNorm),
      'button, [role="button"], a'
    );
  };

  const isInTown = () => {
    const hud = document.getElementById('town-hud-layer');
    if (hud && isRenderedOnScreen(hud)) return true;
    if (findStationButton()) return true;
    if (findSelectedFloorButton()) return true;
    if (findTowerCandidate()) return true;
    return false;
  };

  const stopSpaceHold = () => {
    spaceRunning = false;
    if (spaceRepeatTimer !== null) {
      clearInterval(spaceRepeatTimer);
      spaceRepeatTimer = null;
    }
    if (isSpaceDown) {
      emitUp(KEY_SPECS.SPACE);
      isSpaceDown = false;
    }
  };

  const startSpaceHold = () => {
    stopSpaceHold();
    spaceRunning = true;
    isSpaceDown = true;
    emitDown(KEY_SPECS.SPACE, false);
    spaceRepeatTimer = setInterval(() => {
      if (spaceRunning && spaceEnabled && isSpaceDown) {
        emitDown(KEY_SPECS.SPACE, true);
      }
    }, spaceIntervalMs);
  };

  const clearWasdTimers = () => {
    if (wasdRepeatTimer !== null) {
      clearInterval(wasdRepeatTimer);
      wasdRepeatTimer = null;
    }
    if (wasdStepTimer !== null) {
      clearTimeout(wasdStepTimer);
      wasdStepTimer = null;
    }
  };

  const releaseActiveWasd = () => {
    if (wasdRepeatTimer !== null) {
      clearInterval(wasdRepeatTimer);
      wasdRepeatTimer = null;
    }
    if (activeWasdKey) {
      emitUp(KEY_SPECS[activeWasdKey]);
      activeWasdKey = null;
    }
  };

  const runWasdStep = () => {
    clearWasdTimers();
    releaseActiveWasd();

    if (!wasdRunning || !wasdEnabled) {
      updateStatus();
      return;
    }

    const currentKey = WASD_SEQUENCE[wasdIndex % WASD_SEQUENCE.length];
    activeWasdKey = currentKey;
    emitDown(KEY_SPECS[currentKey], false);
    updateStatus();

    wasdRepeatTimer = setInterval(() => {
      if (wasdRunning && wasdEnabled && activeWasdKey === currentKey) {
        emitDown(KEY_SPECS[currentKey], true);
      }
    }, KEY_REPEAT_MS);

    wasdStepTimer = setTimeout(() => {
      releaseActiveWasd();
      wasdIndex = (wasdIndex + 1) % WASD_SEQUENCE.length;
      if (wasdRunning && wasdEnabled) {
        runWasdStep();
      } else {
        updateStatus();
      }
    }, stepHoldMs);
  };

  const startWasdLoop = () => {
    wasdRunning = true;
    runWasdStep();
  };

  const stopWasdLoop = () => {
    wasdRunning = false;
    clearWasdTimers();
    releaseActiveWasd();
    updateStatus();
  };

  const syncKeyControlsWithTown = (inTown) => {
    if (inTown) {
      if (spaceRunning) stopSpaceHold();
      if (wasdRunning) stopWasdLoop();
    } else {
      if (spaceEnabled && !spaceRunning) {
        startSpaceHold();
      } else if (!spaceEnabled && spaceRunning) {
        stopSpaceHold();
      }

      if (wasdEnabled && !wasdRunning) {
        startWasdLoop();
      } else if (!wasdEnabled && wasdRunning) {
        stopWasdLoop();
      }
    }
    renderButtons(inTown);
    updateStatus();
  };

  const clearReplayPending = () => {
    if (replayDelayTimer !== null) {
      clearTimeout(replayDelayTimer);
      replayDelayTimer = null;
    }
    if (replayCountdownInterval !== null) {
      clearInterval(replayCountdownInterval);
      replayCountdownInterval = null;
    }
    pendingReplayUntil = 0;
  };

  const hasSiblingReturnTownButton = (replayBtn, returnTownNorm) => {
    const parent = replayBtn.parentElement;
    if (!parent) return false;

    const siblings = Array.from(parent.querySelectorAll('button, [role="button"]'));
    return siblings.some((el) => {
      if (el === replayBtn) return false;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      const text = normalizeText(el.innerText || el.textContent || '');
      return text.includes(returnTownNorm) && isActuallyInteractable(el);
    });
  };

  const findReplayButton = () => {
    const targetNorm = normalizeText(REPLAY_TARGET_TEXT);
    const returnTownNorm = normalizeText(RETURN_TOWN_TEXT);
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));

    for (let i = buttons.length - 1; i >= 0; i--) {
      const btn = buttons[i];
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
      const text = normalizeText(btn.innerText || btn.textContent || '');
      if (text.includes(targetNorm) && isActuallyInteractable(btn)) {
        if (hasSiblingReturnTownButton(btn, returnTownNorm)) {
          return btn;
        }
      }
    }
    return null;
  };

  const triggerReplayClick = (el) => {
    if (!replayEnabled) return;
    const now = Date.now();
    if (now - lastReplayClickAt < REPLAY_CLICK_COOLDOWN_MS) return;
    lastReplayClickAt = now;

    const wasSpaceHolding = spaceRunning && isSpaceDown;
    if (wasSpaceHolding) {
      emitUp(KEY_SPECS.SPACE);
    }

    dispatchFullClick(el);
    clickCount += 1;
    updateStatus();

    setTimeout(() => {
      const canvas = document.querySelector('canvas');
      if (canvas) {
        try {
          canvas.focus?.();
        } catch (_) {}
      }
      if (wasSpaceHolding && spaceRunning && spaceEnabled) {
        emitDown(KEY_SPECS.SPACE, false);
      }
    }, 100);
  };

  const scheduleDelayedReplay = () => {
    if (!replayEnabled) return;
    if (pendingReplayUntil > Date.now() || replayDelayTimer !== null) return;

    pendingReplayUntil = Date.now() + REPLAY_DELAY_MS;
    updateStatus();

    replayCountdownInterval = setInterval(() => {
      if (!replayEnabled || pendingReplayUntil <= 0) {
        clearReplayPending();
        updateStatus();
        return;
      }
      if (!findReplayButton()) {
        clearReplayPending();
        updateStatus();
        return;
      }
      updateStatus();
    }, 500);

    replayDelayTimer = setTimeout(() => {
      const btn = findReplayButton();
      clearReplayPending();
      if (replayEnabled && btn) {
        triggerReplayClick(btn);
      }
      updateStatus();
    }, REPLAY_DELAY_MS);
  };

  const scrollTowerContainersDown = (towerBtn) => {
    const scrolledSet = new Set();
    const tryScroll = (el) => {
      if (!el || !(el instanceof Element) || scrolledSet.has(el)) return;
      scrolledSet.add(el);
      if (el.scrollHeight > el.clientHeight + 4) {
        el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + Math.max(300, el.clientHeight * 0.85));
      }
    };

    if (towerBtn) {
      let cur = towerBtn.parentElement;
      for (let i = 0; i < 12 && cur; i++, cur = cur.parentElement) {
        tryScroll(cur);
      }
    }

    document.querySelectorAll('div, section, aside, main').forEach((el) => {
      if (el.scrollHeight > el.clientHeight + 10) {
        const style = window.getComputedStyle(el);
        if (
          style.overflowY === 'auto' ||
          style.overflowY === 'scroll' ||
          el.scrollTop > 0 ||
          el.scrollHeight > el.clientHeight
        ) {
          tryScroll(el);
        }
      }
    });
  };

  const clickTowerChallengeIfPresent = () => {
    let towerEl = findTowerCandidate();
    if (!towerEl) {
      scrollTowerContainersDown(null);
      towerEl = findTowerCandidate();
    }
    if (towerEl) {
      if (!isActuallyInteractable(towerEl)) {
        scrollTowerContainersDown(towerEl);
      }
      dispatchFullClick(towerEl);
      clickedTowerInTown = true;
      return true;
    }
    return false;
  };

  const clearHighestFloorDelay = () => {
    if (highestFloorDelayTimer !== null) {
      clearTimeout(highestFloorDelayTimer);
      highestFloorDelayTimer = null;
    }
    highestFloorReadyAt = 0;
  };

  const clearTownWaitTimer = () => {
    if (townWaitTimer !== null) {
      clearTimeout(townWaitTimer);
      townWaitTimer = null;
    }
    if (townWaitCountdownInterval !== null) {
      clearInterval(townWaitCountdownInterval);
      townWaitCountdownInterval = null;
    }
    townReadyAt = 0;
    clearHighestFloorDelay();
  };

  const clickFloorAndTower = (floorBtn, now = Date.now()) => {
    if (!floorBtn) return false;
    lastTownActionAt = now;
    dispatchFullClick(floorBtn);
    clickedFloorInTown = true;
    clickTowerChallengeIfPresent();
    return true;
  };

  const executeTownClickSteps = () => {
    const now = Date.now();
    if (now - lastTownActionAt < TOWN_CLICK_COOLDOWN_MS) return;

    const floorBtn = findSelectedFloorButton();
    if (floorBtn && !clickedFloorInTown) {
      if (isHighestFloorMode()) {
        if (highestFloorReadyAt > now) return;
        if (highestFloorDelayTimer === null) {
          highestFloorReadyAt = now + HIGHEST_FLOOR_DETECT_DELAY_MS;
          highestFloorDelayTimer = setTimeout(() => {
            highestFloorDelayTimer = null;
            highestFloorReadyAt = 0;
            const latestBtn = findHighestFloorButton();
            if (townAutoPref && isInTown() && latestBtn) {
              clickFloorAndTower(latestBtn, Date.now());
            }
            updateStatus();
          }, HIGHEST_FLOOR_DETECT_DELAY_MS);
          return;
        }
        return;
      }

      clickFloorAndTower(floorBtn, now);
      return;
    }

    clearHighestFloorDelay();

    if (clickTowerChallengeIfPresent()) {
      lastTownActionAt = now;
      return;
    }

    const stationBtn = findStationButton();
    if (stationBtn) {
      lastTownActionAt = now;
      clickedFloorInTown = false;
      dispatchFullClick(stationBtn);
    }
  };

  const scheduleTownEntryDelay = () => {
    if (townReadyAt > Date.now() || townWaitTimer !== null) return;

    townReadyAt = Date.now() + TOWN_ENTRY_DELAY_MS;
    updateStatus();

    townWaitCountdownInterval = setInterval(() => {
      if (!townAutoPref || !isInTown() || townReadyAt <= 0) {
        clearTownWaitTimer();
        updateStatus();
        return;
      }
      updateStatus();
    }, 200);

    townWaitTimer = setTimeout(() => {
      clearTownWaitTimer();
      if (townAutoPref && isInTown()) {
        lastTownActionAt = 0;
        executeTownClickSteps();
      }
      updateStatus();
    }, TOWN_ENTRY_DELAY_MS);
  };

  const ensureScanLoopSpeed = (inTown) => {
    const desiredMs = inTown ? TOWN_SCAN_INTERVAL_MS : DUNGEON_SCAN_INTERVAL_MS;
    if (mainLoopTimer !== null && currentScanIntervalMs === desiredMs) {
      return;
    }
    if (mainLoopTimer !== null) {
      clearInterval(mainLoopTimer);
    }
    currentScanIntervalMs = desiredMs;
    mainLoopTimer = setInterval(runMainLoopTick, desiredMs);
  };

  const stepTownAutomation = () => {
    const inTown = isInTown();
    ensureScanLoopSpeed(inTown);

    if (!inTown) {
      if (wasInTown && clickedTowerInTown && townAutoPref) {
        spaceEnabled = true;
        wasdEnabled = true;
      }
      wasInTown = false;
      clickedFloorInTown = false;
      clickedTowerInTown = false;
      clearTownWaitTimer();
      syncKeyControlsWithTown(false);
      return;
    }

    syncKeyControlsWithTown(true);

    if (!townAutoPref) {
      clearTownWaitTimer();
      wasInTown = true;
      return;
    }

    if (!wasInTown) {
      wasInTown = true;
      clickedFloorInTown = false;
      clickedTowerInTown = false;
      scheduleTownEntryDelay();
      return;
    }

    if (townReadyAt > Date.now() || townWaitTimer !== null) {
      return;
    }

    executeTownClickSteps();
  };

  const runMainLoopTick = () => {
    updateSilverRateHud();
    stepTownAutomation();

    if (replayEnabled) {
      const btn = findReplayButton();
      if (btn) {
        scheduleDelayedReplay();
      } else if (pendingReplayUntil > 0) {
        clearReplayPending();
        updateStatus();
      }
    } else if (pendingReplayUntil > 0) {
      clearReplayPending();
      updateStatus();
    }
  };

  const panel = document.createElement('div');
  panel.style.cssText = [
    'position: fixed',
    'top: 12px',
    'right: 12px',
    'z-index: 2147483647',
    'background: rgba(20, 24, 33, 0.94)',
    'color: #f3f4f6',
    'border: 1px solid rgba(255, 255, 255, 0.16)',
    'border-radius: 10px',
    'padding: 9px 10px',
    'font-family: system-ui, -apple-system, sans-serif',
    'font-size: 12px',
    'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)',
    'user-select: none',
    'min-width: 210px',
    'max-width: 226px'
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 6px',
    'margin-bottom: 7px',
    'cursor: grab',
    'touch-action: none'
  ].join(';');

  const title = document.createElement('span');
  title.textContent = '⠿ 目迷目迷目艮-輔助工具';
  title.style.cssText = 'font-weight: 600; font-size: 13px;';

  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;align-items:center;gap:2px;';

  const minimizeBtn = document.createElement('button');
  minimizeBtn.textContent = '—';
  minimizeBtn.title = '收合/展開';
  minimizeBtn.style.cssText =
    'background:transparent;color:#9ca3af;border:none;cursor:pointer;font-size:14px;line-height:1;padding:0 4px;';

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.title = '停止所有功能、還原碼表並移除';
  closeBtn.style.cssText =
    'background:transparent;color:#9ca3af;border:none;cursor:pointer;font-size:13px;line-height:1;padding:0 4px;';

  controls.append(minimizeBtn, closeBtn);
  header.append(title, controls);

  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const isInteractiveControl = (target) =>
    target === minimizeBtn ||
    target === closeBtn ||
    target === durationInput ||
    target === spaceIntervalInput ||
    target === floorSelect ||
    target === speedSelect ||
    target === erudaBtn;

  const onPointerDown = (e) => {
    if (isInteractiveControl(e.target)) return;
    isDragging = true;
    const rect = panel.getBoundingClientRect();
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    panel.style.right = 'auto';

    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    header.style.cursor = 'grabbing';
    header.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!isDragging) return;
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
    const nextLeft = Math.min(Math.max(0, e.clientX - dragOffsetX), maxLeft);
    const nextTop = Math.min(Math.max(0, e.clientY - dragOffsetY), maxTop);

    panel.style.left = `${nextLeft}px`;
    panel.style.top = `${nextTop}px`;
  };

  const onPointerUp = (e) => {
    if (!isDragging) return;
    isDragging = false;
    header.style.cursor = 'grab';
    header.releasePointerCapture?.(e.pointerId);
  };

  header.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  const body = document.createElement('div');
  body.style.cssText = 'display:flex;flex-direction:column;gap:5px;';

  const btnStyle = [
    'width: 100%',
    'padding: 6px 8px',
    'border: none',
    'border-radius: 6px',
    'font-weight: 600',
    'font-size: 12px',
    'cursor: pointer',
    'text-align: center'
  ].join(';');

  const settingRowStyle = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 6px',
    'background: rgba(31, 41, 55, 0.85)',
    'padding: 5px 7px',
    'border-radius: 6px',
    'border: 1px solid rgba(255, 255, 255, 0.1)'
  ].join(';');

  const numberInputStyle = [
    'width: 72px',
    'padding: 3px 5px',
    'border-radius: 4px',
    'border: 1px solid rgba(255, 255, 255, 0.22)',
    'background: #111827',
    'color: #f9fafb',
    'font-size: 12px',
    'text-align: right',
    'user-select: text'
  ].join(';');

  const selectStyle = [
    'padding: 3px 5px',
    'border-radius: 4px',
    'border: 1px solid rgba(255, 255, 255, 0.22)',
    'background: #111827',
    'color: #f9fafb',
    'font-size: 12px',
    'cursor: pointer'
  ].join(';');

  // --- 碼表變速器區塊 ---
  const speedToggleBtn = document.createElement('button');
  speedToggleBtn.style.cssText = btnStyle;

  const speedRow = document.createElement('div');
  speedRow.style.cssText = settingRowStyle;

  const speedLabel = document.createElement('label');
  speedLabel.textContent = '碼表倍率：';
  speedLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const speedSelect = document.createElement('select');
  speedSelect.style.cssText = selectStyle;
  SPEED_OPTIONS.forEach((val) => {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = `${val}x`;
    if (val === speedMultiplier) opt.selected = true;
    speedSelect.appendChild(opt);
  });

  speedRow.append(speedLabel, speedSelect);

  const renderSpeedState = () => {
    syncClocks();
    lastRawTs = null;
    if (speedEnabled) {
      applySpeedHooks();
      speedToggleBtn.textContent = `碼表變速：${speedMultiplier}x（開啟中）`;
      speedToggleBtn.style.background = '#0ea5e9';
      speedToggleBtn.style.color = '#ffffff';
    } else {
      restoreSpeedOriginals();
      speedToggleBtn.textContent = '碼表變速：已關閉（1x）';
      speedToggleBtn.style.background = '#374151';
      speedToggleBtn.style.color = '#e5e7eb';
    }
  };

  speedToggleBtn.addEventListener('click', () => {
    speedEnabled = !speedEnabled;
    renderSpeedState();
  });

  speedSelect.addEventListener('change', (e) => {
    speedMultiplier = Number(e.target.value) || 1;
    renderSpeedState();
  });

  // --- 進塔與層數區塊 ---
  const townBtn = document.createElement('button');
  townBtn.style.cssText = btnStyle;

  const floorRow = document.createElement('div');
  floorRow.style.cssText = settingRowStyle;

  const floorLabel = document.createElement('label');
  floorLabel.textContent = '起始層數：';
  floorLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const floorSelect = document.createElement('select');
  floorSelect.style.cssText = selectStyle;

  const highestOpt = document.createElement('option');
  highestOpt.value = FLOOR_MODE_HIGHEST;
  highestOpt.textContent = '當前最高層';
  floorSelect.appendChild(highestOpt);

  for (let f = FLOOR_MIN; f <= FLOOR_MAX; f += FLOOR_STEP) {
    const opt = document.createElement('option');
    opt.value = String(f);
    opt.textContent = `第 ${f} 層起`;
    if (f === DEFAULT_FLOOR) {
      opt.selected = true;
    }
    floorSelect.appendChild(opt);
  }

  floorSelect.addEventListener('change', () => {
    floorSelection = floorSelect.value || String(DEFAULT_FLOOR);
    clickedFloorInTown = false;
    clearHighestFloorDelay();
    updateStatus();
  });

  floorRow.append(floorLabel, floorSelect);

  // --- 空白鍵與方向鍵區塊 ---
  const spaceBtn = document.createElement('button');
  spaceBtn.style.cssText = btnStyle;

  const spaceIntervalRow = document.createElement('div');
  spaceIntervalRow.style.cssText = settingRowStyle;

  const spaceIntervalLabel = document.createElement('label');
  spaceIntervalLabel.textContent = '空白間隔 (ms)：';
  spaceIntervalLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const spaceIntervalInput = document.createElement('input');
  spaceIntervalInput.type = 'number';
  spaceIntervalInput.min = String(MIN_SPACE_INTERVAL_MS);
  spaceIntervalInput.step = '50';
  spaceIntervalInput.value = String(spaceIntervalMs);
  spaceIntervalInput.title = '最低 100 毫秒，預設 500 毫秒';
  spaceIntervalInput.style.cssText = numberInputStyle;

  spaceIntervalRow.append(spaceIntervalLabel, spaceIntervalInput);

  const applySpaceInterval = ({ restartIfRunning = false } = {}) => {
    const validMs = sanitizeSpaceIntervalMs(spaceIntervalInput.value);
    spaceIntervalMs = validMs;
    spaceIntervalInput.value = String(validMs);
    updateStatus();
    if (restartIfRunning && spaceRunning && spaceEnabled) {
      startSpaceHold();
    }
  };

  spaceIntervalInput.addEventListener('input', () => {
    const raw = Number(spaceIntervalInput.value);
    if (Number.isFinite(raw) && raw >= MIN_SPACE_INTERVAL_MS) {
      spaceIntervalMs = Math.round(raw);
      updateStatus();
    }
  });

  spaceIntervalInput.addEventListener('change', () => {
    applySpaceInterval({ restartIfRunning: true });
  });

  spaceIntervalInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      applySpaceInterval({ restartIfRunning: true });
      spaceIntervalInput.blur();
    }
  });

  const wasdBtn = document.createElement('button');
  wasdBtn.style.cssText = btnStyle;

  const durationRow = document.createElement('div');
  durationRow.style.cssText = settingRowStyle;

  const durationLabel = document.createElement('label');
  durationLabel.textContent = '單鍵持續 (ms)：';
  durationLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const durationInput = document.createElement('input');
  durationInput.type = 'number';
  durationInput.min = String(MIN_WASD_HOLD_MS);
  durationInput.step = '50';
  durationInput.value = String(stepHoldMs);
  durationInput.title = '最低 500 毫秒';
  durationInput.style.cssText = numberInputStyle;

  durationRow.append(durationLabel, durationInput);

  const applyDuration = ({ restartIfRunning = false } = {}) => {
    const validMs = sanitizeWasdHoldMs(durationInput.value);
    stepHoldMs = validMs;
    durationInput.value = String(validMs);
    updateStatus();
    if (restartIfRunning && wasdRunning && wasdEnabled) {
      startWasdLoop();
    }
  };

  durationInput.addEventListener('input', () => {
    const raw = Number(durationInput.value);
    if (Number.isFinite(raw) && raw >= MIN_WASD_HOLD_MS) {
      stepHoldMs = Math.round(raw);
      updateStatus();
    }
  });

  durationInput.addEventListener('change', () => {
    applyDuration({ restartIfRunning: true });
  });

  durationInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      applyDuration({ restartIfRunning: true });
      durationInput.blur();
    }
  });

  // --- 自動再戰、Eruda 除錯台與狀態 ---
  const replayBtn = document.createElement('button');
  replayBtn.style.cssText = btnStyle;

  const erudaBtn = document.createElement('button');
  erudaBtn.style.cssText = btnStyle;

  const renderErudaButton = () => {
    erudaBtn.disabled = erudaLoading;
    if (erudaLoading) {
      erudaBtn.textContent = 'Eruda：載入中...';
      erudaBtn.style.background = '#374151';
      erudaBtn.style.color = '#e5e7eb';
    } else if (erudaVisible) {
      erudaBtn.textContent = 'Eruda：顯示中（再按隱藏）';
      erudaBtn.style.background = '#0d9488';
      erudaBtn.style.color = '#ffffff';
    } else {
      erudaBtn.textContent = 'Eruda：已隱藏（點擊顯示）';
      erudaBtn.style.background = '#4b5563';
      erudaBtn.style.color = '#f9fafb';
    }
  };

  erudaBtn.addEventListener('click', toggleErudaConsole);

  const statusText = document.createElement('div');
  statusText.style.cssText =
    'font-size:11px;color:#d1d5db;line-height:1.45;margin-top:2px;white-space:pre-line;';

  const updateStatus = () => {
    const inTown = isInTown();
    let locText = '副本（5s 節能）';
    if (inTown) {
      if (townAutoPref && townReadyAt > Date.now()) {
        const remainTownSec = Math.max(0.1, (townReadyAt - Date.now()) / 1000).toFixed(1);
        locText = `主城（${remainTownSec}s 進塔）`;
      } else {
        locText = '主城（1s 掃描）';
      }
    }

    const stepDisplay =
      wasdRunning && wasdEnabled
        ? `${activeWasdKey || WASD_SEQUENCE[wasdIndex % WASD_SEQUENCE.length]} (${(wasdIndex % WASD_SEQUENCE.length) + 1}/${WASD_SEQUENCE.length})`
        : wasdEnabled
          ? '已禁用'
          : '已關閉';

    let replayStateLine = `再戰目標：${REPLAY_TARGET_TEXT}`;
    if (replayEnabled && pendingReplayUntil > 0) {
      const remainSec = Math.max(0.1, (pendingReplayUntil - Date.now()) / 1000).toFixed(1);
      replayStateLine = `結算緩衝：${remainSec}s`;
    }

    statusText.textContent =
      `位置：${locText}\n` +
      `層數：${getTargetFloorLabel()}\n` +
      `空白：${spaceIntervalMs}ms｜\n` +
      `方向：${stepDisplay} (${stepHoldMs}ms)\n` +
      `${replayStateLine}｜再戰：${clickCount}次`;
  };

  const renderButtons = (inTown = isInTown()) => {
    if (townAutoPref) {
      townBtn.textContent = '自動進塔：開啟中';
      townBtn.style.background = '#7c3aed';
      townBtn.style.color = '#ffffff';
    } else {
      townBtn.textContent = '自動進塔：已關閉';
      townBtn.style.background = '#374151';
      townBtn.style.color = '#e5e7eb';
    }

    spaceBtn.disabled = inTown;
    wasdBtn.disabled = inTown;

    if (inTown) {
      spaceBtn.textContent = spaceEnabled ? '空白鍵：已禁用（主城）' : '空白鍵：已關閉（主城）';
      spaceBtn.style.background = '#1f2937';
      spaceBtn.style.color = '#6b7280';
      spaceBtn.style.cursor = 'not-allowed';

      wasdBtn.textContent = wasdEnabled ? '方向鍵：已禁用（主城）' : '方向鍵：已關閉（主城）';
      wasdBtn.style.background = '#1f2937';
      wasdBtn.style.color = '#6b7280';
      wasdBtn.style.cursor = 'not-allowed';
    } else {
      spaceBtn.style.cursor = 'pointer';
      if (spaceEnabled) {
        spaceBtn.textContent = '空白鍵卡鍵：開啟中';
        spaceBtn.style.background = '#16a34a';
        spaceBtn.style.color = '#ffffff';
      } else {
        spaceBtn.textContent = '空白鍵卡鍵：已關閉';
        spaceBtn.style.background = '#374151';
        spaceBtn.style.color = '#e5e7eb';
      }

      wasdBtn.style.cursor = 'pointer';
      if (wasdEnabled) {
        wasdBtn.textContent = '方向序列循環：開啟中';
        wasdBtn.style.background = '#d97706';
        wasdBtn.style.color = '#ffffff';
      } else {
        wasdBtn.textContent = '方向序列循環：已關閉';
        wasdBtn.style.background = '#374151';
        wasdBtn.style.color = '#e5e7eb';
      }
    }

    if (replayEnabled) {
      replayBtn.textContent = '自動再戰偵測：開啟中';
      replayBtn.style.background = '#2563eb';
      replayBtn.style.color = '#ffffff';
    } else {
      replayBtn.textContent = '自動再戰偵測：已暫停';
      replayBtn.style.background = '#374151';
      replayBtn.style.color = '#e5e7eb';
    }

    renderErudaButton();
  };

  townBtn.addEventListener('click', () => {
    townAutoPref = !townAutoPref;
    if (!townAutoPref) {
      clearTownWaitTimer();
    } else if (isInTown()) {
      wasInTown = true;
      clickedFloorInTown = false;
      scheduleTownEntryDelay();
    }
    stepTownAutomation();
    renderButtons(isInTown());
    updateStatus();
  });

  spaceBtn.addEventListener('click', () => {
    if (spaceBtn.disabled) return;
    spaceEnabled = !spaceEnabled;
    if (spaceEnabled) {
      startSpaceHold();
    } else {
      stopSpaceHold();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  wasdBtn.addEventListener('click', () => {
    if (wasdBtn.disabled) return;
    wasdEnabled = !wasdEnabled;
    if (wasdEnabled) {
      startWasdLoop();
    } else {
      stopWasdLoop();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  replayBtn.addEventListener('click', () => {
    replayEnabled = !replayEnabled;
    if (!replayEnabled) {
      clearReplayPending();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  let collapsed = false;
  minimizeBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    body.style.display = collapsed ? 'none' : 'flex';
    header.style.marginBottom = collapsed ? '0' : '7px';
    minimizeBtn.textContent = collapsed ? '+' : '—';
  });

  const cleanup = () => {
    townAutoPref = false;
    spaceEnabled = false;
    wasdEnabled = false;
    replayEnabled = false;
    speedEnabled = false;
    restoreSpeedOriginals();
    clearTownWaitTimer();
    clearReplayPending();
    stopSpaceHold();
    stopWasdLoop();
    destroyErudaConsole();
    if (mainLoopTimer !== null) {
      clearInterval(mainLoopTimer);
      mainLoopTimer = null;
    }
    if (silverRateTimer !== null) {
      clearInterval(silverRateTimer);
      silverRateTimer = null;
    }
    if (window.__silverRateTimer) {
      clearInterval(window.__silverRateTimer);
      window.__silverRateTimer = null;
    }
    const rateEl = document.querySelector('#hud-silver-per-min');
    if (rateEl) {
      rateEl.remove();
    }
    header.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    panel.remove();
    delete window.__survivorAutoBotUI;
    delete window.__survivorSpeedUI;
  };

  closeBtn.addEventListener('click', cleanup);

  body.append(
    speedToggleBtn,
    speedRow,
    townBtn,
    floorRow,
    spaceBtn,
    spaceIntervalRow,
    wasdBtn,
    durationRow,
    replayBtn,
    erudaBtn,
    statusText
  );
  panel.append(header, body);
  document.documentElement.appendChild(panel);

  renderSpeedState();
  updateSilverRateHud();
  stepTownAutomation();
  syncKeyControlsWithTown(isInTown());

  const controllerRef = { remove: cleanup };
  window.__survivorAutoBotUI = controllerRef;
  window.__survivorSpeedUI = controllerRef;

  console.log('已載入整合版自主掛機、碼表變速、每分鐘銀兩與 Eruda 控制台');
})();
