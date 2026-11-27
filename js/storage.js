// Gerenciamento de salvamento local e lista de fichas no navegador e desktop (%APPDATA%)

import {
  STORAGE_KEY,
  STORAGE_ROSTER_KEY,
  STORAGE_ACTIVE_ID_KEY,
  STORAGE_BACKUP_PREFIX,
  STORAGE_THEME_KEY,
  DEFAULT_THEME_ID,
  generateCharacterUuid,
  createDefaultCharacter,
  normalizeCharacterSkills,
  hasLocalPersistenceConsent,
  getPreferredWebStorage
} from "./constants.js";
import {
  deleteCloudCharacter
} from "./cloud.js";

// Seleciona armazenamento seguro conforme consentimento do usuário (localStorage se aceito, sessionStorage caso contrário)
function getWebStore() {
  if (typeof getPreferredWebStorage === "function") {
    return getPreferredWebStorage();
  }
  return typeof localStorage !== "undefined" ? localStorage : null;
}

function canUsePersistentLocalStore() {
  return typeof hasLocalPersistenceConsent === "function" ? hasLocalPersistenceConsent() : true;
}

// Helper para detectar ambiente desktop seguro (Electron)
function getElectronAPI() {
  if (typeof window !== "undefined" && window.electronAPI && window.electronAPI.isDesktop) {
    return window.electronAPI;
  }
  return null;
}

// Helper para clonagem profunda segura (descongela objetos IPC do Electron)
function deepClone(obj) {
  if (!obj) return obj;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return obj;
  }
}

// Cache local em memória sincronizado com %APPDATA% ou sessão na nuvem
let desktopRosterCache = null;
let cloudSessionUserId = null;
let cloudSessionRoster = null;

export function isCloudSessionActive() {
  return Boolean(cloudSessionUserId && Array.isArray(cloudSessionRoster));
}

export function getCloudCacheKey(userId) {
  return `sra_cloud_cache_${userId}`;
}

export function getCloudActiveIdKey(userId) {
  return `sra_cloud_active_${userId}`;
}

export function getCachedCloudRoster(userId) {
  if (!userId) return [];
  try {
    const store = getWebStore();
    const raw = store?.getItem(getCloudCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(c => normalizeCharacterSkills(c)) : [];
  } catch {
    return [];
  }
}

export function setCloudRosterSession(userId, roster) {
  cloudSessionUserId = userId || null;
  if (!cloudSessionUserId) {
    cloudSessionRoster = null;
    return [];
  }

  let normalized = Array.isArray(roster) ? deepClone(roster).map(c => normalizeCharacterSkills(c)) : [];
  if (normalized.length === 0) {
    normalized = [createDefaultCharacter("Novo Runner")];
  }
  cloudSessionRoster = normalized;

  try {
    const store = getWebStore();
    if (store) {
      store.setItem(getCloudCacheKey(cloudSessionUserId), JSON.stringify(cloudSessionRoster));
      const preferredActive = store.getItem(getCloudActiveIdKey(cloudSessionUserId));
      if (preferredActive && cloudSessionRoster.some(c => c.id === preferredActive)) {
        currentActiveId = preferredActive;
      } else {
        currentActiveId = cloudSessionRoster[0].id;
        store.setItem(getCloudActiveIdKey(cloudSessionUserId), currentActiveId);
      }
    } else {
      currentActiveId = cloudSessionRoster[0]?.id || null;
    }
  } catch {
    currentActiveId = cloudSessionRoster[0]?.id || null;
  }

  return deepClone(cloudSessionRoster);
}

export function clearCloudRosterSession() {
  cloudSessionUserId = null;
  cloudSessionRoster = null;
  currentActiveId = null;
}

function characterHasMeaningfulContent(charData) {
  if (!charData || typeof charData !== "object") return false;
  const c = charData.character || {};
  if ((c.alias || "").trim() || (c.name || "").trim() || (c.archetype || "").trim()) return true;
  if ((c.karma || 0) > 0 || (c.totalKarma || 0) > 0 || (c.nuyen || 0) > 0 || (c.plotPoints || 0) > 0) return true;
  if (Array.isArray(charData.skills) && charData.skills.length > 0) return true;
  if (Array.isArray(charData.weapons) && charData.weapons.length > 0) return true;
  if (Array.isArray(charData.shadowAmps) && charData.shadowAmps.length > 0) return true;
  if (Array.isArray(charData.vehicles) && charData.vehicles.length > 0) return true;
  if (Array.isArray(charData.contacts) && charData.contacts.length > 0) return true;
  if (Array.isArray(charData.gear) && charData.gear.length > 0) return true;
  if (Array.isArray(charData.cues) && charData.cues.some(x => String(x || "").trim())) return true;
  if (Array.isArray(charData.dispositions) && charData.dispositions.some(x => String(x || "").trim())) return true;
  if (Array.isArray(charData.qualities) && charData.qualities.some(q => (q?.name || "").trim() || (q?.effect || "").trim())) return true;
  if ((charData.notes || "").trim()) return true;
  return false;
}

export function getUnmigratedGuestCharacters(userId) {
  if (!userId) return [];
  try {
    const store = getWebStore();
    if (store?.getItem(`sra_guest_migrated_${userId}`) === "done") {
      return [];
    }
    let rawList = [];
    const electron = getElectronAPI();
    if (electron && Array.isArray(electron.initialState?.roster) && electron.initialState.roster.length > 0) {
      rawList = deepClone(electron.initialState.roster);
    } else {
      const raw = store?.getItem(STORAGE_ROSTER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) rawList = parsed;
      }
    }
    return rawList.map(c => normalizeCharacterSkills(c)).filter(characterHasMeaningfulContent);
  } catch {
    return [];
  }
}

export function markGuestMigrationHandled(userId) {
  if (!userId) return;
  try {
    getWebStore()?.setItem(`sra_guest_migrated_${userId}`, "done");
  } catch {}
}

// Atualiza o cache em memória a partir do disco no Desktop (ex: após restaurar backup)
export async function reloadRosterFromDesktop() {
  const electron = getElectronAPI();
  if (!electron || typeof electron.loadRoster !== "function") return null;
  try {
    const freshRoster = await electron.loadRoster();
    if (Array.isArray(freshRoster) && freshRoster.length > 0) {
      desktopRosterCache = deepClone(freshRoster).map(c => normalizeCharacterSkills(c));
      currentActiveId = desktopRosterCache[0].id;
      try {
        localStorage.setItem(STORAGE_ROSTER_KEY, JSON.stringify(desktopRosterCache));
        localStorage.setItem(STORAGE_ACTIVE_ID_KEY, currentActiveId);
      } catch {}
      return desktopRosterCache;
    }
  } catch (err) {
    console.error("[Storage] Failed to reload roster from desktop:", err);
  }
  return null;
}

// Carrega todas as fichas salvas
export function loadRoster() {
  if (isCloudSessionActive()) {
    return deepClone(cloudSessionRoster).map(c => normalizeCharacterSkills(c));
  }

  const electron = getElectronAPI();

  // Se estiver no Desktop Windows (Electron)
  if (electron) {
    if (desktopRosterCache && Array.isArray(desktopRosterCache) && desktopRosterCache.length > 0) {
      return deepClone(desktopRosterCache).map(c => normalizeCharacterSkills(c));
    }

    if (electron.initialState && Array.isArray(electron.initialState.roster) && electron.initialState.roster.length > 0) {
      desktopRosterCache = deepClone(electron.initialState.roster).map(c => normalizeCharacterSkills(c));
      try {
        getWebStore()?.setItem(STORAGE_ROSTER_KEY, JSON.stringify(desktopRosterCache));
      } catch {}
      return deepClone(desktopRosterCache);
    }

    // Se o banco desktop estiver vazio pela primeira vez, migra do localStorage (se existir)
    try {
      const localRoster = getWebStore()?.getItem(STORAGE_ROSTER_KEY);
      if (localRoster) {
        const parsed = JSON.parse(localRoster);
        if (Array.isArray(parsed) && parsed.length > 0) {
          desktopRosterCache = deepClone(parsed).map(c => normalizeCharacterSkills(c));
          electron.saveRoster(desktopRosterCache).catch(console.error);
          return deepClone(desktopRosterCache);
        }
      }
    } catch {}

    // Cria ficha padrão inicial no Desktop
    const initialChar = createDefaultCharacter("");
    desktopRosterCache = [initialChar];
    electron.saveCharacter(initialChar).catch(console.error);
    electron.saveRoster(desktopRosterCache).catch(console.error);
    setActiveCharacterId(initialChar.id);
    return deepClone(desktopRosterCache);
  }

  // Ambiente Web padrão (respeita consentimento: localStorage se aceito, sessionStorage caso contrário)
  try {
    const store = getWebStore();
    const rawRoster = store?.getItem(STORAGE_ROSTER_KEY);
    if (rawRoster) {
      const parsed = JSON.parse(rawRoster);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(c => {
          if (!c.id) {
            c.id = `char_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          }
          return normalizeCharacterSkills(c);
        });
      }
    }

    // Migração: busca ficha antiga salva individualmente
    const rawSingle = store?.getItem(STORAGE_KEY);
    if (rawSingle) {
      const singleChar = JSON.parse(rawSingle);
      if (typeof singleChar === "object" && singleChar !== null) {
        if (!singleChar.id) {
          singleChar.id = `char_migrated_${Date.now()}`;
        }
        const normalized = normalizeCharacterSkills(singleChar);
        const roster = [normalized];
        saveRoster(roster);
        setActiveCharacterId(normalized.id);
        return roster;
      }
    }

    // Cria uma ficha padrão se ainda não houver nenhuma salva
    const initialChar = createDefaultCharacter("");
    const initialRoster = [initialChar];
    saveRoster(initialRoster);
    setActiveCharacterId(initialChar.id);
    return initialRoster;
  } catch (err) {
    console.error("Failed to load character roster from web storage:", err);
    const fallback = [createDefaultCharacter("")];
    return fallback;
  }
}

// Salva a lista completa de personagens no armazenamento autorizado ou cache de nuvem
export function saveRoster(roster, options = {}) {
  const { skipElectron = false } = options;
  try {
    if (!Array.isArray(roster)) {
      throw new Error("Invalid roster array provided to saveRoster.");
    }

    if (isCloudSessionActive()) {
      cloudSessionRoster = deepClone(roster);
      try {
        getWebStore()?.setItem(getCloudCacheKey(cloudSessionUserId), JSON.stringify(cloudSessionRoster));
      } catch {}
      return true;
    }

    desktopRosterCache = roster;
    try {
      getWebStore()?.setItem(STORAGE_ROSTER_KEY, JSON.stringify(roster));
    } catch {}

    const electron = getElectronAPI();
    if (electron && !skipElectron) {
      electron.saveRoster(roster).catch(err => {
        console.error("[Storage] Native saveRoster failed:", err);
      });
    }

    return true;
  } catch (err) {
    console.error("Failed to save roster to web storage:", err);
    return false;
  }
}

let currentActiveId = null;

// Retorna o ID da ficha ativa no momento
export function getActiveCharacterId() {
  if (currentActiveId) return currentActiveId;
  if (isCloudSessionActive()) {
    try {
      const storedCloudId = getWebStore()?.getItem(getCloudActiveIdKey(cloudSessionUserId));
      if (storedCloudId && cloudSessionRoster.some(c => c.id === storedCloudId)) {
        currentActiveId = storedCloudId;
        return storedCloudId;
      }
    } catch {}
    currentActiveId = cloudSessionRoster[0]?.id || null;
    return currentActiveId;
  }
  const electron = getElectronAPI();
  if (electron && electron.initialState && electron.initialState.activeId) {
    currentActiveId = electron.initialState.activeId;
    return currentActiveId;
  }
  try {
    const roster = loadRoster();
    const store = getWebStore();
    const storedId = store?.getItem(STORAGE_ACTIVE_ID_KEY);
    if (storedId && roster.some(c => c.id === storedId)) {
      currentActiveId = storedId;
      return storedId;
    }
    if (roster.length > 0) {
      const defaultId = roster[0].id;
      store?.setItem(STORAGE_ACTIVE_ID_KEY, defaultId);
      currentActiveId = defaultId;
      return defaultId;
    }
    return null;
  } catch {
    return null;
  }
}

// Define qual ficha está ativa
export function setActiveCharacterId(id) {
  try {
    if (id) {
      currentActiveId = id;
      const store = getWebStore();
      if (isCloudSessionActive()) {
        store?.setItem(getCloudActiveIdKey(cloudSessionUserId), id);
        return;
      }
      store?.setItem(STORAGE_ACTIVE_ID_KEY, id);
      const electron = getElectronAPI();
      if (electron) {
        electron.setActiveId(id).catch(console.error);
      }
    }
  } catch (err) {
    console.warn("Could not set active character ID:", err);
  }
}

// Carrega os dados da ficha ativa
export function loadCharacter() {
  try {
    const roster = loadRoster();
    const activeId = getActiveCharacterId();
    const activeChar = roster.find(c => c.id === activeId) || roster[0];
    if (activeChar) {
      return normalizeCharacterSkills(deepClone(activeChar));
    }
    const fresh = createDefaultCharacter("");
    saveCharacter(fresh);
    return deepClone(fresh);
  } catch (err) {
    console.error("Failed to load active character:", err);
    return createDefaultCharacter("");
  }
}

// Salva os dados da ficha atual no roster
export function saveCharacter(charData, options = {}) {
  const { sync = false } = options;
  try {
    if (!charData || typeof charData !== "object") {
      throw new Error("Invalid character object provided to saveCharacter.");
    }

    if (!charData.id) {
      charData.id = generateCharacterUuid();
    }

    charData.updatedAt = new Date().toISOString();
    const roster = loadRoster();
    const index = roster.findIndex(c => c.id === charData.id);

    if (index >= 0) {
      roster[index] = charData;
    } else {
      roster.push(charData);
    }

    saveRoster(roster, { skipElectron: sync });
    setActiveCharacterId(charData.id);

    if (isCloudSessionActive()) {
      return { success: true, timestamp: charData.updatedAt };
    }

    // Salva também na chave legada por compatibilidade
    try {
      getWebStore()?.setItem(STORAGE_KEY, JSON.stringify(charData));
    } catch {}

    const electron = getElectronAPI();
    if (electron) {
      if (sync && typeof electron.saveCharacterSync === "function") {
        const res = electron.saveCharacterSync(charData);
        if (res && !res.success) {
          console.error("[Storage] Native saveCharacterSync error:", res.error);
        }
      } else {
        electron.saveCharacter(charData).catch(err => {
          console.error("[Storage] Native saveCharacter error:", err);
        });
      }
    }

    return { success: true, timestamp: charData.updatedAt };
  } catch (err) {
    console.error("Failed to save character to web storage:", err);
    return { success: false, error: err.message };
  }
}

// Cria uma nova ficha na lista
export function createCharacterInRoster(nameOrAlias) {
  const newChar = createDefaultCharacter(nameOrAlias || "Novo Runner");
  const roster = loadRoster();
  roster.push(newChar);
  saveRoster(roster);
  setActiveCharacterId(newChar.id);
  saveCharacter(newChar);
  return newChar;
}

// Duplica uma ficha existente com um novo ID
export function duplicateCharacterInRoster(charId) {
  const roster = loadRoster();
  const source = roster.find(c => c.id === charId);
  if (!source) {
    throw new Error("Ficha de origem não encontrada para duplicação.");
  }

  // Cópia profunda dos dados
  const copy = JSON.parse(JSON.stringify(source));
  copy.id = generateCharacterUuid();
  delete copy._ownerId;
  delete copy._legacyId;

  const hasAlias = Boolean(copy.character?.alias && copy.character.alias.trim());
  const hasName = Boolean(copy.character?.name && copy.character.name.trim());
  if (hasAlias) {
    copy.character.alias = `${copy.character.alias.trim()} (Cópia)`;
  } else if (hasName) {
    copy.character.name = `${copy.character.name.trim()} (Cópia)`;
    copy.character.alias = copy.character.name;
  } else {
    copy.character.alias = "Runner (Cópia)";
  }
  copy.createdAt = new Date().toISOString();
  copy.updatedAt = new Date().toISOString();

  // Gera novos IDs para as qualidades da cópia
  if (Array.isArray(copy.qualities)) {
    copy.qualities = copy.qualities.map((q, i) => ({
      ...q,
      id: `q_dup_${Date.now()}_${i}`
    }));
  }

  roster.push(copy);
  saveRoster(roster);
  return copy;
}

// Remove uma ficha da lista pelo ID
export function deleteCharacterFromRoster(charId) {
  let roster = loadRoster();
  const activeId = getActiveCharacterId();
  
  roster = roster.filter(c => c.id !== charId);

  if (roster.length === 0) {
    const fresh = createDefaultCharacter("Novo Runner");
    roster.push(fresh);
  }

  saveRoster(roster);

  if (isCloudSessionActive()) {
    deleteCloudCharacter(charId).catch(console.error);
  } else {
    const electron = getElectronAPI();
    if (electron) {
      electron.deleteCharacter(charId).catch(console.error);
    }
  }

  let newActiveId = activeId;
  if (activeId === charId) {
    newActiveId = roster[0].id;
    setActiveCharacterId(newActiveId);
    if (!isCloudSessionActive()) {
      try {
        getWebStore()?.setItem(STORAGE_KEY, JSON.stringify(roster[0]));
      } catch {}
    }
  }

  return {
    success: true,
    deletedId: charId,
    activeId: newActiveId,
    roster
  };
}

// Cria uma cópia de segurança antes de alterações grandes
export function backupCharacter(charData) {
  try {
    const name = (charData?.character?.alias || charData?.character?.name || "runner")
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    const key = `${STORAGE_BACKUP_PREFIX}${name}_${Date.now()}`;
    getWebStore()?.setItem(key, JSON.stringify(charData));
    return key;
  } catch (err) {
    console.warn("Could not save backup snapshot:", err);
    return null;
  }
}

// Limpa os dados de fichas do navegador
export function clearLocalData() {
  try {
    [typeof localStorage !== "undefined" ? localStorage : null, typeof sessionStorage !== "undefined" ? sessionStorage : null]
      .filter(Boolean)
      .forEach((s) => {
        s.removeItem(STORAGE_KEY);
        s.removeItem(STORAGE_ROSTER_KEY);
        s.removeItem(STORAGE_ACTIVE_ID_KEY);
      });
    desktopRosterCache = null;
    currentActiveId = null;
    return true;
  } catch (err) {
    console.error("Failed to clear local storage:", err);
    return false;
  }
}

// Verifica se existem dados salvos no navegador
export function hasSavedData() {
  try {
    const store = getWebStore();
    return !!(store?.getItem(STORAGE_ROSTER_KEY) || store?.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

// Carrega o tema salvo do armazenamento autorizado ou do Desktop
export function loadSavedTheme() {
  const electron = getElectronAPI();
  if (electron && electron.initialState && electron.initialState.settings) {
    const s = electron.initialState.settings;
    if (s.themeId) {
      return {
        id: s.themeId || DEFAULT_THEME_ID,
        customHex: s.themeCustomHex || null
      };
    }
  }

  try {
    const raw = getWebStore()?.getItem(STORAGE_THEME_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data === "object") {
        return {
          id: data.id || DEFAULT_THEME_ID,
          customHex: data.customHex || null
        };
      }
    }
  } catch (err) {
    console.error("Failed to load saved theme:", err);
  }
  return { id: DEFAULT_THEME_ID, customHex: null };
}

// Salva o tema escolhido no armazenamento autorizado e no Desktop
export function saveThemeSetting(themeId, customHex = null) {
  try {
    const data = { id: themeId, customHex };
    getWebStore()?.setItem(STORAGE_THEME_KEY, JSON.stringify(data));

    const electron = getElectronAPI();
    if (electron) {
      electron.saveSettings({ themeId, themeCustomHex: customHex }).catch(console.error);
    }
  } catch (err) {
    console.error("Failed to save theme:", err);
  }
}
