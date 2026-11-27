// Camada de nuvem, autenticação, sincronização, campanhas e rolagens (Supabase)

import {
  APP_WEB_URL,
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  isValidUuid,
  generateCharacterUuid,
  normalizeCharacterSkills,
  hasLocalPersistenceConsent
} from "./constants.js";

const smartAuthStorage = {
  getItem(key) {
    try {
      if (hasLocalPersistenceConsent() && typeof localStorage !== "undefined") {
        const persisted = localStorage.getItem(key);
        if (persisted !== null) return persisted;
      }
      if (typeof sessionStorage !== "undefined") {
        return sessionStorage.getItem(key);
      }
    } catch {}
    return null;
  },
  setItem(key, value) {
    try {
      if (hasLocalPersistenceConsent() && typeof localStorage !== "undefined") {
        localStorage.setItem(key, value);
        if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(key);
        return;
      }
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(key, value);
      }
    } catch {}
  },
  removeItem(key) {
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    } catch {}
    try {
      if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(key);
    } catch {}
  }
};

let supabaseClient = null;
let currentSession = null;
let currentUser = null;
let currentProfile = null;
let authListenersBound = false;
const authChangeSubscribers = new Set();

export function isCloudConfigured() {
  return Boolean(
    SUPABASE_URL &&
    SUPABASE_PUBLISHABLE_KEY &&
    typeof window !== "undefined" &&
    window.supabase &&
    typeof window.supabase.createClient === "function"
  );
}

export function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (!isCloudConfigured()) return null;

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "sra_supabase_auth_v1",
      storage: smartAuthStorage
    },
    realtime: {
      params: {
        eventsPerSecond: 10
      }
    }
  });
  return supabaseClient;
}

export function getCloudAuthState() {
  return {
    isConfigured: isCloudConfigured(),
    isAuthenticated: Boolean(currentUser && currentSession),
    user: currentUser,
    profile: currentProfile,
    session: currentSession,
    displayName:
      currentProfile?.display_name ||
      currentUser?.user_metadata?.display_name ||
      (currentUser?.email ? currentUser.email.split("@")[0] : "") ||
      "Runner"
  };
}

export function onCloudAuthChange(cb) {
  if (typeof cb === "function") {
    authChangeSubscribers.add(cb);
  }
  return () => authChangeSubscribers.delete(cb);
}

function notifyAuthSubscribers(eventName) {
  const snapshot = getCloudAuthState();
  for (const cb of authChangeSubscribers) {
    try {
      cb(snapshot, eventName);
    } catch (err) {
      console.error("[CloudAuth] Subscriber error:", err);
    }
  }
}

export async function ensureCloudProfile(optionalDisplayName = null) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) return null;
  try {
    const { data, error } = await sb.rpc("ensure_my_profile", {
      p_display_name: optionalDisplayName
    });
    if (error) {
      console.warn("[CloudAuth] ensure_my_profile warning:", error.message);
      return currentProfile;
    }
    if (data) currentProfile = data;
    return currentProfile;
  } catch (err) {
    console.warn("[CloudAuth] Failed to ensure profile:", err);
    return currentProfile;
  }
}

export async function initCloudAuth() {
  const sb = getSupabaseClient();
  if (!sb) {
    return getCloudAuthState();
  }

  if (!authListenersBound) {
    authListenersBound = true;
    sb.auth.onAuthStateChange(async (event, session) => {
      const prevUserId = currentUser?.id || null;
      currentSession = session || null;
      currentUser = session?.user || null;

      if (!currentUser) {
        currentProfile = null;
        if (prevUserId || event === "SIGNED_OUT") {
          notifyAuthSubscribers(event);
        }
        return;
      }

      if (prevUserId !== currentUser.id) {
        await ensureCloudProfile(currentUser.user_metadata?.display_name || null);
        notifyAuthSubscribers(event);
      } else if (event === "USER_UPDATED") {
        await ensureCloudProfile(currentUser.user_metadata?.display_name || null);
        notifyAuthSubscribers(event);
      }
    });
  }

  try {
    const { data, error } = await sb.auth.getSession();
    if (error) {
      console.warn("[CloudAuth] getSession error:", error.message);
    }
    currentSession = data?.session || null;
    currentUser = currentSession?.user || null;
    if (currentUser) {
      await ensureCloudProfile(currentUser.user_metadata?.display_name || null);
    } else {
      currentProfile = null;
    }
  } catch (err) {
    console.warn("[CloudAuth] init session failed:", err);
  }

  return getCloudAuthState();
}

export async function signInCloud(email, password) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("Serviço de nuvem indisponível no momento.");

  const { data, error } = await sb.auth.signInWithPassword({
    email: String(email || "").trim(),
    password: String(password || "")
  });
  if (error) throw error;

  currentSession = data.session;
  currentUser = data.user;
  await ensureCloudProfile(null);
  notifyAuthSubscribers("SIGNED_IN");
  return getCloudAuthState();
}

export async function signUpCloud(email, password, displayName) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("Serviço de nuvem indisponível no momento.");

  const cleanName = String(displayName || "").trim() || String(email || "").split("@")[0] || "Runner";
  const emailRedirectTo =
    typeof window !== "undefined" && window.location?.protocol?.startsWith("http")
      ? window.location.origin + window.location.pathname
      : APP_WEB_URL;

  const { data, error } = await sb.auth.signUp({
    email: String(email || "").trim(),
    password: String(password || ""),
    options: {
      data: { display_name: cleanName },
      emailRedirectTo
    }
  });
  if (error) throw error;

  const needsEmailConfirmation = !data.session;
  if (data.session && data.user) {
    currentSession = data.session;
    currentUser = data.user;
    await ensureCloudProfile(cleanName);
    notifyAuthSubscribers("SIGNED_IN");
  }

  return {
    needsEmailConfirmation,
    user: data.user,
    state: getCloudAuthState()
  };
}

export async function sendCloudPasswordReset(email) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("Serviço de nuvem indisponível no momento.");

  const redirectTo =
    typeof window !== "undefined" && window.location?.protocol?.startsWith("http")
      ? window.location.origin + window.location.pathname
      : APP_WEB_URL;

  const { error } = await sb.auth.resetPasswordForEmail(String(email || "").trim(), {
    redirectTo
  });
  if (error) throw error;
  return true;
}

export async function signOutCloud() {
  const sb = getSupabaseClient();
  currentSession = null;
  currentUser = null;
  currentProfile = null;
  if (sb) {
    try {
      await sb.auth.signOut();
    } catch (err) {
      console.warn("[CloudAuth] signOut warning:", err);
    }
  }
  notifyAuthSubscribers("SIGNED_OUT");
}

export async function updateCloudDisplayName(newName) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Faça login para atualizar seu apelido.");
  const profile = await ensureCloudProfile(newName);
  notifyAuthSubscribers("PROFILE_UPDATED");
  return profile;
}

// Converte uma ficha local em payload SQL garantindo UUID válido
export function prepareCharacterForCloud(charData, legacyIdOverride = null) {
  const clone = JSON.parse(JSON.stringify(charData || {}));
  let uuid = clone.id;
  let legacyId = legacyIdOverride || clone._legacyId || null;

  if (!isValidUuid(uuid)) {
    if (!legacyId && typeof uuid === "string" && uuid.trim()) {
      legacyId = uuid.trim();
    }
    uuid = generateCharacterUuid();
    clone.id = uuid;
  }
  delete clone._legacyId;

  const nowIso = new Date().toISOString();
  if (!clone.createdAt) clone.createdAt = nowIso;
  clone.updatedAt = clone.updatedAt || nowIso;

  return {
    id: uuid,
    local_legacy_id: legacyId || null,
    name: String(clone.character?.name || ""),
    alias: String(clone.character?.alias || ""),
    metatype: String(clone.character?.metatype || "Human"),
    archetype: String(clone.character?.archetype || ""),
    sheet_data: clone,
    schema_version: Number(clone.version) || 1
  };
}

export function hydrateCloudCharacterRow(row) {
  if (!row || typeof row !== "object") return null;
  const base = row.sheet_data && typeof row.sheet_data === "object"
    ? JSON.parse(JSON.stringify(row.sheet_data))
    : {};
  base.id = row.id;
  if (row.updated_at) base.updatedAt = row.updated_at;
  if (row.created_at && !base.createdAt) base.createdAt = row.created_at;
  if (row.owner_id) base._ownerId = row.owner_id;
  return normalizeCharacterSkills(base);
}

export async function fetchCloudCharacters() {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) return [];

  const { data, error } = await sb
    .from("characters")
    .select("id, owner_id, local_legacy_id, name, alias, metatype, archetype, sheet_data, schema_version, created_at, updated_at")
    .eq("owner_id", currentUser.id)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return (data || []).map(hydrateCloudCharacterRow).filter(Boolean);
}

export async function upsertCloudCharacter(charData, options = {}) {
  const { keepalive = false, isGmEdit = false } = options;
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !currentSession) {
    return { success: false, offline: true };
  }

  if (isGmEdit) {
    const cleanClone = JSON.parse(JSON.stringify(charData));
    delete cleanClone._ownerId;
    const gmPayload = {
      name: String(cleanClone.character?.name || ""),
      alias: String(cleanClone.character?.alias || ""),
      metatype: String(cleanClone.character?.metatype || "Human"),
      archetype: String(cleanClone.character?.archetype || ""),
      sheet_data: cleanClone,
      schema_version: Number(cleanClone.version) || 1
    };

    if (keepalive && typeof fetch === "function") {
      try {
        await fetch(`${SUPABASE_URL}/rest/v1/characters?id=eq.${encodeURIComponent(charData.id)}`, {
          method: "PATCH",
          keepalive: true,
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${currentSession.access_token}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify(gmPayload)
        });
        return { success: true };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    const { data, error } = await sb
      .from("characters")
      .update(gmPayload)
      .eq("id", charData.id)
      .select("id, updated_at")
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, updatedAt: data?.updated_at };
  }

  const cleanClone = JSON.parse(JSON.stringify(charData));
  delete cleanClone._ownerId;
  const prepared = prepareCharacterForCloud(cleanClone);
  const rowPayload = {
    id: prepared.id,
    owner_id: currentUser.id,
    name: prepared.name,
    alias: prepared.alias,
    metatype: prepared.metatype,
    archetype: prepared.archetype,
    sheet_data: prepared.sheet_data,
    schema_version: prepared.schema_version
  };
  if (prepared.local_legacy_id) {
    rowPayload.local_legacy_id = prepared.local_legacy_id;
  }

  if (keepalive && typeof fetch === "function") {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/characters?on_conflict=id`, {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${currentSession.access_token}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(rowPayload)
      });
      return { success: true, id: prepared.id };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  const { data, error } = await sb
    .from("characters")
    .upsert(rowPayload, { onConflict: "id" })
    .select("id, updated_at")
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, id: data?.id || prepared.id, updatedAt: data?.updated_at };
}

export async function deleteCloudCharacter(charId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !isValidUuid(charId)) return { success: false };

  const { error } = await sb
    .from("characters")
    .delete()
    .eq("id", charId)
    .eq("owner_id", currentUser.id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function migrateLegacyLocalCharacters(localChars = []) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !Array.isArray(localChars) || localChars.length === 0) {
    return [];
  }

  const migrated = [];
  for (const item of localChars) {
    const clone = JSON.parse(JSON.stringify(item));
    const legacyId = isValidUuid(clone.id) ? null : String(clone.id || "");
    const prepared = prepareCharacterForCloud(clone, legacyId);

    const insertRow = {
      id: prepared.id,
      owner_id: currentUser.id,
      local_legacy_id: prepared.local_legacy_id,
      name: prepared.name,
      alias: prepared.alias,
      metatype: prepared.metatype,
      archetype: prepared.archetype,
      sheet_data: prepared.sheet_data,
      schema_version: prepared.schema_version
    };

    const onConflict = prepared.local_legacy_id ? "owner_id,local_legacy_id" : "id";
    const { data, error } = await sb
      .from("characters")
      .upsert(insertRow, { onConflict })
      .select("id, owner_id, sheet_data, created_at, updated_at")
      .single();

    if (!error && data) {
      migrated.push(hydrateCloudCharacterRow(data));
    }
  }
  return migrated.filter(Boolean);
}

// API de Campanhas e Visão do Mestre
export async function createCloudCampaign(name, description = "") {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Faça login para criar uma campanha.");
  const { data, error } = await sb.rpc("create_campaign", {
    p_name: name,
    p_description: description
  });
  if (error) throw error;
  return data;
}

export async function fetchMyCampaigns() {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) return [];
  const { data, error } = await sb.rpc("get_my_campaigns");
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function regenerateCloudCampaignInvite(campaignId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Login necessário.");
  const { data, error } = await sb.rpc("regenerate_campaign_invite", {
    p_campaign_id: campaignId
  });
  if (error) throw error;
  return data;
}

export async function lookupCloudCampaignInvite(inviteCode) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Faça login para visualizar este convite.");
  const { data, error } = await sb.rpc("lookup_campaign_invite", {
    p_invite_code: inviteCode
  });
  if (error) throw error;
  return Array.isArray(data) ? (data[0] || null) : data;
}

export async function joinCloudCampaignByCode(inviteCode, characterId = null) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Faça login para entrar na campanha.");
  const validCharId = isValidUuid(characterId) ? characterId : null;
  const { data, error } = await sb.rpc("join_campaign_by_code", {
    p_invite_code: inviteCode,
    p_character_id: validCharId
  });
  if (error) throw error;
  return Array.isArray(data) ? (data[0] || null) : data;
}

export async function updateCloudMemberCharacter(campaignId, characterId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Login necessário.");
  const validCharId = isValidUuid(characterId) ? characterId : null;
  const { error } = await sb
    .from("campaign_members")
    .update({ character_id: validCharId })
    .eq("campaign_id", campaignId)
    .eq("user_id", currentUser.id);
  if (error) throw error;
  return true;
}

export async function leaveCloudCampaign(campaignId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Login necessário.");
  const { error } = await sb
    .from("campaign_members")
    .delete()
    .eq("campaign_id", campaignId)
    .eq("user_id", currentUser.id)
    .eq("role", "player");
  if (error) throw error;
  return true;
}

export async function removeCloudCampaignPlayer(campaignId, memberUserId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Login necessário.");
  const { error } = await sb
    .from("campaign_members")
    .delete()
    .eq("campaign_id", campaignId)
    .eq("user_id", memberUserId);
  if (error) throw error;
  return true;
}

export async function deleteCloudCampaign(campaignId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) throw new Error("Login necessário.");
  const { error } = await sb
    .from("campaigns")
    .delete()
    .eq("id", campaignId)
    .eq("gm_id", currentUser.id);
  if (error) throw error;
  return true;
}

export async function fetchCampaignGmRoster(campaignId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !isValidUuid(campaignId)) return [];
  const { data, error } = await sb.rpc("get_campaign_gm_roster", {
    p_campaign_id: campaignId
  });
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((item) => {
    let hydrated = null;
    if (item.character_id && item.sheet_data) {
      hydrated = hydrateCloudCharacterRow({
        id: item.character_id,
        sheet_data: item.sheet_data,
        updated_at: item.character_updated_at
      });
    }
    return {
      memberId: item.member_id,
      userId: item.user_id,
      playerName: item.player_name,
      role: item.role,
      characterId: item.character_id,
      characterName: item.character_name || "",
      characterAlias: item.character_alias || "",
      updatedAt: item.character_updated_at,
      joinedAt: item.joined_at,
      character: hydrated
    };
  });
}

// Rolagens de dados no servidor (Postgres RPC)
export function mapServerRollToLocal(row) {
  if (!row) return null;
  const dice = Array.isArray(row.dice_json) ? row.dice_json : [];
  const glitchStatus = row.glitch_status || "none";
  return {
    id: row.id,
    campaignId: row.campaign_id,
    userId: row.user_id,
    characterId: row.character_id,
    rollerName: row.roller_name,
    characterAlias: row.character_alias,
    rollTitle: row.roll_title,
    specName: row.spec_name,
    specUsed: Boolean(row.spec_used),
    isEdgeReroll: Boolean(row.is_edge_reroll),
    isGmSecret: Boolean(row.is_gm_secret),
    poolSize: row.pool_size,
    originalPool: row.original_pool,
    dice,
    hits: row.hits,
    onesCount: row.ones_count,
    glitchStatus,
    isGlitch: glitchStatus === "glitch",
    isAnarchyGlitch: row.use_anarchy_die && glitchStatus === "glitch",
    isAnarchyExploit: row.use_anarchy_die && glitchStatus === "exploit",
    useAnarchyDie: Boolean(row.use_anarchy_die),
    useEdgePreRoll: Boolean(row.use_edge_pre_roll),
    createdAt: row.created_at,
    timestamp: row.created_at ? new Date(row.created_at).toLocaleTimeString() : new Date().toLocaleTimeString(),
    isServerVerified: true
  };
}

export async function performServerDiceRoll(params = {}) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) return null;

  const { data, error } = await sb.rpc("perform_dice_roll", {
    p_pool_size: Math.max(1, Math.min(60, Math.floor(params.poolSize || 1))),
    p_roll_title: String(params.rollTitle || "Rolagem D6").slice(0, 120),
    p_character_id: isValidUuid(params.characterId) ? params.characterId : null,
    p_campaign_id: isValidUuid(params.campaignId) ? params.campaignId : null,
    p_spec_name: String(params.specName || "").slice(0, 80),
    p_spec_used: Boolean(params.specUsed),
    p_use_anarchy_die: params.useAnarchyDie !== false,
    p_use_edge_pre_roll: Boolean(params.useEdgePreRoll),
    p_is_gm_secret: Boolean(params.isGmSecret)
  });

  if (error) throw error;
  return mapServerRollToLocal(data);
}

export async function rerollServerDiceWithEdge(parentRollId) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !isValidUuid(parentRollId)) return null;

  const { data, error } = await sb.rpc("reroll_dice_with_edge", {
    p_parent_roll_id: parentRollId
  });
  if (error) throw error;
  return mapServerRollToLocal(data);
}

export async function fetchCampaignDiceRolls(campaignId, limit = 40) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !isValidUuid(campaignId)) return [];

  const { data, error } = await sb
    .from("dice_rolls")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(mapServerRollToLocal).filter(Boolean);
}

// Canais Realtime
export function subscribeCampaignRealtime(campaignId, handlers = {}) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || !isValidUuid(campaignId)) return null;

  const channel = sb
    .channel(`sra-campaign-${campaignId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "dice_rolls",
        filter: `campaign_id=eq.${campaignId}`
      },
      (payload) => {
        if (typeof handlers.onDiceRoll === "function" && payload?.new) {
          handlers.onDiceRoll(mapServerRollToLocal(payload.new));
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "campaign_members",
        filter: `campaign_id=eq.${campaignId}`
      },
      (payload) => {
        if (typeof handlers.onMemberChange === "function") {
          handlers.onMemberChange(payload);
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "characters"
      },
      (payload) => {
        if (typeof handlers.onCharacterUpdate === "function" && payload?.new) {
          handlers.onCharacterUpdate(hydrateCloudCharacterRow(payload.new));
        }
      }
    )
    .subscribe();

  return channel;
}

export function subscribeUserCharactersRealtime(onCharacterUpdate) {
  const sb = getSupabaseClient();
  if (!sb || !currentUser) return null;

  const channel = sb
    .channel(`sra-owner-chars-${currentUser.id}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "characters",
        filter: `owner_id=eq.${currentUser.id}`
      },
      (payload) => {
        if (typeof onCharacterUpdate === "function" && payload?.new) {
          onCharacterUpdate(hydrateCloudCharacterRow(payload.new));
        }
      }
    )
    .subscribe();

  return channel;
}

export function unsubscribeRealtimeChannel(channel) {
  const sb = getSupabaseClient();
  if (sb && channel) {
    try {
      sb.removeChannel(channel);
    } catch {}
  }
}
