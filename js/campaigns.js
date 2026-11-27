// Gerenciamento de campanhas, links de convite, painel do Mestre e feed em tempo real

import { APP_WEB_URL, isValidUuid } from "./constants.js";
import {
  getCloudAuthState,
  createCloudCampaign,
  fetchMyCampaigns,
  regenerateCloudCampaignInvite,
  lookupCloudCampaignInvite,
  joinCloudCampaignByCode,
  updateCloudMemberCharacter,
  leaveCloudCampaign,
  removeCloudCampaignPlayer,
  deleteCloudCampaign,
  fetchCampaignGmRoster,
  fetchCampaignDiceRolls,
  subscribeCampaignRealtime,
  subscribeUserCharactersRealtime,
  unsubscribeRealtimeChannel
} from "./cloud.js";

const listeners = new Set();
let myCampaigns = [];
let selectedCampaignId = null;
let gmRoster = [];
let campaignRolls = [];
let pendingInviteCode = null;
let campaignChannel = null;
let userCharsChannel = null;
let subscribedCampaignId = null;
let subscribedUserId = null;
let onRemoteCharCallback = null;
let lastLoadedAt = 0;

export function extractInviteCode(rawInput) {
  if (!rawInput || typeof rawInput !== "string") return "";
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  try {
    if (trimmed.includes("?") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://dummy.local/${trimmed}`);
      const qp = parsed.searchParams.get("campanha") || parsed.searchParams.get("join") || parsed.searchParams.get("code");
      if (qp) return qp.trim().toUpperCase();
    }
  } catch {}

  const match = trimmed.match(/SR-[A-Z0-9]{4,12}/i);
  if (match) return match[0].toUpperCase();
  return trimmed.toUpperCase();
}

export function buildCampaignInviteLink(inviteCode) {
  const code = String(inviteCode || "").trim().toUpperCase();
  if (!code) return "";
  let base = APP_WEB_URL;
  if (typeof window !== "undefined" && window.location && window.location.protocol && window.location.protocol.startsWith("http")) {
    base = window.location.origin + window.location.pathname;
  }
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}campanha=${encodeURIComponent(code)}`;
}

export function captureInviteFromUrl() {
  if (typeof window === "undefined" || !window.location) return null;
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("campanha") || url.searchParams.get("join");
    if (raw) {
      const code = extractInviteCode(raw);
      if (code) {
        pendingInviteCode = code;
        try {
          sessionStorage.setItem("sra_pending_invite_code", code);
        } catch {}
      }
      url.searchParams.delete("campanha");
      url.searchParams.delete("join");
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      }
      return pendingInviteCode;
    }
    try {
      const stored = sessionStorage.getItem("sra_pending_invite_code");
      if (stored) {
        pendingInviteCode = stored;
      }
    } catch {}
  } catch {}
  return pendingInviteCode;
}

export function getPendingInviteCode() {
  return pendingInviteCode;
}

export function clearPendingInviteCode() {
  pendingInviteCode = null;
  try {
    sessionStorage.removeItem("sra_pending_invite_code");
  } catch {}
}

export function onCampaignStateChange(cb) {
  if (typeof cb === "function") listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyCampaignChange(reason = "update") {
  const snapshot = getCampaignStateSnapshot();
  for (const cb of listeners) {
    try {
      cb(snapshot, reason);
    } catch (err) {
      console.error("[Campaigns] Listener error:", err);
    }
  }
}

export function setRemoteCharacterHandler(cb) {
  onRemoteCharCallback = cb;
}

export function getCampaignStateSnapshot() {
  const selected = myCampaigns.find(c => c.campaign_id === selectedCampaignId) || null;
  return {
    campaigns: myCampaigns,
    selectedCampaignId,
    selectedCampaign: selected,
    isSelectedGm: Boolean(selected && selected.my_role === "gm"),
    gmRoster,
    campaignRolls,
    lastLoadedAt
  };
}

export function getActiveCampaignForRoll(characterId) {
  const selected = myCampaigns.find(c => c.campaign_id === selectedCampaignId) || null;
  if (selected) {
    if (selected.my_role === "gm") return selected;
    if (!characterId || selected.my_character_id === characterId) return selected;
  }
  if (isValidUuid(characterId)) {
    const matchByChar = myCampaigns.find(c => c.my_character_id === characterId);
    if (matchByChar) return matchByChar;
  }
  return selected;
}

export function resetCampaignState() {
  myCampaigns = [];
  selectedCampaignId = null;
  gmRoster = [];
  campaignRolls = [];
  subscribedCampaignId = null;
  subscribedUserId = null;
  if (campaignChannel) {
    unsubscribeRealtimeChannel(campaignChannel);
    campaignChannel = null;
  }
  if (userCharsChannel) {
    unsubscribeRealtimeChannel(userCharsChannel);
    userCharsChannel = null;
  }
  notifyCampaignChange("reset");
}

function ensureUserCharactersRealtime() {
  const auth = getCloudAuthState();
  const uid = auth.user?.id || null;
  if (!uid || !auth.isAuthenticated) {
    if (userCharsChannel) {
      unsubscribeRealtimeChannel(userCharsChannel);
      userCharsChannel = null;
      subscribedUserId = null;
    }
    return;
  }
  if (subscribedUserId === uid && userCharsChannel) return;

  if (userCharsChannel) unsubscribeRealtimeChannel(userCharsChannel);
  subscribedUserId = uid;
  userCharsChannel = subscribeUserCharactersRealtime((updatedChar) => {
    if (typeof onRemoteCharCallback === "function" && updatedChar) {
      onRemoteCharCallback(updatedChar, { source: "owner_realtime" });
    }
  });
}

async function syncSelectedCampaignLive(campaignId) {
  if (!campaignId) {
    gmRoster = [];
    campaignRolls = [];
    if (campaignChannel) {
      unsubscribeRealtimeChannel(campaignChannel);
      campaignChannel = null;
      subscribedCampaignId = null;
    }
    return;
  }

  const selected = myCampaigns.find(c => c.campaign_id === campaignId);
  const isGm = selected?.my_role === "gm";

  const [rosterRes, rollsRes] = await Promise.allSettled([
    isGm ? fetchCampaignGmRoster(campaignId) : Promise.resolve([]),
    fetchCampaignDiceRolls(campaignId, 40)
  ]);

  gmRoster = rosterRes.status === "fulfilled" ? rosterRes.value : [];
  campaignRolls = rollsRes.status === "fulfilled" ? rollsRes.value : [];

  if (subscribedCampaignId !== campaignId || !campaignChannel) {
    if (campaignChannel) {
      unsubscribeRealtimeChannel(campaignChannel);
      campaignChannel = null;
    }
    subscribedCampaignId = campaignId;
    campaignChannel = subscribeCampaignRealtime(campaignId, {
      onDiceRoll: (roll) => {
        if (!roll) return;
        prependCampaignRoll(roll);
      },
      onMemberChange: async () => {
        await refreshCampaignData({ keepSelection: true });
      },
      onCharacterUpdate: (updatedChar) => {
        if (!updatedChar) return;
        let touchedRoster = false;
        gmRoster = gmRoster.map((member) => {
          if (member.characterId === updatedChar.id) {
            touchedRoster = true;
            return {
              ...member,
              characterName: updatedChar.character?.name || "",
              characterAlias: updatedChar.character?.alias || "",
              updatedAt: updatedChar.updatedAt,
              character: updatedChar
            };
          }
          return member;
        });
        if (touchedRoster) {
          notifyCampaignChange("gm_roster_realtime");
        }
        if (typeof onRemoteCharCallback === "function") {
          onRemoteCharCallback(updatedChar, { source: "campaign_realtime" });
        }
      }
    });
  }
}

export function prependCampaignRoll(roll) {
  if (!roll || !roll.id) return;
  if (roll.campaignId && roll.campaignId !== selectedCampaignId) return;
  if (campaignRolls.some(r => r.id === roll.id)) return;
  campaignRolls = [roll, ...campaignRolls].slice(0, 50);
  notifyCampaignChange("new_roll");
}

export async function refreshCampaignData(options = {}) {
  const { keepSelection = true, selectId = null } = options;
  const auth = getCloudAuthState();
  if (!auth.isAuthenticated) {
    resetCampaignState();
    return getCampaignStateSnapshot();
  }

  ensureUserCharactersRealtime();
  myCampaigns = await fetchMyCampaigns();

  if (selectId && myCampaigns.some(c => c.campaign_id === selectId)) {
    selectedCampaignId = selectId;
  } else if (keepSelection && selectedCampaignId && myCampaigns.some(c => c.campaign_id === selectedCampaignId)) {
    // mantém seleção atual
  } else {
    selectedCampaignId = myCampaigns[0]?.campaign_id || null;
  }

  await syncSelectedCampaignLive(selectedCampaignId);
  lastLoadedAt = Date.now();
  notifyCampaignChange("refresh");
  return getCampaignStateSnapshot();
}

export async function selectCampaign(campaignId) {
  selectedCampaignId = campaignId || null;
  await syncSelectedCampaignLive(selectedCampaignId);
  notifyCampaignChange("select");
  return getCampaignStateSnapshot();
}

export async function createCampaignAndSelect(name, description = "") {
  const camp = await createCloudCampaign(name, description);
  await refreshCampaignData({ selectId: camp.id });
  return camp;
}

export async function regenerateInviteForCampaign(campaignId) {
  const code = await regenerateCloudCampaignInvite(campaignId);
  await refreshCampaignData({ keepSelection: true });
  return code;
}

export async function previewInviteByCode(rawInput) {
  const code = extractInviteCode(rawInput);
  if (!code) throw new Error("Informe um link ou código de convite válido.");
  const preview = await lookupCloudCampaignInvite(code);
  if (!preview) throw new Error("Campanha não encontrada ou convite expirado.");
  return { ...preview, invite_code: code };
}

export async function acceptCampaignInvite(inviteCode, characterId) {
  const code = extractInviteCode(inviteCode);
  const res = await joinCloudCampaignByCode(code, characterId);
  clearPendingInviteCode();
  if (res?.campaign_id) {
    await refreshCampaignData({ selectId: res.campaign_id });
  } else {
    await refreshCampaignData();
  }
  return res;
}

export async function changeMyCampaignCharacter(campaignId, characterId) {
  await updateCloudMemberCharacter(campaignId, characterId);
  await refreshCampaignData({ keepSelection: true });
}

export async function leaveSelectedCampaign(campaignId) {
  await leaveCloudCampaign(campaignId);
  await refreshCampaignData({ keepSelection: false });
}

export async function removePlayerFromSelectedCampaign(campaignId, memberUserId) {
  await removeCloudCampaignPlayer(campaignId, memberUserId);
  await refreshCampaignData({ keepSelection: true });
}

export async function deleteSelectedCampaign(campaignId) {
  await deleteCloudCampaign(campaignId);
  await refreshCampaignData({ keepSelection: false });
}

export function updateLocalGmRosterEntry(charData) {
  if (!charData || !charData.id) return;
  let updated = false;
  gmRoster = gmRoster.map((m) => {
    if (m.characterId === charData.id) {
      updated = true;
      return {
        ...m,
        characterName: charData.character?.name || "",
        characterAlias: charData.character?.alias || "",
        updatedAt: charData.updatedAt || new Date().toISOString(),
        character: JSON.parse(JSON.stringify(charData))
      };
    }
    return m;
  });
  if (updated) notifyCampaignChange("gm_local_edit");
}
