// Gerenciamento de estado da aplicação e salvamento automático

import {
  loadCharacter,
  saveCharacter,
  backupCharacter,
  loadRoster,
  getActiveCharacterId,
  setActiveCharacterId,
  createCharacterInRoster,
  duplicateCharacterInRoster,
  deleteCharacterFromRoster,
  isCloudSessionActive,
  setCloudRosterSession,
  clearCloudRosterSession
} from "./storage.js";
import { createDefaultCharacter, normalizeCharacterSkills } from "./constants.js";
import { calculateDerivedStats } from "./rules.js";
import { getCloudAuthState, upsertCloudCharacter } from "./cloud.js";
import { updateLocalGmRosterEntry } from "./campaigns.js";

class CharacterStore {
  constructor() {
    this.character = null;
    this.listeners = new Set();
    this.saveTimeout = null;
    this.cloudTimeout = null;
    this.isDirty = false;
    this.lastSaved = null;
    this.lastCloudSavedAt = new Map();
    this.gmInspectState = null;
  }

  init() {
    this.character = loadCharacter();
    this.notify();
    return this.character;
  }

  get() {
    return this.character;
  }

  getRoster() {
    return loadRoster();
  }

  getActiveId() {
    if (this.gmInspectState?.characterId) return this.gmInspectState.characterId;
    return this.character?.id || getActiveCharacterId();
  }

  isGmInspecting() {
    return Boolean(this.gmInspectState);
  }

  getGmInspectState() {
    return this.gmInspectState;
  }

  getDerived() {
    return calculateDerivedStats(this.character);
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify(eventMeta = {}) {
    const derived = this.getDerived();
    for (const listener of this.listeners) {
      try {
        listener(this.character, derived, eventMeta);
      } catch (err) {
        console.error("Error in state subscriber:", err);
      }
    }
  }

  set(newCharData, triggerSave = true) {
    this.character = newCharData;
    this.notify({ type: "full_replace" });
    if (triggerSave) {
      this.triggerAutoSave();
    }
  }

  update(mutationFn, triggerSave = true, meta = { type: "mutation" }) {
    if (typeof mutationFn === "function") {
      mutationFn(this.character);
    }
    this.notify(meta);
    if (triggerSave) {
      this.triggerAutoSave();
    }
  }

  async pushCharacterToCloud(charSnapshot, options = {}) {
    const { keepalive = false, isGmEdit = false } = options;
    const auth = getCloudAuthState();
    if (!auth.isAuthenticated || !charSnapshot) return { success: false, offline: true };

    const res = await upsertCloudCharacter(charSnapshot, { keepalive, isGmEdit });
    if (res?.success) {
      if (res.updatedAt && charSnapshot.id) {
        this.lastCloudSavedAt.set(charSnapshot.id, res.updatedAt);
        if (this.character && this.character.id === charSnapshot.id) {
          this.character.updatedAt = res.updatedAt;
        }
      }
      if (isGmEdit) {
        updateLocalGmRosterEntry(charSnapshot);
      }
      this.notifySaveStatus("cloud_saved");
      return res;
    }

    this.notifySaveStatus(res?.offline ? "offline" : "error");
    return res;
  }

  triggerAutoSave() {
    this.isDirty = true;
    this.notifySaveStatus("saving");

    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    if (this.cloudTimeout) clearTimeout(this.cloudTimeout);

    const isGmEdit = Boolean(this.gmInspectState);
    const snapshot = this.character ? JSON.parse(JSON.stringify(this.character)) : null;

    this.saveTimeout = setTimeout(() => {
      if (isGmEdit) {
        this.notifySaveStatus("saving_cloud");
        return;
      }
      const res = saveCharacter(this.character);
      if (res.success) {
        this.isDirty = false;
        this.lastSaved = new Date();
        this.notifySaveStatus(isCloudSessionActive() ? "saving_cloud" : "saved");
      } else {
        this.notifySaveStatus("error");
      }
    }, 320);

    if ((isCloudSessionActive() || isGmEdit) && snapshot) {
      this.cloudTimeout = setTimeout(() => {
        this.pushCharacterToCloud(snapshot, { isGmEdit });
      }, 650);
    }
  }

  forceSaveNow(sync = false) {
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    if (this.cloudTimeout) clearTimeout(this.cloudTimeout);

    const isGmEdit = Boolean(this.gmInspectState);
    const snapshot = this.character ? JSON.parse(JSON.stringify(this.character)) : null;

    if (isGmEdit) {
      if (snapshot) {
        this.pushCharacterToCloud(snapshot, { keepalive: sync, isGmEdit: true });
      }
      return { success: true };
    }

    const res = saveCharacter(this.character, { sync });
    if (res.success) {
      this.isDirty = false;
      this.lastSaved = new Date();
      this.notifySaveStatus(isCloudSessionActive() ? "saving_cloud" : "saved");
      if (isCloudSessionActive() && snapshot) {
        this.pushCharacterToCloud(snapshot, { keepalive: sync, isGmEdit: false });
      }
    } else {
      this.notifySaveStatus("error");
    }
    return res;
  }

  activateCloudSessionRoster(userId, cloudRoster) {
    if (this.gmInspectState) {
      this.gmInspectState = null;
    }
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    if (this.cloudTimeout) clearTimeout(this.cloudTimeout);
    setCloudRosterSession(userId, cloudRoster);
    this.character = loadCharacter();
    this.notifySaveStatus("cloud_saved");
    this.notify({ type: "cloud_loaded" });
    return this.character;
  }

  deactivateCloudSession() {
    if (this.gmInspectState) {
      this.gmInspectState = null;
    }
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    if (this.cloudTimeout) clearTimeout(this.cloudTimeout);
    clearCloudRosterSession();
    this.character = loadCharacter();
    this.notifySaveStatus("saved");
    this.notify({ type: "cloud_logout" });
    return this.character;
  }

  enterGmInspectMode(playerCharData, inspectMeta) {
    if (!playerCharData || !inspectMeta?.characterId) return null;
    if (!this.gmInspectState) {
      this.forceSaveNow();
      this.gmInspectState = {
        ...inspectMeta,
        backupCharacter: this.character ? JSON.parse(JSON.stringify(this.character)) : null,
        backupActiveId: this.getActiveId()
      };
    } else {
      this.forceSaveNow();
      this.gmInspectState = {
        ...this.gmInspectState,
        ...inspectMeta
      };
    }

    this.character = normalizeCharacterSkills(JSON.parse(JSON.stringify(playerCharData)));
    this.notifySaveStatus("cloud_saved");
    this.notify({ type: "gm_inspect_enter", inspectMeta: this.gmInspectState });
    return this.character;
  }

  exitGmInspectMode() {
    if (!this.gmInspectState) return null;
    this.forceSaveNow();
    const { backupCharacter, backupActiveId } = this.gmInspectState;
    this.gmInspectState = null;

    if (backupActiveId) {
      setActiveCharacterId(backupActiveId);
    }
    this.character = backupCharacter ? normalizeCharacterSkills(backupCharacter) : loadCharacter();
    this.notify({ type: "gm_inspect_exit" });
    return this.character;
  }

  applyRemoteCharacterUpdate(remoteChar) {
    if (!remoteChar || !remoteChar.id) return false;
    const knownAt = this.lastCloudSavedAt.get(remoteChar.id);
    if (knownAt && remoteChar.updatedAt && knownAt === remoteChar.updatedAt) {
      return false;
    }

    if (isCloudSessionActive() && !this.gmInspectState && remoteChar._ownerId === getCloudAuthState().user?.id) {
      const roster = loadRoster();
      const idx = roster.findIndex(c => c.id === remoteChar.id);
      if (idx >= 0) {
        roster[idx] = remoteChar;
        saveCharacter(remoteChar, { sync: false });
      }
    }

    if (this.character && this.character.id === remoteChar.id) {
      const activeEl = typeof document !== "undefined" ? document.activeElement : null;
      const isEditingActiveText = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
      const nextChar = normalizeCharacterSkills(JSON.parse(JSON.stringify(remoteChar)));

      if (isEditingActiveText && activeEl.id === "char-notes") {
        nextChar.notes = this.character.notes;
      }

      this.character = nextChar;
      this.notify({ type: "remote_update", fromGm: !this.gmInspectState });
      return true;
    }
    return false;
  }

  notifySaveStatus(status) {
    window.dispatchEvent(
      new CustomEvent("sr:savestatus", {
        detail: { status, timestamp: this.lastSaved }
      })
    );
  }

  // Troca a ficha ativa pelo ID
  switchCharacter(charId) {
    if (this.gmInspectState) {
      this.exitGmInspectMode();
    }
    if (this.character && this.character.id === charId) {
      return this.character;
    }
    // Salva a ficha atual antes de trocar
    this.forceSaveNow();

    setActiveCharacterId(charId);
    this.character = loadCharacter();
    this.notify({ type: "switch_character", characterId: charId });
    return this.character;
  }

  // Cria uma nova ficha e define como ativa
  createCharacter(nameOrAlias = "Novo Runner") {
    if (this.gmInspectState) {
      this.exitGmInspectMode();
    }
    // Salva a ficha atual primeiro
    this.forceSaveNow();

    const newChar = createCharacterInRoster(nameOrAlias);
    this.character = newChar;
    if (isCloudSessionActive()) {
      this.pushCharacterToCloud(JSON.parse(JSON.stringify(newChar)), { isGmEdit: false });
    }
    this.notify({ type: "roster_change", action: "create", characterId: newChar.id });
    return newChar;
  }

  // Duplica uma ficha e seleciona a cópia
  duplicateCharacter(charId, switchToCopy = true) {
    if (this.gmInspectState) {
      this.exitGmInspectMode();
    }
    // Salva a ficha atual primeiro
    this.forceSaveNow();

    const targetId = charId || this.character?.id;
    const copy = duplicateCharacterInRoster(targetId);
    if (switchToCopy) {
      setActiveCharacterId(copy.id);
      this.character = copy;
      saveCharacter(copy);
    }
    if (isCloudSessionActive()) {
      this.pushCharacterToCloud(JSON.parse(JSON.stringify(copy)), { isGmEdit: false });
    }
    this.notify({ type: "roster_change", action: "duplicate", characterId: copy.id });
    return copy;
  }

  // Remove uma ficha da lista
  deleteCharacter(charId) {
    if (this.gmInspectState) {
      this.exitGmInspectMode();
    }
    const targetId = charId || this.character?.id;
    const result = deleteCharacterFromRoster(targetId);
    if (this.character && this.character.id === targetId) {
      this.character = loadCharacter();
      if (isCloudSessionActive() && result?.roster?.length === 1 && result.roster[0].id !== targetId) {
        this.pushCharacterToCloud(JSON.parse(JSON.stringify(this.character)), { isGmEdit: false });
      }
    }
    this.notify({ type: "roster_change", action: "delete", characterId: targetId });
    return result;
  }

  resetToDefault() {
    if (this.gmInspectState) {
      this.exitGmInspectMode();
    }
    if (this.character) {
      backupCharacter(this.character);
    }
    const fresh = createDefaultCharacter("Novo Runner");
    saveCharacter(fresh);
    this.character = fresh;
    if (isCloudSessionActive()) {
      this.pushCharacterToCloud(JSON.parse(JSON.stringify(fresh)), { isGmEdit: false });
    }
    this.notify({ type: "full_replace" });
    return fresh;
  }
}

export const store = new CharacterStore();
if (typeof window !== "undefined") {
  window.SRA_STORE = store;
  window.SRA_STATE = store;
}
