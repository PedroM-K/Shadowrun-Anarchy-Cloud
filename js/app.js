// Inicialização da aplicação, eventos, abas e modais

import { store } from "./state.js";
import {
  saveCharacter,
  loadSavedTheme,
  saveThemeSetting,
  reloadRosterFromDesktop,
  isCloudSessionActive,
  getCachedCloudRoster,
  getUnmigratedGuestCharacters,
  markGuestMigrationHandled
} from "./storage.js";
import {
  renderApp,
  renderSheetsModal,
  showToast,
  openDiceModal,
  closeDiceModal,
  executeModalRoll,
  initDiceModalListeners,
  openModalWithFocus,
  closeModalWithFocus,
  openDialogModal,
  cancelActiveSystemDialog,
  applyTheme,
  renderThemeModal,
  openThemeModal,
  closeThemeModal,
  renderArmorSelectorModal,
  initCyberSelects,
  syncCyberSelect,
  playTacticalSound,
  syncAccountAndInspectUi,
  renderAuthModal,
  openAuthModal,
  closeAuthModal,
  setAuthModalTab,
  getAuthModalTab,
  setAuthModalFeedback,
  renderCampaignsTab,
  openInviteModal,
  closeInviteModal,
  syncPrivacyConsentUi,
  hidePrivacyConsentBanner
} from "./ui.js";
import { exportCharacterToFile, readJsonFile, validateCharacterData, migrateCharacterData } from "./importer-exporter.js";
import {
  getAttributeTotal,
  calculateWoundPenalty,
  hasSkillSpecialization,
  isSkillSpecActive,
  calculateSkillDicePool,
  calculateVehiclePilotingPool,
  calculateVehicleDefensePool,
  calculateVehicleWeaponPool,
  calculateVehicleRepairPool
} from "./rules.js";
import {
  METATYPES,
  ATTRIBUTE_SKILL_PRESETS,
  OFFICIAL_SKILL_DESCRIPTIONS,
  getSkillDescription,
  OFFICIAL_SRA_WEAPONS,
  THEME_PRESETS,
  DEFAULT_THEME_ID,
  hexToRgb,
  LICENSE_TEXT,
  THIRD_PARTY_NOTICES_TEXT,
  isValidUuid,
  generateCharacterUuid,
  isDesktopEnvironment,
  getLocalStorageConsent,
  setLocalStorageConsent
} from "./constants.js";
import {
  initCloudAuth,
  getCloudAuthState,
  onCloudAuthChange,
  signInCloud,
  signUpCloud,
  sendCloudPasswordReset,
  signOutCloud,
  updateCloudDisplayName,
  fetchCloudCharacters,
  migrateLegacyLocalCharacters
} from "./cloud.js";
import {
  captureInviteFromUrl,
  getPendingInviteCode,
  clearPendingInviteCode,
  onCampaignStateChange,
  setRemoteCharacterHandler,
  resetCampaignState,
  refreshCampaignData,
  selectCampaign,
  createCampaignAndSelect,
  regenerateInviteForCampaign,
  previewInviteByCode,
  acceptCampaignInvite,
  changeMyCampaignCharacter,
  leaveSelectedCampaign,
  removePlayerFromSelectedCampaign,
  deleteSelectedCampaign,
  getCampaignStateSnapshot
} from "./campaigns.js";

// Estado do tema ativo e cache de cor para o efeito Matrix
let currentThemeConfig = { id: DEFAULT_THEME_ID, customHex: null };
let rainColorPrimary = "#00ff66";
let rainColorDim = "rgba(0, 255, 102, 0.65)";

let activeHandledCloudUserId = null;
let cloudListenersInitialized = false;

function translateAuthError(err) {
  const msg = String(err?.message || err || "");
  const low = msg.toLowerCase();
  if (low.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (low.includes("user already registered")) return "Este e-mail já está cadastrado.";
  if (low.includes("password should be at least")) return "A senha deve ter no mínimo 6 caracteres.";
  if (low.includes("email not confirmed")) return "Confirme seu e-mail no link enviado para sua caixa de entrada antes de entrar.";
  if (low.includes("rate limit")) return "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.";
  if (low.includes("unable to validate email")) return "Endereço de e-mail inválido.";
  return msg || "Não foi possível completar a operação na nuvem.";
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function activateMainTab(tabName) {
  const navBtn = document.querySelector(`.nav-link-btn[data-tab="${tabName}"]`);
  if (navBtn) navBtn.click();
}

async function checkAndOpenPendingInvite() {
  const pendingCode = getPendingInviteCode();
  if (!pendingCode) return;

  const auth = getCloudAuthState();
  if (!auth.isAuthenticated) {
    showToast(`Entre ou crie uma conta para aceitar o convite (${pendingCode})`, "info");
    openAuthModal("login");
    return;
  }

  try {
    const preview = await previewInviteByCode(pendingCode);
    openInviteModal(preview);
  } catch (err) {
    clearPendingInviteCode();
    showToast(err.message || "Convite inválido ou expirado.", "error");
  }
}

async function activateSignedInSession(authState) {
  const userId = authState?.user?.id;
  if (!userId) return;
  activeHandledCloudUserId = userId;

  let cloudChars = [];
  let loadedFromCloud = true;
  try {
    cloudChars = await fetchCloudCharacters();
  } catch (err) {
    loadedFromCloud = false;
    console.warn("[Cloud] Falha ao buscar fichas na nuvem:", err);
    cloudChars = getCachedCloudRoster(userId);
  }

  if (loadedFromCloud && cloudChars.length === 0) {
    const unmigrated = getUnmigratedGuestCharacters(userId);
    if (unmigrated.length > 0) {
      try {
        const migrated = await migrateLegacyLocalCharacters(unmigrated);
        if (migrated.length > 0) {
          cloudChars = migrated;
          markGuestMigrationHandled(userId);
          showToast(`${migrated.length} ficha(s) local(is) sincronizada(s) com sua conta!`, "success");
        }
      } catch (err) {
        console.warn("[Cloud] Migração automática falhou:", err);
      }
    }
  }

  store.activateCloudSessionRoster(userId, cloudChars);
  syncAccountAndInspectUi();
  renderAuthModal();
  renderSheetsModal(store.getRoster(), store.getActiveId());

  try {
    await refreshCampaignData({ keepSelection: true });
  } catch (err) {
    console.warn("[Campaigns] Falha ao carregar campanhas:", err);
  }

  renderCampaignsTab();
  if (!loadedFromCloud) {
    showToast("Sem conexão estável: usando cópia local em cache da sua conta.", "info");
  }

  await checkAndOpenPendingInvite();
}

async function initCloudBootSequence() {
  if (!cloudListenersInitialized) {
    cloudListenersInitialized = true;

    onCloudAuthChange(async (authState, eventName) => {
      if (eventName === "SIGNED_OUT" || !authState.isAuthenticated) {
        activeHandledCloudUserId = null;
        resetCampaignState();
        store.deactivateCloudSession();
        syncAccountAndInspectUi();
        renderAuthModal();
        renderCampaignsTab();
        renderSheetsModal(store.getRoster(), store.getActiveId());
        return;
      }

      if (authState.isAuthenticated && authState.user?.id) {
        if (activeHandledCloudUserId !== authState.user.id) {
          await activateSignedInSession(authState);
        } else {
          syncAccountAndInspectUi();
          renderAuthModal();
        }
      }
    });

    onCampaignStateChange(() => {
      if (document.getElementById("tab-campaigns")?.classList.contains("active")) {
        renderCampaignsTab();
      }
      if (document.getElementById("dice-campaign-bar")) {
        syncAccountAndInspectUi();
      }
    });

    setRemoteCharacterHandler((remoteChar) => {
      const applied = store.applyRemoteCharacterUpdate(remoteChar);
      if (applied && !store.isGmInspecting()) {
        showToast("O Mestre atualizou sua ficha em tempo real", "info");
      }
    });
  }

  const authState = await initCloudAuth();
  syncAccountAndInspectUi();
  renderAuthModal();

  if (authState.isAuthenticated && authState.user?.id) {
    await activateSignedInSession(authState);
  } else {
    renderCampaignsTab();
    await checkAndOpenPendingInvite();
  }
}

function setupAuthModalListeners() {
  document.getElementById("btn-header-auth")?.addEventListener("click", () => openAuthModal());
  document.getElementById("btn-campaigns-open-auth")?.addEventListener("click", () => openAuthModal("login"));
  document.getElementById("btn-close-auth-modal")?.addEventListener("click", closeAuthModal);
  document.getElementById("btn-close-auth-modal-footer")?.addEventListener("click", closeAuthModal);

  document.getElementById("tab-btn-auth-login")?.addEventListener("click", () => setAuthModalTab("login"));
  document.getElementById("tab-btn-auth-signup")?.addEventListener("click", () => setAuthModalTab("signup"));
  document.getElementById("tab-btn-auth-reset")?.addEventListener("click", () => setAuthModalTab("reset"));

  const emailInput = document.getElementById("auth-input-email");
  const passInput = document.getElementById("auth-input-password");
  const nameInput = document.getElementById("auth-input-name");
  const submitBtn = document.getElementById("btn-auth-submit");

  const handleAuthSubmit = async () => {
    const mode = getAuthModalTab();
    const email = (emailInput?.value || "").trim();
    const password = passInput?.value || "";
    const displayName = (nameInput?.value || "").trim();

    if (!email || !email.includes("@")) {
      setAuthModalFeedback("Informe um endereço de e-mail válido.", "error");
      emailInput?.focus();
      return;
    }
    if (mode !== "reset" && password.length < 6) {
      setAuthModalFeedback("A senha deve ter pelo menos 6 caracteres.", "error");
      passInput?.focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "CONECTANDO...";
    }
    setAuthModalFeedback("");

    try {
      if (mode === "signup") {
        const res = await signUpCloud(email, password, displayName);
        if (passInput) passInput.value = "";
        if (res.needsEmailConfirmation) {
          setAuthModalFeedback("Conta criada! Verifique sua caixa de entrada e clique no link de confirmação para entrar.", "success");
        } else {
          closeAuthModal();
          showToast("Conta criada e conectada à nuvem!", "success");
        }
      } else if (mode === "reset") {
        await sendCloudPasswordReset(email);
        setAuthModalFeedback("E-mail de redefinição enviado! Verifique sua caixa de entrada ou spam.", "success");
      } else {
        await signInCloud(email, password);
        if (passInput) passInput.value = "";
        closeAuthModal();
        showToast("Conectado à nuvem!", "success");
      }
    } catch (err) {
      setAuthModalFeedback(translateAuthError(err), "error");
    } finally {
      renderAuthModal();
    }
  };

  submitBtn?.addEventListener("click", handleAuthSubmit);
  [emailInput, passInput, nameInput].forEach((el) => {
    el?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAuthSubmit();
      }
    });
  });

  document.getElementById("btn-auth-save-name")?.addEventListener("click", async () => {
    const profileInput = document.getElementById("auth-profile-name-input");
    const newName = (profileInput?.value || "").trim();
    if (!newName) {
      showToast("Informe um apelido válido.", "error");
      return;
    }
    try {
      await updateCloudDisplayName(newName);
      syncAccountAndInspectUi();
      await refreshCampaignData({ keepSelection: true }).catch(() => {});
      renderCampaignsTab();
      showToast("Nome de exibição atualizado!", "success");
    } catch (err) {
      showToast(translateAuthError(err), "error");
    }
  });

  document.getElementById("btn-auth-migrate-local")?.addEventListener("click", async () => {
    const auth = getCloudAuthState();
    const userId = auth.user?.id;
    if (!userId) return;
    const btn = document.getElementById("btn-auth-migrate-local");
    const unmigrated = getUnmigratedGuestCharacters(userId);
    if (unmigrated.length === 0) {
      renderAuthModal();
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = "ENVIANDO...";
    }
    try {
      const migrated = await migrateLegacyLocalCharacters(unmigrated);
      markGuestMigrationHandled(userId);
      const updatedCloud = await fetchCloudCharacters();
      store.activateCloudSessionRoster(userId, updatedCloud);
      renderAuthModal();
      renderSheetsModal(store.getRoster(), store.getActiveId());
      renderCampaignsTab();
      showToast(`${migrated.length} ficha(s) local(is) enviada(s) para a nuvem!`, "success");
    } catch (err) {
      showToast(`Erro ao importar fichas locais: ${err.message}`, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "IMPORTAR PARA A NUVEM";
      }
    }
  });

  document.getElementById("btn-auth-signout")?.addEventListener("click", async () => {
    const confirmed = await openDialogModal({
      mode: "confirm",
      title: "Sair da Conta",
      message: "Deseja desconectar sua conta neste dispositivo? Suas fichas e campanhas continuam salvas na nuvem.",
      confirmLabel: "SAIR DA CONTA",
      danger: true
    });
    if (!confirmed) return;
    await signOutCloud();
    closeAuthModal();
    showToast("Desconectado da nuvem.", "info");
  });
}

function setupInviteModalListeners() {
  document.getElementById("btn-close-invite-modal")?.addEventListener("click", () => {
    clearPendingInviteCode();
    closeInviteModal();
  });
  document.getElementById("btn-invite-cancel")?.addEventListener("click", () => {
    clearPendingInviteCode();
    closeInviteModal();
  });
  document.getElementById("btn-invite-confirm")?.addEventListener("click", async () => {
    const modal = document.getElementById("modal-campaign-invite");
    const inviteCode = modal?.getAttribute("data-invite-code") || "";
    const charId = document.getElementById("select-invite-character")?.value || null;
    const confirmBtn = document.getElementById("btn-invite-confirm");
    if (!inviteCode) return;

    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = "ENTRANDO...";
    }
    try {
      if (charId) {
        const selectedChar = store.getRoster().find(c => c.id === charId) || store.get();
        if (selectedChar && selectedChar.id === charId) {
          await store.pushCharacterToCloud(JSON.parse(JSON.stringify(selectedChar)), { isGmEdit: false });
        }
      }
      await acceptCampaignInvite(inviteCode, charId || null);
      const joinInput = document.getElementById("input-join-campaign-code");
      if (joinInput) joinInput.value = "";
      closeInviteModal();
      activateMainTab("campaigns");
      renderCampaignsTab();
      showToast("Você entrou na campanha com sucesso!", "success");
    } catch (err) {
      showToast(translateAuthError(err), "error");
    } finally {
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = "ENTRAR NA CAMPANHA";
      }
    }
  });
}

function setupCampaignsTabListeners() {
  document.getElementById("btn-header-campaigns")?.addEventListener("click", () => {
    activateMainTab("campaigns");
  });

  document.getElementById("btn-exit-gm-inspect")?.addEventListener("click", () => {
    store.exitGmInspectMode();
    syncAccountAndInspectUi();
    activateMainTab("campaigns");
    renderCampaignsTab();
    showToast("Modo Mestre encerrado. Retornando às suas fichas.", "info");
  });

  document.getElementById("btn-refresh-campaigns")?.addEventListener("click", async () => {
    try {
      await refreshCampaignData({ keepSelection: true });
      renderCampaignsTab();
      showToast("Campanhas e mesa atualizadas.", "info");
    } catch (err) {
      showToast(translateAuthError(err), "error");
    }
  });

  const handleCreateCampaign = async () => {
    const nameInput = document.getElementById("input-new-campaign-name");
    const createBtn = document.getElementById("btn-create-campaign");
    const name = (nameInput?.value || "").trim();
    if (!name) {
      showToast("Informe o nome da campanha.", "error");
      nameInput?.focus();
      return;
    }
    if (createBtn) {
      createBtn.disabled = true;
      createBtn.textContent = "CRIANDO...";
    }
    try {
      await createCampaignAndSelect(name);
      if (nameInput) nameInput.value = "";
      renderCampaignsTab();
      showToast("Campanha criada! Copie o link de convite para os jogadores.", "success");
    } catch (err) {
      showToast(translateAuthError(err), "error");
    } finally {
      if (createBtn) {
        createBtn.disabled = false;
        createBtn.textContent = "+ CRIAR MESA";
      }
    }
  };

  document.getElementById("btn-create-campaign")?.addEventListener("click", handleCreateCampaign);
  document.getElementById("input-new-campaign-name")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreateCampaign();
    }
  });

  const handleJoinLookup = async () => {
    const codeInput = document.getElementById("input-join-campaign-code");
    const lookupBtn = document.getElementById("btn-join-campaign-lookup");
    const raw = (codeInput?.value || "").trim();
    if (!raw) {
      showToast("Cole o link ou código SR-... da campanha.", "error");
      codeInput?.focus();
      return;
    }
    if (lookupBtn) {
      lookupBtn.disabled = true;
      lookupBtn.textContent = "BUSCANDO...";
    }
    try {
      const preview = await previewInviteByCode(raw);
      openInviteModal(preview);
    } catch (err) {
      showToast(translateAuthError(err), "error");
    } finally {
      if (lookupBtn) {
        lookupBtn.disabled = false;
        lookupBtn.textContent = "ENTRAR NA MESA";
      }
    }
  };

  document.getElementById("btn-join-campaign-lookup")?.addEventListener("click", handleJoinLookup);
  document.getElementById("input-join-campaign-code")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleJoinLookup();
    }
  });

  const tabEl = document.getElementById("tab-campaigns");
  tabEl?.addEventListener("click", async (e) => {
    const target = e.target;

    const card = target.closest(".campaign-select-card");
    if (card) {
      const campId = card.getAttribute("data-campaign-id");
      if (campId) {
        await selectCampaign(campId);
        renderCampaignsTab();
      }
      return;
    }

    const copyBtn = target.closest(".btn-copy-campaign-link");
    if (copyBtn) {
      const link = copyBtn.getAttribute("data-link") || "";
      const copied = await copyTextToClipboard(link);
      if (copied) {
        showToast("Link de convite copiado!", "success");
      } else {
        await openDialogModal({
          mode: "prompt",
          title: "Link de Convite da Campanha",
          message: "Copie o link abaixo e envie para seus jogadores:",
          defaultValue: link,
          confirmLabel: "FECHAR"
        });
      }
      return;
    }

    const regenBtn = target.closest(".btn-regen-campaign-link");
    if (regenBtn) {
      const campId = regenBtn.getAttribute("data-campaign-id");
      if (!campId) return;
      const ok = await openDialogModal({
        mode: "confirm",
        title: "Gerar Novo Link de Convite",
        message: "O link anterior deixará de funcionar imediatamente para novos convites. Deseja continuar?",
        confirmLabel: "RENOVAR LINK"
      });
      if (!ok) return;
      try {
        await regenerateInviteForCampaign(campId);
        renderCampaignsTab();
        showToast("Novo link de convite gerado!", "success");
      } catch (err) {
        showToast(translateAuthError(err), "error");
      }
      return;
    }

    const gmOpenBtn = target.closest(".btn-gm-open-sheet");
    if (gmOpenBtn) {
      const userId = gmOpenBtn.getAttribute("data-member-user-id");
      const charId = gmOpenBtn.getAttribute("data-char-id");
      const snap = getCampaignStateSnapshot();
      const member = snap.gmRoster.find(m => m.userId === userId || m.characterId === charId);
      if (member && member.character) {
        store.enterGmInspectMode(member.character, {
          campaignId: snap.selectedCampaignId,
          playerName: member.playerName,
          characterId: member.characterId,
          characterAlias: member.characterAlias,
          characterName: member.characterName
        });
        syncAccountAndInspectUi();
        activateMainTab("overview");
        showToast(`Modo Mestre // Editando ficha de ${member.playerName}`, "info");
      }
      return;
    }

    const gmRemoveBtn = target.closest(".btn-gm-remove-player");
    if (gmRemoveBtn) {
      const campId = gmRemoveBtn.getAttribute("data-campaign-id");
      const memberUserId = gmRemoveBtn.getAttribute("data-member-user-id");
      const playerName = gmRemoveBtn.getAttribute("data-player-name") || "este jogador";
      const ok = await openDialogModal({
        mode: "confirm",
        title: "Remover Jogador",
        message: `Remover "${playerName}" desta campanha? A ficha dele continua salva na conta pessoal dele, mas você perderá acesso a ela.`,
        confirmLabel: "REMOVER",
        danger: true
      });
      if (!ok) return;
      try {
        await removePlayerFromSelectedCampaign(campId, memberUserId);
        renderCampaignsTab();
        showToast("Jogador removido da campanha.", "info");
      } catch (err) {
        showToast(translateAuthError(err), "error");
      }
      return;
    }

    const delCampBtn = target.closest(".btn-delete-campaign");
    if (delCampBtn) {
      const campId = delCampBtn.getAttribute("data-campaign-id");
      const campName = delCampBtn.getAttribute("data-campaign-name") || "esta campanha";
      const ok = await openDialogModal({
        mode: "confirm",
        title: "Excluir Campanha",
        message: `Excluir permanentemente a campanha "${campName}" e todo o histórico de rolagens da mesa? As fichas individuais dos jogadores não serão apagadas.`,
        confirmLabel: "EXCLUIR CAMPANHA",
        danger: true
      });
      if (!ok) return;
      try {
        await deleteSelectedCampaign(campId);
        renderCampaignsTab();
        showToast("Campanha excluída.", "info");
      } catch (err) {
        showToast(translateAuthError(err), "error");
      }
      return;
    }

    const leaveCampBtn = target.closest(".btn-leave-campaign");
    if (leaveCampBtn) {
      const campId = leaveCampBtn.getAttribute("data-campaign-id");
      const campName = leaveCampBtn.getAttribute("data-campaign-name") || "esta campanha";
      const ok = await openDialogModal({
        mode: "confirm",
        title: "Sair da Campanha",
        message: `Deseja sair de "${campName}"? Sua ficha continua segura na sua conta.`,
        confirmLabel: "SAIR DA MESA",
        danger: true
      });
      if (!ok) return;
      try {
        await leaveSelectedCampaign(campId);
        renderCampaignsTab();
        showToast("Você saiu da campanha.", "info");
      } catch (err) {
        showToast(translateAuthError(err), "error");
      }
      return;
    }

    if (target.id === "btn-campaign-open-dice" || target.closest("#btn-campaign-open-dice")) {
      document.getElementById("btn-header-dice")?.click();
    }
  });

  tabEl?.addEventListener("change", async (e) => {
    const selectEl = e.target.closest("#select-campaign-my-char");
    if (!selectEl) return;
    const campId = selectEl.getAttribute("data-campaign-id");
    const charId = selectEl.value || null;
    try {
      if (charId) {
        const selectedChar = store.getRoster().find(c => c.id === charId) || store.get();
        if (selectedChar && selectedChar.id === charId) {
          await store.pushCharacterToCloud(JSON.parse(JSON.stringify(selectedChar)), { isGmEdit: false });
        }
      }
      await changeMyCampaignCharacter(campId, charId);
      renderCampaignsTab();
      showToast("Ficha vinculada atualizada na campanha!", "success");
    } catch (err) {
      showToast(translateAuthError(err), "error");
    }
  });
}

function setupPrivacyConsentControls() {
  const persistCurrentPreferencesToActiveStore = () => {
    try {
      saveThemeSetting(currentThemeConfig.id, currentThemeConfig.customHex);
    } catch {}
    if (!store.isGmInspecting()) {
      store.forceSaveNow();
    }
  };

  syncPrivacyConsentUi(false);

  document.getElementById("btn-open-privacy-modal")?.addEventListener("click", () => {
    syncPrivacyConsentUi(true);
  });

  document.getElementById("btn-close-privacy-banner")?.addEventListener("click", () => {
    hidePrivacyConsentBanner();
  });

  document.getElementById("btn-privacy-accept")?.addEventListener("click", () => {
    setLocalStorageConsent("accepted");
    persistCurrentPreferencesToActiveStore();
    hidePrivacyConsentBanner();
    syncAccountAndInspectUi();
    showToast("Armazenamento local autorizado neste navegador.", "success");
  });

  document.getElementById("btn-privacy-decline")?.addEventListener("click", () => {
    setLocalStorageConsent("essential");
    persistCurrentPreferencesToActiveStore();
    hidePrivacyConsentBanner();
    syncAccountAndInspectUi();
    showToast("Modo apenas essencial ativo: nada fica gravado permanentemente no PC.", "info");
  });
}

function bootTerminal() {
  try {
    // Define o título da aba no navegador dinamicamente para não gerar prévias indesejadas em links
    document.title = "Terminal Clandestino de Gerenciamento de Runner — Shadowrun: Anarchy";

    captureInviteFromUrl();

    // Aplica o tema imediatamente para evitar piscar cores incorretas
    currentThemeConfig = loadSavedTheme();
    updateRainThemeColors(currentThemeConfig.id, currentThemeConfig.customHex);
    applyTheme(currentThemeConfig.id, currentThemeConfig.customHex);

    // Atualiza a interface quando o estado mudar
    store.subscribe((char, derived, eventMeta) => {
      renderApp(char, derived, eventMeta);
    });

    store.init();

    // Conecta navegação, cabeçalho, temas e eventos dos modais
    setupNavigation();
    setupHeaderAndDataControls();
    setupThemeControls();
    setupArmorControls();
    setupModals();
    setupAuthModalListeners();
    setupInviteModalListeners();
    setupCampaignsTabListeners();
    setupPrivacyConsentControls();
    setupDelegatedEvents();
    initCyberSelects();
    setupMatrixRain();
    registerServiceWorker();
    initCloudBootSequence();
    console.log("[SRA Terminal] Clandestine OS online and fully interactive.");
  } catch (err) {
    console.error("[SRA Terminal] Initialization error:", err);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootTerminal);
} else {
  bootTerminal();
}

// Navegação do menu lateral e gaveta mobile
function setupNavigation() {
  const navButtons = document.querySelectorAll(".nav-link-btn");
  const tabPanes = document.querySelectorAll(".tab-pane");
  const workspace = document.querySelector(".terminal-workspace");
  const sidebar = document.getElementById("terminal-sidebar");
  const mobileToggle = document.getElementById("btn-mobile-nav");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const closeSidebarBtn = document.getElementById("btn-close-sidebar");

  const isMobileView = () => window.innerWidth <= 860;

  const closeMobileSidebar = () => {
    sidebar?.classList.remove("open");
    sidebarBackdrop?.classList.remove("active");
    mobileToggle?.classList.remove("is-active");
  };

  const openMobileSidebar = () => {
    sidebar?.classList.add("open");
    sidebarBackdrop?.classList.add("active");
    mobileToggle?.classList.add("is-active");
  };

  // Alterna o menu (no mobile abre a gaveta, no desktop recolhe a barra lateral)
  mobileToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isMobileView()) {
      if (sidebar?.classList.contains("open")) {
        closeMobileSidebar();
      } else {
        openMobileSidebar();
      }
    } else {
      const isCollapsed = workspace?.classList.toggle("sidebar-collapsed");
      mobileToggle?.classList.toggle("is-active", !!isCollapsed);
    }
  });

  navButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetTab = btn.getAttribute("data-tab");
      if (!targetTab) return;

      navButtons.forEach(b => {
        if (b.getAttribute("data-tab") === targetTab) {
          b.classList.add("active");
        } else {
          b.classList.remove("active");
        }
      });

      tabPanes.forEach(p => p.classList.remove("active"));
      const targetPane = document.getElementById(`tab-${targetTab}`);
      if (targetPane) targetPane.classList.add("active");

      // Atualiza componentes ao alternar abas
      renderApp(store.get(), store.getDerived());

      if (isMobileView()) {
        closeMobileSidebar();
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });



  closeSidebarBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeMobileSidebar();
  });

  sidebarBackdrop?.addEventListener("click", () => {
    closeMobileSidebar();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isMobileView()) {
      closeMobileSidebar();
    }
  });

  document.getElementById("btn-sidebar-sheets")?.addEventListener("click", () => {
    if (isMobileView()) {
      closeMobileSidebar();
    }
  });

  window.addEventListener("resize", () => {
    if (!isMobileView()) {
      sidebar?.classList.remove("open");
      sidebarBackdrop?.classList.remove("active");
      const isCollapsed = workspace?.classList.contains("sidebar-collapsed");
      mobileToggle?.classList.toggle("is-active", !!isCollapsed);
    }
  });
}

// Controles do cabeçalho e gerenciamento de fichas
function setupHeaderAndDataControls() {
  const footerStatus = document.getElementById("footer-save-status");

  window.addEventListener("sr:savestatus", (e) => {
    if (!footerStatus) return;
    const { status, timestamp } = e.detail;

    if (status === "saving") {
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-amber"></span><span style="color: var(--term-amber);">GRAVANDO...</span>`;
    } else if (status === "saving_cloud") {
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-amber"></span><span style="color: var(--term-amber);">SINCRONIZANDO NUVEM...</span>`;
    } else if (status === "cloud_saved") {
      const timeStr = timestamp ? new Date(timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-green"></span><span style="color: var(--term-green-bright);">SINCRONIZADO NA NUVEM (${timeStr})</span>`;
    } else if (status === "offline") {
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-amber"></span><span style="color: var(--term-amber);">CACHE LOCAL (OFFLINE)</span>`;
    } else if (status === "saved") {
      const timeStr = timestamp ? new Date(timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-green"></span><span style="color: var(--text-bright);">SALVO ÀS ${timeStr}</span>`;
    } else if (status === "error") {
      footerStatus.innerHTML = `<span>STATUS:</span><span class="led-indicator led-red"></span><span style="color: var(--term-red);">ERRO AO GRAVAR</span>`;
    }
  });

  // Salvar ficha manualmente
  const handleSaveSheet = () => {
    const res = store.forceSaveNow();
    if (res.success) {
      const char = store.get();
      const alias = char.character?.alias || char.character?.name || "Runner";
      showToast(`FICHA SALVA COM SUCESSO // ${alias}`, "success");
      renderSheetsModal(store.getRoster(), store.getActiveId());
    } else {
      showToast("ERRO AO SALVAR FICHA LOCALMENTE", "error");
    }
  };
  document.getElementById("btn-header-save")?.addEventListener("click", handleSaveSheet);

  // Exportar ficha em JSON
  const triggerExport = async () => {
    const char = store.get();
    if (window.electronAPI && typeof window.electronAPI.exportCharacter === "function") {
      const res = await window.electronAPI.exportCharacter(char);
      if (res && res.success) {
        showToast(`EXPORT COMPLETO // ${res.filename}`, "success");
      } else if (res && !res.canceled && res.error) {
        showToast(`FALHA AO EXPORTAR: ${res.error}`, "error");
      }
      return;
    }
    const res = exportCharacterToFile(char);
    if (res.success) {
      showToast(`EXPORT COMPLETO // ${res.filename}`, "success");
    } else {
      showToast(`FALHA AO EXPORTAR: ${res.error}`, "error");
    }
  };

  document.getElementById("btn-modal-export")?.addEventListener("click", triggerExport);

  // Importar ficha em JSON
  const fileInput = document.getElementById("file-import-input");
  const finalizeImportedCharacter = (parsedData) => {
    if (!isValidUuid(parsedData.id)) {
      if (parsedData.id) parsedData._legacyId = String(parsedData.id);
      parsedData.id = generateCharacterUuid();
    }
    delete parsedData._ownerId;
    saveCharacter(parsedData);
    store.switchCharacter(parsedData.id);
    if (isCloudSessionActive()) {
      store.pushCharacterToCloud(JSON.parse(JSON.stringify(parsedData)), { isGmEdit: false });
    }
  };

  const triggerImportClick = async () => {
    if (window.electronAPI && typeof window.electronAPI.importCharacter === "function") {
      const res = await window.electronAPI.importCharacter();
      if (res && res.success && res.data) {
        try {
          const validation = validateCharacterData(res.data);
          if (!validation.valid) {
            showToast("JSON INVÁLIDO:\n" + validation.errors.join("\n"), "error");
            return;
          }
          const parsedData = migrateCharacterData(res.data);
          finalizeImportedCharacter(parsedData);
          showToast(`RUNNER IMPORTADO // ${parsedData.character.alias || parsedData.character.name}`, "success");
        } catch (err) {
          showToast(`ERRO AO IMPORTAR: ${err.message}`, "error");
        }
      } else if (res && !res.canceled && res.error) {
        showToast(`ERRO AO IMPORTAR: ${res.error}`, "error");
      }
      return;
    }
    fileInput?.click();
  };

  document.getElementById("btn-modal-import")?.addEventListener("click", triggerImportClick);

  fileInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const confirmed = await openDialogModal({
        mode: "confirm",
        title: "Importar Ficha (JSON)",
        message: "A ficha selecionada será adicionada à sua coleção sem apagar suas outras fichas.",
        confirmLabel: "IMPORTAR"
      });
      if (!confirmed) {
        fileInput.value = "";
        return;
      }

      const parsedData = await readJsonFile(file);
      finalizeImportedCharacter(parsedData);
      showToast(`Ficha importada: ${parsedData.character.alias || parsedData.character.name}`, "success");
    } catch (err) {
      showToast(`Erro: ${err.message}`, "error");
    } finally {
      fileInput.value = "";
    }
  });

  // Criar novo personagem
  const handleNewRunner = async () => {
    const alias = await openDialogModal({
      mode: "prompt",
      title: "Nova Ficha",
      message: "Digite o nome ou apelido (Nom de Guerre) do Runner:",
      defaultValue: "Novo Runner",
      placeholder: "Ex: Ghostwire...",
      confirmLabel: "CRIAR FICHA"
    });
    if (alias !== null) {
      const newChar = store.createCharacter(alias.trim() || "Novo Runner");
      showToast(`Nova ficha criada: ${newChar.character.alias || newChar.character.name}`, "success");
    }
  };

  // Abrir rolador de dados pelo cabeçalho
  document.getElementById("btn-header-dice")?.addEventListener("click", () => {
    openDiceModal({ title: "ROLADOR D6", pool: 6 });
  });

  // Integrações com Desktop Windows (Electron)
  if (window.electronAPI && window.electronAPI.isDesktop) {
    const headerPdfBtn = document.getElementById("btn-header-pdf");
    if (headerPdfBtn) headerPdfBtn.style.display = "";

    const desktopSheetsActions = document.getElementById("sheets-desktop-actions");
    if (desktopSheetsActions) desktopSheetsActions.style.display = "flex";

    const triggerPdf = () => {
      window.electronAPI.printToPDF?.();
    };
    headerPdfBtn?.addEventListener("click", triggerPdf);
    document.getElementById("btn-modal-pdf")?.addEventListener("click", triggerPdf);

    document.getElementById("btn-modal-backup")?.addEventListener("click", async () => {
      const res = await window.electronAPI.exportBackup?.();
      if (res?.success) {
        showToast(`Backup completo salvo (${res.count ?? 0} fichas)`, "success");
      } else if (res && !res.canceled && res.error) {
        showToast(`Erro ao gerar backup: ${res.error}`, "error");
      }
    });

    document.getElementById("btn-modal-restore")?.addEventListener("click", async () => {
      const res = await window.electronAPI.restoreBackup?.();
      if (res?.success) {
        await reloadRosterFromDesktop();
        store.init();
        renderSheetsModal(store.getRoster(), store.getActiveId());
        showToast(`Backup restaurado (${res.count ?? 0} fichas)`, "success");
      } else if (res && !res.canceled && res.error) {
        showToast(`Erro ao restaurar backup: ${res.error}`, "error");
      }
    });

    document.getElementById("btn-modal-appdata")?.addEventListener("click", () => {
      window.electronAPI.openAppDataFolder?.();
    });

    // Ouvinte de atalhos e ações do Menu Nativo
    if (typeof window.electronAPI.onMenuAction === "function") {
      window.electronAPI.onMenuAction(async (action) => {
        if (action === "new-sheet") {
          handleNewRunner();
        } else if (action === "save-sheet") {
          handleSaveSheet();
        } else if (action === "manage-sheets") {
          document.getElementById("btn-header-sheets")?.click();
        } else if (action === "export-sheet") {
          triggerExport();
        } else if (action === "import-sheet") {
          triggerImportClick();
        } else if (action === "roll-dice") {
          document.getElementById("btn-header-dice")?.click();
        } else if (action === "open-theme") {
          document.getElementById("btn-header-theme")?.click();
        } else if (action === "backup-restored") {
          await reloadRosterFromDesktop();
          store.init();
          showToast("Backup restaurado com sucesso", "success");
        }
      });
    }
  }
}

// Controle dos modais (dados, fichas, fechar no fundo ou ESC)
function setupModals() {
  // Modal de rolagem de dados
  document.getElementById("btn-close-dice-modal")?.addEventListener("click", closeDiceModal);
  document.getElementById("btn-modal-roll-action")?.addEventListener("click", executeModalRoll);
  initDiceModalListeners();

  // Modal do gerenciador de fichas
  const sheetsModal = document.getElementById("modal-sheets-manager");
  const openSheetsModal = () => {
    if (sheetsModal) {
      renderSheetsModal(store.getRoster(), store.getActiveId());
      openModalWithFocus(sheetsModal, "#input-new-sheet-name");
    }
  };

  const closeSheetsModal = () => {
    if (sheetsModal) closeModalWithFocus(sheetsModal);
  };

  document.getElementById("btn-header-sheets")?.addEventListener("click", openSheetsModal);
  document.getElementById("btn-sidebar-sheets")?.addEventListener("click", openSheetsModal);
  document.getElementById("btn-close-sheets-modal")?.addEventListener("click", closeSheetsModal);
  document.getElementById("btn-close-sheets-modal-footer")?.addEventListener("click", closeSheetsModal);

  // Botão criar nova ficha no modal
  document.getElementById("btn-modal-create-sheet")?.addEventListener("click", () => {
    const input = document.getElementById("input-new-sheet-name");
    const val = input ? input.value.trim() : "";
    const newChar = store.createCharacter(val || "Novo Runner");
    if (input) input.value = "";
    showToast(`Nova ficha criada: ${newChar.character.alias || newChar.character.name}`, "success");
    renderSheetsModal(store.getRoster(), store.getActiveId());
  });

  document.getElementById("input-new-sheet-name")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.getElementById("btn-modal-create-sheet")?.click();
    }
  });

  // Ações nos cartões de ficha do modal (abrir, duplicar, excluir)
  sheetsModal?.addEventListener("click", async (e) => {
    const target = e.target.closest("button");
    if (!target) return;

    if (target.id === "btn-modal-save-now") {
      const res = store.forceSaveNow();
      if (res.success) {
        showToast("Ficha salva com sucesso", "success");
        renderSheetsModal(store.getRoster(), store.getActiveId());
      }
      return;
    }

    if (target.classList.contains("btn-open-sheet")) {
      const charId = target.getAttribute("data-id");
      if (charId) {
        store.switchCharacter(charId);
        const char = store.get();
        showToast(`Ficha aberta: ${char.character?.alias || char.character?.name}`, "success");
        closeSheetsModal();
      }
      return;
    }

    if (target.classList.contains("btn-duplicate-sheet")) {
      const charId = target.getAttribute("data-id");
      if (charId) {
        const copy = store.duplicateCharacter(charId, true);
        showToast(`Ficha duplicada: ${copy.character?.alias}`, "success");
        renderSheetsModal(store.getRoster(), store.getActiveId());
      }
      return;
    }

    if (target.classList.contains("btn-delete-sheet")) {
      const charId = target.getAttribute("data-id");
      const roster = store.getRoster();
      const targetChar = roster.find(c => c.id === charId);
      const targetName = targetChar ? (targetChar.character?.alias || targetChar.character?.name || "Runner") : "este Runner";
      const confirmed = await openDialogModal({
        mode: "confirm",
        title: "Excluir Ficha",
        message: `Deseja excluir permanentemente a ficha "${targetName}"?\nEsta ação não poderá ser desfeita.`,
        confirmLabel: "EXCLUIR",
        danger: true
      });
      if (confirmed && charId) {
        store.deleteCharacter(charId);
        showToast(`Ficha "${targetName}" excluída`, "info");
        renderSheetsModal(store.getRoster(), store.getActiveId());
      }
      return;
    }
  });


  // Modal de Sobre, Autoria e Licença
  const aboutModal = document.getElementById("modal-about-license");
  const openAboutBtn = document.getElementById("btn-open-about-modal");
  const closeAboutBtn = document.getElementById("btn-close-about-modal");
  const confirmAboutBtn = document.getElementById("btn-confirm-about-modal");

  const tabAboutSummary = document.getElementById("tab-btn-about-summary");
  const tabAboutLicense = document.getElementById("tab-btn-about-license");
  const tabAboutThirdParty = document.getElementById("tab-btn-about-thirdparty");

  const paneAboutSummary = document.getElementById("about-pane-summary");
  const paneAboutLicense = document.getElementById("about-pane-license");
  const paneAboutThirdParty = document.getElementById("about-pane-thirdparty");

  const licenseContent = document.getElementById("about-license-content");
  const thirdPartyContent = document.getElementById("about-thirdparty-content");

  if (licenseContent && typeof LICENSE_TEXT !== "undefined") {
    licenseContent.textContent = LICENSE_TEXT;
  }
  if (thirdPartyContent && typeof THIRD_PARTY_NOTICES_TEXT !== "undefined") {
    thirdPartyContent.textContent = THIRD_PARTY_NOTICES_TEXT;
  }

  // Ações exclusivas de Desktop
  if (window.electronAPI && window.electronAPI.isDesktop) {
    const desktopActions = document.getElementById("about-desktop-actions");
    if (desktopActions) desktopActions.style.display = "flex";

    document.getElementById("btn-open-license-file")?.addEventListener("click", () => {
      window.electronAPI.openLicense?.();
    });
    document.getElementById("btn-open-thirdparty-file")?.addEventListener("click", () => {
      window.electronAPI.openThirdPartyNotices?.();
    });
  }

  const switchAboutTab = (tab) => {
    tabAboutSummary?.classList.remove("active");
    tabAboutLicense?.classList.remove("active");
    tabAboutThirdParty?.classList.remove("active");

    if (paneAboutSummary) paneAboutSummary.style.display = "none";
    if (paneAboutLicense) paneAboutLicense.style.display = "none";
    if (paneAboutThirdParty) paneAboutThirdParty.style.display = "none";

    if (tab === "summary") {
      tabAboutSummary?.classList.add("active");
      if (paneAboutSummary) paneAboutSummary.style.display = "flex";
    } else if (tab === "license") {
      tabAboutLicense?.classList.add("active");
      if (paneAboutLicense) paneAboutLicense.style.display = "block";
    } else if (tab === "thirdparty") {
      tabAboutThirdParty?.classList.add("active");
      if (paneAboutThirdParty) paneAboutThirdParty.style.display = "block";
    }
  };

  tabAboutSummary?.addEventListener("click", () => switchAboutTab("summary"));
  tabAboutLicense?.addEventListener("click", () => switchAboutTab("license"));
  tabAboutThirdParty?.addEventListener("click", () => switchAboutTab("thirdparty"));

  const openAboutModal = () => {
    switchAboutTab("summary");
    openModalWithFocus(aboutModal, "#tab-btn-about-summary");
  };

  const closeAboutModal = () => {
    if (aboutModal) closeModalWithFocus(aboutModal);
  };

  openAboutBtn?.addEventListener("click", openAboutModal);
  closeAboutBtn?.addEventListener("click", closeAboutModal);
  confirmAboutBtn?.addEventListener("click", closeAboutModal);

  // Fecha o modal do topo ao clicar no fundo ou apertar ESC
  document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
    backdrop.addEventListener("click", (e) => {
      if (e.target !== backdrop) return;
      if (backdrop.id === "modal-system-dialog") {
        cancelActiveSystemDialog();
      } else {
        closeModalWithFocus(backdrop);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (cancelActiveSystemDialog()) return;
      const activeModals = Array.from(document.querySelectorAll(".modal-backdrop.active"));
      if (activeModals.length > 0) {
        closeModalWithFocus(activeModals[activeModals.length - 1]);
      }
    }
  });
}

// Controle e eventos do seletor de armaduras (Pág. 68)
function setupArmorControls() {
  const modal = document.getElementById("modal-armor-selector");

  const openArmorModal = () => {
    const char = store.get();
    renderArmorSelectorModal(char);
    openModalWithFocus(modal, ".armor-card-option.active, .armor-card-option");
    playTacticalSound("click");
  };

  const closeArmorModal = () => {
    if (modal) closeModalWithFocus(modal);
  };

  document.getElementById("btn-equip-armor-modal")?.addEventListener("click", openArmorModal);
  document.getElementById("btn-open-armor-table")?.addEventListener("click", openArmorModal);

  document.getElementById("btn-close-armor-modal")?.addEventListener("click", closeArmorModal);
  document.getElementById("btn-close-armor-modal-footer")?.addEventListener("click", closeArmorModal);

  document.getElementById("armor-presets-container")?.addEventListener("click", (e) => {
    const card = e.target.closest(".armor-card-option");
    if (!card) return;
    const rating = parseInt(card.getAttribute("data-armor-rating"), 10);
    const name = card.getAttribute("data-armor-name") || "";
    store.update(char => {
      if (!char.condition) char.condition = {};
      char.condition.armorRating = rating;
      char.condition.armorName = name;
      if (rating === 0) {
        char.condition.armorDamage = 0;
      }
    });
    closeArmorModal();
    playTacticalSound("click");
    if (rating === 0) {
      showToast("SEM ARMADURA", "info");
    } else {
      showToast(`ARMADURA EQUIPADA // ${name.toUpperCase()} (${rating})`, "info");
    }
  });

  document.getElementById("btn-set-unarmored")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.condition) char.condition = {};
      char.condition.armorRating = 0;
      char.condition.armorName = "Sem Armadura";
      char.condition.armorDamage = 0;
    });
    closeArmorModal();
    playTacticalSound("click");
    showToast("SEM ARMADURA", "info");
  });

  document.getElementById("btn-apply-custom-armor")?.addEventListener("click", () => {
    const input = document.getElementById("input-custom-armor-val");
    const raw = parseInt(input?.value, 10);
    const rating = isNaN(raw) ? 0 : Math.max(0, Math.min(30, raw));
    store.update(char => {
      if (!char.condition) char.condition = {};
      char.condition.armorRating = rating;
      char.condition.armorName = rating === 0 ? "Sem Armadura" : `Armadura Personalizada (${rating})`;
      if (rating === 0) {
        char.condition.armorDamage = 0;
      }
    });
    closeArmorModal();
    playTacticalSound("click");
    if (rating === 0) {
      showToast("SEM ARMADURA", "info");
    } else {
      showToast(`ARMADURA PERSONALIZADA // CLASSIFICAÇÃO ${rating}`, "info");
    }
  });
}

// Eventos da ficha principal
function setupDelegatedEvents() {
  const mainDeck = document.querySelector(".terminal-main-deck");
  if (!mainDeck) return;

  // Campos de identificação do personagem
  document.querySelectorAll(".identity-field").forEach(input => {
    const handleSync = (e, isTyping) => {
      const field = e.target.getAttribute("data-field");
      if (field) {
        store.update(char => {
          const oldMetaKey = char.character.metatype || "Human";
          char.character[field] = e.target.value;
          // Se mudar o metatipo, ajusta a base e preserva os pontos investidos
          if (field === "metatype") {
            const oldMeta = METATYPES[oldMetaKey] || METATYPES.Human;
            const newMeta = METATYPES[e.target.value] || METATYPES.Human;
            if (newMeta) {
              const oldBase = oldMeta.base || {};
              const newBase = newMeta.base || {};
              const newLimits = newMeta.limits || {};

              ["str", "agi", "wil", "log", "cha"].forEach(k => {
                if (char.attributes[k]) {
                  const pointsInvested = Math.max(0, (char.attributes[k].base || oldBase[k] || 1) - (oldBase[k] || 1));
                  const min = newBase[k] || 1;
                  const max = newLimits[k] || 6;
                  char.attributes[k].base = Math.min(max, min + pointsInvested);
                }
              });

              if (char.attributes.edg) {
                const edgInvested = Math.max(0, (char.attributes.edg.base || oldBase.edg || 1) - (oldBase.edg || 1));
                const minEdg = newBase.edg || 1;
                const maxEdg = newLimits.edg || 6;
                char.attributes.edg.base = Math.min(maxEdg, minEdg + edgInvested);
                if (char.condition) {
                  char.condition.edgeCurrent = Math.min(char.attributes.edg.base, char.condition.edgeCurrent || 1);
                }
              }
            }
          }
        }, true, isTyping ? { isTyping: true, sourceTarget: e.target } : { type: "field_change" });
      }
    };
    input.addEventListener("input", (e) => {
      if (input.tagName.toLowerCase() !== "select") {
        handleSync(e, true);
      }
    });
    input.addEventListener("change", (e) => handleSync(e, false));
  });

  // Alterna abas de Karma (Total e Disponível)
  const btnKarmaTotal = document.getElementById("tab-btn-karma-total");
  const btnKarmaAvail = document.getElementById("tab-btn-karma-avail");
  const paneKarmaTotal = document.getElementById("pane-karma-total");
  const paneKarmaAvail = document.getElementById("pane-karma-avail");

  btnKarmaTotal?.addEventListener("click", () => {
    btnKarmaTotal.classList.add("active");
    btnKarmaAvail?.classList.remove("active");
    if (paneKarmaTotal) paneKarmaTotal.style.display = "block";
    if (paneKarmaAvail) paneKarmaAvail.style.display = "none";
    document.getElementById("char-totalKarma")?.focus();
  });

  btnKarmaAvail?.addEventListener("click", () => {
    btnKarmaAvail.classList.add("active");
    btnKarmaTotal?.classList.remove("active");
    if (paneKarmaAvail) paneKarmaAvail.style.display = "block";
    if (paneKarmaTotal) paneKarmaTotal.style.display = "none";
    document.getElementById("char-karma")?.focus();
  });

  // Pontos de Trama
  document.getElementById("btn-plot-dec")?.addEventListener("click", () => {
    store.update(char => {
      char.character.plotPoints = Math.max(0, (char.character.plotPoints || 0) - 1);
    });
  });
  document.getElementById("btn-plot-inc")?.addEventListener("click", () => {
    store.update(char => {
      const max = char.character.maxPlotPoints || 5;
      char.character.plotPoints = Math.min(max, (char.character.plotPoints || 0) + 1);
    });
  });

  // Adicionar lances e disposições
  document.getElementById("btn-add-cue")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.cues) char.cues = [];
      char.cues.push("");
    });
  });
  document.getElementById("btn-add-disp")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.dispositions) char.dispositions = [];
      char.dispositions.push("");
    });
  });

  // Curar todo o dano
  document.getElementById("btn-heal-all")?.addEventListener("click", () => {
    store.update(char => {
      char.condition.physicalDamage = 0;
      char.condition.stunDamage = 0;
      char.condition.armorDamage = 0;
    });
    showToast("VITAIS E ARMADURA RESTAURADOS", "success");
  });

  // Adicionar perícia de conhecimento
  document.getElementById("btn-add-ks")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.knowledgeSkills) char.knowledgeSkills = [];
      char.knowledgeSkills.push({ id: `ks_${Date.now()}`, name: "" });
    });
  });

  // Adicionar arma
  document.getElementById("btn-add-weapon")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.weapons) char.weapons = [];
      char.weapons.push({
        id: `wep_${Date.now()}`,
        name: "",
        damage: "",
        range: "",
        notes: ""
      });
    });
  });

  // Adicionar Shadow Amp
  document.getElementById("btn-add-amp")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.shadowAmps) char.shadowAmps = [];
      char.shadowAmps.push({
        id: `amp_${Date.now()}`,
        name: "",
        level: 1,
        essenceCost: 0,
        effect: ""
      });
    });
  });

  // Adicionar equipamentos, veículos ou contatos
  document.getElementById("btn-add-gear")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.gear) char.gear = [];
      char.gear.push({ id: `g_${Date.now()}`, name: "", qty: 1, notes: "" });
    });
  });

  document.getElementById("btn-add-contact")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.contacts) char.contacts = [];
      char.contacts.push({ id: `ct_${Date.now()}`, name: "", connection: 1, loyalty: 1, role: "", notes: "" });
    });
  });

  // Adicionar qualidade
  document.getElementById("btn-add-quality")?.addEventListener("click", () => {
    store.update(char => {
      if (!char.qualities) char.qualities = [];
      const posCount = char.qualities.filter(q => q.type === "positive").length;
      const negCount = char.qualities.filter(q => q.type === "negative").length;
      const defaultType = posCount < 2 ? "positive" : (negCount < 1 ? "negative" : "positive");
      char.qualities.push({
        id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        name: "",
        type: defaultType,
        effect: ""
      });
    });
  });

  // Campo de anotações
  document.getElementById("char-notes")?.addEventListener("input", (e) => {
    store.update(char => {
      char.notes = e.target.value;
    }, true, { isTyping: true, sourceTarget: e.target });
  });

  // Contador de Trunfo
  document.getElementById("btn-edge-dec")?.addEventListener("click", () => {
    store.update(char => {
      const cur = char.condition.edgeCurrent ?? 1;
      char.condition.edgeCurrent = Math.max(0, cur - 1);
    });
  });
  document.getElementById("btn-edge-inc")?.addEventListener("click", () => {
    store.update(char => {
      const maxEdge = char.attributes?.edg?.base ?? 6;
      const cur = char.condition.edgeCurrent ?? 1;
      char.condition.edgeCurrent = Math.min(maxEdge, cur + 1);
    });
  });

  const dropdownMobileBackdrop = document.getElementById("dropdown-mobile-backdrop");

  // Fecha todos os menus dropdowns abertos
  function closeAllDropdowns(exceptEl = null) {
    if (dropdownMobileBackdrop) {
      dropdownMobileBackdrop.classList.remove("active");
    }
    document.querySelectorAll(".skills-category-header.is-dropdown-open").forEach(h => {
      if (!exceptEl || !h.contains(exceptEl)) h.classList.remove("is-dropdown-open");
    });
    document.querySelectorAll(".cyber-dropdown.is-open, .cyber-select-custom.is-open").forEach(d => {
      if (d !== exceptEl) {
        d.classList.remove("is-open");
        const trig = d.querySelector(".cyber-dropdown-trigger, .cyber-select-trigger");
        if (trig) trig.setAttribute("aria-expanded", "false");
      }
    });
  }

  // Cliques no fundo escuro mobile ou fora fecham menus suspensos
  document.addEventListener("click", (e) => {
    if (e.target === dropdownMobileBackdrop || (!e.target.closest(".cyber-dropdown") && !e.target.closest(".cyber-select-custom"))) {
      closeAllDropdowns();
    }
  });

  // Tecla ESC fecha menus suspensos
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllDropdowns();
    }
  });

  // Cliques em células de dano, botões +/-, rolagens e exclusões
  mainDeck.addEventListener("click", (e) => {
    const target = e.target;

    // Alternância das sub-abas internas da aba de Carga (Arsenal, Amps, Itens, Veículos)
    const gearSubtabBtn = target.closest(".gear-subtab-btn");
    if (gearSubtabBtn) {
      e.preventDefault();
      const subtab = gearSubtabBtn.getAttribute("data-subtab") || "all";
      document.querySelectorAll(".gear-subtab-btn").forEach(b => {
        b.classList.toggle("active", b === gearSubtabBtn);
      });
      const gearPanels = {
        weapons: document.getElementById("panel-gear-weapons"),
        amps: document.getElementById("panel-gear-amps"),
        items: document.getElementById("panel-gear-items"),
        vehicles: document.getElementById("panel-gear-vehicles")
      };
      Object.entries(gearPanels).forEach(([key, panel]) => {
        if (!panel) return;
        if (subtab === "all" || subtab === key) {
          panel.style.display = "";
        } else {
          panel.style.display = "none";
        }
      });
      playTacticalSound("tick");
      return;
    }

    // Toggle e seleção dos dropdowns estilizados (Perícias)
    const skillTrigger = target.closest(".skill-picker-trigger");
    if (skillTrigger) {
      e.preventDefault();
      e.stopPropagation();
      const dropdown = skillTrigger.closest(".skill-picker-dropdown");
      const catHeader = skillTrigger.closest(".skills-category-header");
      const wasOpen = dropdown.classList.contains("is-open");
      closeAllDropdowns(dropdown);
      dropdown.classList.toggle("is-open", !wasOpen);
      if (catHeader) catHeader.classList.toggle("is-dropdown-open", !wasOpen);
      skillTrigger.setAttribute("aria-expanded", String(!wasOpen));
      if (!wasOpen && dropdownMobileBackdrop && window.innerWidth <= 680) {
        dropdownMobileBackdrop.classList.add("active");
      }
      return;
    }

    const skillItem = target.closest(".skill-picker-dropdown .cyber-dropdown-item");
    if (skillItem) {
      e.preventDefault();
      e.stopPropagation();
      const attrKey = skillItem.getAttribute("data-attr") || "agi";
      const selectedVal = skillItem.getAttribute("data-value");
      if (!selectedVal) return;

      const dropdown = skillItem.closest(".skill-picker-dropdown");
      if (dropdown) dropdown.classList.remove("is-open");

      const attrPresets = ATTRIBUTE_SKILL_PRESETS[attrKey] || [];
      const presetObj = attrPresets.find(p => p.name === selectedVal);

      const attrNames = {
        str: "Força",
        agi: "Agilidade",
        wil: "Vontade",
        log: "Lógica",
        cha: "Carisma"
      };

      store.update(char => {
        if (!char.skills) char.skills = [];

        if (selectedVal === "__custom__") {
          char.skills.push({
            id: `skill_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            name: "",
            attr: attrKey,
            category: attrNames[attrKey] || attrKey,
            rating: 1,
            spec: "",
            specActive: true,
            description: "",
            isCustom: true
          });
        } else {
          char.skills.push({
            id: `skill_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            name: selectedVal,
            attr: attrKey,
            category: attrNames[attrKey] || attrKey,
            rating: 1,
            spec: "",
            specActive: true,
            description: presetObj ? presetObj.desc : (getSkillDescription(selectedVal, attrKey) || ""),
            isCustom: false
          });
        }
      });
      return;
    }

    // Toggle e seleção de tipo de qualidade (+ Positiva / - Negativa)
    const qualityTrigger = target.closest(".quality-type-trigger");
    if (qualityTrigger) {
      e.preventDefault();
      e.stopPropagation();
      const dropdown = qualityTrigger.closest(".quality-type-dropdown");
      const wasOpen = dropdown.classList.contains("is-open");
      closeAllDropdowns(dropdown);
      dropdown.classList.toggle("is-open", !wasOpen);
      return;
    }

    const qualityOpt = target.closest(".quality-type-opt");
    if (qualityOpt) {
      e.preventDefault();
      e.stopPropagation();
      const idx = parseInt(qualityOpt.getAttribute("data-index"), 10);
      const val = qualityOpt.getAttribute("data-value");
      const dropdown = qualityOpt.closest(".quality-type-dropdown");
      if (dropdown) dropdown.classList.remove("is-open");
      if (!isNaN(idx) && (val === "positive" || val === "negative")) {
        store.update(char => {
          if (char.qualities?.[idx]) {
            char.qualities[idx].type = val;
          }
        });
      }
      return;
    }

    // Toggle e seleção dos selects personalizados gerais (Metatipo, Desperto, Nível de Jogo)
    const selectTrigger = target.closest(".cyber-select-trigger");
    if (selectTrigger) {
      e.preventDefault();
      e.stopPropagation();
      const customSelect = selectTrigger.closest(".cyber-select-custom");
      const wasOpen = customSelect.classList.contains("is-open");
      closeAllDropdowns(customSelect);
      customSelect.classList.toggle("is-open", !wasOpen);
      selectTrigger.setAttribute("aria-expanded", String(!wasOpen));
      if (!wasOpen && dropdownMobileBackdrop && window.innerWidth <= 680) {
        dropdownMobileBackdrop.classList.add("active");
      }
      return;
    }

    const selectOpt = target.closest(".cyber-select-option");
    if (selectOpt) {
      e.preventDefault();
      e.stopPropagation();
      const customSelect = selectOpt.closest(".cyber-select-custom");
      const targetId = customSelect?.getAttribute("data-for");
      const targetSelect = targetId ? document.getElementById(targetId) : customSelect?.previousElementSibling;
      const val = selectOpt.getAttribute("data-value");

      if (targetSelect && val !== null) {
        targetSelect.value = val;
        targetSelect.dispatchEvent(new Event("change", { bubbles: true }));
        targetSelect.dispatchEvent(new Event("input", { bubbles: true }));
        syncCyberSelect(targetSelect);
      }
      if (customSelect) {
        customSelect.classList.remove("is-open");
        const trig = customSelect.querySelector(".cyber-select-trigger");
        if (trig) trig.setAttribute("aria-expanded", "false");
      }
      return;
    }

    // Clique nas caixas de blindagem do veículo ou drone
    const vehArmorCell = target.closest(".vehicle-armor-cell");
    if (vehArmorCell) {
      e.preventDefault();
      const vehIdx = parseInt(vehArmorCell.getAttribute("data-veh-index"), 10);
      const cellIdx = parseInt(vehArmorCell.getAttribute("data-index"), 10);
      if (!isNaN(vehIdx) && !isNaN(cellIdx)) {
        store.update(char => {
          if (char.vehicles?.[vehIdx]) {
            const current = Number(char.vehicles[vehIdx].armorDamage) || 0;
            char.vehicles[vehIdx].armorDamage = (current === cellIdx) ? (cellIdx - 1) : cellIdx;
          }
        });
        playTacticalSound("tick");
      }
      return;
    }

    // Clique nas caixas de dano do personagem (Físico, Atordoamento, Armadura)
    const cell = target.closest(".track-cell");
    if (cell) {
      const track = cell.getAttribute("data-track");
      const index = parseInt(cell.getAttribute("data-index"), 10);

      store.update(char => {
        const key = `${track}Damage`;
        const currentVal = char.condition[key] || 0;
        char.condition[key] = (currentVal === index) ? index - 1 : index;
      });
      return;
    }

    // Aumentar/diminuir atributos (respeitando limites do metatipo)
    if (target.classList.contains("btn-attr-inc")) {
      const key = target.getAttribute("data-key");
      store.update(char => {
        const meta = METATYPES[char.character.metatype] || METATYPES.Human;
        const initialBase = meta.base?.[key] || 1;
        if (!char.attributes[key]) char.attributes[key] = { base: initialBase, mod: 0 };
        const metaLimits = meta?.limits || {};
        const maxLimit = metaLimits[key] || 6;
        const oldBase = char.attributes[key].base || initialBase;
        char.attributes[key].base = Math.min(maxLimit, oldBase + 1);
        if (key === "edg") {
          if (char.condition.edgeCurrent === oldBase) {
            char.condition.edgeCurrent = char.attributes[key].base;
          }
          if ((char.condition.edgeCurrent ?? 1) > char.attributes.edg.base) {
            char.condition.edgeCurrent = char.attributes.edg.base;
          }
        }
      });
      return;
    }
    if (target.classList.contains("btn-attr-dec")) {
      const key = target.getAttribute("data-key");
      store.update(char => {
        const meta = METATYPES[char.character.metatype] || METATYPES.Human;
        const minVal = meta.base?.[key] || 1;
        if (!char.attributes[key]) char.attributes[key] = { base: minVal, mod: 0 };
        char.attributes[key].base = Math.max(minVal, (char.attributes[key].base || minVal) - 1);
        if (key === "edg") {
          if ((char.condition.edgeCurrent ?? 1) > char.attributes.edg.base) {
            char.condition.edgeCurrent = char.attributes.edg.base;
          }
        }
      });
      return;
    }

    // Nível de perícia e botão de rolar
    if (target.classList.contains("btn-skill-inc")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.skills[idx]) char.skills[idx].rating = Math.min(12, (char.skills[idx].rating || 0) + 1);
      });
      return;
    }
    if (target.classList.contains("btn-skill-dec")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.skills[idx]) char.skills[idx].rating = Math.max(0, (char.skills[idx].rating || 0) - 1);
      });
      return;
    }

    // Ativar / desativar bônus de especialização (+2d6) da perícia
    const specToggleBtn = target.closest(".btn-spec-toggle");
    if (specToggleBtn) {
      if (specToggleBtn.disabled) return;
      const idx = parseInt(specToggleBtn.getAttribute("data-index"), 10);
      store.update(char => {
        const skill = char.skills?.[idx];
        if (skill && hasSkillSpecialization(skill)) {
          skill.specActive = skill.specActive === false;
        }
      });
      playTacticalSound("tick");
      return;
    }

    // Remover perícia
    const removeSkillBtn = target.closest(".btn-remove-skill");
    if (removeSkillBtn) {
      const idx = parseInt(removeSkillBtn.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.skills && char.skills[idx] !== undefined) {
          char.skills.splice(idx, 1);
        }
      });
      return;
    }


    const rollSkillBtn = target.closest(".btn-roll-skill");
    if (rollSkillBtn) {
      const idx = parseInt(rollSkillBtn.getAttribute("data-index"), 10);
      const char = store.get();
      const skill = !isNaN(idx) ? char?.skills?.[idx] : null;
      const skillName = skill?.name || rollSkillBtn.getAttribute("data-skill-name") || "Perícia";
      const attr = rollSkillBtn.getAttribute("data-attr") || "";

      if (skill) {
        const hasSpec = hasSkillSpecialization(skill);
        const useSpec = isSkillSpecActive(skill);
        const specName = hasSpec ? skill.spec.trim() : "";
        const rawWithoutSpec = (Number(skill.rating) || 0) + getAttributeTotal(char, skill.attr) + calculateWoundPenalty(char);
        const rawPool = rawWithoutSpec + (useSpec ? 2 : 0);
        const pool = calculateSkillDicePool(char, skill);
        openDiceModal({
          title: `PERÍCIA // ${skillName.toUpperCase()}`,
          pool,
          rawPool,
          skillName,
          attributeName: attr,
          hasSpec,
          specName,
          useSpec
        });
      } else {
        const pool = parseInt(rollSkillBtn.getAttribute("data-pool"), 10) || 1;
        openDiceModal({
          title: `PERÍCIA // ${skillName.toUpperCase()}`,
          pool,
          skillName,
          attributeName: attr
        });
      }
      return;
    }

    // Remover perícia de conhecimento
    if (target.classList.contains("btn-remove-ks")) {

      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.knowledgeSkills?.splice(idx, 1));
      return;
    }

    // Remover lances e disposições
    if (target.classList.contains("btn-remove-cue")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.cues?.splice(idx, 1));
      return;
    }
    if (target.classList.contains("btn-remove-disp")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.dispositions?.splice(idx, 1));
      return;
    }

    // Remover arma
    if (target.classList.contains("btn-remove-weapon")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.weapons?.splice(idx, 1));
      return;
    }

    // --- Interações da Frota de Veículos e Drones ---

    // Adicionar veículo ou drone personalizado
    if (target.id === "btn-add-vehicle-custom" || target.closest("#btn-add-vehicle-custom")) {
      e.preventDefault();
      const newVeh = {
        id: `veh_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        name: "",
        type: "vehicle",
        category: "Terrestre / Utilitário",
        handlingSkill: "pilot_ground",
        armorRating: 8,
        armorDamage: 0,
        pilotMode: "ra",
        weapons: [],
        notes: ""
      };
      store.update(char => {
        if (!Array.isArray(char.vehicles)) char.vehicles = [];
        char.vehicles.push(newVeh);
      });
      showToast("Novo chassi registrado na frota!", "info");
      playTacticalSound("tick");
      return;
    }

    // Excluir veículo ou drone
    const removeVehBtn = target.closest(".btn-remove-vehicle");
    if (removeVehBtn) {
      e.preventDefault();
      const idx = parseInt(removeVehBtn.getAttribute("data-index"), 10);
      if (!isNaN(idx)) {
        store.update(char => {
          if (Array.isArray(char.vehicles)) {
            char.vehicles.splice(idx, 1);
          }
        });
        showToast("Veículo removido da frota.", "info");
      }
      return;
    }

    // Alternar modo de pilotagem: Realidade Aumentada (RA) vs RV Fuseado (Jumped In)
    const pilotModeBtn = target.closest(".btn-pilot-mode");
    if (pilotModeBtn) {
      e.preventDefault();
      const idx = parseInt(pilotModeBtn.getAttribute("data-index"), 10);
      if (!isNaN(idx)) {
        let newMode = "ra";
        store.update(char => {
          if (char.vehicles?.[idx]) {
            newMode = char.vehicles[idx].pilotMode === "rv" ? "ra" : "rv";
            char.vehicles[idx].pilotMode = newMode;
          }
        });
        playTacticalSound("tick");
        showToast(newMode === "rv" ? ">> Modo RV Fuseado ativado (+1D em todos os testes)!" : "[RA] Modo RA Manual ativo.", "info");
      }
      return;
    }



    // Ações rápidas de blindagem do veículo (+1, -1, restaurar)
    if (target.classList.contains("btn-veh-armor-inc")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      store.update(char => {
        if (char.vehicles?.[vehIdx]) {
          const max = Number(char.vehicles[vehIdx].armorRating) || 8;
          const cur = Number(char.vehicles[vehIdx].armorDamage) || 0;
          char.vehicles[vehIdx].armorDamage = Math.min(max, cur + 1);
        }
      });
      return;
    }
    if (target.classList.contains("btn-veh-armor-dec")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      store.update(char => {
        if (char.vehicles?.[vehIdx]) {
          const cur = Number(char.vehicles[vehIdx].armorDamage) || 0;
          char.vehicles[vehIdx].armorDamage = Math.max(0, cur - 1);
        }
      });
      return;
    }
    if (target.classList.contains("btn-veh-armor-clear")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      store.update(char => {
        if (char.vehicles?.[vehIdx]) {
          char.vehicles[vehIdx].armorDamage = 0;
        }
      });
      showToast("Blindagem veicular restaurada!", "success");
      return;
    }

    // Rolagens rápidas de dados do veículo (Pilotagem, Defesa, Reparo e Armas Embarcadas)
    const rollPilotBtn = target.closest(".btn-roll-veh-pilot");
    if (rollPilotBtn) {
      e.preventDefault();
      const idx = parseInt(rollPilotBtn.getAttribute("data-index"), 10);
      const veh = store.get()?.vehicles?.[idx];
      if (veh) {
        const poolData = calculateVehiclePilotingPool(store.get(), veh);
        openDiceModal({
          title: `PILOTAGEM // ${(veh.name || "VEÍCULO").toUpperCase()}`,
          pool: poolData.total,
          rawPool: poolData.rawTotal,
          skillName: `${poolData.skillName}${veh.pilotMode === "rv" ? " [RV FUSEADO +1D]" : ""}`,
          attributeName: "Agilidade",
          hasSpec: poolData.hasSpec,
          specName: poolData.specName,
          useSpec: poolData.specActive
        });
      }
      return;
    }

    const rollDefenseBtn = target.closest(".btn-roll-veh-defense");
    if (rollDefenseBtn) {
      e.preventDefault();
      const idx = parseInt(rollDefenseBtn.getAttribute("data-index"), 10);
      const veh = store.get()?.vehicles?.[idx];
      if (veh) {
        const poolData = calculateVehicleDefensePool(store.get(), veh);
        openDiceModal({
          title: `DEFESA VEICULAR // ${(veh.name || "VEÍCULO").toUpperCase()}`,
          pool: poolData.total,
          skillName: `Defesa de Veículo${veh.pilotMode === "rv" ? " [RV FUSEADO +1D]" : ""}`,
          attributeName: "Agilidade + Lógica"
        });
      }
      return;
    }

    const rollRepairBtn = target.closest(".btn-roll-veh-repair");
    if (rollRepairBtn) {
      e.preventDefault();
      const idx = parseInt(rollRepairBtn.getAttribute("data-index"), 10);
      const veh = store.get()?.vehicles?.[idx];
      if (veh) {
        const poolData = calculateVehicleRepairPool(store.get());
        openDiceModal({
          title: `REPARO TÉCNICO // ${(veh.name || "VEÍCULO").toUpperCase()}`,
          pool: poolData.total,
          rawPool: poolData.rawTotal,
          skillName: "Engenharia (Conserto de Blindagem)",
          attributeName: "Lógica",
          hasSpec: poolData.hasSpec,
          specName: poolData.specName,
          useSpec: poolData.specActive
        });
      }
      return;
    }

    const rollWeaponBtn = target.closest(".btn-roll-veh-weapon");
    if (rollWeaponBtn) {
      e.preventDefault();
      const vehIdx = parseInt(rollWeaponBtn.getAttribute("data-veh-index"), 10);
      const wepIdx = parseInt(rollWeaponBtn.getAttribute("data-wep-index"), 10);
      const veh = store.get()?.vehicles?.[vehIdx];
      const wep = veh?.weapons?.[wepIdx];
      if (veh && wep) {
        const poolData = calculateVehicleWeaponPool(store.get(), veh);
        openDiceModal({
          title: `DISPARO // ${(wep.name || "ARMA").toUpperCase()}`,
          pool: poolData.total,
          rawPool: poolData.rawTotal,
          skillName: `Armas de Veículo: ${wep.damage || "8F"}${veh.pilotMode === "rv" ? " [RV +1D]" : ""}`,
          attributeName: "Agilidade",
          hasSpec: poolData.hasSpec,
          specName: poolData.specName,
          useSpec: poolData.specActive
        });
      }
      return;
    }

    // Armamento embarcado: adicionar e remover
    const addVehWepBtn = target.closest(".btn-add-veh-weapon");
    if (addVehWepBtn) {
      e.preventDefault();
      const vehIdx = parseInt(addVehWepBtn.getAttribute("data-veh-index"), 10);
      if (!isNaN(vehIdx)) {
        store.update(char => {
          if (char.vehicles?.[vehIdx]) {
            if (!Array.isArray(char.vehicles[vehIdx].weapons)) char.vehicles[vehIdx].weapons = [];
            char.vehicles[vehIdx].weapons.push({
              name: "",
              damage: "8F",
              range: "Perto OK, Afastado OK, Distante -2",
              notes: ""
            });
          }
        });
      }
      return;
    }

    const removeVehWepBtn = target.closest(".btn-remove-veh-weapon");
    if (removeVehWepBtn) {
      e.preventDefault();
      const vehIdx = parseInt(removeVehWepBtn.getAttribute("data-veh-index"), 10);
      const wepIdx = parseInt(removeVehWepBtn.getAttribute("data-wep-index"), 10);
      if (!isNaN(vehIdx) && !isNaN(wepIdx)) {
        store.update(char => {
          char.vehicles?.[vehIdx]?.weapons?.splice(wepIdx, 1);
        });
      }
      return;
    }

    // Nível e remoção de Shadow Amps
    if (target.classList.contains("btn-amp-lvl-inc")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.shadowAmps?.[idx]) char.shadowAmps[idx].level = (char.shadowAmps[idx].level || 1) + 1;
      });
      return;
    }
    if (target.classList.contains("btn-amp-lvl-dec")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.shadowAmps?.[idx]) char.shadowAmps[idx].level = Math.max(1, (char.shadowAmps[idx].level || 1) - 1);
      });
      return;
    }
    if (target.classList.contains("btn-remove-amp")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.shadowAmps?.splice(idx, 1));
      return;
    }

    // Nível e remoção de contatos
    if (target.classList.contains("btn-conn-inc")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.contacts?.[idx]) char.contacts[idx].connection = Math.min(6, (char.contacts[idx].connection || 1) + 1);
      });
      return;
    }
    if (target.classList.contains("btn-conn-dec")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.contacts?.[idx]) char.contacts[idx].connection = Math.max(1, (char.contacts[idx].connection || 1) - 1);
      });
      return;
    }
    if (target.classList.contains("btn-loy-inc")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.contacts?.[idx]) char.contacts[idx].loyalty = Math.min(6, (char.contacts[idx].loyalty || 1) + 1);
      });
      return;
    }
    if (target.classList.contains("btn-loy-dec")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => {
        if (char.contacts?.[idx]) char.contacts[idx].loyalty = Math.max(1, (char.contacts[idx].loyalty || 1) - 1);
      });
      return;
    }
    if (target.classList.contains("btn-remove-contact")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.contacts?.splice(idx, 1));
      return;
    }

    // Remover equipamento ou qualidade
    if (target.classList.contains("btn-remove-gear")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.gear?.splice(idx, 1));
      return;
    }
    if (target.classList.contains("btn-remove-quality")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      store.update(char => char.qualities?.splice(idx, 1));
      return;
    }

    // Botões de limpar dano individualmente
    if (target.classList.contains("btn-track-inc")) {
      const track = target.getAttribute("data-track");
      store.update(char => {
        const key = `${track}Damage`;
        const derived = store.getDerived();
        const maxKey = track === "armor" ? "armorMax" : (track === "physical" ? "physMax" : "stunMax");
        const max = derived[maxKey] !== undefined ? derived[maxKey] : 10;
        if (max <= 0) return;
        char.condition[key] = Math.min(max, (char.condition[key] || 0) + 1);
      });
      return;
    }
    if (target.classList.contains("btn-track-dec")) {
      const track = target.getAttribute("data-track");
      store.update(char => {
        const key = `${track}Damage`;
        char.condition[key] = Math.max(0, (char.condition[key] || 0) - 1);
      });
      return;
    }
    if (target.classList.contains("btn-track-clear")) {
      const track = target.getAttribute("data-track");
      store.update(char => {
        char.condition[`${track}Damage`] = 0;
      });
      return;
    }

    // Botões de armadura máxima
    if (target.classList.contains("btn-armor-max-inc")) {
      store.update(char => {
        if (!char.condition) char.condition = {};
        const raw = char.condition.armorRating;
        const cur = (raw !== undefined && raw !== null && raw !== "") ? Math.max(0, Number(raw) || 0) : 0;
        char.condition.armorRating = Math.min(30, cur + 1);
      });
      return;
    }
    if (target.classList.contains("btn-armor-max-dec")) {
      store.update(char => {
        if (!char.condition) char.condition = {};
        const raw = char.condition.armorRating;
        const cur = (raw !== undefined && raw !== null && raw !== "") ? Math.max(0, Number(raw) || 0) : 0;
        const newVal = Math.max(0, cur - 1);
        char.condition.armorRating = newVal;
        if (newVal === 0) {
          char.condition.armorDamage = 0;
          char.condition.armorName = "Sem Armadura";
        } else if ((char.condition.armorDamage || 0) > newVal) {
          char.condition.armorDamage = newVal;
        }
      });
      return;
    }

  });

  // Função unificada para sincronizar edição de campos de texto e listas
  const handleDeckInput = (target, isTyping) => {
    if (!target) return;
    const typingMeta = { isTyping, sourceTarget: target };

    // 1. Armamentos embarcados em veículos/drones (usam data-veh-index e data-wep-index)
    if (target.classList.contains("veh-wep-name")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      const wepIdx = parseInt(target.getAttribute("data-wep-index"), 10);
      if (!isNaN(vehIdx) && !isNaN(wepIdx)) {
        store.update(char => {
          if (char.vehicles?.[vehIdx]?.weapons?.[wepIdx]) {
            char.vehicles[vehIdx].weapons[wepIdx].name = target.value;
          }
        }, true, typingMeta);
      }
      return;
    }
    if (target.classList.contains("veh-wep-dmg")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      const wepIdx = parseInt(target.getAttribute("data-wep-index"), 10);
      if (!isNaN(vehIdx) && !isNaN(wepIdx)) {
        store.update(char => {
          if (char.vehicles?.[vehIdx]?.weapons?.[wepIdx]) {
            char.vehicles[vehIdx].weapons[wepIdx].damage = target.value;
          }
        }, true, typingMeta);
      }
      return;
    }
    if (target.classList.contains("veh-wep-range")) {
      const vehIdx = parseInt(target.getAttribute("data-veh-index"), 10);
      const wepIdx = parseInt(target.getAttribute("data-wep-index"), 10);
      if (!isNaN(vehIdx) && !isNaN(wepIdx)) {
        store.update(char => {
          if (char.vehicles?.[vehIdx]?.weapons?.[wepIdx]) {
            char.vehicles[vehIdx].weapons[wepIdx].range = target.value;
          }
        }, true, typingMeta);
      }
      return;
    }

    // 2. Campo de armadura máxima
    if (target.id === "armor-rating-input" || target.classList.contains("armor-max-input")) {
      const rawVal = parseInt(target.value, 10);
      const val = isNaN(rawVal) ? 0 : Math.max(0, Math.min(30, rawVal));
      store.update(char => {
        if (!char.condition) char.condition = {};
        char.condition.armorRating = val;
        if (val === 0) {
          char.condition.armorDamage = 0;
          char.condition.armorName = "Sem Armadura";
        } else {
          char.condition.armorDamage = Math.min(Math.max(0, Number(char.condition.armorDamage) || 0), val);
        }
      }, true, typingMeta);
      return;
    }

    // 3. Seleção de perícia de pilotagem e tipo operacional de veículo
    if (target.classList.contains("veh-skill-select")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      if (!isNaN(idx)) {
        store.update(char => {
          if (char.vehicles?.[idx]) char.vehicles[idx].handlingSkill = target.value;
        });
      }
      return;
    }
    if (target.classList.contains("veh-type-select")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      if (!isNaN(idx)) {
        store.update(char => {
          if (char.vehicles?.[idx]) char.vehicles[idx].type = target.value;
        });
      }
      return;
    }

    // 4. Campos com data-index
    const idx = parseInt(target.getAttribute("data-index"), 10);
    if (isNaN(idx)) return;

    if (target.classList.contains("skill-spec-input")) {
      store.update(char => { if (char.skills?.[idx]) char.skills[idx].spec = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("skill-custom-name-input")) {
      store.update(char => { if (char.skills?.[idx]) char.skills[idx].name = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("cue-input")) {
      store.update(char => { if (char.cues) char.cues[idx] = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("disp-input")) {
      store.update(char => { if (char.dispositions) char.dispositions[idx] = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("ks-name-input")) {
      store.update(char => { if (char.knowledgeSkills?.[idx]) char.knowledgeSkills[idx].name = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("amp-name-input")) {
      store.update(char => { if (char.shadowAmps?.[idx]) char.shadowAmps[idx].name = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("amp-ess-input")) {
      store.update(char => { if (char.shadowAmps?.[idx]) char.shadowAmps[idx].essenceCost = Math.max(0, parseFloat(target.value) || 0); }, true, typingMeta);
      return;
    }
    if (target.classList.contains("amp-effect-input")) {
      store.update(char => { if (char.shadowAmps?.[idx]) char.shadowAmps[idx].effect = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("wep-name-input")) {
      store.update(char => {
        if (char.weapons?.[idx]) {
          char.weapons[idx].name = target.value;
          const matchedWep = OFFICIAL_SRA_WEAPONS.find(w => w.name.toLowerCase() === target.value.trim().toLowerCase());
          if (matchedWep) {
            char.weapons[idx].damage = matchedWep.damage;
            char.weapons[idx].range = matchedWep.range;
            if (matchedWep.notes && !char.weapons[idx].notes) {
              char.weapons[idx].notes = matchedWep.notes;
            }
          }
        }
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("wep-dmg-input")) {
      store.update(char => { if (char.weapons?.[idx]) char.weapons[idx].damage = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("wep-range-input")) {
      store.update(char => { if (char.weapons?.[idx]) char.weapons[idx].range = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("wep-notes-input")) {
      store.update(char => { if (char.weapons?.[idx]) char.weapons[idx].notes = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("gear-name-input")) {
      store.update(char => { if (char.gear?.[idx]) char.gear[idx].name = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("gear-qty-input")) {
      store.update(char => { if (char.gear?.[idx]) char.gear[idx].qty = parseInt(target.value, 10) || 1; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("gear-notes-input")) {
      store.update(char => { if (char.gear?.[idx]) char.gear[idx].notes = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("contact-name-input")) {
      store.update(char => { if (char.contacts?.[idx]) char.contacts[idx].name = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("contact-role-input")) {
      store.update(char => { if (char.contacts?.[idx]) char.contacts[idx].role = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("contact-notes-input")) {
      store.update(char => { if (char.contacts?.[idx]) char.contacts[idx].notes = target.value; }, true, typingMeta);
      return;
    }
    if (target.classList.contains("quality-name-input")) {
      store.update(char => {
        if (char.qualities?.[idx]) {
          char.qualities[idx].name = target.value;
        }
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("quality-effect-input")) {
      store.update(char => {
        if (char.qualities?.[idx]) {
          char.qualities[idx].effect = target.value;
        }
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("veh-name-input")) {
      store.update(char => {
        if (char.vehicles?.[idx]) char.vehicles[idx].name = target.value;
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("veh-cat-input")) {
      store.update(char => {
        if (char.vehicles?.[idx]) char.vehicles[idx].category = target.value;
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("veh-notes-input")) {
      store.update(char => {
        if (char.vehicles?.[idx]) char.vehicles[idx].notes = target.value;
      }, true, typingMeta);
      return;
    }
    if (target.classList.contains("veh-armor-max-input")) {
      const val = Math.max(1, Math.min(40, parseInt(target.value, 10) || 1));
      store.update(char => {
        if (char.vehicles?.[idx]) {
          char.vehicles[idx].armorRating = val;
          char.vehicles[idx].armorDamage = Math.min(Number(char.vehicles[idx].armorDamage) || 0, val);
        }
      }, true, typingMeta);
      return;
    }
  };

  // Edição de campos de texto e seleções em tempo real
  mainDeck.addEventListener("input", (e) => {
    handleDeckInput(e.target, true);
  });

  mainDeck.addEventListener("change", (e) => {
    const target = e.target;
    handleDeckInput(target, false);
    // Grava imediatamente no armazenamento local ao sair do campo
    store.forceSaveNow();

    // Seleção de tipo da qualidade (positiva/negativa)
    if (target.classList.contains("quality-type-select")) {
      const idx = parseInt(target.getAttribute("data-index"), 10);
      if (!isNaN(idx)) {
        store.update(char => {
          if (char.qualities?.[idx]) {
            char.qualities[idx].type = target.value;
          }
        });
      }
      return;
    }

    const picker = target.closest(".skill-picker-select");
    if (picker) {
      const attrKey = picker.getAttribute("data-attr") || "agi";
      const selectedVal = picker.value;
      if (!selectedVal) return;

      const attrPresets = ATTRIBUTE_SKILL_PRESETS[attrKey] || [];
      const presetObj = attrPresets.find(p => p.name === selectedVal);

      const attrNames = {
        str: "Força",
        agi: "Agilidade",
        wil: "Vontade",
        log: "Lógica",
        cha: "Carisma"
      };

      store.update(char => {
        if (!char.skills) char.skills = [];

        if (selectedVal === "__custom__") {
          char.skills.push({
            id: `skill_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            name: "",
            attr: attrKey,
            category: attrNames[attrKey] || attrKey,
            rating: 1,
            spec: "",
            specActive: true,
            description: "",
            isCustom: true
          });
        } else {
          char.skills.push({
            id: `skill_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            name: selectedVal,
            attr: attrKey,
            category: attrNames[attrKey] || attrKey,
            rating: 1,
            spec: "",
            specActive: true,
            description: presetObj ? presetObj.desc : (getSkillDescription(selectedVal, attrKey) || ""),
            isCustom: false
          });
        }
      });
      picker.selectedIndex = 0;
      return;
    }
  });

  // Salva imediatamente alterações pendentes caso a página seja recarregada (F5) ou fechada
  window.addEventListener("beforeunload", () => {
    store.forceSaveNow(true);
  });
  window.addEventListener("pagehide", () => {
    store.forceSaveNow(true);
  });
}

function registerServiceWorker() {
  if (window.location.protocol === "file:" || (window.electronAPI && window.electronAPI.isDesktop)) {
    return;
  }
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js?v=48", { updateViaCache: "none" })
        .then(reg => {
          console.log("[SRA] Service Worker linked:", reg.scope);
          if (typeof reg.update === "function") {
            reg.update().catch(() => {});
          }
        })
        .catch(() => {});
    });

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      console.log("[SRA] Novo Service Worker ativo.");
    });
  }
}

// Controle e eventos do seletor de temas
function setupThemeControls() {
  // Botão do cabeçalho para abrir o modal de temas
  document.getElementById("btn-header-theme")?.addEventListener("click", () => {
    openThemeModal(currentThemeConfig.id, currentThemeConfig.customHex);
  });

  // Botões de fechar o modal de temas
  document.getElementById("btn-close-theme-modal")?.addEventListener("click", closeThemeModal);
  document.getElementById("btn-confirm-theme-modal")?.addEventListener("click", closeThemeModal);

  // Seleção de temas predefinidos no modal
  document.getElementById("theme-presets-grid")?.addEventListener("click", (e) => {
    const card = e.target.closest(".theme-preset-card");
    if (!card) return;
    const themeId = card.dataset.themeId;
    if (themeId) {
      setAndSaveTheme(themeId, null);
      const preset = THEME_PRESETS.find(p => p.id === themeId);
      showToast(`TEMA ATIVADO // ${preset ? preset.name.toUpperCase() : themeId.toUpperCase()}`, "info");
    }
  });

  // Acessibilidade de teclado para os cartões de tema
  document.getElementById("theme-presets-grid")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const card = e.target.closest(".theme-preset-card");
      if (card) {
        e.preventDefault();
        card.click();
      }
    }
  });

  // Sincronização do seletor de cor e campo hexadecimal
  const customPicker = document.getElementById("input-theme-custom-picker");
  const customHex = document.getElementById("input-theme-custom-hex");
  const btnApplyCustom = document.getElementById("btn-apply-custom-theme");

  customPicker?.addEventListener("input", (e) => {
    if (customHex) customHex.value = e.target.value.toUpperCase();
  });

  const applyCustomColorAction = () => {
    let hex = customHex ? customHex.value.trim() : "";
    if (!hex.startsWith("#")) hex = "#" + hex;
    const rgb = hexToRgb(hex);
    if (!rgb) {
      showToast("CÓDIGO HEX INVÁLIDO. EXEMPLO: #00FF66 OU #00F0FF", "warn");
      return;
    }
    if (customPicker) customPicker.value = hex;
    setAndSaveTheme("custom", hex);
    showToast(`COR PERSONALIZADA ATIVADA // ${hex.toUpperCase()}`, "success");
  };

  btnApplyCustom?.addEventListener("click", applyCustomColorAction);
  customHex?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyCustomColorAction();
    }
  });

  // Botão de restaurar tema padrão
  document.getElementById("btn-reset-default-theme")?.addEventListener("click", () => {
    setAndSaveTheme(DEFAULT_THEME_ID, null);
    showToast("TEMA PADRÃO RESTAURADO // MATRIX GREEN", "info");
  });
}

function setAndSaveTheme(themeId, customHex = null) {
  currentThemeConfig = { id: themeId, customHex };
  saveThemeSetting(themeId, customHex);
  updateRainThemeColors(themeId, customHex);
  applyTheme(themeId, customHex);
  renderThemeModal(themeId, customHex);
}

function updateRainThemeColors(themeId, customHex = null) {
  if (themeId === "custom" && customHex) {
    rainColorPrimary = customHex;
    const rgb = hexToRgb(customHex);
    rainColorDim = rgb ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)` : customHex;
  } else {
    const preset = THEME_PRESETS.find(p => p.id === themeId);
    if (preset) {
      rainColorPrimary = preset.hex;
      rainColorDim = `rgba(${preset.rgb}, 0.55)`;
    } else {
      rainColorPrimary = "#00ff66";
      rainColorDim = "rgba(0, 255, 102, 0.55)";
    }
  }
}

// Efeito de chuva digital estilo Matrix no fundo
function setupMatrixRain() {
  const canvas = document.getElementById("matrix-rain-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const chars = "0101010123456789ABCDEF";
  const fontSize = 14;
  let columns = Math.floor(width / fontSize);
  let drops = Array(columns).fill(1).map(() => Math.floor(Math.random() * -50));

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    columns = Math.floor(width / fontSize);
    drops = Array(columns).fill(1).map(() => Math.floor(Math.random() * -50));
  }

  window.addEventListener("resize", resize);

  let lastTime = 0;
  const fpsInterval = 1000 / 28; // 28 FPS suaves para economizar bateria e CPU

  function draw(currentTime) {
    requestAnimationFrame(draw);

    const elapsed = currentTime - lastTime;
    if (elapsed < fpsInterval) return;
    lastTime = currentTime - (elapsed % fpsInterval);

    // Efeito de rastro escuro
    ctx.fillStyle = "rgba(5, 6, 8, 0.09)";
    ctx.fillRect(0, 0, width, height);

    ctx.font = `${fontSize}px 'JetBrains Mono', monospace`;

    for (let i = 0; i < drops.length; i++) {
      const text = chars[Math.floor(Math.random() * chars.length)];
      const x = i * fontSize;
      const y = drops[i] * fontSize;

      if (y > 0) {
        // Cabeça do rastro levemente destacada e corpo na cor do tema
        if (Math.random() > 0.90) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
        } else if (Math.random() > 0.45) {
          ctx.fillStyle = rainColorPrimary;
        } else {
          ctx.fillStyle = rainColorDim;
        }
        ctx.fillText(text, x, y);
      }

      if (y > height && Math.random() > 0.975) {
        drops[i] = 0;
      }
      drops[i]++;
    }
  }

  requestAnimationFrame(draw);
}


