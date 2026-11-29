(() => {
  if (window.__survivorAutoBotUI) {
    window.__survivorAutoBotUI.remove();
  }

  const REPLAY_TARGET_TEXT = '再戰';
  const RETURN_TOWN_TEXT = '返回揚州主城';
  const STATION_BTN_ID = 'btn-town-battle';
  const STATION_BTN_TEXT = '驛站長・出擊';
  const FLOOR_41_TEXT = '第 41 層起';
  const TOWER_BTN_PREFIX = '★ 登塔挑戰【死守雁門關・';

  const WASD_SEQUENCE = ['W', 'A', 'S', 'D', 'W', 'S', 'A', 'W', 'D', 'S'];
  const MIN_HOLD_MS = 500;
  const DEFAULT_HOLD_MS = 1000;
  const REPLAY_DELAY_MS = 5000;
  const TOWN_ACTION_DELAY_MS = 1000;

  const KEY_SPECS = {
    W: { key: 'w', code: 'KeyW', keyCode: 87, which: 87 },
    A: { key: 'a', code: 'KeyA', keyCode: 65, which: 65 },
    S: { key: 's', code: 'KeyS', keyCode: 83, which: 83 },
    D: { key: 'd', code: 'KeyD', keyCode: 68, which: 68 },
    SPACE: { key: ' ', code: 'Space', keyCode: 32, which: 32 }
  };

  let townAutoPref = true;
  let spaceEnabled = true;
  let wasdEnabled = true;
  let replayEnabled = true;

  let spaceRunning = false;
  let wasdRunning = false;

  let stepHoldMs = DEFAULT_HOLD_MS;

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
  let wasInTown = false;
  let clickedTowerInTown = false;
  let lastTownActionAt = 0;

  const normalizeText = (str) =>
    (str || '')
      .replace(/[★•◆\s\n\r]+/g, '')
      .trim();

  const sanitizeHoldMs = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return MIN_HOLD_MS;
    return Math.max(MIN_HOLD_MS, Math.round(num));
  };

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
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) < 0.05) {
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

  const findFloor41Button = () => {
    const targetNorm = normalizeText(FLOOR_41_TEXT);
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
    if (findFloor41Button()) return true;
    if (findTowerCandidate()) return true;
    return false;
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
    }, 60);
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
    }, 60);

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
    if (now - lastReplayClickAt < 1500) return;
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
    }, 250);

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
        if (style.overflowY === 'auto' || style.overflowY === 'scroll' || el.scrollTop > 0 || el.scrollHeight > el.clientHeight) {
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
  };

  const executeTownClickSteps = () => {
    const now = Date.now();
    if (now - lastTownActionAt < 450) return;

    const floorBtn = findFloor41Button();
    if (floorBtn) {
      lastTownActionAt = now;
      dispatchFullClick(floorBtn);
      clickTowerChallengeIfPresent();
      return;
    }

    if (clickTowerChallengeIfPresent()) {
      lastTownActionAt = now;
      return;
    }

    const stationBtn = findStationButton();
    if (stationBtn) {
      lastTownActionAt = now;
      dispatchFullClick(stationBtn);
    }
  };

  const scheduleTownEntryDelay = () => {
    if (townReadyAt > Date.now() || townWaitTimer !== null) return;

    townReadyAt = Date.now() + TOWN_ACTION_DELAY_MS;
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
    }, TOWN_ACTION_DELAY_MS);
  };

  const stepTownAutomation = () => {
    const inTown = isInTown();

    if (!inTown) {
      if (wasInTown && clickedTowerInTown && townAutoPref) {
        spaceEnabled = true;
        wasdEnabled = true;
      }
      wasInTown = false;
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
      clickedTowerInTown = false;
      scheduleTownEntryDelay();
      return;
    }

    if (townReadyAt > Date.now() || townWaitTimer !== null) {
      return;
    }

    executeTownClickSteps();
  };

  const mainLoopTimer = setInterval(() => {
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
  }, 500);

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
    'padding: 10px 12px',
    'font-family: system-ui, -apple-system, sans-serif',
    'font-size: 13px',
    'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)',
    'user-select: none',
    'min-width: 240px'
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 8px',
    'margin-bottom: 8px',
    'cursor: grab',
    'touch-action: none'
  ].join(';');

  const title = document.createElement('span');
  title.textContent = '⠿ 自主掛機控制台';
  title.style.fontWeight = '600';

  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;align-items:center;gap:2px;';

  const minimizeBtn = document.createElement('button');
  minimizeBtn.textContent = '—';
  minimizeBtn.title = '收合/展開';
  minimizeBtn.style.cssText = 'background:transparent;color:#9ca3af;border:none;cursor:pointer;font-size:14px;line-height:1;padding:0 4px;';

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.title = '停止所有掛機功能並移除';
  closeBtn.style.cssText = 'background:transparent;color:#9ca3af;border:none;cursor:pointer;font-size:13px;line-height:1;padding:0 4px;';

  controls.append(minimizeBtn, closeBtn);
  header.append(title, controls);

  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const onPointerDown = (e) => {
    if (e.target === minimizeBtn || e.target === closeBtn || e.target === durationInput) return;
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
  body.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

  const btnStyle = [
    'width: 100%',
    'padding: 7px 10px',
    'border: none',
    'border-radius: 6px',
    'font-weight: 600',
    'cursor: pointer',
    'text-align: center'
  ].join(';');

  const townBtn = document.createElement('button');
  townBtn.style.cssText = btnStyle;

  const spaceBtn = document.createElement('button');
  spaceBtn.style.cssText = btnStyle;

  const wasdBtn = document.createElement('button');
  wasdBtn.style.cssText = btnStyle;

  const durationRow = document.createElement('div');
  durationRow.style.cssText = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 6px',
    'background: rgba(31, 41, 55, 0.85)',
    'padding: 6px 8px',
    'border-radius: 6px',
    'border: 1px solid rgba(255, 255, 255, 0.1)'
  ].join(';');

  const durationLabel = document.createElement('label');
  durationLabel.textContent = '單鍵持續 (ms)：';
  durationLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const durationInput = document.createElement('input');
  durationInput.type = 'number';
  durationInput.min = String(MIN_HOLD_MS);
  durationInput.step = '50';
  durationInput.value = String(stepHoldMs);
  durationInput.title = '最低 500 毫秒';
  durationInput.style.cssText = [
    'width: 84px',
    'padding: 4px 6px',
    'border-radius: 4px',
    'border: 1px solid rgba(255, 255, 255, 0.22)',
    'background: #111827',
    'color: #f9fafb',
    'font-size: 12px',
    'text-align: right',
    'user-select: text'
  ].join(';');

  durationRow.append(durationLabel, durationInput);

  const applyDuration = ({ restartIfRunning = false } = {}) => {
    const validMs = sanitizeHoldMs(durationInput.value);
    stepHoldMs = validMs;
    durationInput.value = String(validMs);
    updateStatus();
    if (restartIfRunning && wasdRunning && wasdEnabled) {
      startWasdLoop();
    }
  };

  durationInput.addEventListener('input', () => {
    const raw = Number(durationInput.value);
    if (Number.isFinite(raw) && raw >= MIN_HOLD_MS) {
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

  const replayBtn = document.createElement('button');
  replayBtn.style.cssText = btnStyle;

  const statusText = document.createElement('div');
  statusText.style.cssText = 'font-size:12px;color:#d1d5db;line-height:1.45;margin-top:2px;white-space:pre-line;';

  const updateStatus = () => {
    const inTown = isInTown();
    let locText = '副本／非主城';
    if (inTown) {
      if (townAutoPref && townReadyAt > Date.now()) {
        const remainTownSec = Math.max(0.1, (townReadyAt - Date.now()) / 1000).toFixed(1);
        locText = `主城（${remainTownSec}s 後進塔）`;
      } else {
        locText = '主城';
      }
    }

    const stepDisplay = wasdRunning && wasdEnabled
      ? `${activeWasdKey || WASD_SEQUENCE[wasdIndex % WASD_SEQUENCE.length]} (${(wasdIndex % WASD_SEQUENCE.length) + 1}/${WASD_SEQUENCE.length})`
      : wasdEnabled
        ? '已禁用'
        : '已關閉';

    let replayStateLine = `再戰目標：${REPLAY_TARGET_TEXT}`;
    if (replayEnabled && pendingReplayUntil > 0) {
      const remainSec = Math.max(0.1, (pendingReplayUntil - Date.now()) / 1000).toFixed(1);
      replayStateLine = `結算存檔緩衝中：${remainSec}s 後點擊`;
    }

    statusText.textContent =
      `目前位置：${locText}\n` +
      `方向序列（${stepHoldMs}ms/鍵）：${stepDisplay}\n` +
      `${replayStateLine}\n` +
      `已自動再戰：${clickCount} 次`;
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
      spaceBtn.textContent = spaceEnabled ? '空白鍵卡鍵：已禁用（主城）' : '空白鍵卡鍵：已關閉（主城）';
      spaceBtn.style.background = '#1f2937';
      spaceBtn.style.color = '#6b7280';
      spaceBtn.style.cursor = 'not-allowed';

      wasdBtn.textContent = wasdEnabled ? '方向序列循環：已禁用（主城）' : '方向序列循環：已關閉（主城）';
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
  };

  townBtn.addEventListener('click', () => {
    townAutoPref = !townAutoPref;
    if (!townAutoPref) {
      clearTownWaitTimer();
    } else if (isInTown()) {
      wasInTown = true;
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
    header.style.marginBottom = collapsed ? '0' : '8px';
    minimizeBtn.textContent = collapsed ? '+' : '—';
  });

  const cleanup = () => {
    townAutoPref = false;
    spaceEnabled = false;
    wasdEnabled = false;
    replayEnabled = false;
    clearTownWaitTimer();
    clearReplayPending();
    stopSpaceHold();
    stopWasdLoop();
    clearInterval(mainLoopTimer);
    header.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    panel.remove();
    delete window.__survivorAutoBotUI;
  };

  closeBtn.addEventListener('click', cleanup);

  body.append(townBtn, spaceBtn, wasdBtn, durationRow, replayBtn, statusText);
  panel.append(header, body);
  document.documentElement.appendChild(panel);

  stepTownAutomation();
  syncKeyControlsWithTown(isInTown());

  window.__survivorAutoBotUI = {
    remove: cleanup
  };

  console.log('已載入自主掛機控制台（需同層存在「返回揚州主城」按鈕才會觸發再戰）');
})();
