// Renderização e atualização da interface do terminal

import { store } from "./state.js";
import {
  APP_VERSION,
  APP_WEB_URL,
  METATYPES,
  GAME_LEVELS,
  ATTRIBUTES,
  ATTRIBUTE_SKILL_PRESETS,
  ACTION_SKILL_ATTRIBUTES,
  OFFICIAL_SKILL_DESCRIPTIONS,
  getSkillDescription,
  OFFICIAL_SRA_ARMORS,
  OFFICIAL_SRA_WEAPONS,
  THEME_PRESETS,
  DEFAULT_THEME_ID,
  hexToRgb,
  isValidUuid,
  isDesktopEnvironment,
  getLocalStorageConsent,
  hasLocalPersistenceConsent,
  getPreferredWebStorage
} from "./constants.js";
import {
  calculateDerivedStats,
  hasSkillSpecialization,
  isSkillSpecActive,
  calculateSkillDicePool,
  calculateVehiclePilotingPool,
  calculateVehicleDefensePool,
  calculateVehicleWeaponPool,
  calculateVehicleRepairPool
} from "./rules.js";
import { rollD6Pool, rollDie, recalculateRollStats, rerollFailedDice } from "./dice.js";
import {
  getCloudAuthState,
  performServerDiceRoll,
  rerollServerDiceWithEdge
} from "./cloud.js";
import {
  isCloudSessionActive,
  getUnmigratedGuestCharacters
} from "./storage.js";
import {
  getCampaignStateSnapshot,
  getActiveCampaignForRoll,
  prependCampaignRoll,
  buildCampaignInviteLink
} from "./campaigns.js";

function escapeHtml(str) {
  if (typeof str !== "string") return str ?? "";
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

export function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast anim-fade";
  if (type === "success") {
    toast.style.borderColor = "var(--term-green)";
    toast.style.borderLeftColor = "var(--term-green)";
  } else if (type === "error") {
    toast.style.borderColor = "var(--term-red)";
    toast.style.borderLeftColor = "var(--term-red)";
  }

  toast.innerHTML = `<span class="led-indicator ${type === "error" ? "led-red" : "led-green"}" style="margin-right: 0.5rem;"></span>${escapeHtml(message)}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(6px)";
    toast.style.transition = "all 0.15s ease";
    setTimeout(() => toast.remove(), 160);
  }, 2800);
}

// Efeitos sonoros usando Web Audio API
let audioCtx = null;
let diceSoundEnabled = true;

try {
  const storedSound = getPreferredWebStorage()?.getItem("sra_dice_sound_enabled");
  if (storedSound !== null && storedSound !== undefined) {
    diceSoundEnabled = storedSound === "true";
  }
} catch (e) { }

function getAudioContext() {
  if (!diceSoundEnabled) return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

export function playTacticalSound(type) {
  if (!diceSoundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.04, now);
    masterGain.connect(ctx.destination);

    if (type === "tick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(500 + Math.random() * 450, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.03);
    } else if (type === "lock") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "hit") {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.035);
        gain.gain.setValueAtTime(0.035, now + i * 0.035);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.035 + 0.14);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now + i * 0.035);
        osc.stop(now + i * 0.035 + 0.16);
      });
    } else if (type === "glitch") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.18);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch (e) {
    // Ignora se o navegador bloquear o áudio
  }
}

// Controle de foco e acessibilidade para janelas modais
const modalPreviousFocus = new WeakMap();
let modalFocusTrapBound = false;

function getFocusableInModal(modalEl) {
  if (!modalEl) return [];
  const selector = 'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(modalEl.querySelectorAll(selector)).filter(el => {
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
  });
}

function ensureModalFocusTrap() {
  if (modalFocusTrapBound) return;
  modalFocusTrapBound = true;
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const activeModals = Array.from(document.querySelectorAll(".modal-backdrop.active"));
    if (activeModals.length === 0) return;
    const topModal = activeModals[activeModals.length - 1];
    const focusables = getFocusableInModal(topModal);
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

export function openModalWithFocus(modalEl, initialFocusSelector = null) {
  if (!modalEl) return;
  ensureModalFocusTrap();
  if (document.activeElement && document.activeElement instanceof HTMLElement && !modalEl.contains(document.activeElement)) {
    modalPreviousFocus.set(modalEl, document.activeElement);
  }
  modalEl.classList.add("active");
  setTimeout(() => {
    if (!modalEl.classList.contains("active")) return;
    const explicitTarget = initialFocusSelector ? modalEl.querySelector(initialFocusSelector) : null;
    const target = explicitTarget || getFocusableInModal(modalEl)[0];
    target?.focus();
  }, 20);
}

export function closeModalWithFocus(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("active");
  const prev = modalPreviousFocus.get(modalEl);
  modalPreviousFocus.delete(modalEl);
  if (prev && typeof prev.focus === "function" && document.contains(prev)) {
    prev.focus();
  }
}

let activeDialogResolver = null;
let dialogListenersBound = false;

function resolveActiveDialog(value) {
  const modal = document.getElementById("modal-system-dialog");
  const resolver = activeDialogResolver;
  activeDialogResolver = null;
  if (modal) closeModalWithFocus(modal);
  if (typeof resolver === "function") resolver(value);
}

export function cancelActiveSystemDialog() {
  const modal = document.getElementById("modal-system-dialog");
  if (!modal?.classList.contains("active")) return false;
  const mode = modal.getAttribute("data-mode") || "confirm";
  resolveActiveDialog(mode === "prompt" ? null : false);
  return true;
}

export function openDialogModal(options = {}) {
  const {
    mode = "confirm",
    title = "Confirmar ação",
    message = "",
    defaultValue = "",
    placeholder = "",
    confirmLabel = "CONFIRMAR",
    cancelLabel = "CANCELAR",
    danger = false
  } = options;

  const modal = document.getElementById("modal-system-dialog");
  if (!modal) {
    if (mode === "prompt") return Promise.resolve(window.prompt(message, defaultValue));
    return Promise.resolve(window.confirm(message));
  }

  if (activeDialogResolver) {
    resolveActiveDialog(mode === "prompt" ? null : false);
  }

  const titleEl = document.getElementById("system-dialog-title");
  const msgEl = document.getElementById("system-dialog-message");
  const inputWrap = document.getElementById("system-dialog-input-wrap");
  const inputEl = document.getElementById("system-dialog-input");
  const confirmBtn = document.getElementById("btn-system-dialog-confirm");
  const cancelBtn = document.getElementById("btn-system-dialog-cancel");
  const closeBtn = document.getElementById("btn-close-system-dialog");

  modal.setAttribute("data-mode", mode);
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (inputWrap) inputWrap.style.display = mode === "prompt" ? "block" : "none";
  if (inputEl) {
    inputEl.value = defaultValue;
    inputEl.placeholder = placeholder;
  }
  if (confirmBtn) {
    confirmBtn.textContent = confirmLabel;
    confirmBtn.classList.toggle("btn-term-danger", Boolean(danger));
    confirmBtn.classList.toggle("btn-term-primary", !danger);
  }
  if (cancelBtn) cancelBtn.textContent = cancelLabel;

  if (!dialogListenersBound) {
    dialogListenersBound = true;
    confirmBtn?.addEventListener("click", () => {
      const currentMode = modal.getAttribute("data-mode") || "confirm";
      if (currentMode === "prompt") {
        resolveActiveDialog(inputEl ? inputEl.value : "");
      } else {
        resolveActiveDialog(true);
      }
    });
    cancelBtn?.addEventListener("click", () => cancelActiveSystemDialog());
    closeBtn?.addEventListener("click", () => cancelActiveSystemDialog());
    inputEl?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmBtn?.click();
      }
    });
  }

  return new Promise((resolve) => {
    activeDialogResolver = resolve;
    openModalWithFocus(
      modal,
      mode === "prompt" ? "#system-dialog-input" : "#btn-system-dialog-confirm"
    );
    if (mode === "prompt" && inputEl) {
      setTimeout(() => inputEl.select(), 25);
    }
  });
}

// Controle do modal de rolagem de dados
let currentActiveRoll = null;
let isDiceRolling = false;
let diceListenersInitialized = false;
let modalRawPool = 6;
let modalSpecContext = { hasSpec: false, specName: "", baseSubtext: "" };
let modalRollContext = { title: "ROLADOR D6" };

function formatDiceModalSubtext(baseSubtext, hasSpec, specName, useSpec) {
  if (!hasSpec) return baseSubtext;
  const specLabel = specName || "Especialização";
  const specStatus = useSpec ? `Especialização: ${specLabel} (+2D)` : `Especialização: ${specLabel} (desativada)`;
  return baseSubtext ? `${baseSubtext} · ${specStatus}` : specStatus;
}

function buildDieCardHtml(die, index, isRolling = false) {
  let classes = ["die-tactical-card"];
  if (isRolling) {
    classes.push("rolling");
  } else {
    classes.push("settled");
    if (die.isAnarchyDie) {
      classes.push("anarchy-die");
      if (die.value === 1) classes.push("one");
      else if (die.isHit) classes.push("hit");
      else classes.push("neutral");
    } else {
      if (die.isHit) {
        classes.push("hit");
        if (die.value === 6) classes.push("critical-hit");
      } else {
        classes.push("neutral");
      }
    }
    if (die.rerolled) classes.push("exploded");
  }

  let tag = "D6";
  if (die.isAnarchyDie) tag = "ANARQUIA";
  else if (die.rerolled) tag = "TRUNFO";

  let footer = "—";
  if (die.isAnarchyDie) {
    if (die.value === 1) footer = "⚠ FALHA";
    else if (die.value >= 5) footer = "BRECHA";
    else footer = die.isHit ? "HIT" : "—";
  } else if (die.isHit) {
    footer = die.value === 6 ? "CRIT" : "HIT";
  }

  const titleTooltip = die.isAnarchyDie
    ? `Dado de Anarquia: ${die.value}`
    : `D6: ${die.value}`;

  return `
    <div class="${classes.join(" ")}" data-index="${index}" title="${titleTooltip}" role="button" tabindex="0">
      <div class="die-card-tag">${tag}</div>
      <div class="die-card-value">${die.value}</div>
      <div class="die-card-footer">${footer}</div>
    </div>
  `;
}

function renderFullDiceResults(container, roll) {
  if (!container || !roll) return;

  const nonHits = roll.dice.filter(d => !d.isHit).length;

  let diceGridHtml = `<div class="dice-results-grid" id="dice-grid-interactive">`;
  roll.dice.forEach((die, idx) => {
    diceGridHtml += buildDieCardHtml(die, idx, false);
  });
  diceGridHtml += `</div>`;

  let actionsHtml = "";
  if (nonHits > 0 && (!roll.isServerVerified || !roll.isEdgeReroll)) {
    actionsHtml = `
      <div class="dice-actions-bottom" style="margin-top: 0.85rem; display: flex; justify-content: center; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
        <button type="button" id="btn-dice-reroll-failures" class="btn-term btn-term-sm" style="color: var(--term-amber); border-color: var(--term-amber-border); font-weight: 700; padding: 0.45rem 1.15rem; font-size: 0.8rem; background: rgba(255, 176, 0, 0.08);" title="Gasta 1 Ponto de Trunfo para re-rolar dados que não atingiram sucesso">
          RE-ROLAR ${nonHits} ${nonHits === 1 ? "FALHA" : "FALHAS"} COM TRUNFO
        </button>
      </div>
    `;
  }

  const verifiedFooter = roll.isServerVerified
    ? `<div style="margin-top: 0.65rem; text-align: center; font-family: var(--font-mono); font-size: 0.68rem; color: var(--term-green);">✓ RESULTADO GERADO E REGISTRADO NO SERVIDOR${roll.isGmSecret ? " (ROLAGEM SECRETA DO MESTRE)" : ""}</div>`
    : `<div style="margin-top: 0.65rem; text-align: center; font-family: var(--font-mono); font-size: 0.68rem; color: var(--text-muted);">Modo local (clique em um dado para re-rolar manualmente)</div>`;

  container.innerHTML = diceGridHtml + actionsHtml + verifiedFooter;
}

function rerollSingleDie(index) {
  if (isDiceRolling || !currentActiveRoll || !currentActiveRoll.dice[index]) return;
  if (currentActiveRoll.isServerVerified) {
    showToast("Rolagem registrada no servidor. Use o botão de Trunfo para re-rolar falhas.", "info");
    return;
  }

  const card = document.querySelector(`.die-tactical-card[data-index="${index}"]`);
  if (!card) return;

  isDiceRolling = true;
  card.classList.add("rolling");
  card.classList.remove("settled", "hit", "critical-hit", "one", "neutral");
  playTacticalSound("tick");

  let scrambles = 0;
  const interval = setInterval(() => {
    const valEl = card.querySelector(".die-card-value");
    if (valEl) valEl.textContent = Math.floor(Math.random() * 6) + 1;
    playTacticalSound("tick");
    scrambles++;

    if (scrambles >= 6) {
      clearInterval(interval);
      const newVal = rollDie();
      currentActiveRoll.dice[index].value = newVal;

      const updated = recalculateRollStats(currentActiveRoll.dice, {
        useAnarchyDie: currentActiveRoll.useAnarchyDie,
        useEdgePreRoll: currentActiveRoll.useEdgePreRoll
      });
      currentActiveRoll = updated;

      isDiceRolling = false;
      const resultsContainer = document.getElementById("dice-modal-results");
      renderFullDiceResults(resultsContainer, currentActiveRoll);

      if (newVal >= (currentActiveRoll.useEdgePreRoll ? 4 : 5)) {
        playTacticalSound("hit");
      } else if (newVal === 1) {
        playTacticalSound("glitch");
      } else {
        playTacticalSound("lock");
      }
    }
  }, 40);
}

export function initDiceModalListeners() {
  if (diceListenersInitialized) return;
  diceListenersInitialized = true;

  const poolInput = document.getElementById("dice-pool-input");

  // Botões de aumentar e diminuir dados
  const adjustPool = (delta) => {
    if (!poolInput) return;
    let val = (parseInt(poolInput.value, 10) || 6) + delta;
    val = Math.max(1, Math.min(50, val));
    modalRawPool = val;
    poolInput.value = val;
    playTacticalSound("tick");
  };

  document.getElementById("btn-pool-dec-5")?.addEventListener("click", () => adjustPool(-5));
  document.getElementById("btn-pool-dec-1")?.addEventListener("click", () => adjustPool(-1));
  document.getElementById("btn-pool-inc-1")?.addEventListener("click", () => adjustPool(1));
  document.getElementById("btn-pool-inc-5")?.addEventListener("click", () => adjustPool(5));

  // Atalhos rápidos de reserva
  document.querySelectorAll(".btn-dice-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = parseInt(btn.getAttribute("data-pool"), 10);
      if (p && poolInput) {
        modalRawPool = p;
        poolInput.value = p;
        playTacticalSound("tick");
      }
    });
  });

  poolInput?.addEventListener("input", () => {
    const parsed = parseInt(poolInput.value, 10);
    if (!isNaN(parsed)) {
      modalRawPool = Math.max(1, Math.min(50, parsed));
    }
  });

  // Alternar especialização (+2d6) diretamente no modal de rolagem
  const skillSpecCb = document.getElementById("cb-skill-spec");
  skillSpecCb?.addEventListener("change", () => {
    if (!modalSpecContext.hasSpec) return;
    modalRawPool += skillSpecCb.checked ? 2 : -2;
    if (poolInput) {
      poolInput.value = Math.max(1, Math.min(50, modalRawPool));
    }
    const subtextEl = document.getElementById("dice-modal-subtext");
    if (subtextEl) {
      subtextEl.textContent = formatDiceModalSubtext(
        modalSpecContext.baseSubtext,
        modalSpecContext.hasSpec,
        modalSpecContext.specName,
        skillSpecCb.checked
      );
    }
    playTacticalSound("tick");
  });

  // Alternar som
  const sndBtn = document.getElementById("btn-dice-sound-toggle");
  if (sndBtn) {
    sndBtn.textContent = diceSoundEnabled ? "SND: ON" : "SND: OFF";
    sndBtn.addEventListener("click", () => {
      diceSoundEnabled = !diceSoundEnabled;
      sndBtn.textContent = diceSoundEnabled ? "SND: ON" : "SND: OFF";
      try {
        getPreferredWebStorage()?.setItem("sra_dice_sound_enabled", String(diceSoundEnabled));
      } catch (e) { }
      if (diceSoundEnabled) playTacticalSound("lock");
    });
  }

  // Eventos na área de resultados (clique para re-rolar dado ou botão de Trunfo)
  const resultsContainer = document.getElementById("dice-modal-results");
  resultsContainer?.addEventListener("click", async (e) => {
    // Re-rola falhas usando Trunfo
    const btnRerollFailures = e.target.closest("#btn-dice-reroll-failures");
    if (btnRerollFailures) {
      if (isDiceRolling || !currentActiveRoll) return;
      const char = store.get();
      if (char && char.condition) {
        if ((char.condition.edgeCurrent ?? 0) <= 0) {
          showToast("Sem Trunfo disponível no momento!", "error");
          return;
        }
      }

      const auth = getCloudAuthState();
      if (currentActiveRoll.isServerVerified && currentActiveRoll.id && auth.isAuthenticated) {
        try {
          isDiceRolling = true;
          btnRerollFailures.disabled = true;
          btnRerollFailures.textContent = "RE-ROLANDO NO SERVIDOR...";
          const rerolled = await rerollServerDiceWithEdge(currentActiveRoll.id);
          if (rerolled) {
            if (char && char.condition) {
              store.update(c => {
                c.condition.edgeCurrent = Math.max(0, (c.condition.edgeCurrent || 0) - 1);
              });
              showToast("1 Ponto de Trunfo gasto (re-rolagem registrada no servidor)!", "info");
            }
            currentActiveRoll = rerolled;
            if (rerolled.campaignId) prependCampaignRoll(rerolled);
            isDiceRolling = false;
            playTacticalSound(rerolled.hits > 0 ? "hit" : "lock");
            renderFullDiceResults(resultsContainer, currentActiveRoll);
            return;
          }
        } catch (err) {
          isDiceRolling = false;
          showToast(`Erro na re-rolagem do servidor: ${err.message}`, "error");
          renderFullDiceResults(resultsContainer, currentActiveRoll);
          return;
        }
      }

      if (char && char.condition) {
        store.update(c => {
          c.condition.edgeCurrent = Math.max(0, (c.condition.edgeCurrent || 0) - 1);
        });
        showToast("1 Ponto de Trunfo gasto para re-rolar falhas!", "info");
      }

      currentActiveRoll = rerollFailedDice(currentActiveRoll);
      playTacticalSound("tick");
      renderFullDiceResults(resultsContainer, currentActiveRoll);
      return;
    }

    const dieCard = e.target.closest(".die-tactical-card");
    if (dieCard) {
      const idx = parseInt(dieCard.getAttribute("data-index"), 10);
      if (!isNaN(idx)) rerollSingleDie(idx);
    }
  });

  // Atalho de teclado (Espaço ou Enter para rolar)
  window.addEventListener("keydown", (e) => {
    const modal = document.getElementById("modal-dice-roller");
    if (!modal?.classList.contains("active")) return;

    if (e.key === " " || e.key === "Enter") {
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag !== "input" && activeTag !== "textarea") {
        e.preventDefault();
        executeModalRoll();
      }
    }
  });
}

// Abre o modal de rolagem de dados
export function openDiceModal(options = {}) {
  const {
    title = "ROLADOR D6",
    pool = 6,
    rawPool = pool,
    attributeName = "",
    skillName = "",
    hasSpec = false,
    specName = "",
    useSpec = false
  } = options;
  const modal = document.getElementById("modal-dice-roller");
  if (!modal) return;

  initDiceModalListeners();

  const modalTitle = document.getElementById("dice-modal-title");
  const poolInput = document.getElementById("dice-pool-input");
  const subtext = document.getElementById("dice-modal-subtext");
  const resultsContainer = document.getElementById("dice-modal-results");
  const specLabelEl = document.getElementById("label-skill-spec");
  const specCbEl = document.getElementById("cb-skill-spec");
  const specTextEl = document.getElementById("text-skill-spec");

  modalRawPool = Number.isFinite(rawPool) ? rawPool : pool;
  modalRollContext = { title: title || "ROLADOR D6" };
  const baseSubtext = (attributeName || skillName)
    ? `Origem: ${skillName || ""} ${attributeName ? `[${attributeName}]` : ""}`.trim()
    : "";
  modalSpecContext = {
    hasSpec: Boolean(hasSpec),
    specName: specName || "",
    baseSubtext
  };

  const auth = getCloudAuthState();
  const activeCamp = auth.isAuthenticated ? getActiveCampaignForRoll(store.get()?.id) : null;
  const campBar = document.getElementById("dice-campaign-bar");
  const campText = document.getElementById("dice-campaign-context-text");
  const secretWrap = document.getElementById("label-gm-secret-roll");
  const secretCb = document.getElementById("cb-gm-secret-roll");
  if (secretCb) secretCb.checked = false;
  if (campBar && campText) {
    campBar.style.display = "flex";
    if (activeCamp) {
      campText.textContent = `MESA ATIVA: ${activeCamp.name.toUpperCase()} · Rolagem ao vivo no servidor`;
      campText.style.color = "var(--term-green)";
    } else if (auth.isAuthenticated) {
      campText.textContent = "CONTA CONECTADA · Rolagem autenticada no servidor";
      campText.style.color = "var(--term-cyan)";
    } else {
      campText.textContent = "MODO OFFLINE · Entre na conta para enviar rolagens ao Mestre";
      campText.style.color = "var(--text-muted)";
    }
  }
  if (secretWrap) {
    secretWrap.style.display = (activeCamp && activeCamp.my_role === "gm") ? "inline-flex" : "none";
  }

  if (modalTitle) modalTitle.textContent = title;
  if (poolInput) poolInput.value = Math.max(1, Math.min(50, pool));
  if (subtext) {
    subtext.textContent = formatDiceModalSubtext(
      baseSubtext,
      modalSpecContext.hasSpec,
      modalSpecContext.specName,
      useSpec
    );
  }

  if (specLabelEl && specCbEl) {
    if (hasSpec) {
      specLabelEl.style.display = "inline-flex";
      specCbEl.checked = Boolean(useSpec);
      if (specTextEl) {
        const shortSpec = specName.length > 16 ? `${specName.slice(0, 15)}…` : specName;
        specTextEl.textContent = shortSpec ? `ESP: ${shortSpec.toUpperCase()} (+2D)` : "ESPECIALIZAÇÃO (+2D)";
      }
      specLabelEl.title = `Ativar ou desativar o bônus de +2d6 da especialização "${specName}" nesta rolagem`;
    } else {
      specLabelEl.style.display = "none";
      specCbEl.checked = false;
    }
  }

  currentActiveRoll = null;

  const edgePreRollCb = document.getElementById("cb-edge-preroll");
  if (edgePreRollCb) edgePreRollCb.checked = false;

  if (resultsContainer) {
    resultsContainer.innerHTML = `
      <div class="dice-standby-placeholder">
        <div class="standby-radar-ring" aria-hidden="true"></div>
        <div class="standby-mono-text">Pronto para rolar</div>
      </div>
    `;
  }

  openModalWithFocus(modal, "#btn-modal-roll-action");
  playTacticalSound("tick");
}

export function closeDiceModal() {
  const modal = document.getElementById("modal-dice-roller");
  if (modal) closeModalWithFocus(modal);
}

// Executa a rolagem com animação dos dados (autoritativa no servidor quando conectado)
export async function executeModalRoll() {
  if (isDiceRolling) return;

  const poolInput = document.getElementById("dice-pool-input");
  const anarchyDieCb = document.getElementById("cb-anarchy-die");
  const resultsContainer = document.getElementById("dice-modal-results");
  const rollActionBtn = document.getElementById("btn-modal-roll-action");

  const rawPool = parseInt(poolInput?.value, 10);
  const pool = Math.max(1, Math.min(50, isNaN(rawPool) ? 6 : rawPool));
  if (poolInput) poolInput.value = pool;

  const useAnarchyDie = anarchyDieCb?.checked ?? true;
  const edgePreRollCb = document.getElementById("cb-edge-preroll");
  const useEdgePreRoll = edgePreRollCb?.checked ?? false;
  const skillSpecCb = document.getElementById("cb-skill-spec");
  const isSpecUsed = Boolean(modalSpecContext.hasSpec && skillSpecCb?.checked);

  // Rolar com Trunfo (+1 dado e acertos em 4, 5 e 6)
  if (useEdgePreRoll) {
    const char = store.get();
    if (char && char.condition) {
      if ((char.condition.edgeCurrent ?? 0) <= 0) {
        showToast("Sem Trunfo disponível para esta rolagem!", "error");
        if (edgePreRollCb) edgePreRollCb.checked = false;
        return;
      }
      store.update(c => {
        c.condition.edgeCurrent = Math.max(0, (c.condition.edgeCurrent || 0) - 1);
      });
      showToast("1 Ponto de Trunfo gasto (dados 4, 5 e 6 são sucessos)!", "info");
      if (edgePreRollCb) edgePreRollCb.checked = false;
    }
  }

  isDiceRolling = true;

  if (rollActionBtn) {
    rollActionBtn.disabled = true;
    rollActionBtn.innerHTML = `
      <span class="led-indicator led-green" style="margin-right: 6px;"></span>
      <span>ROLANDO DADOS...</span>
    `;
  }

  const placeholderCount = pool + (useAnarchyDie ? 1 : 0) + (useEdgePreRoll ? 1 : 0);
  let rollingHtml = `<div class="dice-results-grid" id="dice-grid-interactive">`;
  for (let i = 0; i < placeholderCount; i++) {
    const isAnarchy = useAnarchyDie && i === 0;
    const tempDie = { value: Math.floor(Math.random() * 6) + 1, isAnarchyDie: isAnarchy };
    rollingHtml += buildDieCardHtml(tempDie, i, true);
  }
  rollingHtml += `</div>`;
  if (resultsContainer) resultsContainer.innerHTML = rollingHtml;

  playTacticalSound("tick");

  const auth = getCloudAuthState();
  const activeChar = store.get();
  const activeCamp = auth.isAuthenticated ? getActiveCampaignForRoll(activeChar?.id) : null;
  const isGmSecret = Boolean(document.getElementById("cb-gm-secret-roll")?.checked && activeCamp?.my_role === "gm");

  const serverPromise = auth.isAuthenticated
    ? performServerDiceRoll({
        poolSize: pool,
        rollTitle: modalRollContext.title || "Rolagem D6",
        characterId: isValidUuid(activeChar?.id) ? activeChar.id : null,
        campaignId: activeCamp?.campaign_id || null,
        specName: modalSpecContext.specName || "",
        specUsed: isSpecUsed,
        useAnarchyDie,
        useEdgePreRoll,
        isGmSecret
      }).catch((err) => {
        console.warn("[Dice] Server roll fallback to local:", err?.message || err);
        showToast("Sem resposta do servidor — rolagem calculada localmente.", "info");
        return null;
      })
    : Promise.resolve(null);

  const scramblePromise = new Promise((resolve) => {
    let scrambleCount = 0;
    const scrambleInterval = setInterval(() => {
      scrambleCount++;
      const cards = document.querySelectorAll(".die-tactical-card.rolling");
      cards.forEach(card => {
        const valEl = card.querySelector(".die-card-value");
        if (valEl) valEl.textContent = Math.floor(Math.random() * 6) + 1;
      });
      playTacticalSound("tick");
      if (scrambleCount >= 7) {
        clearInterval(scrambleInterval);
        resolve();
      }
    }, 35);
  });

  const [serverRoll] = await Promise.all([serverPromise, scramblePromise]);
  const finalRoll = serverRoll || rollD6Pool(pool, { useRuleOfSix: false, useAnarchyDie, useEdgePreRoll });
  currentActiveRoll = finalRoll;
  if (serverRoll?.campaignId) {
    prependCampaignRoll(serverRoll);
  }

  // Revela os valores finais dado a dado
  const cards = document.querySelectorAll(".die-tactical-card");
  let settleIndex = 0;

  const settleNextDie = () => {
    if (settleIndex < finalRoll.dice.length) {
      const die = finalRoll.dice[settleIndex];
      const card = cards[settleIndex];

      if (card) {
        card.classList.remove("rolling");
        card.classList.add("settled");
        if (die.isAnarchyDie) {
          card.classList.add("anarchy-die");
          if (die.value === 1) card.classList.add("one");
          else if (die.isHit) card.classList.add("hit");
          else card.classList.add("neutral");
        } else {
          if (die.isHit) {
            card.classList.add("hit");
            if (die.value === 6) card.classList.add("critical-hit");
          } else {
            card.classList.add("neutral");
          }
        }
        if (die.exploded || die.rerolled) card.classList.add("exploded");

        const valEl = card.querySelector(".die-card-value");
        if (valEl) valEl.textContent = die.value;

        const footerEl = card.querySelector(".die-card-footer");
        if (footerEl) {
          if (die.isAnarchyDie) {
            footerEl.textContent = die.value === 1 ? "⚠ FALHA" : (die.value >= 5 ? "BRECHA" : "—");
          } else {
            footerEl.textContent = die.isHit ? (die.value === 6 ? "CRIT" : "HIT") : "—";
          }
        }
      }

      settleIndex++;
      if (settleIndex % 2 === 0) playTacticalSound("tick");
      setTimeout(settleNextDie, 18);
    } else {
      isDiceRolling = false;

      if (rollActionBtn) {
        rollActionBtn.disabled = false;
        rollActionBtn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="8" cy="8" r="1.3" fill="currentColor"/>
            <circle cx="16" cy="8" r="1.3" fill="currentColor"/>
            <circle cx="12" cy="12" r="1.3" fill="currentColor"/>
          </svg>
          <span>ROLAR DADOS</span>
        `;
      }

      renderFullDiceResults(resultsContainer, finalRoll);

      if (finalRoll.isAnarchyGlitch || finalRoll.glitchStatus === "glitch") {
        playTacticalSound("glitch");
      } else if (finalRoll.hits > 0) {
        playTacticalSound("hit");
      } else {
        playTacticalSound("lock");
      }
    }
  };

  settleNextDie();
}

// Renderiza a lista de personagens no modal
export function renderSheetsModal(roster = [], activeId = "") {
  const countHeaderEl = document.getElementById("header-sheets-count");
  if (countHeaderEl) {
    countHeaderEl.textContent = roster.length;
  }
  const countSidebarEl = document.getElementById("sidebar-sheets-count");
  if (countSidebarEl) {
    countSidebarEl.textContent = roster.length;
  }

  const modalList = document.getElementById("modal-roster-list");
  if (!modalList) return;

  const activeChar = roster.find(c => c.id === activeId) || roster[0];
  const activeSummary = document.getElementById("modal-active-sheet-summary");
  if (activeSummary && activeChar) {
    const alias = activeChar.character?.alias || activeChar.character?.name || "Sem Nome";
    const meta = METATYPES[activeChar.character?.metatype]?.name || activeChar.character?.metatype || "Humano";
    const arch = activeChar.character?.archetype || "Shadowrunner";
    const karma = activeChar.character?.karma ?? 0;
    const nuyen = activeChar.character?.nuyen ?? 0;
    const updateTime = activeChar.updatedAt ? new Date(activeChar.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "--:--";

    activeSummary.innerHTML = `
      <div class="active-sheet-banner">
        <div class="active-sheet-header">
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span class="sys-tag" style="color: var(--term-green); border-color: var(--term-green-border); background: var(--term-green-dim);">● FICHA ATIVA</span>
            <strong style="color: var(--term-green); font-size: 1.15rem; font-family: var(--font-heading); letter-spacing: 1px;">${escapeHtml(alias.toUpperCase())}</strong>
          </div>
          <div style="display: flex; gap: 0.5rem; align-items: center;">
            <button type="button" id="btn-modal-save-now" class="btn-term btn-term-primary btn-term-sm" title="Salvar alterações desta ficha">SALVAR AGORA</button>
          </div>
        </div>
        <div class="active-sheet-stats">
          <div><span class="label">METATIPO:</span> <strong>${escapeHtml(meta)}</strong></div>
          <div><span class="label">ARQUÉTIPO:</span> <strong>${escapeHtml(arch)}</strong></div>
          <div><span class="label">KARMA:</span> <strong style="color: var(--term-purple);">${karma}</strong></div>
          <div><span class="label">NEOIENES:</span> <strong style="color: var(--term-amber);">¥${nuyen}</strong></div>
          <div><span class="label">ÚLTIMA ATUALIZAÇÃO:</span> <span>${updateTime}</span></div>
        </div>
      </div>
    `;
  }

  if (roster.length === 0) {
    modalList.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-family: var(--font-mono); padding: 1.5rem;">Nenhuma ficha encontrada.</div>`;
    return;
  }

  modalList.innerHTML = roster.map((charItem, idx) => {
    const isActive = charItem.id === activeId;
    const itemAlias = charItem.character?.alias || charItem.character?.name || `Runner #${idx + 1}`;
    const itemReal = charItem.character?.name && charItem.character?.name !== itemAlias ? `(${escapeHtml(charItem.character.name)})` : "";
    const itemMeta = METATYPES[charItem.character?.metatype]?.name || charItem.character?.metatype || "Humano";
    const itemArch = charItem.character?.archetype || "Shadowrunner";
    const itemUpdated = charItem.updatedAt ? new Date(charItem.updatedAt).toLocaleDateString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : "---";
    const qualCount = Array.isArray(charItem.qualities) ? charItem.qualities.filter(q => q.name?.trim()).length : 0;

    return `
      <div class="sheet-roster-card ${isActive ? "active-roster-card" : ""}" data-id="${charItem.id}">
        <div class="sheet-roster-info">
          <div class="sheet-roster-title-row">
            <span class="sheet-roster-num">#${String(idx + 1).padStart(2, "0")}</span>
            <strong class="sheet-roster-alias ${isActive ? "text-green" : ""}">${escapeHtml(itemAlias)}</strong>
            ${itemReal ? `<span class="sheet-roster-real">${itemReal}</span>` : ""}
            ${isActive ? `<span class="sys-tag sheet-active-badge">ATIVA</span>` : ""}
          </div>
          <div class="sheet-roster-meta-row">
            <span>${escapeHtml(itemMeta)}</span>
            <span>·</span>
            <span>${escapeHtml(itemArch)}</span>
            <span>·</span>
            <span>${qualCount} Qualidade(s)</span>
            <span>·</span>
            <span class="sheet-roster-date">Salvo: ${itemUpdated}</span>
          </div>
        </div>

        <div class="sheet-roster-actions">
          ${!isActive ? `
            <button type="button" class="btn-term btn-term-primary btn-term-sm btn-open-sheet" data-id="${charItem.id}" title="Abrir esta ficha no terminal">
              ABRIR
            </button>
          ` : `
            <span class="sys-tag" style="color: var(--term-green); font-size: 0.72rem;">ABERTA</span>
          `}
          <button type="button" class="btn-term btn-term-sm btn-duplicate-sheet" data-id="${charItem.id}" title="Duplicar esta ficha">
            DUPLICAR
          </button>
          <button type="button" class="btn-term btn-term-danger btn-term-sm btn-delete-sheet" data-id="${charItem.id}" title="Excluir esta ficha"${roster.length <= 1 ? " disabled style='opacity: 0.4; cursor: not-allowed;'" : ""}>
            EXCLUIR
          </button>
        </div>
      </div>
    `;
  }).join("");
}

// Atualiza o resumo e marcadores dos pontos de criação (Atributos, Perícias, Amps)
function updateCreationPointsAudit(char, derived) {
  const cp = derived?.creationPoints;
  if (!cp) return;

  const auditLevel = document.getElementById("char-gameLevel");
  const auditAttr = document.getElementById("audit-attr-points");
  const auditSkill = document.getElementById("audit-skill-points");
  const auditAmp = document.getElementById("audit-amp-points");

  if (auditLevel && document.activeElement !== auditLevel) {
    auditLevel.value = char.character?.gameLevel || "street_runner";
    syncCyberSelect(auditLevel);
  }

  if (auditAttr) {
    auditAttr.textContent = `ATRIBUTOS: ${cp.attrPointsSpent} / ${cp.attrPointsMax}`;
    auditAttr.style.color = cp.attrPointsSpent > cp.attrPointsMax ? "var(--term-red)" : (cp.attrPointsSpent === cp.attrPointsMax ? "var(--term-green)" : "var(--term-amber)");
  }
  const panelAttrsBadge = document.getElementById("panel-attrs-badge");
  if (panelAttrsBadge) {
    panelAttrsBadge.textContent = `ATRIBUTOS: ${cp.attrPointsSpent} / ${cp.attrPointsMax}`;
    panelAttrsBadge.style.color = cp.attrPointsSpent > cp.attrPointsMax ? "var(--term-red)" : (cp.attrPointsSpent === cp.attrPointsMax ? "var(--term-green)" : "var(--term-amber)");
  }
  const panelLevelBadge = document.getElementById("panel-level-badge");
  if (panelLevelBadge) {
    const lvlName = GAME_LEVELS[char.character?.gameLevel || "street_runner"]?.name || "Incursor de Rua";
    panelLevelBadge.textContent = lvlName.replace(/\s*\(.*?\)/, "").toUpperCase();
  }
  if (auditSkill) {
    auditSkill.textContent = `PERÍCIAS: ${cp.skillPointsSpent} / ${cp.skillPointsMax}`;
    auditSkill.style.color = cp.skillPointsSpent > cp.skillPointsMax ? "var(--term-red)" : (cp.skillPointsSpent === cp.skillPointsMax ? "var(--term-green)" : "var(--term-cyan)");
  }
  if (auditAmp) {
    auditAmp.textContent = `AMPS: ${cp.ampPointsSpent} / ${cp.ampPointsMax}`;
    auditAmp.style.color = cp.ampPointsSpent > cp.ampPointsMax ? "var(--term-red)" : (cp.ampPointsSpent === cp.ampPointsMax ? "var(--term-green)" : "var(--term-purple)");
  }

  // Marcador de perícias no cabeçalho da Aba 2 (Perícias)
  const tabSkillsHeader = document.getElementById("tab-skills-header-points");
  if (tabSkillsHeader) {
    const isMatch = cp.skillPointsSpent === cp.skillPointsMax;
    const isOver = cp.skillPointsSpent > cp.skillPointsMax;
    tabSkillsHeader.textContent = `PERÍCIAS: ${cp.skillPointsSpent} / ${cp.skillPointsMax}`;
    tabSkillsHeader.style.color = isOver ? "var(--term-red)" : (isMatch ? "var(--term-green)" : "var(--term-cyan)");
    tabSkillsHeader.style.border = isMatch ? "1px solid var(--term-green-border)" : (isOver ? "1px solid var(--term-red)" : "1px solid var(--border-panel)");
    tabSkillsHeader.style.boxShadow = isMatch ? "0 0 8px rgba(var(--term-green-rgb), 0.3)" : (isOver ? "0 0 8px rgba(255, 30, 68, 0.4)" : "none");
    if (cp.armorSkillMod !== 0) {
      const modSign = cp.armorSkillMod > 0 ? `+${cp.armorSkillMod}` : `${cp.armorSkillMod}`;
      tabSkillsHeader.title = `Pontos de perícia na criação (${cp.gameLevel.skillPoints} base ${modSign} armadura)`;
    } else {
      tabSkillsHeader.title = `Pontos de perícia na criação (${cp.gameLevel.skillPoints} disponíveis)`;
    }
  }
}

function syncSkillRowDisplay(row, char, skill) {
  if (!row || !skill) return;
  const hasSpec = hasSkillSpecialization(skill);
  const specActive = isSkillSpecActive(skill);
  const pool = calculateSkillDicePool(char, skill);
  const ratingVal = row.querySelector(".stepper-tactical .val");
  const poolBox = row.querySelector(".pool-box");
  const rollBtn = row.querySelector(".btn-roll-skill");
  const specToggleBtn = row.querySelector(".btn-spec-toggle");

  row.classList.toggle("is-spec-disabled", hasSpec && !specActive);
  if (ratingVal) ratingVal.textContent = skill.rating;
  if (poolBox) {
    poolBox.textContent = `${pool}d6`;
    poolBox.title = hasSpec
      ? (specActive ? "Reserva Final de D6 (inclui +2d6 da especialização)" : "Reserva Final de D6 (especialização desativada)")
      : "Reserva Final de D6";
  }
  if (rollBtn) {
    rollBtn.setAttribute("data-pool", pool);
    rollBtn.setAttribute("data-skill-name", skill.name || "");
  }
  if (specToggleBtn) {
    specToggleBtn.disabled = !hasSpec;
    specToggleBtn.classList.toggle("is-active", hasSpec && specActive);
    specToggleBtn.classList.toggle("is-inactive", hasSpec && !specActive);
    specToggleBtn.classList.toggle("is-empty", !hasSpec);
    specToggleBtn.setAttribute("aria-pressed", String(hasSpec && specActive));
    specToggleBtn.title = hasSpec
      ? (specActive ? "Especialização ativa (+2d6) — clique para desativar" : "Especialização desativada (0d6) — clique para ativar")
      : "Preencha uma especialização ao lado para ativar (+2d6)";
  }
}

function syncSummaryReadouts(char, derived) {
  if (!char) return;
  const headerEdge = document.getElementById("header-edge-display");
  const currentEdge = char.condition?.edgeCurrent ?? 1;
  if (headerEdge) {
    headerEdge.textContent = currentEdge;
    headerEdge.style.color = currentEdge <= 0 ? "var(--term-red)" : "var(--term-green)";
  }

  const panelMonitorsBadge = document.getElementById("panel-monitors-badge");
  if (panelMonitorsBadge) {
    const wp = derived?.woundPenalty ?? 0;
    if (wp < 0) {
      panelMonitorsBadge.textContent = `PENALIDADE ${wp}D`;
      panelMonitorsBadge.style.color = wp <= -2 ? "var(--term-red)" : "var(--term-amber)";
    } else {
      panelMonitorsBadge.textContent = "SEM FERIMENTOS";
      panelMonitorsBadge.style.color = "var(--term-green)";
    }
  }

  const panelEssenceBadge = document.getElementById("panel-essence-badge");
  if (panelEssenceBadge && derived?.essence) {
    panelEssenceBadge.textContent = `ESSÊNCIA ${derived.essence.remaining.toFixed(2)}`;
  }

  const panelCuesBadge = document.getElementById("panel-cues-badge");
  if (panelCuesBadge) {
    const cuesCount = (char.cues || []).filter(c => String(c || "").trim()).length;
    const dispsCount = (char.dispositions || []).filter(d => String(d || "").trim()).length;
    panelCuesBadge.textContent = `${cuesCount} ${cuesCount === 1 ? "LANCE" : "LANCES"} • ${dispsCount} DISP`;
  }

  const panelNotesBadge = document.getElementById("panel-notes-badge");
  if (panelNotesBadge) {
    panelNotesBadge.textContent = `${(char.notes || "").length} CARACT.`;
  }
}

// Atualiza os elementos da tela quando os dados mudam
export function renderApp(char, derived, eventMeta = {}) {
  if (!char) return;

  const alias = char.character.alias || char.character.name || "---";
  const metatype = METATYPES[char.character.metatype]?.name || char.character.metatype || "---";
  const archetype = char.character.archetype ? char.character.archetype.toUpperCase() : "---";

  // Atualiza cabeçalho, barra lateral e rodapé
  const headerUser = document.getElementById("header-user-display");
  const headerWound = document.getElementById("header-wound-display");
  const sidebarAlias = document.getElementById("sidebar-alias-display");
  const sidebarMeta = document.getElementById("sidebar-meta-display");
  const sidebarArch = document.getElementById("sidebar-arch-display");
  const footerVersion = document.getElementById("footer-app-version");
  const aboutVersion = document.getElementById("about-app-version");
  const footerStorage = document.getElementById("footer-storage-label");

  if (headerUser) headerUser.textContent = alias.toUpperCase();
  if (headerWound) {
    const wp = derived?.woundPenalty ?? 0;
    headerWound.textContent = wp === 0 ? "0" : `${wp}D`;
    headerWound.style.color = wp < 0 ? "var(--term-red)" : "var(--term-green)";
  }
  if (sidebarAlias) sidebarAlias.textContent = alias.toUpperCase();
  if (sidebarMeta) sidebarMeta.textContent = metatype.toUpperCase();
  if (sidebarArch) sidebarArch.textContent = archetype;
  if (footerVersion) footerVersion.textContent = `v${APP_VERSION}`;
  if (aboutVersion) aboutVersion.textContent = `v${APP_VERSION}`;

  syncAccountAndInspectUi();
  syncSummaryReadouts(char, derived);
  if (document.getElementById("tab-campaigns")?.classList.contains("active")) {
    renderCampaignsTab();
  }

  // Sincroniza lista de fichas e contadores
  if (typeof store.getRoster === "function") {
    const roster = store.getRoster();
    renderSheetsModal(roster, char.id);
  }

  // Se estiver digitando, não recria o DOM para não perder o foco
  if (eventMeta?.isTyping) {
    const target = eventMeta.sourceTarget;
    // Atualiza a reserva da linha se a especialização ou nome mudou
    if (target && (target.classList.contains("skill-spec-input") || target.classList.contains("skill-custom-name-input"))) {
      const row = target.closest(".skill-tactical-item");
      const idx = parseInt(target.getAttribute("data-index"), 10);
      if (row && !isNaN(idx) && char.skills?.[idx]) {
        syncSkillRowDisplay(row, char, char.skills[idx]);
      }
      updateCreationPointsAudit(char, derived);
    }
    // Atualiza a essência se o custo mudou
    if (target && target.classList.contains("amp-ess-input")) {
      const essenceDisplay = document.getElementById("amps-essence-display");
      const essencePercent = document.getElementById("amps-essence-percent");
      const essenceSegments = document.getElementById("essence-bar-segments");
      if (essenceDisplay) essenceDisplay.textContent = `${derived.essence.remaining.toFixed(2)} / 6.00`;
      if (essencePercent) {
        const pct = Math.round((derived.essence.remaining / 6.0) * 100);
        essencePercent.textContent = `${pct}% INTATOS`;
      }
      if (essenceSegments) {
        let segHtml = "";
        for (let i = 1; i <= 12; i++) {
          const active = i <= Math.round(derived.essence.remaining * 2);
          segHtml += `<div class="meter-segment ${active ? "filled essence-segment" : ""}"></div>`;
        }
        essenceSegments.innerHTML = segHtml;
      }
      renderAttributesTab(char, derived);
    }
    return;
  }

  // Atualiza Trunfo e Pontos de Trama na barra rápida
  const edgeVal = document.getElementById("val-edge-count");
  const currentEdge = char.condition?.edgeCurrent ?? 1;
  if (edgeVal) edgeVal.textContent = currentEdge;

  // Atualiza o resumo e marcadores dos pontos de criação
  updateCreationPointsAudit(char, derived);

  // Dados do personagem e lances
  renderOverviewTab(char);

  // Atributos e barras de nível
  renderAttributesTab(char, derived);

  // Perícias
  renderSkillsTab(char, derived);

  // Monitores de dano e defesas
  renderCombatTab(char, derived);

  // Armas
  renderWeaponsTab(char);

  // Shadow Amps e Essência
  renderShadowAmpsTab(char, derived);

  // Equipamentos e inventário
  renderGearTab(char);

  // Veículos e drones da frota
  renderVehiclesTab(char, derived);

  // Contatos e qualidades
  renderContactsTab(char);

  // Anotações da missão
  renderNotesTab(char);
}

// Sincroniza selects estilizados com o estado subjacente
export function syncCyberSelect(selectEl) {
  if (!selectEl) return;
  const wrapper = selectEl.nextElementSibling;
  if (!wrapper || !wrapper.classList.contains("cyber-select-custom")) return;

  const labelEl = wrapper.querySelector(".cyber-select-label");
  const selectedOpt = selectEl.options[selectEl.selectedIndex];
  if (labelEl && selectedOpt) {
    labelEl.textContent = selectedOpt.text;
  }

  wrapper.querySelectorAll(".cyber-select-option").forEach(opt => {
    const isSel = opt.getAttribute("data-value") === selectEl.value;
    opt.classList.toggle("is-selected", isSel);
    opt.setAttribute("aria-selected", String(isSel));
  });
}

// Inicializa wrappers personalizados para selects nativos
export function initCyberSelects() {
  const targetSelects = document.querySelectorAll(
    "select#char-metatype, select#char-awakenedType, select#char-gameLevel"
  );

  targetSelects.forEach(selectEl => {
    if (selectEl.nextElementSibling && selectEl.nextElementSibling.classList.contains("cyber-select-custom")) {
      syncCyberSelect(selectEl);
      return;
    }

    selectEl.style.display = "none";

    const wrapper = document.createElement("div");
    const extraClasses = Array.from(selectEl.classList)
      .filter(c => c !== "field-input" && c !== "identity-field")
      .join(" ");
    wrapper.className = `cyber-select-custom ${extraClasses}`.trim();
    if (selectEl.id) wrapper.setAttribute("data-for", selectEl.id);

    const initialText = selectEl.options[selectEl.selectedIndex]?.text || "";

    wrapper.innerHTML = `
      <button type="button" class="cyber-select-trigger" aria-haspopup="listbox" aria-expanded="false" title="${escapeHtml(selectEl.title || "")}">
        <span class="cyber-select-label">${escapeHtml(initialText)}</span>
        <span class="cyber-select-arrow">▾</span>
      </button>
      <div class="cyber-select-menu" role="listbox">
        ${Array.from(selectEl.options).map(opt => `
          <div class="cyber-select-option ${opt.value === selectEl.value ? "is-selected" : ""}" 
               role="option" 
               data-value="${escapeHtml(opt.value)}"
               aria-selected="${opt.value === selectEl.value}">
            <span class="opt-text">${escapeHtml(opt.text)}</span>
            <span class="opt-check">✓</span>
          </div>
        `).join("")}
      </div>
    `;

    selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);
  });
}

function renderOverviewTab(char) {
  const fields = [
    "name", "alias", "metatype", "archetype", "awakenedType",
    "gender", "age", "height", "weight", "karma", "totalKarma", "nuyen", "gameLevel"
  ];

  for (const f of fields) {
    const el = document.getElementById(`char-${f}`);
    if (el && document.activeElement !== el) {
      el.value = char.character[f] ?? "";
      if (el.tagName === "SELECT") {
        syncCyberSelect(el);
      }
    }
  }

  // Atualiza valores nas abas de Karma
  const totalKarmaVal = char.character?.totalKarma ?? 0;
  const karmaAvailVal = char.character?.karma ?? 0;
  const badgeTotal = document.getElementById("badge-karma-total");
  const badgeAvail = document.getElementById("badge-karma-avail");
  if (badgeTotal) badgeTotal.textContent = totalKarmaVal;
  if (badgeAvail) badgeAvail.textContent = karmaAvailVal;

  // Atualiza Pontos de Trama
  const plotHero = document.getElementById("val-plot-points-hero");
  const plotVal = document.getElementById("val-plot-points");
  const pts = char.character.plotPoints ?? 0;
  if (plotHero) plotHero.textContent = String(pts).padStart(2, "0");
  if (plotVal) plotVal.textContent = pts;

  // Lista de lances
  const cuesContainer = document.getElementById("cues-list-container");
  if (cuesContainer) {
    const cues = char.cues || [];
    const activeEl = document.activeElement;
    const isEditingText = cuesContainer.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && cuesContainer.querySelectorAll(".cue-input").length === cues.length) {
      // Se estiver editando lances, não recria a lista
    } else if (cues.length === 0) {
      cuesContainer.innerHTML = "";
    } else {
      cuesContainer.innerHTML = cues.map((cue, idx) => `
        <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.45rem;">
          <span style="color: var(--term-green); font-family: var(--font-mono); font-weight: 700;">“</span>
          <input type="text" class="field-input cue-input" data-index="${idx}" value="${escapeHtml(cue)}" placeholder="Frase de efeito do runner..." style="font-style: italic; flex: 1;" />
          <button class="btn-term btn-term-sm btn-remove-cue" data-index="${idx}" title="Remover Dica">✕</button>
        </div>
      `).join("");
    }
  }

  // Lista de disposições
  const dispContainer = document.getElementById("dispositions-list-container");
  if (dispContainer) {
    const disps = char.dispositions || [];
    const activeEl = document.activeElement;
    const isEditingText = dispContainer.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && dispContainer.querySelectorAll(".disp-input").length === disps.length) {
      // Se estiver editando disposições, não recria a lista
    } else if (disps.length === 0) {
      dispContainer.innerHTML = "";
    } else {
      dispContainer.innerHTML = disps.map((disp, idx) => `
        <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.45rem;">
          <span class="led-indicator led-green" style="margin-left: 0.25rem;"></span>
          <input type="text" class="field-input disp-input" data-index="${idx}" value="${escapeHtml(disp)}" placeholder="Traço de personalidade..." style="flex: 1;" />
          <button class="btn-term btn-term-sm btn-remove-disp" data-index="${idx}" title="Remover Disposição">✕</button>
        </div>
      `).join("");
    }
  }

  // Qualidades do personagem
  renderQualities(char);
}

function renderQualities(char) {
  const container = document.getElementById("qualities-list-container");
  const statusBadge = document.getElementById("qualities-status-badge");

  if (!container) return;

  // Inicia com 3 slots se a lista estiver vazia
  if (!Array.isArray(char.qualities) || char.qualities.length === 0) {
    char.qualities = [
      { id: "q_pos_1", name: "", type: "positive", effect: "" },
      { id: "q_pos_2", name: "", type: "positive", effect: "" },
      { id: "q_neg_1", name: "", type: "negative", effect: "" }
    ];
  }

  // Atualiza o contador de qualidades
  const posCount = char.qualities.filter(q => q.type === "positive").length;
  const negCount = char.qualities.filter(q => q.type === "negative").length;
  if (statusBadge) {
    if (posCount === 2 && negCount === 1) {
      statusBadge.textContent = "✓ 2 POSITIVAS // 1 NEGATIVA";
      statusBadge.style.color = "var(--term-green)";
    } else {
      statusBadge.textContent = `${posCount} POSITIVAS // ${negCount} NEGATIVAS`;
      statusBadge.style.color = "var(--term-amber)";
    }
  }

  // Preserva o foco se estiver digitando em campos de texto
  const activeEl = document.activeElement;
  if (container.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
    const inputCount = container.querySelectorAll(".quality-name-input").length;
    if (inputCount === char.qualities.length) {
      return;
    }
  }

  container.innerHTML = char.qualities.map((q, idx) => {
    const isPos = q.type !== "negative";
    const slotNum = String(idx + 1).padStart(2, "0");

    return `
      <div class="quality-card ${isPos ? "quality-positive" : "quality-negative"} bracket-box">
        <div class="quality-card-header">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div class="cyber-dropdown quality-type-dropdown ${isPos ? "type-positive" : "type-negative"}" data-index="${idx}">
              <button type="button" class="cyber-dropdown-trigger quality-type-trigger" title="Alternar tipo de qualidade">
                <span class="trigger-label">${isPos ? "+ POSITIVA" : "- NEGATIVA"}</span>
                <span class="trigger-arrow">▾</span>
              </button>
              <div class="cyber-dropdown-menu quality-type-menu">
                <div class="cyber-dropdown-item quality-type-opt opt-pos ${isPos ? "is-selected" : ""}" data-index="${idx}" data-value="positive">
                  <span class="type-bullet">+</span> POSITIVA
                </div>
                <div class="cyber-dropdown-item quality-type-opt opt-neg ${!isPos ? "is-selected" : ""}" data-index="${idx}" data-value="negative">
                  <span class="type-bullet">-</span> NEGATIVA
                </div>
              </div>
              <select class="quality-type-select" data-index="${idx}" style="display: none;" title="Alternar tipo de qualidade">
                <option value="positive" ${isPos ? "selected" : ""}>+ POSITIVA</option>
                <option value="negative" ${!isPos ? "selected" : ""}>- NEGATIVA</option>
              </select>
            </div>
            <span class="quality-slot-label">// SLOT ${slotNum}</span>
          </div>
          <button type="button" class="btn-term btn-term-danger btn-term-sm btn-remove-quality" data-index="${idx}" title="Remover Qualidade">✕</button>
        </div>

        <div class="quality-card-body">
          <div class="field-block" style="margin-bottom: 0.15rem;">
            <div class="field-label" style="font-size: 0.65rem;">NOME DA QUALIDADE</div>
            <input 
              type="text" 
              class="field-input quality-name-input" 
              data-index="${idx}" 
              autocomplete="off" 
              spellcheck="false"
              value="${escapeHtml(q.name || "")}" 
              placeholder="${isPos ? "Nome da qualidade positiva..." : "Nome da qualidade negativa..."}" 
              style="font-weight: 700; color: ${isPos ? "var(--term-green)" : "var(--term-red)"}; font-size: 0.88rem;"
            />
          </div>

          <div class="field-block" style="margin-bottom: 0;">
            <div class="field-label" style="font-size: 0.65rem;">EFEITO</div>
            <textarea 
              class="field-input quality-effect-input" 
              data-index="${idx}" 
              placeholder="Descrição do efeito..."
            >${escapeHtml(q.effect || "")}</textarea>
          </div>
        </div>
      </div>
    `;
  }).join("");
}


function renderAttributesTab(char, derived) {
  const primaryContainer = document.getElementById("attributes-primary-container");
  const specialContainer = document.getElementById("attributes-special-container");

  if (!primaryContainer && !specialContainer) return;

  const renderCard = (attrDef) => {
    const isEssence = attrDef.key === "ess";
    let baseVal = 0;
    let totalVal = 0;

    if (isEssence) {
      totalVal = derived.essence.remaining;
    } else {
      const attrData = char.attributes[attrDef.key] || { base: 1, mod: 0 };
      baseVal = attrData.base || 1;
      totalVal = baseVal + (attrData.mod || 0);
    }

    const metaLimits = METATYPES[char.character.metatype]?.limits || {};
    const maxLimit = isEssence ? 6 : (metaLimits[attrDef.key] || 6);

    // Gera as barras de segmento de atributo
    const maxBar = 10;
    let segmentsHtml = "";
    for (let s = 1; s <= maxBar; s++) {
      const filled = isEssence ? s <= Math.round(totalVal * 1.66) : s <= totalVal;
      segmentsHtml += `<div class="meter-segment ${filled ? "filled" : ""} ${isEssence ? "essence-segment" : ""}"></div>`;
    }

    return `
      <div class="attr-meter-card">
        <div class="attr-meter-header">
          <span class="name">${escapeHtml(attrDef.label)}</span>
          <span class="score">${isEssence ? (Number.isInteger(totalVal) ? totalVal : totalVal.toFixed(2)) : totalVal} <small style="font-size: 0.68rem; color: var(--text-dim); font-weight: 400;">(MÁX ${maxLimit})</small></span>
        </div>
        <div class="segmented-meter">${segmentsHtml}</div>
        <div class="attr-desc" style="font-size: 0.68rem; color: var(--text-muted); line-height: 1.25; margin-bottom: 0.35rem; min-height: 2.5em;" title="${escapeHtml(attrDef.fullText || attrDef.description)}">
          ${escapeHtml(attrDef.description)}
        </div>
        ${!isEssence ? `
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 0.35rem; border-top: 1px solid var(--border-subtle);">
            <span style="font-size: 0.72rem; font-family: var(--font-mono); color: var(--text-muted);">BASE:</span>
            <div class="stepper-tactical">
              <button class="btn-attr-dec" data-key="${attrDef.key}">-</button>
              <span class="val">${baseVal}</span>
              <button class="btn-attr-inc" data-key="${attrDef.key}">+</button>
            </div>
          </div>
        ` : `
          <div style="font-size: 0.72rem; font-family: var(--font-mono); color: var(--term-cyan); margin-top: auto; padding-top: 0.35rem; border-top: 1px solid var(--border-subtle);">
            PERDA BIO: -${derived.essence.totalLoss.toFixed(2)}
          </div>
        `}
      </div>
    `;
  };

  const activeEl = document.activeElement;
  if (primaryContainer) {
    const primaryAttrs = ATTRIBUTES.filter(a => a.key !== "edg" && a.key !== "ess");
    primaryContainer.innerHTML = primaryAttrs.map(renderCard).join("");
  }
  if (specialContainer) {
    const specialAttrs = ATTRIBUTES.filter(a => a.key === "edg" || a.key === "ess");
    specialContainer.innerHTML = specialAttrs.map(renderCard).join("");
  }
  if (activeEl?.classList?.contains("btn-attr-inc")) {
    const key = activeEl.getAttribute("data-key");
    document.querySelector(`.btn-attr-inc[data-key="${key}"]`)?.focus();
  } else if (activeEl?.classList?.contains("btn-attr-dec")) {
    const key = activeEl.getAttribute("data-key");
    document.querySelector(`.btn-attr-dec[data-key="${key}"]`)?.focus();
  }
}

function renderSkillsTab(char, derived) {
  const container = document.getElementById("skills-list-container");
  if (container) {
    const skills = char.skills || [];
    const activeEl = document.activeElement;
    const isEditingText = container.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && container.querySelectorAll(".skill-tactical-item").length === skills.length) {
      // Mantém o foco se estiver digitando em perícias, sincronizando estados e reservas
      container.querySelectorAll(".skill-tactical-item").forEach(row => {
        const idx = parseInt(row.getAttribute("data-index"), 10);
        if (!isNaN(idx) && skills[idx]) {
          syncSkillRowDisplay(row, char, skills[idx]);
        }
      });
    } else {
      let htmlOutput = "";

      const attributesList = [...ACTION_SKILL_ATTRIBUTES];
      if (skills.some(s => (s.attr || "").toLowerCase() === "str")) {
        attributesList.push({ key: "str", name: "Força", short: "STR" });
      }

      attributesList.forEach(attrDef => {
        const attrKey = attrDef.key;
        const attrSkills = skills
          .map((skill, originalIndex) => ({ skill, originalIndex }))
          .filter(({ skill }) => (skill.attr || "").toLowerCase() === attrKey);

        const attrScore = char.attributes?.[attrKey]?.base || 1;
        const presets = ATTRIBUTE_SKILL_PRESETS[attrKey] || [];
        const addedNames = new Set(attrSkills.map(s => s.skill.name));
        const availablePresets = presets.filter(p => !addedNames.has(p.name));

        htmlOutput += `
          <div class="skills-category-header category-${attrKey}">
            <div class="cat-title-block">
              <span class="cat-prefix">//</span>
              <span class="cat-title">${attrDef.name.toUpperCase()}</span>
              <span class="cat-attr-pill" title="Atributo ${attrDef.name}">[${attrDef.short}: ${attrScore}]</span>
            </div>
            <div class="cat-line"></div>
            <div class="cat-picker-wrap">
              <div class="cyber-dropdown skill-picker-dropdown category-${attrKey}" data-attr="${attrKey}">
                <button type="button" class="cyber-dropdown-trigger skill-picker-trigger" aria-haspopup="listbox" aria-expanded="false" title="Selecionar e adicionar perícia de ${attrDef.name}">
                  <span class="trigger-plus">+</span>
                  <span class="trigger-label">ADICIONAR PERÍCIA...</span>
                  <span class="trigger-arrow">▾</span>
                </button>
                <div class="cyber-dropdown-menu" role="listbox">
                  <div class="cyber-dropdown-header">
                    <span class="header-cat-badge">// ${attrDef.short}: ${attrScore}</span>
                    <span class="header-cat-title">PERÍCIAS DE ${attrDef.name.toUpperCase()}</span>
                  </div>
                  <div class="cyber-dropdown-scroll">
                    ${availablePresets.length === 0 ? `
                      <div class="cyber-dropdown-empty">
                        <span class="empty-bullet">▪</span> Todas as perícias de ${attrDef.name} já foram adicionadas
                      </div>
                    ` : availablePresets.map(p => `
                      <div class="cyber-dropdown-item" role="option" data-attr="${attrKey}" data-value="${escapeHtml(p.name)}" title="${escapeHtml(p.desc || "")}">
                        <div class="cyber-item-row">
                          <span class="cyber-item-name">${escapeHtml(p.name)}</span>
                          ${p.spec ? `<span class="cyber-item-spec">[${escapeHtml(p.spec)}]</span>` : ""}
                        </div>
                        ${p.desc ? `<div class="cyber-item-desc">${escapeHtml(p.desc)}</div>` : ""}
                      </div>
                    `).join("")}
                    <div class="cyber-dropdown-divider"></div>
                    <div class="cyber-dropdown-item cyber-dropdown-item-custom" role="option" data-attr="${attrKey}" data-value="__custom__" title="Adicionar perícia personalizada com nome próprio">
                      <div class="cyber-item-row">
                        <span class="cyber-item-custom-icon">✚</span>
                        <span class="cyber-item-name">+ Outra / Personalizada...</span>
                      </div>
                      <div class="cyber-item-desc">Criar nova perícia com nome e foco personalizados</div>
                    </div>
                  </div>
                </div>
              </div>
              <select class="skill-picker-select" data-attr="${attrKey}" style="display: none;" title="Selecionar e adicionar perícia de ${attrDef.name}">
                <option value="" disabled selected>+ ADICIONAR PERÍCIA...</option>
                ${availablePresets.map(p => `
                  <option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>
                `).join("")}
                <option value="__custom__">+ Outra / Personalizada...</option>
              </select>
            </div>
          </div>
        `;

        if (attrSkills.length === 0) {
          htmlOutput += `
            <div class="skill-category-empty">
              <span class="empty-icon">⬡</span> Nenhuma perícia de ${attrDef.name} adicionada.
            </div>
          `;
        } else {
          attrSkills.forEach(({ skill, originalIndex }) => {
            const hasSpec = hasSkillSpecialization(skill);
            const specActive = isSkillSpecActive(skill);
            const pool = calculateSkillDicePool(char, skill);
            const isKnownPreset = presets.some(p => p.name === skill.name);
            const isCustom = skill.isCustom || !isKnownPreset;
            const desc = skill.description || getSkillDescription(skill.name, attrKey);
            const specToggleTitle = hasSpec
              ? (specActive ? "Especialização ativa (+2d6) — clique para desativar" : "Especialização desativada (0d6) — clique para ativar")
              : "Preencha uma especialização ao lado para ativar (+2d6)";
            const poolTitle = hasSpec
              ? (specActive ? "Reserva Final de D6 (inclui +2d6 da especialização)" : "Reserva Final de D6 (especialização desativada)")
              : "Reserva Final de D6";

            htmlOutput += `
              <div class="skill-tactical-item${hasSpec && !specActive ? " is-spec-disabled" : ""}" data-index="${originalIndex}">
                <div class="skill-name-col">
                  ${isCustom ? `
                    <input 
                      type="text" 
                      class="field-input skill-custom-name-input" 
                      data-index="${originalIndex}" 
                      value="${escapeHtml(skill.name || "")}" 
                      placeholder="Nome da perícia personalizada..." 
                      style="font-size: 0.85rem; padding: 0.2rem 0.45rem;" 
                    />
                  ` : `
                    <div class="name">${escapeHtml(skill.name)}</div>
                  `}
                  ${desc ? `<div class="skill-desc">${escapeHtml(desc)}</div>` : ""}
                </div>
                <div class="attr-tag attr-tag-${escapeHtml(skill.attr)}">[${escapeHtml(attrDef.short)}]</div>
                <div class="skill-spec-control">
                  <input 
                    type="text" 
                    class="field-input field-input-mono skill-spec-input" 
                    data-index="${originalIndex}" 
                    value="${escapeHtml(skill.spec || "")}" 
                    placeholder="Especialização..." 
                    title="Especialização da perícia (+2d6 quando ativa)"
                  />
                  <button
                    type="button"
                    class="btn-spec-toggle ${hasSpec ? (specActive ? "is-active" : "is-inactive") : "is-empty"}"
                    data-index="${originalIndex}"
                    aria-pressed="${hasSpec && specActive ? "true" : "false"}"
                    ${hasSpec ? "" : "disabled"}
                    title="${specToggleTitle}"
                  >
                    <span class="spec-toggle-dot" aria-hidden="true"></span>
                    <span class="spec-toggle-text">+2D</span>
                  </button>
                </div>
                <div class="stepper-tactical">
                  <button type="button" class="btn-skill-dec" data-index="${originalIndex}">-</button>
                  <span class="val">${skill.rating}</span>
                  <button type="button" class="btn-skill-inc" data-index="${originalIndex}">+</button>
                </div>
                <div class="pool-box" title="${poolTitle}">${pool}d6</div>
                <div>
                  <button 
                    type="button"
                    class="btn-term btn-term-primary btn-term-sm btn-roll-skill" 
                    data-index="${originalIndex}"
                    data-skill-name="${escapeHtml(skill.name)}" 
                    data-pool="${pool}" 
                    data-attr="${escapeHtml(attrDef.name)}"
                    style="display: inline-flex; align-items: center; gap: 4px;"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2"/>
                      <circle cx="8" cy="8" r="1.3" fill="currentColor"/>
                      <circle cx="16" cy="16" r="1.3" fill="currentColor"/>
                    </svg>
                    ROLAR
                  </button>
                </div>
                <div>
                  <button type="button" class="btn-term btn-term-sm btn-remove-skill" data-index="${originalIndex}" title="Remover Perícia">✕</button>
                </div>
              </div>
            `;
          });
        }
      });

      container.innerHTML = htmlOutput;

      const focusedSpecToggle = activeEl?.closest?.(".btn-spec-toggle");
      if (activeEl?.classList?.contains("btn-skill-inc")) {
        const idx = activeEl.getAttribute("data-index");
        container.querySelector(`.btn-skill-inc[data-index="${idx}"]`)?.focus();
      } else if (activeEl?.classList?.contains("btn-skill-dec")) {
        const idx = activeEl.getAttribute("data-index");
        container.querySelector(`.btn-skill-dec[data-index="${idx}"]`)?.focus();
      } else if (focusedSpecToggle) {
        const idx = focusedSpecToggle.getAttribute("data-index");
        container.querySelector(`.btn-spec-toggle[data-index="${idx}"]`)?.focus();
      }
    }
  }

  // Perícias de conhecimento
  const ksContainer = document.getElementById("knowledge-skills-container");
  if (ksContainer) {
    const kSkills = char.knowledgeSkills || [];
    const activeEl = document.activeElement;
    const isEditingText = ksContainer.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && ksContainer.querySelectorAll(".ks-name-input").length === kSkills.length) {
      // Mantém o foco se estiver digitando nas perícias de conhecimento
    } else if (kSkills.length === 0) {
      ksContainer.innerHTML = `
        <div class="skill-category-empty">
          <span class="empty-icon">⬡</span> Nenhum idioma ou conhecimento registrado.
        </div>
      `;
    } else {
      ksContainer.innerHTML = kSkills.map((ks, idx) => `
        <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.45rem;">
          <input 
            type="text" 
            class="field-input ks-name-input" 
            data-index="${idx}" 
            value="${escapeHtml(ks.name)}" 
            placeholder="Perícia de Conhecimento / Idioma..." 
            style="flex: 1;" 
          />
          <button type="button" class="btn-term btn-term-sm btn-remove-ks" data-index="${idx}" title="Remover Conhecimento">✕</button>
        </div>
      `).join("");
    }
  }
}


function renderCombatTab(char, derived) {
  // Valores numéricos dos monitores
  const woundVal = document.getElementById("wound-penalty-display");
  if (woundVal) {
    const penalty = derived.woundPenalty;
    woundVal.textContent = penalty === 0 ? "0" : `${penalty} DADOS`;
    woundVal.style.color = penalty < 0 ? "var(--term-red)" : "var(--term-green)";
  }

  // Sincroniza o valor de armadura base no input numérico
  const armorRatingInput = document.getElementById("armor-rating-input");
  if (armorRatingInput && document.activeElement !== armorRatingInput) {
    const raw = char.condition?.armorRating;
    const baseVal = (raw !== undefined && raw !== null && raw !== "") ? Math.max(0, Number(raw) || 0) : 0;
    armorRatingInput.value = baseVal;
  }

  // Visibilidade do Monitor de Armadura vs Alerta Desprotegido
  const unarmoredBanner = document.getElementById("unarmored-alert-banner");
  const armorCard = document.getElementById("card-track-armor");
  const isUnarmored = (derived.armorMax <= 0);

  if (unarmoredBanner && armorCard) {
    if (isUnarmored) {
      unarmoredBanner.style.display = "flex";
      armorCard.style.display = "none";
    } else {
      unarmoredBanner.style.display = "none";
      armorCard.style.display = "";
    }
  }

  // Subtítulo tático com o nome da armadura e bônus de metatipo
  const armorSubtitle = document.getElementById("armor-equipped-subtitle");
  if (armorSubtitle) {
    const raw = char.condition?.armorRating;
    const rating = (raw !== undefined && raw !== null && raw !== "") ? Math.max(0, Number(raw) || 0) : 0;
    const isTroll = char.character?.metatype === "Troll";
    let subText = "";
    if (rating === 0) {
      subText = "SEM ARMADURA";
    } else if (char.condition?.armorName) {
      subText = char.condition.armorName.toUpperCase();
    } else if (rating === 6) {
      subText = "ARMADURA LEVE (6) [+1 PERÍCIA]";
    } else if (rating === 9) {
      subText = "COLETE PADRÃO (9)";
    } else if (rating === 12) {
      subText = "ARMADURA PESADA (12) [-1 PERÍCIA]";
    } else {
      subText = `BLINDAGEM BASE: ${rating}`;
    }
    if (isTroll && rating > 0) {
      subText += " [+3 NATURAL TROLL]";
    }
    armorSubtitle.textContent = subText;
  }

  // Monitores de dano divididos de 3 em 3 caixas
  renderTacticalTrack("armor", derived.armorMax, char.condition.armorDamage || 0, "armor-cell", "val-armor-count");
  renderTacticalTrack("physical", derived.physMax, char.condition.physicalDamage || 0, "phys-cell", "val-phys-count");
  renderTacticalTrack("stun", derived.stunMax, char.condition.stunDamage || 0, "stun-cell", "val-stun-count");

  // Atualiza indicadores de penalidade e status
  updateConditionPills(char, derived);

  // Trunfo
  const edgeVal = document.getElementById("val-edge-count");
  if (edgeVal) {
    const currentEdge = char.condition.edgeCurrent ?? 1;
    edgeVal.textContent = currentEdge;
  }
}

function updateConditionPills(char, derived) {
  const armorPill = document.getElementById("armor-status-pill");
  const armorDmg = char.condition?.armorDamage || 0;
  const armorMax = derived.armorMax || 0;
  if (armorPill) {
    if (armorMax <= 0) {
      armorPill.textContent = "DESPROTEGIDO";
      armorPill.className = "condition-status-pill pill-status-warn";
    } else if (armorDmg === 0) {
      armorPill.textContent = "ÍNTEGRA";
      armorPill.className = "condition-status-pill pill-status-ok";
    } else if (armorDmg >= armorMax) {
      armorPill.textContent = "DESTRUÍDA";
      armorPill.className = "condition-status-pill pill-status-danger";
    } else {
      armorPill.textContent = `AVARIADA`;
      armorPill.className = "condition-status-pill pill-status-warn";
    }
  }

  const physPill = document.getElementById("phys-status-pill");
  const physDmg = char.condition?.physicalDamage || 0;
  const physMax = derived.physMax || 10;
  if (physPill) {
    if (physDmg === 0) {
      physPill.textContent = "ÍNTEGRO";
      physPill.className = "condition-status-pill pill-status-ok";
    } else if (physDmg >= physMax) {
      physPill.textContent = "INCAPACITADO";
      physPill.className = "condition-status-pill pill-status-danger";
    } else {
      const p = Math.floor(physDmg / 3);
      if (p > 0) {
        physPill.textContent = `FERIDO (-${p}D)`;
        physPill.className = p >= 2 ? "condition-status-pill pill-status-danger" : "condition-status-pill pill-status-warn";
      } else {
        physPill.textContent = "ARRANHADO";
        physPill.className = "condition-status-pill pill-status-ok";
      }
    }
  }

  const stunPill = document.getElementById("stun-status-pill");
  const stunDmg = char.condition?.stunDamage || 0;
  const stunMax = derived.stunMax || 10;
  if (stunPill) {
    if (stunDmg === 0) {
      stunPill.textContent = "LÚCIDO";
      stunPill.className = "condition-status-pill pill-status-ok";
    } else if (stunDmg >= stunMax) {
      stunPill.textContent = "COLAPSADO";
      stunPill.className = "condition-status-pill pill-status-danger";
    } else {
      const p = Math.floor(stunDmg / 3);
      if (p > 0) {
        stunPill.textContent = `ATORDOADO (-${p}D)`;
        stunPill.className = p >= 2 ? "condition-status-pill pill-status-danger" : "condition-status-pill pill-status-warn";
      } else {
        stunPill.textContent = "FADIGADO";
        stunPill.className = "condition-status-pill pill-status-ok";
      }
    }
  }
}

function renderTacticalTrack(trackType, maxBoxes, currentDamage, cellClass, counterId) {
  const container = document.getElementById(`track-${trackType}-boxes`);
  const counter = document.getElementById(counterId);

  if (counter) counter.textContent = `${currentDamage} / ${maxBoxes}`;
  if (!container) return;

  if (maxBoxes <= 0) {
    container.innerHTML = "";
    return;
  }

  let tripletsHtml = "";
  let currentTripletCells = "";

  for (let i = 1; i <= maxBoxes; i++) {
    const isMarked = i <= currentDamage;
    const isThreshold = (trackType !== "armor") && (i % 3 === 0);
    const penaltyTag = isThreshold ? `-${i / 3}D` : "";

    currentTripletCells += `
      <div 
        class="track-cell ${cellClass} ${isMarked ? "marked" : ""}" 
        data-track="${trackType}" 
        data-index="${i}"
        title="Caixa ${i} (Clique para marcar/limpar)"
      >
        <span>${i}</span>
        ${isThreshold ? `<span class="cell-penalty-sub">${penaltyTag}</span>` : ""}
      </div>
    `;

    if (i % 3 === 0 || i === maxBoxes) {
      tripletsHtml += `<div class="track-triplet">${currentTripletCells}</div>`;
      currentTripletCells = "";
    }
  }

  container.innerHTML = tripletsHtml;
}

export function renderArmorSelectorModal(char) {
  const container = document.getElementById("armor-presets-container");
  if (!container) return;

  const raw = char?.condition?.armorRating;
  const currentRating = (raw !== undefined && raw !== null && raw !== "") ? Math.max(0, Number(raw) || 0) : 0;
  const currentName = char?.condition?.armorName || "";

  container.innerHTML = OFFICIAL_SRA_ARMORS.map(arm => {
    const isSelected = (currentRating === arm.rating) && (!currentName || currentName === arm.name || (currentRating === 0 && arm.rating === 0));
    return `
      <div 
        class="armor-card-option ${isSelected ? "active" : ""}" 
        data-armor-rating="${arm.rating}" 
        data-armor-name="${escapeHtml(arm.name)}"
        role="button"
        tabindex="0"
      >
        <div class="armor-card-header">
          <div class="armor-card-title">${escapeHtml(arm.name)}</div>
          <div class="armor-card-rating">${arm.rating === 0 ? "SEM ARMADURA" : `MÁX: ${arm.rating}`}</div>
        </div>
        <div class="armor-card-badges">
          ${arm.skillMod > 0 ? `<span class="badge-skill-bonus">+${arm.skillMod} Ponto de Perícia</span>` : ""}
          ${arm.skillMod < 0 ? `<span class="badge-skill-penalty">${arm.skillMod} Ponto de Perícia</span>` : ""}
          ${arm.rating === 9 ? `<span class="badge-skill-neutral">Padrão</span>` : ""}
          ${arm.rating === 0 ? `<span class="badge-skill-zero">Desprotegido</span>` : ""}
        </div>
      </div>
    `;
  }).join("");

  const customInput = document.getElementById("input-custom-armor-val");
  if (customInput) {
    customInput.value = currentRating;
  }
}


function renderWeaponsTab(char) {
  const container = document.getElementById("weapons-list-container");
  if (!container) return;

  const weapons = char.weapons || [];
  const activeEl = document.activeElement;
  const isEditingText = container.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
  if (isEditingText && container.querySelectorAll(".weapon-tactical-card").length === weapons.length) {
    return;
  }
  if (weapons.length === 0) {
    container.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-dim); padding: 2rem; text-align: center; border: 1px dashed var(--border-panel); border-radius: var(--radius-xs);">Nenhuma arma registrada.</div>`;
    return;
  }

  const datalistHtml = `
    <datalist id="sra-weapons-datalist">
      ${OFFICIAL_SRA_WEAPONS.map(wp => `<option value="${escapeHtml(wp.name)}">[${escapeHtml(wp.category)}] ${escapeHtml(wp.damage)} (${escapeHtml(wp.range)})</option>`).join("")}
    </datalist>
  `;

  container.innerHTML = datalistHtml + weapons.map((w, idx) => `
    <div class="weapon-tactical-card">
      <div class="weapon-card-header">
        <div class="weapon-reg-title-wrap" style="display: flex; align-items: center; gap: 0.75rem; flex: 1;">
          <span class="weapon-reg-id">ARMA ${String(idx + 1).padStart(2, "0")}</span>
          <input type="text" class="field-input wep-name-input" data-index="${idx}" list="sra-weapons-datalist" value="${escapeHtml(w.name)}" style="font-weight: 700; color: var(--term-green); flex: 1;" placeholder="Nome da Arma..." />
        </div>
        <div style="display: flex; gap: 0.4rem;">
          <button class="btn-term btn-term-danger btn-term-sm btn-remove-weapon" data-index="${idx}">
            ✕ EXCLUIR
          </button>
        </div>
      </div>

      <div class="weapon-metrics-grid">
        <div>
          <div class="field-label">DANO (DV)</div>
          <input type="text" class="field-input field-input-mono wep-dmg-input" data-index="${idx}" value="${escapeHtml(w.damage || "")}" placeholder="Ex: 8F, 6A..." />
        </div>
        <div>
          <div class="field-label">ALCANCE</div>
          <input type="text" class="field-input wep-range-input" data-index="${idx}" value="${escapeHtml(w.range || "")}" placeholder="Ex: Perto, Afastado, Distante" />
        </div>
      </div>

      <div style="margin-top: 0.35rem;">
        <input type="text" class="field-input wep-notes-input" data-index="${idx}" value="${escapeHtml(w.notes || "")}" placeholder="Acessórios e notas..." />
      </div>
    </div>
  `).join("");
}

function renderShadowAmpsTab(char, derived) {
  const container = document.getElementById("shadow-amps-container");
  const essenceCounter = document.getElementById("amps-essence-display");
  const essencePercent = document.getElementById("amps-essence-percent");
  const essenceSegments = document.getElementById("essence-bar-segments");
  if (essenceCounter) essenceCounter.textContent = `${derived.essence.remaining.toFixed(2)} / 6.00`;
  if (essencePercent) {
    const pct = Math.round((derived.essence.remaining / 6.0) * 100);
    essencePercent.textContent = `${pct}% INTATOS`;
  }

  // 12 segmentos de Essência
  if (essenceSegments) {
    let segHtml = "";
    for (let i = 1; i <= 12; i++) {
      const active = i <= Math.round(derived.essence.remaining * 2);
      segHtml += `<div class="meter-segment ${active ? "filled essence-segment" : ""}"></div>`;
    }
    essenceSegments.innerHTML = segHtml;
  }

  if (!container) return;

  const amps = char.shadowAmps || [];
  const activeEl = document.activeElement;
  const isEditingText = container.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
  if (isEditingText && container.querySelectorAll(".amp-diagnostic-item").length === amps.length) {
    return;
  }
  if (amps.length === 0) {
    container.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-dim); padding: 2rem; text-align: center; border: 1px dashed var(--border-panel); border-radius: var(--radius-xs);">Nenhuma amplificação registrada.</div>`;
    return;
  }

  container.innerHTML = amps.map((amp, idx) => `
    <div class="amp-diagnostic-item">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.5rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem; flex: 2;">
          <span class="sys-tag" style="color: var(--term-cyan);">AMP ${String(idx + 1).padStart(2, "0")}</span>
          <input type="text" class="field-input amp-name-input" data-index="${idx}" value="${escapeHtml(amp.name)}" style="font-weight: 700; color: var(--text-bright);" placeholder="Nome da Amplificação..." />
        </div>

        <div style="display: flex; gap: 0.4rem; align-items: center;">
          <div class="stepper-tactical">
            <button class="btn-amp-lvl-dec" data-index="${idx}">-</button>
            <span class="val">Nv ${amp.level || 1}</span>
            <button class="btn-amp-lvl-inc" data-index="${idx}">+</button>
          </div>
          <button class="btn-term btn-term-danger btn-term-sm btn-remove-amp" data-index="${idx}">✕</button>
        </div>
      </div>

      <div style="display: flex; gap: 1rem; align-items: center; font-family: var(--font-mono); font-size: 0.75rem; margin-bottom: 0.4rem;">
        <span style="color: var(--text-muted);">CUSTO DE ESSÊNCIA:</span>
        <input type="number" step="0.1" min="0" max="6" class="field-input field-input-mono amp-ess-input" data-index="${idx}" value="${amp.essenceCost ?? 0}" style="width: 70px; padding: 0.2rem 0.4rem;" />
      </div>

      <div>
        <textarea class="field-input amp-effect-input" data-index="${idx}" placeholder="Efeito da amplificação...">${escapeHtml(amp.effect || "")}</textarea>
      </div>
    </div>
  `).join("");

  if (activeEl?.classList?.contains("btn-amp-lvl-inc")) {
    const idx = activeEl.getAttribute("data-index");
    container.querySelector(`.btn-amp-lvl-inc[data-index="${idx}"]`)?.focus();
  } else if (activeEl?.classList?.contains("btn-amp-lvl-dec")) {
    const idx = activeEl.getAttribute("data-index");
    container.querySelector(`.btn-amp-lvl-dec[data-index="${idx}"]`)?.focus();
  }
}

function renderGearTab(char) {
  // Equipamentos
  const gearContainer = document.getElementById("gear-list-container");
  if (gearContainer) {
    const gear = char.gear || [];
    const activeEl = document.activeElement;
    const isEditingText = gearContainer.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && gearContainer.querySelectorAll(".gear-name-input").length === gear.length) {
      // Mantém o foco se estiver digitando nos equipamentos
    } else if (gear.length === 0) {
      gearContainer.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-dim); padding: 0.5rem 0;">Nenhum equipamento registrado.</div>`;
    } else {
      gearContainer.innerHTML = gear.map((g, idx) => `
        <div class="gear-tactical-row" style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.45rem;">
          <span class="sys-tag" style="color: var(--term-green);">[0${idx + 1}]</span>
          <input type="text" class="field-input gear-name-input" data-index="${idx}" value="${escapeHtml(g.name)}" placeholder="Item..." style="flex: 2;" />
          <input type="number" min="1" class="field-input field-input-mono gear-qty-input" data-index="${idx}" value="${g.qty || 1}" style="width: 60px;" placeholder="Qtd" />
          <input type="text" class="field-input gear-notes-input" data-index="${idx}" value="${escapeHtml(g.notes || "")}" placeholder="Especificações..." style="flex: 3;" />
          <button class="btn-term btn-term-sm btn-remove-gear" data-index="${idx}">✕</button>
        </div>
      `).join("");
    }
  }
}

function renderContactsTab(char) {
  // Contatos
  const contactsContainer = document.getElementById("contacts-list-container");
  if (contactsContainer) {
    const contacts = char.contacts || [];
    const activeEl = document.activeElement;
    const isEditingText = contactsContainer.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
    if (isEditingText && contactsContainer.querySelectorAll(".contact-name-input").length === contacts.length) {
      // Mantém o foco se estiver digitando nos contatos
    } else if (contacts.length === 0) {
      contactsContainer.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-dim); padding: 0.5rem 0;">Nenhum contato registrado.</div>`;
    } else {
      contactsContainer.innerHTML = contacts.map((c, idx) => `
        <div class="weapon-tactical-card">
          <div class="contact-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem;">
            <input type="text" class="field-input contact-name-input" data-index="${idx}" value="${escapeHtml(c.name)}" style="font-weight: 700; color: var(--term-green); flex: 2;" placeholder="Contato..." />
            <input type="text" class="field-input contact-role-input" data-index="${idx}" value="${escapeHtml(c.role || "")}" placeholder="Papel / Ocupação..." style="flex: 2; margin-left: 0.5rem;" />
            <button class="btn-term btn-term-danger btn-term-sm btn-remove-contact" data-index="${idx}" style="margin-left: 0.5rem;">✕</button>
          </div>
          <div class="contact-steppers-row" style="display: flex; gap: 1.5rem; margin: 0.4rem 0;">
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="field-label" style="margin: 0;">CONEXÃO:</span>
              <div class="stepper-tactical">
                <button class="btn-conn-dec" data-index="${idx}">-</button>
                <span class="val">${c.connection || 1}</span>
                <button class="btn-conn-inc" data-index="${idx}">+</button>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="field-label" style="margin: 0;">LEALDADE:</span>
              <div class="stepper-tactical">
                <button class="btn-loy-dec" data-index="${idx}">-</button>
                <span class="val">${c.loyalty || 1}</span>
                <button class="btn-loy-inc" data-index="${idx}">+</button>
              </div>
            </div>
          </div>
          <div>
            <input type="text" class="field-input contact-notes-input" data-index="${idx}" value="${escapeHtml(c.notes || "")}" placeholder="Local de encontro e observações..." />
          </div>
        </div>
      `).join("");

      if (activeEl?.classList?.contains("btn-conn-inc")) {
        const idx = activeEl.getAttribute("data-index");
        contactsContainer.querySelector(`.btn-conn-inc[data-index="${idx}"]`)?.focus();
      } else if (activeEl?.classList?.contains("btn-conn-dec")) {
        const idx = activeEl.getAttribute("data-index");
        contactsContainer.querySelector(`.btn-conn-dec[data-index="${idx}"]`)?.focus();
      } else if (activeEl?.classList?.contains("btn-loy-inc")) {
        const idx = activeEl.getAttribute("data-index");
        contactsContainer.querySelector(`.btn-loy-inc[data-index="${idx}"]`)?.focus();
      } else if (activeEl?.classList?.contains("btn-loy-dec")) {
        const idx = activeEl.getAttribute("data-index");
        contactsContainer.querySelector(`.btn-loy-dec[data-index="${idx}"]`)?.focus();
      }
    }
  }
}


// Renderização da frota de Veículos e Drones operacionais
export function renderVehiclesTab(char, derived) {
  const container = document.getElementById("vehicles-list-container");
  const countBadge = document.getElementById("badge-vehicles-count");
  const vehicles = char?.vehicles || [];

  if (countBadge) {
    countBadge.textContent = vehicles.length;
  }

  if (!container) return;

  const activeEl = document.activeElement;
  const isEditingText = container.contains(activeEl) && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT");
  if (isEditingText && container.querySelectorAll(".vehicle-tactical-card").length === vehicles.length) {
    return;
  }

  if (vehicles.length === 0) {
    container.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-dim); padding: 2rem; text-align: center; border: 1px dashed var(--border-panel); border-radius: var(--radius-xs);">Nenhum veículo ou drone registrado.</div>`;
    return;
  }

  container.innerHTML = vehicles.map((veh, idx) => {
    const isRv = veh.pilotMode === "rv";
    const armorMax = Math.max(1, Number(veh.armorRating) || 8);
    const armorDmg = Math.max(0, Number(veh.armorDamage) || 0);
    const isDrone = veh.type === "drone";
    const isPilotOther = veh.handlingSkill === "pilot_other";

    // Cálculo das reservas de dados baseado nas regras oficiais
    const pilotingData = calculateVehiclePilotingPool(char, veh);
    const defenseData = calculateVehicleDefensePool(char, veh);
    const repairData = calculateVehicleRepairPool(char);

    // Gera caixas de blindagem do veículo em tripletos
    let armorTripletsHtml = "";
    let currentTriplet = "";
    for (let b = 1; b <= armorMax; b++) {
      const isMarked = b <= armorDmg;
      currentTriplet += `
        <div 
          class="track-cell armor-cell vehicle-armor-cell ${isMarked ? "marked" : ""}" 
          data-track="vehicle-armor" 
          data-veh-index="${idx}" 
          data-index="${b}"
          title="Caixa ${b} de blindagem (Clique para marcar/remover dano)"
        >
          <span>${b}</span>
        </div>
      `;
      if (b % 3 === 0 || b === armorMax) {
        armorTripletsHtml += `<div class="track-triplet">${currentTriplet}</div>`;
        currentTriplet = "";
      }
    }

    // Status da armadura do veículo
    let statusPillClass = "pill-status-ok";
    let statusPillText = "ÍNTEGRA";
    if (armorDmg >= armorMax) {
      statusPillClass = "pill-status-danger";
      statusPillText = "PERDA TOTAL / DESATIVADO";
    } else if (armorDmg > 0) {
      statusPillClass = "pill-status-warn";
      statusPillText = `AVARIADA (-${armorDmg} / ${armorMax})`;
    }

    // Armas embarcadas instaladas no chassi
    const weapons = Array.isArray(veh.weapons) ? veh.weapons : [];
    const weaponsHtml = weapons.map((w, wIdx) => {
      const weaponPoolData = calculateVehicleWeaponPool(char, veh);
      return `
        <div class="vehicle-mounted-weapon-row" style="display: flex; gap: 0.5rem; align-items: center; background: rgba(0,0,0,0.25); padding: 0.4rem 0.6rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-xs); margin-bottom: 0.4rem; flex-wrap: wrap;">
          <div style="flex: 2; min-width: 140px;">
            <input type="text" class="field-input veh-wep-name" data-veh-index="${idx}" data-wep-index="${wIdx}" value="${escapeHtml(w.name || "")}" placeholder="Nome do armamento montado..." style="font-weight: 700; color: var(--term-green); font-size: 0.8rem;" />
          </div>
          <div style="width: 75px;">
            <input type="text" class="field-input field-input-mono veh-wep-dmg" data-veh-index="${idx}" data-wep-index="${wIdx}" value="${escapeHtml(w.damage || "")}" placeholder="Dano (8F)" style="font-size: 0.78rem; text-align: center;" />
          </div>
          <div style="flex: 2; min-width: 130px;">
            <input type="text" class="field-input veh-wep-range" data-veh-index="${idx}" data-wep-index="${wIdx}" value="${escapeHtml(w.range || "")}" placeholder="Alcance (Perto/Afastado/Distante)" style="font-size: 0.78rem;" />
          </div>
          <div style="display: flex; gap: 0.35rem; align-items: center;">
            <button type="button" class="btn-term btn-term-primary btn-term-sm btn-roll-veh-weapon" data-veh-index="${idx}" data-wep-index="${wIdx}" data-pool="${weaponPoolData.total}" title="Disparar arma embarcada usando Armas de Veículo">
              ROLAR (${weaponPoolData.total}d6)
            </button>
            <button type="button" class="btn-term btn-term-danger btn-term-sm btn-remove-veh-weapon" data-veh-index="${idx}" data-wep-index="${wIdx}" title="Desacoplar arma">✕</button>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="vehicle-tactical-card ${isRv ? "is-jumped-in" : ""}" data-index="${idx}" style="margin-bottom: 1.25rem;">
        <!-- Cabeçalho do Veículo / Drone -->
        <div class="vehicle-card-topbar" style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.75rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--border-panel);">
          <div style="display: flex; align-items: center; gap: 0.6rem; flex: 1; min-width: 250px;">
            <span class="sys-tag" style="color: ${isDrone ? "var(--term-cyan)" : "var(--term-green)"}; font-weight: 700;">
              ${isDrone ? "DRONE " + String(idx + 1).padStart(2, "0") : "VEÍCULO " + String(idx + 1).padStart(2, "0")}
            </span>
            <input type="text" class="field-input veh-name-input" data-index="${idx}" value="${escapeHtml(veh.name || "")}" placeholder="Modelo do Veículo / Drone..." style="font-weight: 700; color: ${isRv ? "var(--term-cyan)" : "var(--term-green)"}; font-size: 0.95rem; flex: 1;" />
          </div>

          <div style="display: flex; gap: 0.5rem; align-items: center;">
            <!-- Alternador de Modo de Pilotagem: RA Manual vs RV Fuseado (+1D) -->
            <button type="button" class="btn-pilot-mode ${isRv ? "mode-rv is-active" : "mode-ra"}" data-index="${idx}" title="Alternar entre Controle Manual/RA e RV Fuseado (Jumped In)">
              ${isRv ? ">> RV: FUSEADO (+1D)" : "[RA] MANUAL"}
            </button>
            <button type="button" class="btn-term btn-term-danger btn-term-sm btn-remove-vehicle" data-index="${idx}" title="Excluir veículo da frota">
              ✕ EXCLUIR
            </button>
          </div>
        </div>

        <!-- Linha de Categoria, Perícia e Tipo Operacional -->
        <div class="vehicle-specs-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.75rem; margin-bottom: 0.85rem;">
          <div>
            <div class="field-label" style="font-size: 0.65rem;">CATEGORIA / CHASSI</div>
            <input type="text" class="field-input veh-cat-input" data-index="${idx}" value="${escapeHtml(veh.category || "")}" placeholder="Ex: Terrestre / Sedã, Drone Aéreo..." style="font-size: 0.82rem;" />
          </div>
          <div>
            <div class="field-label" style="font-size: 0.65rem;">PERÍCIA DE PILOTAGEM</div>
            <select class="field-input veh-skill-select" data-index="${idx}" style="display: none;">
              <option value="pilot_ground" ${!isPilotOther ? "selected" : ""}>Pilotar (Terrestres) [AGI]</option>
              <option value="pilot_other" ${isPilotOther ? "selected" : ""}>Pilotar (Outros: Aéreos/Aquáticos) [AGI]</option>
            </select>
            <div class="cyber-select-custom veh-select-custom">
              <button type="button" class="cyber-select-trigger" aria-haspopup="listbox" aria-expanded="false" title="Selecionar perícia de pilotagem" style="font-size: 0.82rem;">
                <span class="cyber-select-label">${isPilotOther ? "Pilotar (Outros: Aéreos/Aquáticos) [AGI]" : "Pilotar (Terrestres) [AGI]"}</span>
                <span class="cyber-select-arrow">▾</span>
              </button>
              <div class="cyber-select-menu" role="listbox">
                <div class="cyber-select-option ${!isPilotOther ? "is-selected" : ""}" role="option" data-value="pilot_ground" aria-selected="${!isPilotOther}">
                  <span class="opt-text">Pilotar (Terrestres) [AGI]</span>
                  <span class="opt-check">✓</span>
                </div>
                <div class="cyber-select-option ${isPilotOther ? "is-selected" : ""}" role="option" data-value="pilot_other" aria-selected="${isPilotOther}">
                  <span class="opt-text">Pilotar (Outros: Aéreos/Aquáticos) [AGI]</span>
                  <span class="opt-check">✓</span>
                </div>
              </div>
            </div>
          </div>
          <div>
            <div class="field-label" style="font-size: 0.65rem;">TIPO OPERACIONAL</div>
            <select class="field-input veh-type-select" data-index="${idx}" style="display: none;">
              <option value="vehicle" ${!isDrone ? "selected" : ""}>Veículo Tripulado</option>
              <option value="drone" ${isDrone ? "selected" : ""}>Drone Autônomo / Rigger</option>
            </select>
            <div class="cyber-select-custom veh-select-custom">
              <button type="button" class="cyber-select-trigger" aria-haspopup="listbox" aria-expanded="false" title="Selecionar tipo operacional" style="font-size: 0.82rem;">
                <span class="cyber-select-label">${isDrone ? "Drone Autônomo / Rigger" : "Veículo Tripulado"}</span>
                <span class="cyber-select-arrow">▾</span>
              </button>
              <div class="cyber-select-menu" role="listbox">
                <div class="cyber-select-option ${!isDrone ? "is-selected" : ""}" role="option" data-value="vehicle" aria-selected="${!isDrone}">
                  <span class="opt-text">Veículo Tripulado</span>
                  <span class="opt-check">✓</span>
                </div>
                <div class="cyber-select-option ${isDrone ? "is-selected" : ""}" role="option" data-value="drone" aria-selected="${isDrone}">
                  <span class="opt-text">Drone Autônomo / Rigger</span>
                  <span class="opt-check">✓</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Painel de Rolagens Rápidas do Veículo -->
        <div class="vehicle-tactical-rolls" style="display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.85rem; padding: 0.5rem 0.65rem; background: var(--bg-elevated); border: 1px solid var(--border-panel); border-radius: var(--radius-xs);">
          <button type="button" class="btn-term btn-term-primary btn-term-sm btn-roll-veh-pilot" data-index="${idx}" data-pool="${pilotingData.total}" title="Rolar teste de manobra de pilotagem">
            <span style="margin-right: 3px;">⚄</span> ROLAR PILOTAGEM (${pilotingData.total}d6)
          </button>
          <button type="button" class="btn-term btn-term-sm btn-roll-veh-defense" data-index="${idx}" data-pool="${defenseData.total}" title="Rolar teste de defesa veicular (Agilidade + Lógica)">
            <span style="margin-right: 3px;">🛡</span> DEFESA VEICULAR (${defenseData.total}d6)
          </button>
          <button type="button" class="btn-term btn-term-sm btn-roll-veh-repair" data-index="${idx}" data-pool="${repairData.total}" title="Rolar teste de reparo técnico (Lógica + Engenharia)">
            <span style="margin-right: 3px;">⚙</span> REPARAR (${repairData.total}d6)
          </button>
          ${isRv ? `<span class="sys-tag" style="color: var(--term-cyan); margin-left: auto; font-size: 0.65rem; font-weight: 700;">+1D RV ATIVO</span>` : ""}
        </div>

        <!-- Monitor de Armadura do Veículo (Armor Track) -->
        <div class="vehicle-armor-section" style="margin-bottom: 0.85rem; padding: 0.65rem 0.8rem; background: rgba(0,0,0,0.22); border: 1px solid var(--border-panel); border-radius: var(--radius-xs);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem; flex-wrap: wrap; gap: 0.5rem;">
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="field-label" style="margin: 0; font-size: 0.72rem; font-weight: 700; color: var(--text-bright);">BLINDAGEM DO VEÍCULO</span>
              <div style="display: flex; align-items: center; gap: 0.35rem;">
                <span style="font-size: 0.68rem; color: var(--text-muted); font-family: var(--font-mono);">MÁX:</span>
                <input type="number" min="1" max="40" class="field-input field-input-mono veh-armor-max-input" data-index="${idx}" value="${armorMax}" style="width: 52px; padding: 0.15rem 0.35rem; font-size: 0.78rem; text-align: center;" />
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 0.6rem;">
              <span class="sys-tag" style="color: var(--term-green); font-family: var(--font-mono); font-size: 0.72rem;">${armorDmg} / ${armorMax}</span>
              <span class="condition-status-pill ${statusPillClass}">${statusPillText}</span>
            </div>
          </div>

          <div class="track-triplets-wrapper" style="margin-bottom: 0.45rem;">
            ${armorTripletsHtml}
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
            <span style="font-size: 0.68rem; font-family: var(--font-mono); color: var(--text-dim);">Clique em qualquer caixa para marcar dano.</span>
            <div class="track-quick-actions">
              <button type="button" class="btn-track-action btn-veh-armor-inc" data-veh-index="${idx}">+1 Dano</button>
              <button type="button" class="btn-track-action btn-veh-armor-dec" data-veh-index="${idx}">-1 Dano</button>
              <button type="button" class="btn-track-action btn-veh-armor-clear" data-veh-index="${idx}">Restaurar</button>
            </div>
          </div>
        </div>

        <!-- Armamento Embarcado -->
        <div class="vehicle-weapons-section" style="margin-bottom: 0.85rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem;">
            <div class="field-label" style="margin: 0; font-size: 0.68rem; color: var(--term-green);">ARMAMENTO EMBARCADO & TORRETAS</div>
            <button type="button" class="btn-term btn-term-sm btn-add-veh-weapon" data-veh-index="${idx}" title="Acoplar nova arma ao chassi">+ ACOPLAR ARMA</button>
          </div>
          <div class="vehicle-weapons-container">
            ${weaponsHtml.length > 0 ? weaponsHtml : `<div style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-dim); padding: 0.35rem 0;">// Nenhuma arma montada neste chassi.</div>`}
          </div>
        </div>

        <!-- Modificações, Sensores e Notas -->
        <div>
          <div class="field-label" style="font-size: 0.65rem;">MODIFICAÇÕES, SENSORES & ESPECIFICAÇÕES</div>
          <textarea class="field-input veh-notes-input" data-index="${idx}" placeholder="Acessórios instalados, sensores térmicos, fuso de controle, blindagem especial, etc..." style="min-height: 52px; font-size: 0.8rem; line-height: 1.4;">${escapeHtml(veh.notes || "")}</textarea>
        </div>
      </div>
    `;
  }).join("");
}

function renderNotesTab(char) {
  const notesEl = document.getElementById("char-notes");
  if (notesEl && document.activeElement !== notesEl) {
    notesEl.value = char.notes || "";
  }
}

// Sistema de temas da interface

// Aplica o tema visual selecionado
export function applyTheme(themeId, customHex = null) {
  const root = document.documentElement;

  if (themeId === "custom" && customHex) {
    const rgb = hexToRgb(customHex);
    if (!rgb) return;
    const rgbStr = `${rgb.r}, ${rgb.g}, ${rgb.b}`;
    root.setAttribute("data-theme", "custom");
    root.style.setProperty("--term-green-rgb", rgbStr);
    root.style.setProperty("--term-green", customHex);

    const brightR = Math.min(255, Math.round(rgb.r + (255 - rgb.r) * 0.45));
    const brightG = Math.min(255, Math.round(rgb.g + (255 - rgb.g) * 0.45));
    const brightB = Math.min(255, Math.round(rgb.b + (255 - rgb.b) * 0.45));
    root.style.setProperty("--term-green-bright", `rgb(${brightR}, ${brightG}, ${brightB})`);
    root.style.setProperty("--term-green-dim", `rgba(${rgbStr}, 0.09)`);
    root.style.setProperty("--term-green-dimmer", `rgba(${rgbStr}, 0.04)`);
    root.style.setProperty("--term-green-border", `rgba(${rgbStr}, 0.32)`);
    root.style.setProperty("--term-green-border-strong", `rgba(${rgbStr}, 0.68)`);
    root.style.setProperty("--term-green-glow", `0 0 10px rgba(${rgbStr}, 0.40)`);
    root.style.setProperty("--term-green-glow-lg", `0 0 22px rgba(${rgbStr}, 0.25)`);
    root.style.setProperty("--border-panel", `rgba(${rgbStr}, 0.18)`);
    root.style.setProperty("--border-tech", `rgba(${rgbStr}, 0.28)`);
    root.style.setProperty("--border-bright", `rgba(${rgbStr}, 0.55)`);
    root.style.setProperty("--border-active", customHex);
    root.style.setProperty("--text-code", customHex);

    const bgR = Math.round(rgb.r * 0.025);
    const bgG = Math.round(rgb.g * 0.025);
    const bgB = Math.round(rgb.b * 0.025);
    root.style.setProperty("--bg-void", `rgb(${bgR}, ${bgG}, ${bgB})`);
    root.style.setProperty("--bg-base", `rgb(${bgR + 3}, ${bgG + 4}, ${bgB + 4})`);
    root.style.setProperty("--bg-panel", `rgba(${bgR + 6}, ${bgG + 8}, ${bgB + 8}, 0.88)`);
    root.style.setProperty("--bg-panel-solid", `rgb(${bgR + 6}, ${bgG + 8}, ${bgB + 8})`);
    root.style.setProperty("--bg-card", `rgba(${bgR + 10}, ${bgG + 14}, ${bgB + 14}, 0.72)`);
    root.style.setProperty("--bg-card-solid", `rgb(${bgR + 10}, ${bgG + 14}, ${bgB + 14})`);
    root.style.setProperty("--bg-elevated", `rgba(${bgR + 16}, ${bgG + 22}, ${bgB + 22}, 0.82)`);
    root.style.setProperty("--bg-elevated-solid", `rgb(${bgR + 16}, ${bgG + 22}, ${bgB + 22})`);
  } else {
    // Tema predefinido: usa a classe [data-theme]
    root.removeAttribute("style");
    root.setAttribute("data-theme", themeId || DEFAULT_THEME_ID);
  }

  // Atualiza a cor do indicador no cabeçalho
  const headerDot = document.getElementById("header-theme-dot");
  if (headerDot) {
    if (themeId === "custom" && customHex) {
      headerDot.style.backgroundColor = customHex;
      headerDot.style.boxShadow = `0 0 8px ${customHex}`;
    } else {
      headerDot.style.backgroundColor = "";
      headerDot.style.boxShadow = "";
    }
  }

  // Atualiza o theme-color do navegador
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const computedBg = getComputedStyle(root).getPropertyValue("--bg-base").trim() || "#08090b";
    metaTheme.setAttribute("content", computedBg);
  }

  // Sincroniza os indicadores na tela
  updateThemeIndicators(themeId, customHex);
}

// Renderiza a lista de temas e campos de cor personalizada
export function renderThemeModal(activeThemeId, activeCustomHex = null) {
  const grid = document.getElementById("theme-presets-grid");
  if (!grid) return;

  grid.innerHTML = THEME_PRESETS.map((p) => {
    const isActive = activeThemeId === p.id;
    return `
      <div class="theme-preset-card ${isActive ? "active" : ""}" data-theme-id="${p.id}" tabindex="0" role="button" aria-pressed="${isActive}">
        <div class="theme-card-top">
          <span class="theme-card-swatch" style="background-color: ${p.hex}; color: ${p.hex};"></span>
          <span class="sys-tag" style="color: ${p.hex}; border-color: ${p.hex}55; background: ${p.hex}18; font-size: 0.6rem;">${p.code}</span>
        </div>
        <div class="theme-card-name" style="margin-top: 0.2rem;">${escapeHtml(p.name)}</div>
        ${isActive ? `<div class="theme-card-badge" style="align-self: flex-start; margin-top: 0.3rem;">[● ATIVO]</div>` : ""}
      </div>
    `;
  }).join("");

  const customPicker = document.getElementById("input-theme-custom-picker");
  const customHex = document.getElementById("input-theme-custom-hex");

  if (activeThemeId === "custom" && activeCustomHex) {
    if (customPicker) customPicker.value = activeCustomHex;
    if (customHex) customHex.value = activeCustomHex;
  } else {
    const activePreset = THEME_PRESETS.find(p => p.id === activeThemeId) || THEME_PRESETS[0];
    if (customPicker) customPicker.value = activePreset.hex;
    if (customHex) customHex.value = activePreset.hex;
  }
}

// Atualiza os seletores visuais do tema ativo
export function updateThemeIndicators(activeThemeId, activeCustomHex = null) {
  // Atualiza os cartões de tema
  const cards = document.querySelectorAll(".theme-preset-card");
  cards.forEach((card) => {
    const id = card.dataset.themeId;
    const isActive = id === activeThemeId;
    card.classList.toggle("active", isActive);
    card.setAttribute("aria-pressed", isActive ? "true" : "false");

    // Atualiza a tag de ativo
    let badge = card.querySelector(".theme-card-badge");
    if (isActive && !badge) {
      badge = document.createElement("div");
      badge.className = "theme-card-badge";
      badge.style.alignSelf = "flex-start";
      badge.style.marginTop = "0.3rem";
      badge.textContent = "[● ATIVO]";
      card.appendChild(badge);
    } else if (!isActive && badge) {
      badge.remove();
    }
  });
}

// Abre o modal de temas
export function openThemeModal(activeThemeId, activeCustomHex) {
  const modal = document.getElementById("modal-theme-selector");
  if (!modal) return;
  renderThemeModal(activeThemeId, activeCustomHex);
  openModalWithFocus(modal, ".theme-preset-card.active");
}

// Fecha o modal de temas
export function closeThemeModal() {
  const modal = document.getElementById("modal-theme-selector");
  if (modal) closeModalWithFocus(modal);
}

// Estado interno da aba ativa no modal de autenticação
let authModalTab = "login";

// Sincroniza botão de conta no cabeçalho e banner de inspeção do Mestre
export function syncAccountAndInspectUi() {
  const auth = getCloudAuthState();
  const inspectState = store.getGmInspectState();

  const authBtn = document.getElementById("btn-header-auth");
  const authDot = document.getElementById("header-auth-dot");
  const authLabel = document.getElementById("header-auth-label");

  if (authBtn && authDot && authLabel) {
    if (auth.isAuthenticated) {
      authDot.className = "led-indicator led-green";
      authLabel.textContent = auth.displayName || "CONTA";
      authBtn.title = `Conta conectada (${auth.user?.email || auth.displayName})`;
    } else {
      authDot.className = "led-indicator led-amber";
      authLabel.textContent = "ENTRAR";
      authBtn.title = "Entrar, Criar Conta e Sincronização na Nuvem";
    }
  }

  const gmBanner = document.getElementById("gm-inspect-banner");
  const gmText = document.getElementById("gm-inspect-text");
  if (gmBanner) {
    if (inspectState) {
      const playerLabel = (inspectState.playerName || "JOGADOR").toUpperCase();
      const charLabel = (inspectState.characterAlias || inspectState.characterName || "RUNNER").toUpperCase();
      if (gmText) {
        gmText.textContent = `MODO MESTRE // EDITANDO FICHA DE ${playerLabel} (${charLabel})`;
      }
      gmBanner.style.display = "flex";
    } else {
      gmBanner.style.display = "none";
    }
  }

  const footerStorage = document.getElementById("footer-storage-label");
  if (footerStorage) {
    if (isDesktopEnvironment()) {
      footerStorage.textContent = "%APPDATA%";
    } else if (store.isGmInspecting() || isCloudSessionActive()) {
      footerStorage.textContent = hasLocalPersistenceConsent() ? "NUVEM" : "NUVEM (SÓ ABA)";
    } else {
      footerStorage.textContent = hasLocalPersistenceConsent() ? "NAVEGADOR" : "SÓ NESTA ABA";
    }
  }
}

export function syncPrivacyConsentUi(forceShow = false) {
  const banner = document.getElementById("privacy-consent-banner");
  if (!banner) return;

  if (isDesktopEnvironment() && !forceShow) {
    banner.classList.remove("active");
    return;
  }

  const consent = getLocalStorageConsent();
  const modeBadge = document.getElementById("privacy-current-mode-badge");
  const closeBtn = document.getElementById("btn-close-privacy-banner");

  if (modeBadge) {
    if (consent === "accepted") {
      modeBadge.textContent = "ARMAZENAMENTO LOCAL ATIVO";
      modeBadge.style.color = "var(--term-green-bright)";
    } else if (consent === "essential") {
      modeBadge.textContent = "APENAS ESSENCIAL (ZERO RASTRO NO PC)";
      modeBadge.style.color = "var(--term-cyan)";
    } else {
      modeBadge.textContent = "AGUARDANDO ESCOLHA";
      modeBadge.style.color = "var(--term-amber)";
    }
  }

  if (closeBtn) {
    closeBtn.style.display = (forceShow || consent !== "unset") ? "inline-flex" : "none";
  }

  if (forceShow || consent === "unset") {
    banner.classList.add("active");
  } else {
    banner.classList.remove("active");
  }
}

export function hidePrivacyConsentBanner() {
  const banner = document.getElementById("privacy-consent-banner");
  if (banner) banner.classList.remove("active");
}

export function setAuthModalFeedback(message = "", type = "info") {
  const box = document.getElementById("auth-feedback-box");
  if (!box) return;
  box.classList.remove("is-error", "is-success");
  if (!message) {
    box.style.display = "none";
    box.textContent = "";
    return;
  }
  if (type === "error") box.classList.add("is-error");
  if (type === "success") box.classList.add("is-success");
  box.textContent = message;
  box.style.display = "block";
}

export function setAuthModalTab(tab = "login") {
  authModalTab = (tab === "signup" || tab === "reset") ? tab : "login";
  setAuthModalFeedback("");
  renderAuthModal();
}

export function getAuthModalTab() {
  return authModalTab;
}

export function renderAuthModal() {
  const auth = getCloudAuthState();
  const loggedOutView = document.getElementById("auth-logged-out-view");
  const loggedInView = document.getElementById("auth-logged-in-view");
  if (!loggedOutView || !loggedInView) return;

  if (!auth.isAuthenticated) {
    loggedOutView.style.display = "flex";
    loggedInView.style.display = "none";

    document.getElementById("tab-btn-auth-login")?.classList.toggle("active", authModalTab === "login");
    document.getElementById("tab-btn-auth-signup")?.classList.toggle("active", authModalTab === "signup");
    document.getElementById("tab-btn-auth-reset")?.classList.toggle("active", authModalTab === "reset");

    const nameWrap = document.getElementById("auth-field-name-wrap");
    const passWrap = document.getElementById("auth-field-password-wrap");
    const passInput = document.getElementById("auth-input-password");
    const submitBtn = document.getElementById("btn-auth-submit");

    if (nameWrap) nameWrap.style.display = authModalTab === "signup" ? "block" : "none";
    if (passWrap) passWrap.style.display = authModalTab === "reset" ? "none" : "block";
    if (passInput) {
      passInput.setAttribute("autocomplete", authModalTab === "signup" ? "new-password" : "current-password");
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      if (authModalTab === "signup") {
        submitBtn.textContent = "CRIAR CONTA E SINCRONIZAR";
      } else if (authModalTab === "reset") {
        submitBtn.textContent = "ENVIAR E-MAIL DE REDEFINIÇÃO";
      } else {
        submitBtn.textContent = "ENTRAR NA CONTA";
      }
    }
    return;
  }

  loggedOutView.style.display = "none";
  loggedInView.style.display = "flex";

  const emailEl = document.getElementById("auth-account-email");
  const nameInput = document.getElementById("auth-profile-name-input");
  const migrateBox = document.getElementById("auth-migrate-box");
  const migrateText = document.getElementById("auth-migrate-text");

  if (emailEl) {
    emailEl.textContent = auth.user?.email || auth.displayName || "CONTA CONECTADA";
  }
  if (nameInput && document.activeElement !== nameInput) {
    nameInput.value = auth.displayName || "";
  }

  const unmigrated = getUnmigratedGuestCharacters(auth.user?.id);
  if (migrateBox) {
    if (unmigrated.length > 0) {
      migrateBox.style.display = "block";
      if (migrateText) {
        migrateText.textContent = `Você possui ${unmigrated.length} ficha(s) salva(s) localmente neste dispositivo que ainda não foram enviadas para esta conta.`;
      }
    } else {
      migrateBox.style.display = "none";
    }
  }
}

export function openAuthModal(initialTab = null) {
  if (initialTab === "login" || initialTab === "signup" || initialTab === "reset") {
    authModalTab = initialTab;
  }
  setAuthModalFeedback("");
  renderAuthModal();
  const modal = document.getElementById("modal-auth");
  if (modal) openModalWithFocus(modal, "#auth-input-email");
}

export function closeAuthModal() {
  const modal = document.getElementById("modal-auth");
  if (modal) closeModalWithFocus(modal);
}

function formatMiniDiceRow(roll) {
  const dice = Array.isArray(roll?.dice) ? roll.dice : [];
  if (dice.length === 0) return "";
  return `
    <div class="roll-feed-dice-row">
      ${dice.map((d) => {
        const val = Number(d?.val ?? d?.value ?? 0);
        const isHit = Boolean(d?.isHit) || val >= 5;
        const isAnarchy = Boolean(d?.isAnarchyDie || d?.isAnarchy);
        const isOne = val === 1;
        const classes = [
          "roll-mini-die",
          isHit ? "is-hit" : "",
          isAnarchy ? "is-anarchy" : "",
          isOne ? "is-one" : ""
        ].filter(Boolean).join(" ");
        const title = isAnarchy ? `Dado de Anarquia: ${val}` : `D6: ${val}`;
        return `<span class="${classes}" title="${title}">${val}${isAnarchy ? "A" : ""}</span>`;
      }).join("")}
    </div>
  `;
}

function renderRollsFeedHtml(rolls = []) {
  if (!Array.isArray(rolls) || rolls.length === 0) {
    return `<div style="font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-dim); padding: 0.65rem 0;">// Nenhuma rolagem registrada nesta campanha ainda. Use o botão ROLAR DADOS (D6) com uma ficha desta campanha selecionada.</div>`;
  }

  return rolls.map((roll) => {
    const isGlitch = Boolean(roll.isGlitch || roll.isAnarchyGlitch);
    const isExploit = Boolean(roll.isAnarchyExploit);
    const isSecret = Boolean(roll.isGmSecret);
    const itemClasses = [
      "roll-feed-item",
      isGlitch ? "has-glitch" : "",
      isExploit ? "has-exploit" : "",
      isSecret ? "is-secret-roll" : ""
    ].filter(Boolean).join(" ");

    const charLabel = roll.characterAlias ? ` (${escapeHtml(roll.characterAlias)})` : "";
    const statusTags = [
      roll.specUsed ? `<span class="sys-tag" style="color: var(--term-cyan); font-size: 0.6rem;">ESP: ${escapeHtml(roll.specName || "+2D")}</span>` : "",
      roll.useEdgePreRoll ? `<span class="sys-tag" style="color: var(--term-amber); font-size: 0.6rem;">TRUNFO +3D</span>` : "",
      roll.isEdgeReroll ? `<span class="sys-tag" style="color: var(--term-amber); font-size: 0.6rem;">RERROLAGEM TRUNFO</span>` : "",
      isSecret ? `<span class="sys-tag" style="color: var(--term-amber-bright); font-size: 0.6rem;">ROLAGEM SECRETA DO MESTRE</span>` : "",
      isGlitch ? `<span class="sys-tag" style="color: var(--term-red-bright); font-size: 0.6rem;">${roll.useAnarchyDie ? "COMPLICAÇÃO ANARQUIA" : "FALHA"}</span>` : "",
      isExploit ? `<span class="sys-tag" style="color: var(--term-cyan); font-size: 0.6rem;">PROEZA (5/6 NA ANARQUIA)</span>` : ""
    ].filter(Boolean).join(" ");

    return `
      <div class="${itemClasses}">
        <div class="roll-feed-top">
          <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
            <strong style="color: var(--text-bright); font-size: 0.84rem;">${escapeHtml(roll.rollerName || "Runner")}${charLabel}</strong>
            <span style="font-family: var(--font-mono); font-size: 0.74rem; color: var(--term-green);">// ${escapeHtml(roll.rollTitle || "Rolagem D6")} (${Number(roll.poolSize) || 0}d6)</span>
            ${statusTags}
          </div>
          <div style="display: flex; align-items: center; gap: 0.55rem;">
            <span class="sys-tag" style="color: ${roll.hits > 0 ? "var(--term-green-bright)" : "var(--text-muted)"}; font-weight: 700;">
              ${Number(roll.hits) || 0} ACERTO${Number(roll.hits) === 1 ? "" : "S"}
            </span>
            <span style="font-family: var(--font-mono); font-size: 0.68rem; color: var(--text-dim);">${escapeHtml(roll.timestamp || "")}</span>
          </div>
        </div>
        ${formatMiniDiceRow(roll)}
      </div>
    `;
  }).join("");
}

function renderGmRosterHtml(gmRoster = [], campaignId) {
  const players = (Array.isArray(gmRoster) ? gmRoster : []).filter(m => m.role !== "gm");
  if (players.length === 0) {
    return `<div style="font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-dim); padding: 0.5rem 0;">// Nenhum jogador entrou nesta campanha ainda. Copie e envie o link de convite acima.</div>`;
  }

  return `<div class="gm-players-grid">${players.map((member) => {
    const ch = member.character;
    const derived = ch ? calculateDerivedStats(ch) : null;
    const physMax = derived?.physMax ?? 9;
    const physDmg = Number(ch?.condition?.physicalDamage) || 0;
    const stunMax = derived?.stunMax ?? 9;
    const stunDmg = Number(ch?.condition?.stunDamage) || 0;
    const armorMax = derived?.armorMax ?? 0;
    const armorDmg = Number(ch?.condition?.armorDamage) || 0;
    const armorRem = Math.max(0, armorMax - armorDmg);
    const edgeCur = ch?.condition?.edgeCurrent ?? (ch?.attributes?.edg?.base ?? 1);
    const edgeMax = ch?.attributes?.edg?.base ?? 6;
    const plotPts = Number(ch?.character?.plotPoints) || 0;
    const woundPenalty = derived?.woundPenalty ?? 0;
    const charTitle = ch
      ? escapeHtml(ch.character?.alias || ch.character?.name || "Runner sem nome")
      : (member.characterAlias || member.characterName ? escapeHtml(member.characterAlias || member.characterName) : "Sem ficha vinculada");
    const charSub = ch
      ? `${escapeHtml(ch.character?.metatype || "Humano")}${ch.character?.archetype ? ` // ${escapeHtml(ch.character.archetype)}` : ""}`
      : "Jogador ainda não vinculou uma ficha";

    return `
      <div class="gm-player-card">
        <div class="gm-player-header">
          <div>
            <div style="font-family: var(--font-tech); font-size: 0.66rem; color: var(--term-green); letter-spacing: 0.08em;">
              JOGADOR: ${escapeHtml(member.playerName || "Runner")}
            </div>
            <div style="font-family: var(--font-heading); font-size: 1.05rem; font-weight: 700; color: var(--text-bright); margin-top: 0.1rem;">
              ${charTitle}
            </div>
            <div style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted);">
              ${charSub}
            </div>
          </div>
          <span class="sys-tag" style="color: ${woundPenalty < 0 ? "var(--term-red-bright)" : "var(--term-green)"}; font-size: 0.62rem;">
            FERIM: ${woundPenalty}
          </span>
        </div>

        ${ch ? `
          <div class="gm-player-metrics">
            <div class="gm-mini-stat">
              <span class="m-lbl">FÍSICO</span>
              <span class="m-val" style="color: var(--term-red-bright);">${physDmg}/${physMax}</span>
            </div>
            <div class="gm-mini-stat">
              <span class="m-lbl">ATORD.</span>
              <span class="m-val" style="color: var(--term-cyan);">${stunDmg}/${stunMax}</span>
            </div>
            <div class="gm-mini-stat">
              <span class="m-lbl">ARMADURA</span>
              <span class="m-val" style="color: var(--term-amber);">${armorRem}/${armorMax}</span>
            </div>
            <div class="gm-mini-stat">
              <span class="m-lbl">TRUNFO</span>
              <span class="m-val" style="color: var(--term-green);">${edgeCur}/${edgeMax}</span>
            </div>
            <div class="gm-mini-stat">
              <span class="m-lbl">TRAMA</span>
              <span class="m-val" style="color: var(--term-purple);">${plotPts}</span>
            </div>
            <div class="gm-mini-stat">
              <span class="m-lbl">KARMA</span>
              <span class="m-val">${Number(ch.character?.karma) || 0}</span>
            </div>
          </div>
        ` : ""}

        <div style="display: flex; gap: 0.45rem; justify-content: flex-end; flex-wrap: wrap; margin-top: auto;">
          ${ch ? `
            <button type="button" class="btn-term btn-term-sm btn-term-primary btn-gm-open-sheet"
              data-member-user-id="${escapeHtml(member.userId)}"
              data-char-id="${escapeHtml(member.characterId)}">
              ABRIR / EDITAR FICHA
            </button>
          ` : ""}
          <button type="button" class="btn-term btn-term-sm btn-term-danger btn-gm-remove-player"
            data-campaign-id="${escapeHtml(campaignId)}"
            data-member-user-id="${escapeHtml(member.userId)}"
            data-player-name="${escapeHtml(member.playerName || "Jogador")}">
            REMOVER
          </button>
        </div>
      </div>
    `;
  }).join("")}</div>`;
}

export function renderCampaignsTab() {
  const auth = getCloudAuthState();
  const loggedOutBox = document.getElementById("campaigns-logged-out-box");
  const loggedInBox = document.getElementById("campaigns-logged-in-box");
  if (!loggedOutBox || !loggedInBox) return;

  if (!auth.isAuthenticated) {
    loggedOutBox.style.display = "block";
    loggedInBox.style.display = "none";
    return;
  }

  loggedOutBox.style.display = "none";
  loggedInBox.style.display = "block";

  const listEl = document.getElementById("campaigns-list-container");
  const detailEl = document.getElementById("campaign-detail-container");
  const snap = getCampaignStateSnapshot();

  if (listEl) {
    if (!snap.campaigns || snap.campaigns.length === 0) {
      listEl.innerHTML = `<div style="font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-dim);">// Você ainda não participa de nenhuma campanha. Crie uma mesa como Mestre ou cole um link de convite acima.</div>`;
    } else {
      listEl.innerHTML = snap.campaigns.map((camp) => {
        const isActive = camp.campaign_id === snap.selectedCampaignId;
        const isGm = camp.my_role === "gm";
        return `
          <button type="button" class="campaign-select-card ${isActive ? "active" : ""}" data-campaign-id="${escapeHtml(camp.campaign_id)}">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
              <span class="campaign-card-title">${escapeHtml(camp.name || "Campanha")}</span>
              <span class="sys-tag" style="color: ${isGm ? "var(--term-amber)" : "var(--term-green)"}; font-size: 0.6rem;">
                ${isGm ? "MESTRE" : "JOGADOR"}
              </span>
            </div>
            <div class="campaign-card-meta">
              <span>Mestre: ${escapeHtml(camp.gm_name || "---")}</span>
              <span>${Number(camp.member_count) || 1} participante(s)</span>
            </div>
          </button>
        `;
      }).join("");
    }
  }

  if (detailEl) {
    const camp = snap.selectedCampaign;
    if (!camp) {
      detailEl.innerHTML = "";
      return;
    }

    const isGm = camp.my_role === "gm";
    const inviteLink = camp.invite_code ? buildCampaignInviteLink(camp.invite_code) : "";
    const myRoster = store.getRoster();

    const gmControlsHtml = isGm ? `
      <div class="term-panel bracket-box" style="margin-top: 1.1rem;">
        <div class="term-panel-header">
          <div class="term-panel-title">
            <span class="prefix">05.4</span> Link de Convite &amp; Visão do Mestre
          </div>
          <span class="sys-tag" style="color: var(--term-amber);">MODO MESTRE ATIVO</span>
        </div>
        <div class="term-panel-body" style="display: flex; flex-direction: column; gap: 0.9rem;">
          <div class="campaign-invite-box">
            <span style="font-family: var(--font-tech); font-size: 0.66rem; color: var(--text-muted);">CONVITE:</span>
            <span class="campaign-invite-url" title="${escapeHtml(inviteLink)}">${escapeHtml(inviteLink)}</span>
            <button type="button" class="btn-term btn-term-sm btn-term-primary btn-copy-campaign-link" data-link="${escapeHtml(inviteLink)}">COPIAR LINK</button>
            <button type="button" class="btn-term btn-term-sm btn-regen-campaign-link" data-campaign-id="${escapeHtml(camp.campaign_id)}" title="Gerar um novo link e invalidar o anterior">RENOVAR LINK</button>
          </div>

          <div>
            <div class="field-label" style="margin-bottom: 0.5rem;">RUNNERS NA MESA (VISÍVEL E EDITÁVEL APENAS PELO MESTRE)</div>
            ${renderGmRosterHtml(snap.gmRoster, camp.campaign_id)}
          </div>

          <div style="display: flex; justify-content: flex-end; padding-top: 0.45rem; border-top: 1px dashed var(--border-panel);">
            <button type="button" class="btn-term btn-term-sm btn-term-danger btn-delete-campaign" data-campaign-id="${escapeHtml(camp.campaign_id)}" data-campaign-name="${escapeHtml(camp.name || "")}">
              ENCERRAR E EXCLUIR CAMPANHA
            </button>
          </div>
        </div>
      </div>
    ` : `
      <div class="term-panel bracket-box" style="margin-top: 1.1rem;">
        <div class="term-panel-header">
          <div class="term-panel-title">
            <span class="prefix">05.4</span> Minha Participação na Mesa
          </div>
          <span class="sys-tag" style="color: var(--term-green);">MESTRE: ${escapeHtml(camp.gm_name || "---")}</span>
        </div>
        <div class="term-panel-body" style="display: flex; justify-content: space-between; align-items: flex-end; gap: 0.85rem; flex-wrap: wrap;">
          <div class="field-block" style="margin: 0; flex: 1; min-width: 220px;">
            <div class="field-label">MINHA FICHA VINCULADA NESTA CAMPANHA (PRIVADA PARA OUTROS JOGADORES)</div>
            <select id="select-campaign-my-char" class="field-input" data-campaign-id="${escapeHtml(camp.campaign_id)}">
              <option value="">— Nenhuma ficha vinculada —</option>
              ${myRoster.map((c) => {
                const label = c.character?.alias || c.character?.name || "Runner sem nome";
                const selectedAttr = camp.my_character_id === c.id ? "selected" : "";
                return `<option value="${escapeHtml(c.id)}" ${selectedAttr}>${escapeHtml(label)}</option>`;
              }).join("")}
            </select>
          </div>
          <button type="button" class="btn-term btn-term-sm btn-term-danger btn-leave-campaign" data-campaign-id="${escapeHtml(camp.campaign_id)}" data-campaign-name="${escapeHtml(camp.name || "")}">
            SAIR DA CAMPANHA
          </button>
        </div>
      </div>
    `;

    detailEl.innerHTML = `
      ${gmControlsHtml}
      <div class="term-panel bracket-box" style="margin-top: 1.1rem;">
        <div class="term-panel-header">
          <div class="term-panel-title">
            <span class="prefix">05.5</span> Feed de Rolagens em Tempo Real
          </div>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span class="sys-tag" style="color: var(--term-green);">${snap.campaignRolls.length} REGISTRO(S)</span>
            <button type="button" id="btn-campaign-open-dice" class="btn-term btn-term-sm btn-term-primary">ROLAR DADOS (D6)</button>
          </div>
        </div>
        <div class="term-panel-body">
          <div class="campaign-rolls-feed">
            ${renderRollsFeedHtml(snap.campaignRolls)}
          </div>
        </div>
      </div>
    `;
  }
}

export function openInviteModal(invitePreview) {
  const modal = document.getElementById("modal-campaign-invite");
  if (!modal || !invitePreview) return;

  const codeSub = document.getElementById("invite-code-subtitle");
  const campName = document.getElementById("invite-campaign-name");
  const campGm = document.getElementById("invite-campaign-gm");
  const campDesc = document.getElementById("invite-campaign-desc");
  const charSelect = document.getElementById("select-invite-character");

  modal.setAttribute("data-invite-code", invitePreview.invite_code || "");
  if (codeSub) codeSub.textContent = `CÓDIGO DO CONVITE: ${invitePreview.invite_code || "---"}`;
  if (campName) campName.textContent = invitePreview.name || "Campanha Shadowrun";
  if (campGm) campGm.textContent = `Mestre: ${invitePreview.gm_name || "Desconhecido"}`;
  if (campDesc) campDesc.textContent = invitePreview.description || "";

  if (charSelect) {
    const roster = store.getRoster();
    const activeId = store.getActiveId();
    charSelect.innerHTML = `
      ${roster.map((c) => {
        const label = c.character?.alias || c.character?.name || "Runner sem nome";
        const selectedAttr = c.id === activeId ? "selected" : "";
        return `<option value="${escapeHtml(c.id)}" ${selectedAttr}>${escapeHtml(label)}</option>`;
      }).join("")}
      <option value="">Sem ficha vinculada por enquanto</option>
    `;
  }

  openModalWithFocus(modal, "#select-invite-character");
}

export function closeInviteModal() {
  const modal = document.getElementById("modal-campaign-invite");
  if (modal) closeModalWithFocus(modal);
}

