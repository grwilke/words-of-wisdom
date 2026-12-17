// Words of Wisdom — Zero-dependency phone controller v1.1.0 (ES module).
// Exports pure helpers for Node.js unit testing and boots UI when document exists.

export const AVATARS = [
  { id: 'owl', emoji: '🦉' },
  { id: 'fox', emoji: '🦊' },
  { id: 'octopus', emoji: '🐙' },
  { id: 'cat', emoji: '🐱' },
  { id: 'frog', emoji: '🐸' },
  { id: 'dragon', emoji: '🐉' },
  { id: 'penguin', emoji: '🐧' },
  { id: 'peacock', emoji: '🦚' },
  { id: 'bear', emoji: '🐻' },
  { id: 'turtle', emoji: '🐢' },
  { id: 'bee', emoji: '🐝' },
  { id: 'flamingo', emoji: '🦩' },
];

export const REACTIONS = ['🔥', '😂', '🤔', '👏', '🤯', '🦉'];

export function stemWord(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return w;
  const suffixes = ['iness', 'ingly', 'edly', 'ment', 'ness', 'tion', 'sion', 'able', 'ible', 'less', 'ful', 'ing', 'ies', 'ied', 'ers', 'est', 'ly', 'ed', 'es', 's'];
  for (const s of suffixes) {
    if (w.endsWith(s) && w.length - s.length >= 3) {
      let base = w.slice(0, -s.length);
      if (s === 'ies' || s === 'ied' || s === 'iness') base += 'y';
      return base;
    }
  }
  return w;
}

/** Client-side live metaphor check matching core MetaphorValidator for instant typing feedback. */
export function evaluateDraft(text, forbiddenRoots = [], strictGuard = true) {
  const trimmed = (text || '').trim();
  const emojiMatches = trimmed.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
  if (emojiMatches.length >= 3 && trimmed.length <= 180) {
    return { ok: true, message: 'Emoji metaphor! Ready to cast ✨', hits: [] };
  }
  const words = trimmed.match(/[A-Za-z']+/g) || [];
  if (trimmed.length < 12 || words.length < 3) {
    return { ok: false, message: 'Write at least 3 words (or 3+ emojis!)', hits: [] };
  }
  if (trimmed.length > 180) {
    return { ok: false, message: 'Keep it under 180 characters for TV readability', hits: [] };
  }
  if (!strictGuard || forbiddenRoots.length === 0) {
    return { ok: true, message: 'Looks poetic! Ready to cast ✨', hits: [] };
  }
  const forbiddenStems = forbiddenRoots.map((r) => ({ word: r, stem: stemWord(r) }));
  const draftStems = new Set(words.map((w) => stemWord(w.replace(/'/g, ''))));
  const hits = forbiddenStems
    .filter(({ stem }) => draftStems.has(stem))
    .map(({ word }) => word);
  if (hits.length > 0) {
    return {
      ok: false,
      message: `Swap out literal word${hits.length > 1 ? 's' : ''}: ${hits.join(', ')}`,
      hits,
    };
  }
  return { ok: true, message: 'Brilliant metaphor! Ready to cast ✨', hits: [] };
}

export function formatSeconds(ms) {
  const sec = Math.max(0, Math.ceil((ms || 0) / 1000));
  return `${sec}s`;
}

export function wsUrlForLocation(loc) {
  const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${loc.host}/ws`;
}

/**
 * Two-tap confirmation state transition.
 * Returns { confirmed: false, armedUntilMs: nowMs + windowMs } on initial or expired tap,
 * and { confirmed: true, armedUntilMs: 0 } on second tap within windowMs.
 */
export function advanceTwoTap(armedUntilMs, nowMs, windowMs = 3500) {
  const armed = Number.isFinite(armedUntilMs) ? armedUntilMs : 0;
  const t = Number.isFinite(nowMs) ? nowMs : 0;
  const w = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 0;
  if (armed > 0 && t < armed) {
    return { confirmed: true, armedUntilMs: 0 };
  }
  return { confirmed: false, armedUntilMs: t + w };
}

/**
 * Two-tap End Game confirmation state transition.
 * Returns { confirmed: false, armedUntilMs: nowMs + windowMs } on initial or expired tap,
 * and { confirmed: true, armedUntilMs: 0 } on second tap within windowMs.
 */
export function advanceEndGameTap(prevState, nowMs, windowMs = 3500) {
  return advanceTwoTap(prevState?.armedUntilMs, nowMs, windowMs);
}

/**
 * Prevents accidental tap-through immediately after a phase/view transition.
 */
export function isViewTapGuarded(viewShownAtMs, nowMs, guardMs = 400) {
  if (
    !Number.isFinite(viewShownAtMs) ||
    viewShownAtMs <= 0 ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(guardMs) ||
    guardMs <= 0
  ) {
    return false;
  }
  const elapsed = nowMs - viewShownAtMs;
  return elapsed >= 0 && elapsed < guardMs;
}

// ---- Browser Runtime ----
if (typeof document !== 'undefined') {
  const STORAGE_KEY = 'wow_player_token';
  const STORAGE_NAME = 'wow_player_name';

  let socket = null;
  let state = null;
  let isConnected = false;
  let selectedAvatar = AVATARS[0].id;
  let wildcardAccepted = false;
  let doubleDownArmed = false;
  let optimisticVoteId = null;
  let submittingMetaphor = false;
  let activeViewId = 'view-join';
  let viewShownAtMs = 0;
  let endGameTapState = { armedUntilMs: 0 };
  let endGameArmTimer = null;
  let panicArmedUntilMs = 0;
  let panicArmTimer = null;
  let swapArmedUntilMs = 0;
  let swapArmTimer = null;
  let wakeLockSentinel = null;
  let wakeLockInFlight = null;
  let countdownAnchorMs = 0;
  let countdownAt = Date.now();
  let lastTurnKey = '';
  let typingThrottle = 0;
  let reconnectTimer = null;

  const $ = (id) => document.getElementById(id);
  const views = ['view-join', 'view-lobby', 'view-sage-write', 'view-wait-write', 'view-guess', 'view-reveal', 'view-podium'];

  function resetEndGameArm() {
    clearTimeout(endGameArmTimer);
    endGameArmTimer = null;
    endGameTapState = { armedUntilMs: 0 };
    const btn = $('btn-end-early');
    if (btn) {
      btn.classList.remove('armed');
      btn.textContent = 'End Game';
    }
  }

  function resetPanicArm() {
    clearTimeout(panicArmTimer);
    panicArmTimer = null;
    panicArmedUntilMs = 0;
    const btn = $('btn-panic-draft');
    if (btn) {
      btn.classList.remove('armed');
      btn.textContent = '🎲 Panic Draft';
    }
  }

  function resetSwapArm() {
    clearTimeout(swapArmTimer);
    swapArmTimer = null;
    swapArmedUntilMs = 0;
    const btn = $('btn-reroll');
    if (btn) {
      btn.classList.remove('armed');
      const left = state?.rerollsLeft || 0;
      btn.textContent = left > 0 ? `🎲 Swap Secret Lesson (${left} left)` : '🎲 Lesson Already Swapped';
    }
  }

  function setSecretVeiled(veiled) {
    const scrollEl = $('secret-scroll');
    const hintEl = $('scroll-veil-hint');
    if (!scrollEl) return;
    scrollEl.classList.toggle('veiled', !!veiled);
    scrollEl.setAttribute('aria-pressed', String(!!veiled));
    if (hintEl) hintEl.textContent = veiled ? ' · Tap to peek' : ' · Tap to hide';
  }

  function resetAllArmedButtons() {
    resetEndGameArm();
    resetPanicArm();
    resetSwapArm();
  }

  function updateWaitArcadeState() {
    if (typeof syncWaitArcade !== 'function') return;
    const waitView = $('view-wait-write');
    const drawer = $('wait-activities-drawer');
    const isWaitVisible = activeViewId === 'view-wait-write' && Boolean(waitView && !waitView.hidden);
    const isDrawerOpen = Boolean(drawer && drawer.open);
    const isPageVisible = document.visibilityState === 'visible';
    syncWaitArcade(isWaitVisible && isDrawerOpen && isPageVisible);
  }

  function showView(id) {
    if (id !== activeViewId) {
      activeViewId = id;
      viewShownAtMs = Date.now();
      resetAllArmedButtons();
      const hostOptions = $('reveal-host-options');
      if (hostOptions) hostOptions.open = false;
    }
    for (const v of views) {
      const el = $(v);
      if (el) el.hidden = v !== id;
    }
    updateWaitArcadeState();
  }

  function showToast(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function vibrate(pattern) {
    try { navigator.vibrate?.(pattern); } catch {}
  }

  function syncInteractiveControls() {
    const offline = !isConnected;
    const gameplayIds = [
      'btn-add-bot', 'btn-rm-bot', 'toggle-strict', 'btn-panic-draft',
      'btn-double-down', 'btn-applause', 'btn-next', 'btn-end-early',
      'btn-play-again', 'btn-silly-idea', 'btn-submit-silly',
    ];
    for (const id of gameplayIds) {
      const el = $(id);
      if (el) el.disabled = offline;
    }
    const startBtn = $('btn-start');
    if (startBtn) startBtn.disabled = offline || !state?.canStart;

    const rerollBtn = $('btn-reroll');
    if (rerollBtn) rerollBtn.disabled = offline || (state?.rerollsLeft || 0) <= 0;

    const submitBtn = $('btn-submit-metaphor');
    if (submitBtn) submitBtn.disabled = offline || submittingMetaphor;

    document.querySelectorAll('.seg, .react-btn').forEach((btn) => {
      btn.disabled = offline;
    });

    const optList = $('options-list');
    if (optList) {
      const voteLocked = Boolean(optimisticVoteId || state?.myChoiceId);
      optList.querySelectorAll('.option-btn').forEach((btn) => {
        btn.disabled = offline || voteLocked;
      });
    }
  }

  function setConnected(connected) {
    isConnected = !!connected;
    const banner = $('offline-banner');
    if (banner) banner.hidden = isConnected;
    syncInteractiveControls();
  }

  function send(obj) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(obj));
      return true;
    }
    setConnected(false);
    showToast('Reconnecting to TV…');
    return false;
  }

  async function acquireWakeLock() {
    if (typeof navigator === 'undefined' || !navigator.wakeLock) return;
    if (document.visibilityState !== 'visible') return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    if (wakeLockInFlight) return wakeLockInFlight;

    wakeLockInFlight = navigator.wakeLock.request('screen')
      .then((sentinel) => {
        if (document.visibilityState !== 'visible') {
          sentinel.release?.().catch(() => {});
          return;
        }
        wakeLockSentinel = sentinel;
        sentinel.addEventListener?.('release', () => {
          if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
        }, { once: true });
      })
      .catch(() => {})
      .finally(() => {
        wakeLockInFlight = null;
      });
    return wakeLockInFlight;
  }

  function initAvatarPicker() {
    const grid = $('avatar-grid');
    grid.innerHTML = '';
    AVATARS.forEach((av, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-choice' + (idx === 0 ? ' selected' : '');
      btn.textContent = av.emoji;
      btn.dataset.avatarId = av.id;
      btn.addEventListener('click', () => {
        selectedAvatar = av.id;
        grid.querySelectorAll('.avatar-choice').forEach((b) => b.classList.toggle('selected', b === btn));
      });
      grid.appendChild(btn);
    });
    const savedName = localStorage.getItem(STORAGE_NAME);
    if (savedName) $('player-name').value = savedName;
  }

  function initReactionBars() {
    document.querySelectorAll('[data-react-bar]').forEach((bar) => {
      bar.innerHTML = '';
      REACTIONS.forEach((emoji) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'react-btn';
        btn.textContent = emoji;
        btn.addEventListener('click', () => {
          vibrate(15);
          send({ t: 'react', emoji });
        });
        bar.appendChild(btn);
      });
    });
  }

  function connect() {
    clearTimeout(reconnectTimer);
    $('conn-status').textContent = 'Connecting to TV…';
    const ws = new WebSocket(wsUrlForLocation(window.location));
    socket = ws;

    ws.addEventListener('open', () => {
      setConnected(true);
      $('conn-status').textContent = 'Connected to TV ✓';
      const token = localStorage.getItem(STORAGE_KEY);
      if (token) {
        send({ t: 'join', name: localStorage.getItem(STORAGE_NAME) || 'Player', token, avatarId: selectedAvatar });
      }
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === 'joined') {
        localStorage.setItem(STORAGE_KEY, msg.token);
        $('join-error').hidden = true;
        vibrate(25);
      } else if (msg.t === 'state') {
        state = msg;
        countdownAnchorMs = msg.remainingMs || 0;
        countdownAt = Date.now();
        renderState(msg);
      } else if (msg.t === 'metaphor_rejected') {
        submittingMetaphor = false;
        syncInteractiveControls();
        $('metaphor-error').textContent = msg.reason || 'Try making it more metaphorical!';
        $('metaphor-error').hidden = false;
        vibrate([30, 40, 30]);
      } else if (msg.t === 'error') {
        optimisticVoteId = null;
        submittingMetaphor = false;
        if (msg.code === 'bad_token') {
          localStorage.removeItem(STORAGE_KEY);
          showView('view-join');
          $('topbar').hidden = true;
        } else {
          const text = msg.message || msg.code || 'Action could not be completed';
          if (!$('view-join').hidden) {
            $('join-error').textContent = text;
            $('join-error').hidden = false;
          } else {
            showToast(text);
          }
        }
        if (state) renderState(state);
        else syncInteractiveControls();
      }
    });

    ws.addEventListener('close', () => {
      setConnected(false);
      $('conn-status').textContent = 'Reconnecting to TV…';
      reconnectTimer = setTimeout(connect, 1500);
    });
  }

  function syncWildcardUi(wc) {
    const card = $('wildcard-card');
    if (!wc) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    $('wildcard-emoji').textContent = wc.emoji;
    $('wildcard-title').textContent = `${wc.title} (+40 Style Bonus)`;
    $('wildcard-prompt').textContent = wc.prompt;
    card.classList.toggle('accepted', wildcardAccepted);
    $('wildcard-badge').textContent = wildcardAccepted ? 'ON +40' : 'OPTIONAL';
  }

  function syncDoubleDownUi() {
    const btn = $('btn-double-down');
    btn.classList.toggle('armed', doubleDownArmed);
    $('double-down-label').textContent = doubleDownArmed
      ? 'GOLDEN OWL ARMED! Tap your answer for 2× PTS!'
      : 'Activate Golden Owl 2× Bet (1 left · −50 if wrong)';
  }

  function renderState(s) {
    $('topbar').hidden = false;
    $('me-avatar').textContent = s.you.avatar.emoji;
    $('me-name').textContent = s.you.name + (s.you.isHost ? ' 👑' : '');
    const badges = [`Rank #${s.you.rank}`];
    if (s.you.streak >= 2) badges.push(`🔥${s.you.streak}`);
    if (s.doubleDownAvailable) badges.push('🦉2×');
    $('me-sub').textContent = badges.join(' · ');
    $('me-score').textContent = String(s.you.score);

    const revealHostOptions = $('reveal-host-options');
    if (revealHostOptions) {
      const showHostMenu = Boolean(s.you?.isHost && s.phase === 'REVEAL');
      if (revealHostOptions.hidden !== !showHostMenu) {
        revealHostOptions.hidden = !showHostMenu;
      }
      if (!showHostMenu && revealHostOptions.open) {
        revealHostOptions.open = false;
        resetEndGameArm();
      }
    }

    const turnKey = `${s.phase}:${s.cycleNumber}:${s.turnNumber}:${s.secretLesson || ''}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      doubleDownArmed = false;
      optimisticVoteId = null;
      submittingMetaphor = false;
      resetAllArmedButtons();
      if (s.phase === 'WRITING' && s.secretLesson) {
        $('metaphor-input').value = '';
        $('metaphor-error').hidden = true;
        $('sparks-list').hidden = true;
        wildcardAccepted = false;
        setSecretVeiled(false);
      }
      if (s.phase === 'WRITING' && $('silly-input')) {
        $('silly-input').value = '';
      }
    }
    if (s.myChoiceId) {
      optimisticVoteId = null;
    }

    if (s.phase === 'LOBBY') {
      showView('view-lobby');
      $('lobby-room').textContent = s.roomCode;
      $('lobby-players').innerHTML = s.players.map((p) =>
        `<span class="p-chip ${p.connected ? '' : 'offline'}">${p.avatar.emoji} ${escapeHtml(p.name)}${p.isHost ? ' 👑' : ''}${p.isBot ? ' 🤖' : ''}</span>`
      ).join('');
      const hostPanel = $('host-panel');
      hostPanel.hidden = !s.you.isHost;
      if (s.you.isHost) {
        syncSeg('mode', s.config.mode);
        syncSeg('pack', s.config.pack);
        syncSeg('length', s.config.length);
        syncSeg('optionCount', String(s.config.optionCount));
        syncSeg('writeSeconds', String(s.config.writeSeconds));
        const strictBtn = $('toggle-strict');
        strictBtn.textContent = s.config.strictMetaphorGuard ? 'ON' : 'OFF';
        strictBtn.classList.toggle('on', !!s.config.strictMetaphorGuard);
        $('btn-start').disabled = !isConnected || !s.canStart;
        $('start-hint').textContent = s.startHint || `${s.players.length} players ready to play!`;
      }
      syncInteractiveControls();
      return;
    }

    if (s.phase === 'WRITING') {
      const canWriteNow = !!s.secretLesson && !s.hasSubmittedSprintMetaphor;
      if (canWriteNow) {
        showView('view-sage-write');
        const multTag = s.roundMultiplier === 2 ? ' · 🔥 2× PTS' : '';
        $('sage-write-kicker').textContent = s.isSimultaneousWriting
          ? `⚡ PARTY SPRINT · WRITE NOW${multTag}`
          : `🪶 YOUR TURN AS SAGE${multTag}`;
        $('sage-theme').textContent = s.currentTheme || 'Wisdom';
        $('secret-lesson').textContent = s.secretLesson || '';

        // Competing decoy preview!
        const decoys = s.decoyPreview || [];
        $('decoy-watch-box').hidden = decoys.length === 0;
        $('decoy-watch-list').innerHTML = decoys.map((d) => `<li>${escapeHtml(d)}</li>`).join('');

        // Wildcard World offer
        syncWildcardUi(s.offeredWildcard);

        const fBar = $('forbidden-bar');
        const roots = s.forbiddenRoots || [];
        fBar.hidden = !s.config.strictMetaphorGuard || roots.length === 0;
        $('forbidden-list').innerHTML = roots.map((w) => `<span class="forbidden-tag" data-word="${escapeHtml(w)}">${escapeHtml(w)}</span>`).join('');
        $('sparks-list').innerHTML = (s.secretSparks || []).map((sp) => `<span class="spark-chip">✨ ${escapeHtml(sp)}</span>`).join('');
        const rerollBtn = $('btn-reroll');
        const rerollsLeft = s.rerollsLeft || 0;
        rerollBtn.disabled = !isConnected || rerollsLeft <= 0;
        if (rerollsLeft <= 0) {
          resetSwapArm();
        } else if (Date.now() >= swapArmedUntilMs) {
          rerollBtn.classList.remove('armed');
          rerollBtn.textContent = `🎲 Swap Secret Lesson (${rerollsLeft} left)`;
        }
        updateDraftFeedback();
      } else {
        showView('view-wait-write');
        if (s.isSimultaneousWriting && s.hasSubmittedSprintMetaphor) {
          $('wait-chip').textContent = '✨ SCROLL SEALED';
          $('wait-orb').textContent = '📜';
          $('wait-sage-title').textContent = 'Your metaphor is locked in!';
          $('wait-sub').textContent = 'Waiting for the remaining writers to finish… toss reactions onto the TV!';
        } else {
          $('wait-chip').textContent = `ROUND ${s.turnNumber}/${s.totalTurns}`;
          $('wait-orb').textContent = '🪶';
          $('wait-sage-title').textContent = `${s.sageAvatar?.emoji || '🪶'} ${s.sageName || 'Sage'} is crafting a metaphor…`;
          $('wait-sub').textContent = 'Write a silly proverb or play Owl Tapper while you wait!';
        }
        $('silly-prompt-hint').textContent = `Prompt: ${s.sillyProverbPrompt || 'Write a ridiculous proverb!'}`;
        const hasSentSilly = !!s.mySillyProverb;
        $('silly-form').hidden = hasSentSilly;
        $('silly-sent-box').hidden = !hasSentSilly;
        if (hasSentSilly) $('my-silly-preview').textContent = `“${s.mySillyProverb}”`;
      }
      syncInteractiveControls();
      updateTimers();
      return;
    }

    if (s.phase === 'GUESSING' || s.phase === 'TIE_BREAKER') {
      showView('view-guess');
      const isTb = s.phase === 'TIE_BREAKER';
      $('guess-kicker').textContent = isTb ? '⚡ SUDDEN DEATH TIE-BREAKER' : `ROUND ${s.turnNumber}/${s.totalTurns} · DECODE THE METAPHOR`;

      const bonusPills = [];
      if (!isTb && s.roundMultiplier === 2) bonusPills.push('<span class="bonus-pill fire">🔥 2× FINAL ROUND</span>');
      if (s.activeWildcard) bonusPills.push(`<span class="bonus-pill">${s.activeWildcard.emoji} Wildcard: ${escapeHtml(s.activeWildcard.title)}</span>`);
      const bonusRow = $('guess-bonuses');
      bonusRow.hidden = bonusPills.length === 0;
      bonusRow.innerHTML = bonusPills.join('');

      $('guess-metaphor').textContent = `“${s.metaphorText || ''}”`;
      $('guess-author').textContent = isTb ? '— Golden Duel Bonus Metaphor' : `— ${s.sageAvatar?.emoji || ''} ${s.sageName || 'Sage'}`;

      const cannotVote = (!isTb && s.isSage) || (isTb && !s.isTieBreakerContender);
      $('guess-sage-notice').hidden = !cannotVote;
      if (isTb && !s.isTieBreakerContender) {
        $('guess-sage-notice').querySelector('h3').textContent = 'Sudden Death Duel!';
        $('guess-sage-notice').querySelector('p').textContent = 'Watch the tied leaders race to decode the final wisdom!';
      } else {
        $('guess-sage-notice').querySelector('h3').textContent = 'You are the Sage!';
        $('guess-sage-notice').querySelector('p').textContent = 'Root for your friends to decode your metaphor — you earn points for every right guess!';
      }

      const effectiveChoiceId = s.myChoiceId || optimisticVoteId;
      const serverLocked = !cannotVote && !!s.myChoiceId;
      const localLocked = !cannotVote && !s.myChoiceId && !!optimisticVoteId;
      const locked = serverLocked || localLocked;
      $('guess-locked-notice').hidden = !locked;
      if (locked) {
        const chosen = (s.options || []).find((o) => o.id === effectiveChoiceId);
        const dd = (s.myDoubleDownActive || (localLocked && doubleDownArmed)) ? ' (🦉 2× ALL IN!)' : '';
        $('locked-choice-text').textContent = chosen
          ? `You picked ${chosen.id}${dd}: “${chosen.text}”`
          : 'Choice locked!';
      }

      const canDoubleDown = !isTb && !cannotVote && !locked && !!s.doubleDownAvailable;
      $('btn-double-down').hidden = !canDoubleDown;
      if (canDoubleDown) syncDoubleDownUi();

      const list = $('options-list');
      list.hidden = cannotVote || locked;
      if (!list.hidden) {
        list.innerHTML = '';
        (s.options || []).forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          const isPicked = opt.id === optimisticVoteId;
          btn.className = `option-btn opt-${opt.id}${isPicked ? ' optimistic-locked' : ''}`;
          btn.disabled = !isConnected || localLocked;
          btn.innerHTML = `<span class="opt-badge">${escapeHtml(opt.id)}</span><span>${escapeHtml(opt.text)}</span>`;
          btn.addEventListener('click', () => {
            if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
            if (optimisticVoteId || state?.myChoiceId) return;
            const armed = doubleDownArmed;
            if (!send({ t: 'vote', optionId: opt.id, doubleDown: armed })) return;
            optimisticVoteId = opt.id;
            doubleDownArmed = false;
            vibrate(armed ? [35, 30, 50] : 30);
            list.hidden = true;
            $('btn-double-down').hidden = true;
            $('guess-locked-notice').hidden = false;
            $('locked-choice-text').textContent = `You picked ${opt.id}${armed ? ' (🦉 2× ALL IN!)' : ''}: “${opt.text}”`;
            $('guess-react-dock').hidden = false;
          });
          list.appendChild(btn);
        });
      }

      $('guess-react-dock').hidden = !(cannotVote || locked);
      syncInteractiveControls();
      updateTimers();
      return;
    }

    if (s.phase === 'REVEAL') {
      showView('view-reveal');
      const d = s.myDelta;
      const earned = d ? d.pointsEarned : 0;
      if (s.isSage) {
        $('reveal-icon').textContent = earned > 0 ? '🪶' : '🌫️';
        $('reveal-title').textContent = earned >= 180 ? 'Master Sage!' : (earned > 0 ? 'Clever Metaphor!' : 'Too Mysterious!');
      } else if (d && d.wasCorrect) {
        $('reveal-icon').textContent = d.usedDoubleDown ? '🦉' : '🎉';
        $('reveal-title').textContent = d.usedDoubleDown ? 'GOLDEN OWL 2× HIT!' : 'Wisdom Decoded!';
      } else {
        $('reveal-icon').textContent = d?.usedDoubleDown ? '💥' : '🎭';
        $('reveal-title').textContent = d?.usedDoubleDown ? 'Golden Owl Bust!' : 'Fooled by a Decoy!';
      }
      $('reveal-points').textContent = earned > 0 ? `+${earned} PTS` : (earned < 0 ? `${earned} PTS` : '+0 PTS');
      const parts = [];
      if (d?.basePoints) parts.push(`Base +${d.basePoints}`);
      if (d?.speedBonus) parts.push(`Speed +${d.speedBonus}`);
      if (d?.streakBonus) parts.push(`Streak +${d.streakBonus}`);
      if (d?.clarityBonus) parts.push(`Clarity +${d.clarityBonus}`);
      if (d?.wildcardBonus) parts.push(`Wildcard +${d.wildcardBonus}`);
      if (d?.applauseBonus) parts.push(`Poet's Star +${d.applauseBonus}`);
      if (d?.usedDoubleDown) parts.push(d.wasCorrect ? '🦉 2× Bet!' : '🦉 −50 Bust');
      if (d?.multiplier && d.multiplier > 1) parts.push(`🔥 ${d.multiplier}× Final Round`);
      $('reveal-breakdown').textContent = parts.join(' · ') || 'Next round awaits!';
      $('reveal-truth').textContent = s.originalLesson || '';

      const canApplaud = !s.isSage && !s.hasApplauded;
      $('btn-applause').hidden = !canApplaud;
      $('applause-sent').hidden = !(!s.isSage && s.hasApplauded);

      const spList = s.sillyProverbs || [];
      const spBox = $('reveal-silly-box');
      if (spList.length > 0) {
        spBox.hidden = false;
        const alreadyVoted = spList.some((p) => p.votedByMe);
        const canVoteAny = !alreadyVoted && spList.some((p) => !p.isMine);
        $('reveal-silly-status').textContent = alreadyVoted
          ? 'Authors revealed!'
          : (canVoteAny ? 'Pick the funniest (blind!)' : 'Waiting for others to rate');
        $('reveal-silly-list').innerHTML = spList.map((p) => {
          const disabled = alreadyVoted || p.isMine;
          const cls = `silly-vote-card ${p.votedByMe ? 'picked' : ''} ${p.isMine ? 'mine' : ''}`;
          const meta = p.authorName
            ? `<div class="silly-vote-meta"><span>${p.authorAvatar?.emoji || '🤪'} ${escapeHtml(p.authorName)}</span><span>${p.votes} vote${p.votes === 1 ? '' : 's'}</span></div>`
            : (p.isMine ? '<div class="silly-vote-meta"><span>Your proverb (hidden from you)</span><span></span></div>' : '');
          return `<button type="button" class="${cls}" data-sp-id="${escapeHtml(p.id)}" ${disabled ? 'disabled' : ''}>“${escapeHtml(p.text)}”${meta}</button>`;
        }).join('');
        $('reveal-silly-list').querySelectorAll('[data-sp-id]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
            vibrate(20);
            send({ t: 'vote_silly_proverb', proverbId: btn.dataset.spId });
          });
        });
      } else {
        spBox.hidden = true;
      }

      $('reveal-host-footer').hidden = !Boolean(s.you?.isHost);
      syncInteractiveControls();
      return;
    }

    if (s.phase === 'PODIUM') {
      showView('view-podium');
      const winner = s.players[0];
      $('podium-headline').textContent = winner ? `${winner.avatar.emoji} ${winner.name} Wins!` : 'Grand Finale!';
      $('final-standings').innerHTML = s.players.map((p) =>
        `<div class="standing-row ${p.rank === 1 ? 'top1' : ''}">
          <span><strong>#${p.rank}</strong> ${p.avatar.emoji} ${escapeHtml(p.name)}</span>
          <strong>${p.score} pts</strong>
        </div>`
      ).join('');
      $('podium-host-footer').hidden = !s.you.isHost;
      syncInteractiveControls();
    }
  }

  function syncSeg(setting, value) {
    document.querySelectorAll(`.seg-group[data-setting="${setting}"] .seg`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.val === value);
    });
  }

  function updateDraftFeedback() {
    if (!state) return;
    const text = $('metaphor-input').value;
    $('char-count').textContent = `${text.length} / 180`;
    const check = evaluateDraft(text, state.forbiddenRoots || [], state.config.strictMetaphorGuard);
    const gm = $('guard-msg');
    gm.textContent = check.message;
    gm.className = 'guard-msg ' + (check.ok ? 'ok' : (text.trim().length > 0 ? 'bad' : ''));
    const hitSet = new Set(check.hits);
    document.querySelectorAll('.forbidden-tag').forEach((tag) => {
      tag.classList.toggle('hit', hitSet.has(tag.dataset.word));
    });
  }

  function updateTimers() {
    if (!state) return;
    const elapsed = Date.now() - countdownAt;
    const left = Math.max(0, countdownAnchorMs - elapsed);
    const formatted = formatSeconds(left);
    const urgent = left > 0 && left <= 10_000;
    ['write-timer', 'wait-timer', 'guess-timer'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.textContent = formatted;
        el.classList.toggle('urgent', urgent);
      }
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Event bindings
  initAvatarPicker();
  initReactionBars();
  syncInteractiveControls();
  connect();
  acquireWakeLock();
  setInterval(updateTimers, 250);

  $('wait-activities-drawer')?.addEventListener('toggle', updateWaitArcadeState);
  $('sage-helpers-drawer')?.addEventListener('toggle', (e) => {
    if (!e.currentTarget.open) {
      resetPanicArm();
      resetSwapArm();
    }
  });
  $('reveal-host-options')?.addEventListener('toggle', (e) => {
    if (!e.currentTarget.open) resetEndGameArm();
  });
  document.addEventListener('pointerdown', (e) => {
    const hostMenu = $('reveal-host-options');
    if (hostMenu?.open && !hostMenu.contains(e.target)) {
      hostMenu.open = false;
    }
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    const hostMenu = $('reveal-host-options');
    if (e.key === 'Escape' && hostMenu?.open) {
      hostMenu.open = false;
    }
  });
  const secretScrollEl = $('secret-scroll');
  if (secretScrollEl) {
    const toggleVeil = () => setSecretVeiled(!secretScrollEl.classList.contains('veiled'));
    secretScrollEl.addEventListener('click', toggleVeil);
    secretScrollEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleVeil();
      }
    });
  }

  // Reconnect & re-acquire wake lock when returning to foreground
  document.addEventListener('visibilitychange', () => {
    updateWaitArcadeState();
    if (document.visibilityState === 'visible') {
      acquireWakeLock();
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        connect();
      }
    }
  });
  document.addEventListener('pointerdown', () => {
    if (!wakeLockSentinel) acquireWakeLock();
  }, { passive: true });

  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('player-name').value.trim();
    if (!name) return;
    localStorage.setItem(STORAGE_NAME, name);
    send({ t: 'join', name, token: null, avatarId: selectedAvatar });
  });

  document.querySelectorAll('.seg-group').forEach((grp) => {
    grp.addEventListener('click', (e) => {
      if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
      const btn = e.target.closest('.seg');
      if (!btn || !state?.you?.isHost) return;
      const setting = grp.dataset.setting;
      const val = btn.dataset.val;
      const payload = { t: 'config' };
      payload[setting] = ['length', 'mode', 'pack'].includes(setting) ? val : Number(val);
      send(payload);
    });
  });

  $('toggle-strict').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    if (!state?.you?.isHost) return;
    send({ t: 'config', strictMetaphorGuard: !state.config.strictMetaphorGuard });
  });
  $('btn-add-bot').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    send({ t: 'add_bot' });
  });
  $('btn-rm-bot').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    send({ t: 'remove_bot' });
  });
  $('btn-start').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    send({ t: 'start' });
  });

  $('wildcard-card').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    wildcardAccepted = !wildcardAccepted;
    vibrate(20);
    syncWildcardUi(state?.offeredWildcard);
  });

  $('btn-double-down').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    doubleDownArmed = !doubleDownArmed;
    vibrate(25);
    syncDoubleDownUi();
  });

  $('metaphor-input').addEventListener('input', () => {
    $('metaphor-error').hidden = true;
    resetPanicArm();
    updateDraftFeedback();
    const now = Date.now();
    if (now - typingThrottle > 350) {
      typingThrottle = now;
      const val = $('metaphor-input').value;
      send({ t: 'typing', chars: val.trim().length, text: val });
    }
  });

  $('spark-toggle').addEventListener('click', () => {
    const list = $('sparks-list');
    list.hidden = !list.hidden;
  });

  const PANIC_DRAFTS = [
    'A dramatic penguin wearing tiny sunglasses still slips on the ice',
    'A sleepy wizard who drops his wand blames the gravity on Tuesday',
    'Two raccoons sharing one stale donut never argue about the frosting',
    'A clumsy pirate steering with a baguette still finds the snack island',
    'Even a loud rooster checks the weather before yelling at the sun',
  ];

  document.querySelectorAll('.starter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = $('metaphor-input');
      inp.value = btn.dataset.template || '';
      inp.focus();
      updateDraftFeedback();
      vibrate(12);
    });
  });

  document.querySelectorAll('.emoji-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = $('metaphor-input');
      inp.value = (inp.value ? `${inp.value} ` : '') + btn.textContent;
      updateDraftFeedback();
      send({ t: 'typing', chars: inp.value.trim().length, text: inp.value });
      vibrate(10);
    });
  });

  $('btn-panic-draft')?.addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    const inp = $('metaphor-input');
    const hasDraft = (inp?.value || '').trim().length > 0;
    if (hasDraft) {
      const next = advanceTwoTap(panicArmedUntilMs, Date.now(), 3500);
      panicArmedUntilMs = next.armedUntilMs;
      clearTimeout(panicArmTimer);
      if (!next.confirmed) {
        const btn = $('btn-panic-draft');
        if (btn) {
          btn.classList.add('armed');
          btn.textContent = 'Tap again to overwrite draft';
        }
        panicArmTimer = setTimeout(resetPanicArm, 3500);
        vibrate(20);
        return;
      }
    }
    resetPanicArm();
    inp.value = PANIC_DRAFTS[Math.floor(Math.random() * PANIC_DRAFTS.length)];
    updateDraftFeedback();
    send({ t: 'typing', chars: inp.value.trim().length, text: inp.value });
    vibrate(18);
  });

  $('btn-submit-metaphor').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    if (submittingMetaphor) return;
    const text = $('metaphor-input').value.trim();
    if (!send({ t: 'submit_metaphor', text, wildcardAccepted })) return;
    submittingMetaphor = true;
    syncInteractiveControls();
  });

  $('btn-reroll').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    if ((state?.rerollsLeft || 0) <= 0) return;
    const next = advanceTwoTap(swapArmedUntilMs, Date.now(), 3500);
    swapArmedUntilMs = next.armedUntilMs;
    clearTimeout(swapArmTimer);
    if (!next.confirmed) {
      const btn = $('btn-reroll');
      if (btn) {
        btn.classList.add('armed');
        btn.textContent = 'Tap again · Uses 1 swap';
      }
      swapArmTimer = setTimeout(resetSwapArm, 3500);
      vibrate(20);
      return;
    }
    resetSwapArm();
    send({ t: 'reroll' });
  });
  $('btn-applause').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    vibrate(25);
    send({ t: 'applause' });
  });
  $('btn-next').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    send({ t: 'next' });
  });
  $('btn-end-early').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    const next = advanceEndGameTap(endGameTapState, Date.now(), 3500);
    endGameTapState = { armedUntilMs: next.armedUntilMs };
    clearTimeout(endGameArmTimer);
    if (!next.confirmed) {
      const btn = $('btn-end-early');
      if (btn) {
        btn.classList.add('armed');
        btn.textContent = 'Tap again to End Game';
      }
      endGameArmTimer = setTimeout(resetEndGameArm, 3500);
      vibrate(20);
      return;
    }
    resetEndGameArm();
    send({ t: 'end_game' });
  });
  $('btn-play-again').addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    send({ t: 'play_again' });
  });

  // While-you-wait Owl Tapper mini-game + Silly Proverb generator
  const SILLY_PROVERBS = [
    'Never trust a raccoon holding a tiny spoon.',
    'A dramatic toaster only pops when you look away.',
    'Do not argue with a goose that already has your sandwich.',
    'Even a sleepy owl knows which branch has the snacks.',
    'Buying one extra pillow will not fix your life, but it helps.',
    'A squirrel with a plan is just a fluffy CEO.',
    'Never test the depth of a puddle with your favorite socks.',
    'If the Wi-Fi drops, everyone suddenly remembers how to talk.',
  ];
  let arcadeTimer = null;
  let arcadeScore = 0;
  let arcadeBest = Number(localStorage.getItem('wow_arcade_best') || 0);
  let arcadeActiveIdx = -1;
  let arcadeItem = null;

  function renderArcadeBoard() {
    const grid = $('arcade-grid');
    if (!grid) return;
    if (!grid.children.length) {
      for (let i = 0; i < 9; i++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'arcade-cell';
        cell.dataset.idx = String(i);
        cell.addEventListener('click', () => {
          if (i !== arcadeActiveIdx || !arcadeItem) return;
          arcadeScore = Math.max(0, arcadeScore + arcadeItem.pts);
          if (arcadeScore > arcadeBest) {
            arcadeBest = arcadeScore;
            localStorage.setItem('wow_arcade_best', String(arcadeBest));
          }
          vibrate(arcadeItem.pts > 0 ? 15 : 40);
          arcadeActiveIdx = -1;
          arcadeItem = null;
          renderArcadeBoard();
        });
        grid.appendChild(cell);
      }
    }
    $('arcade-score').textContent = String(arcadeScore);
    $('arcade-best').textContent = String(arcadeBest);
    Array.from(grid.children).forEach((cell, idx) => {
      const hit = idx === arcadeActiveIdx && arcadeItem;
      cell.textContent = hit ? arcadeItem.emoji : '·';
      cell.classList.toggle('active-good', !!(hit && arcadeItem.pts > 0));
      cell.classList.toggle('active-bad', !!(hit && arcadeItem.pts < 0));
    });
  }

  function stepArcade() {
    const roll = Math.random();
    arcadeItem = roll < 0.18
      ? { emoji: '💣', pts: -15 }
      : roll < 0.34
        ? { emoji: '🌟', pts: 25 }
        : roll < 0.56
          ? { emoji: '🦝', pts: 15 }
          : { emoji: '🦉', pts: 10 };
    arcadeActiveIdx = Math.floor(Math.random() * 9);
    renderArcadeBoard();
  }

  function syncWaitArcade(active) {
    if (active) {
      if (!arcadeTimer) {
        arcadeScore = 0;
        stepArcade();
        arcadeTimer = setInterval(stepArcade, 900);
      }
    } else if (arcadeTimer) {
      clearInterval(arcadeTimer);
      arcadeTimer = null;
      arcadeActiveIdx = -1;
      arcadeItem = null;
    }
  }

  $('btn-silly-idea')?.addEventListener('click', () => {
    const q = SILLY_PROVERBS[Math.floor(Math.random() * SILLY_PROVERBS.length)];
    $('silly-input').value = q;
    vibrate(12);
  });

  $('btn-submit-silly')?.addEventListener('click', () => {
    if (isViewTapGuarded(viewShownAtMs, Date.now())) return;
    const text = ($('silly-input')?.value || '').trim();
    if (text.length < 4) {
      showToast('Write at least 4 characters for your silly proverb!');
      return;
    }
    vibrate(18);
    send({ t: 'submit_silly_proverb', text });
  });
}
