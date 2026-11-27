// Constantes e configurações padrão de Shadowrun: Anarchy

export const SCHEMA_VERSION = 1;
export const SYSTEM_NAME = "Shadowrun: Anarchy";
export const APP_WEB_URL = "https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/";
export const SUPABASE_URL = "https://jvqapjwrwmvxkmsxkoyg.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Hd1funee9wArwmPJpk-B4Q_dhkuOuFX";
export const STORAGE_KEY = "sra_sheet_active_char_v2";
export const STORAGE_ROSTER_KEY = "sra_characters_roster_v2";
export const STORAGE_ACTIVE_ID_KEY = "sra_active_character_id_v2";
export const STORAGE_BACKUP_PREFIX = "sra_sheet_backup_";
export const STORAGE_THEME_KEY = "sra_terminal_theme_v1";
export const STORAGE_CONSENT_KEY = "sra_storage_consent_v1";

export function isDesktopEnvironment() {
  return Boolean(typeof window !== "undefined" && window.electronAPI && window.electronAPI.isDesktop);
}

export function getLocalStorageConsent() {
  if (isDesktopEnvironment()) return "accepted";
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_CONSENT_KEY) === "accepted") {
      return "accepted";
    }
  } catch {}
  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(STORAGE_CONSENT_KEY) === "essential") {
      return "essential";
    }
  } catch {}
  return "unset";
}

export function hasLocalPersistenceConsent() {
  return getLocalStorageConsent() === "accepted";
}

export function getPreferredWebStorage() {
  if (hasLocalPersistenceConsent()) {
    return typeof localStorage !== "undefined" ? localStorage : null;
  }
  if (typeof sessionStorage !== "undefined") return sessionStorage;
  return typeof localStorage !== "undefined" ? localStorage : null;
}

export function setLocalStorageConsent(decision) {
  const mode = decision === "accepted" ? "accepted" : "essential";
  if (mode === "accepted") {
    try {
      if (typeof sessionStorage !== "undefined") {
        const tempToken = sessionStorage.getItem("sra_supabase_auth_v1");
        if (tempToken && typeof localStorage !== "undefined") {
          localStorage.setItem("sra_supabase_auth_v1", tempToken);
        }
        sessionStorage.removeItem(STORAGE_CONSENT_KEY);
      }
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_CONSENT_KEY, "accepted");
      }
    } catch {}
    return "accepted";
  }

  try {
    if (typeof localStorage !== "undefined") {
      const persistedToken = localStorage.getItem("sra_supabase_auth_v1");
      if (persistedToken && typeof sessionStorage !== "undefined" && !sessionStorage.getItem("sra_supabase_auth_v1")) {
        sessionStorage.setItem("sra_supabase_auth_v1", persistedToken);
      }
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith("sra_")) {
          localStorage.removeItem(key);
        }
      }
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(STORAGE_CONSENT_KEY, "essential");
    }
  } catch {}
  return "essential";
}

export const DEFAULT_THEME_ID = "matrix";

export const THEME_PRESETS = [
  {
    id: "matrix",
    name: "Verde",
    code: "CRT-P1",
    hex: "#00ff66",
    rgb: "0, 255, 102",
    isDefault: true
  },
  {
    id: "amber",
    name: "Âmbar",
    code: "VECTOR-W8",
    hex: "#ffb000",
    rgb: "255, 176, 0"
  },
  {
    id: "cyan",
    name: "Ciano",
    code: "RENRAKU-ICE",
    hex: "#00f0ff",
    rgb: "0, 240, 255"
  },
  {
    id: "crimson",
    name: "Vermelho",
    code: "ARES-ALARM",
    hex: "#ff1e44",
    rgb: "255, 30, 68"
  },
  {
    id: "violet",
    name: "Violeta",
    code: "CHIBA-NEON",
    hex: "#c084fc",
    rgb: "192, 132, 252"
  },
  {
    id: "gold",
    name: "Dourado",
    code: "HAZARD-SK",
    hex: "#facc15",
    rgb: "250, 204, 21"
  },
  {
    id: "monochrome",
    name: "Branco",
    code: "STEALTH-P4",
    hex: "#e2e8f0",
    rgb: "226, 232, 240"
  }
];

export function hexToRgb(hex) {
  if (!hex || typeof hex !== "string") return null;
  let cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3) {
    cleaned = cleaned.split("").map(c => c + c).join("");
  }
  if (cleaned.length !== 6) return null;
  const num = parseInt(cleaned, 16);
  if (isNaN(num)) return null;
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export const METATYPES = {
  Human: {
    name: "Humano",
    racialTrait: "+1 Trunfo, +1 ponto de Perícia",
    traitDescription: "+1 Trunfo (Inicia com Trunfo 2), +1 ponto de Perícia",
    bonuses: { edg: 1, skillPoints: 1 },
    base: { str: 1, agi: 1, wil: 1, log: 1, cha: 1, edg: 2 },
    limits: { str: 6, agi: 6, wil: 6, log: 6, cha: 6, edg: 6 }
  },
  Elf: {
    name: "Elfo",
    racialTrait: "+1 Agilidade, +1 Carisma",
    traitDescription: "+1 Agilidade, +1 Carisma",
    bonuses: { agi: 1, cha: 1 },
    base: { str: 1, agi: 2, wil: 1, log: 1, cha: 2, edg: 1 },
    limits: { str: 6, agi: 7, wil: 6, log: 6, cha: 8, edg: 6 }
  },
  Dwarf: {
    name: "Anão",
    racialTrait: "+1 Força, +1 Vontade",
    traitDescription: "+1 Força, +1 Vontade",
    bonuses: { str: 1, wil: 1 },
    base: { str: 2, agi: 1, wil: 2, log: 1, cha: 1, edg: 1 },
    limits: { str: 8, agi: 6, wil: 7, log: 6, cha: 6, edg: 6 }
  },
  Ork: {
    name: "Ork",
    racialTrait: "+2 Força",
    traitDescription: "+2 Força",
    bonuses: { str: 2 },
    base: { str: 3, agi: 1, wil: 1, log: 1, cha: 1, edg: 1 },
    limits: { str: 8, agi: 6, wil: 6, log: 5, cha: 5, edg: 6 }
  },
  Troll: {
    name: "Troll",
    racialTrait: "+2 Força, +3 círculos de Armadura, –1 ponto de Perícia",
    traitDescription: "+2 Força, +3 círculos de Armadura, –1 ponto de Perícia",
    bonuses: { str: 2, armor: 3, skillPoints: -1 },
    base: { str: 3, agi: 1, wil: 1, log: 1, cha: 1, edg: 1 },
    limits: { str: 10, agi: 5, wil: 6, log: 5, cha: 4, edg: 6 }
  }
};

export const GAME_LEVELS = {
  ganger: {
    id: "ganger",
    name: "Gangue (Ganger)",
    attrPoints: 12,
    skillPoints: 10,
    ampPoints: 6,
    weapons: 1,
    gearItems: 3,
    contacts: 1,
    description: "Nível iniciante / gangue de rua (12 Atributos, 10 Perícias, 6 Amps, 1 Arma, Armadura + 3 Itens, 1 Contato)"
  },
  street_runner: {
    id: "street_runner",
    name: "Incursor de Rua (Padrão)",
    attrPoints: 16,
    skillPoints: 12,
    ampPoints: 10,
    weapons: 2,
    gearItems: 4,
    contacts: 2,
    description: "Nível padrão de Shadowrun: Anarchy (16 Atributos, 12 Perícias, 10 Amps, 2 Armas, Armadura + 4 Itens, 2 Contatos)"
  },
  prime_runner: {
    id: "prime_runner",
    name: "Incursor de Prestígio (Prime Runner)",
    attrPoints: 20,
    skillPoints: 14,
    ampPoints: 14,
    weapons: 3,
    gearItems: 5,
    contacts: 3,
    description: "Veteranos de alto calibre (20 Atributos, 14 Perícias, 14 Amps, 3 Armas, Armadura + 5 Itens, 3 Contatos)"
  }
};

export const ATTRIBUTES = [
  {
    key: "str",
    label: "Força",
    short: "STR",
    description: "Constituição, saúde física, dano corpo a corpo e Monitor Físico.",
    fullText: "Mede potência muscular e vigor físico. Define o dano base de ataques corpo a corpo e o tamanho do Monitor Físico (8 + metade de Força, arredondado para cima)."
  },
  {
    key: "agi",
    label: "Agilidade",
    short: "AGI",
    description: "Coordenação motora, reflexos, pontaria e combate.",
    fullText: "Representa coordenação, equilíbrio e velocidade de reação. Atributo-chave para combate armado/desarmado, furtividade, atletismo e pilotagem."
  },
  {
    key: "wil",
    label: "Vontade",
    short: "WIL",
    description: "Resistência mental, persistência e Monitor de Atordoamento.",
    fullText: "Indica disciplina, foco sob pressão e resiliência mental. Define o Monitor de Atordoamento (8 + metade de Vontade, arredondado para cima) e testes mágicos/mentais."
  },
  {
    key: "log",
    label: "Lógica",
    short: "LOG",
    description: "Faculdades mentais, intelecto e perícias da Matriz.",
    fullText: "Reflete raciocínio analítico e conhecimento técnico. Base para invasão na Matriz, eletrônica, engenharia, medicina e defesa mental/matricial."
  },
  {
    key: "cha",
    label: "Carisma",
    short: "CHA",
    description: "Presença social, liderança e resolução na lábia.",
    fullText: "Mede magnetismo pessoal, persuasão e leitura social. Usado em negociação, intimidação, disfarce e liderança."
  },
  {
    key: "edg",
    label: "Trunfo",
    short: "EDG",
    description: "Pontos para dados extras e re-rolagens na sessão.",
    fullText: "Reserva especial de sorte e iniciativa narrativa. Pode ser gasto antes da rolagem (+1 dado e acertos em 4+) ou depois para re-rolar falhas; recupera-se no início da sessão."
  },
  {
    key: "ess",
    label: "Essência",
    short: "ESS",
    readOnly: true,
    description: "Medida da meta-humanidade restante (6.00 base).",
    fullText: "Representa a integridade biológica do personagem (base 6.00). Implantes cibernéticos e biológicos reduzem a Essência e penalizam testes mágicos e de cura."
  }
];

export const ATTRIBUTE_SKILL_PRESETS = {
  agi: [
    { name: "Atletismo", desc: "correr, saltar, nadar e acrobacia." },
    { name: "Armas de Fogo", desc: "pistolas, escopetas, submetralhadoras e fuzis." },
    { name: "Armas de Projéteis", desc: "arcos, bestas, armas de arremesso e certos ataques de criatura." },
    { name: "Armas de Veículo", desc: "armas montadas em veículos, armas montadas em drones, e armas em suportes/tripés fixos." },
    { name: "Armas Pesadas", desc: "metralhadoras, canhões de assalto, lança-mísseis e lança-granadas." },
    { name: "Arte da Fuga", desc: "escapar de amarras e algemas, contorcionismo e despistar perseguidores." },
    { name: "Combate Corpo a Corpo", desc: "combate corpo a corpo armado, combate corpo a corpo desarmado e artes marciais." },
    { name: "Furtividade", desc: "esgueirar, empalmar e prestidigitação." },
    { name: "Pilotar (Outros)", desc: "barcos, aviões e praticamente qualquer coisa que se mova em algo diferente do chão." },
    { name: "Pilotar (Terrestres)", desc: "carros, caminhões, motos e até tanques. Drones com rodas e esteiras também." }
  ],
  wil: [
    { name: "Convocação", desc: "a invocação e o banimento de espíritos. Apenas magistas. Impossível seu uso destreinado." },
    { name: "Combate Astral", desc: "combate astral/de espíritos. Apenas plano astral. Apenas magistas." },
    { name: "Combate Corpo a Corpo", desc: "apenas ao atacar espíritos." },
    { name: "Feitiçaria", desc: "Conjuração, conjuração ritual, encantação e contramágica. Apenas magistas. Impossível seu uso destreinado." },
    { name: "Sobrevivência", desc: "sobrevivência na natureza, navegação e jejuar." }
  ],
  log: [
    { name: "Biotecnologia", desc: "primeiros socorros, medicina e cibertecnologia." },
    { name: "Eletrônica", desc: "hardware e software de computadores, reparo de ciberdeck." },
    { name: "Engenharia", desc: "reparo de automóveis, reparo de aeronaves e reparo de embarcações." },
    { name: "Hackear", desc: "hackear computadores e cibercombate." },
    { name: "Rastrear", desc: "rastreio físico, rastreio pela Matriz e perseguição." },
    { name: "Tarefa", desc: "invocar sprites, tecer formas complexas e outras tarefas da Matriz. Apenas tecnomantes. Impossível seu uso destreinado." }
  ],
  cha: [
    { name: "Disfarce", desc: "camuflagem, cosméticos, fantasias e alteração digital." },
    { name: "Intimidação", desc: "influência, interrogatório e tortura." },
    { name: "Negociação", desc: "barganha, contratos e diplomacia." },
    { name: "Trapaça", desc: "trapaça e charlatanismo, atuação, performance e etiqueta." }
  ]
};

export const ACTION_SKILL_ATTRIBUTES = [
  { key: "agi", name: "Agilidade", short: "AGI" },
  { key: "wil", name: "Vontade", short: "WIL" },
  { key: "log", name: "Lógica", short: "LOG" },
  { key: "cha", name: "Carisma", short: "CHA" }
];

export const OFFICIAL_SKILL_DESCRIPTIONS = {};
Object.entries(ATTRIBUTE_SKILL_PRESETS).forEach(([attrKey, list]) => {
  list.forEach(item => {
    OFFICIAL_SKILL_DESCRIPTIONS[`${attrKey}_${item.name}`] = item.desc;
    if (!OFFICIAL_SKILL_DESCRIPTIONS[item.name]) {
      OFFICIAL_SKILL_DESCRIPTIONS[item.name] = item.desc;
    }
  });
});

export function getSkillDescription(name, attr) {
  if (attr && ATTRIBUTE_SKILL_PRESETS[attr]) {
    const found = ATTRIBUTE_SKILL_PRESETS[attr].find(p => p.name === name);
    if (found) return found.desc;
  }
  return OFFICIAL_SKILL_DESCRIPTIONS[name] || "";
}


// Normaliza o personagem garantindo integridade das estruturas sem apagar dados do usuário
export function normalizeCharacterSkills(rawChar) {
  if (!rawChar || typeof rawChar !== "object") return rawChar;
  let char = rawChar;
  try {
    char = JSON.parse(JSON.stringify(rawChar));
  } catch {}

  if (!char.character || typeof char.character !== "object") {
    char.character = {};
  }

  if (!Array.isArray(char.skills)) {
    char.skills = [];
  } else if (char.skills.length >= 20 && char.skills.every(s => (s.rating || 0) === 0 && !s.spec)) {
    // Se for o template legado pré-preenchido com todas perícias zeradas
    char.skills = [];
  } else {
    char.skills.forEach(s => {
      if (s && typeof s === "object" && typeof s.specActive !== "boolean") {
        s.specActive = true;
      }
    });
  }

  if (!Array.isArray(char.weapons)) {
    char.weapons = [];
  }

  if (!Array.isArray(char.shadowAmps)) {
    char.shadowAmps = [];
  }

  if (!Array.isArray(char.gear)) {
    char.gear = [];
  }

  if (!Array.isArray(char.vehicles)) {
    char.vehicles = [];
  } else {
    char.vehicles.forEach(v => {
      if (typeof v.armorRating !== "number") v.armorRating = Number(v.armorRating) || 8;
      if (typeof v.armorDamage !== "number") v.armorDamage = Number(v.armorDamage) || 0;
      if (!v.pilotMode) v.pilotMode = "ra";
      if (!Array.isArray(v.weapons)) v.weapons = [];
    });
  }

  if (!Array.isArray(char.contacts)) {
    char.contacts = [];
  }

  if (!Array.isArray(char.knowledgeSkills)) {
    char.knowledgeSkills = [];
  }

  if (!Array.isArray(char.cues)) {
    char.cues = [];
  }

  if (!Array.isArray(char.dispositions)) {
    char.dispositions = [];
  }

  return char;
}

export const OFFICIAL_SRA_ARMORS = [
  { name: "Sem Armadura", rating: 0, skillMod: 0 },
  { name: "Roupas Executivas Actioneer", rating: 6, skillMod: 1 },
  { name: "Roupa Blindada", rating: 6, skillMod: 1 },
  { name: "Jaqueta de Sintcouro", rating: 6, skillMod: 1 },
  { name: "Colete Blindado", rating: 9, skillMod: 0 },
  { name: "Casacão Revestido", rating: 9, skillMod: 0 },
  { name: "Jaqueta Blindada", rating: 12, skillMod: -1 },
  { name: "Armadura Corporal", rating: 12, skillMod: -1 }
];

export const OFFICIAL_SRA_WEAPONS = [
  // Armas de combate corpo a corpo
  { name: "Desarmado", category: "Combate Corpo a Corpo", damage: "FOR/2", range: "Perto OK, Afastado —, Distante —", notes: "Ataque corpo a corpo desarmado" },
  { name: "Faca de Combate", category: "Combate Corpo a Corpo", damage: "(FOR/2+1)F", range: "Perto OK, Afastado —, Distante —", notes: "Lâmina de alta resistência" },
  { name: "Katana", category: "Combate Corpo a Corpo", damage: "(FOR/2+3)F", range: "Perto OK, Afastado —, Distante —", notes: "Espada tradicional de aço mono-reforçado" },
  { name: "Bastão de Choque", category: "Combate Corpo a Corpo", damage: "7A", range: "Perto OK, Afastado —, Distante —", notes: "Dano elétrico de atordoamento" },
  { name: "Cassetete / Taco", category: "Combate Corpo a Corpo", damage: "(FOR/2+2)F", range: "Perto OK, Afastado —, Distante —", notes: "Arma de impacto" },

  // Armas de fogo
  { name: "Ares Predator V", category: "Pistola Pesada", damage: "6F", range: "Perto OK, Afastado -2, Distante —", notes: "Pistola pesada padrão das sombras" },
  { name: "Colt America L36", category: "Pistola Leve", damage: "5F", range: "Perto OK, Afastado -2, Distante —", notes: "Pistola leve discreta" },
  { name: "Ares Crusader II", category: "Pistola Automática", damage: "6F", range: "Perto OK, Afastado -2, Distante —", notes: "Disparo automático / rajada" },
  { name: "Ingram Smartgun X", category: "Submetralhadora", damage: "6F", range: "Perto OK, Afastado OK, Distante —", notes: "Smartlink integrado e supressor" },
  { name: "Ares Alpha", category: "Fuzil de Assalto", damage: "8F", range: "Perto OK, Afastado OK, Distante -2", notes: "Lança-granadas acoplado (12F)" },
  { name: "AK-97", category: "Fuzil de Assalto", damage: "8F", range: "Perto OK, Afastado OK, Distante -2", notes: "Confiabilidade lendária mundial" },
  { name: "Defiance T-250", category: "Escopeta", damage: "9F", range: "Perto OK*, Afastado -2, Distante —", notes: "*Com -2 pode atacar 2 alvos por metade do dano" },
  { name: "Ares Desert Strike", category: "Rifle de Precisão", damage: "9F", range: "Perto -4, Afastado -2, Distante OK", notes: "Mira de longo alcance de alta precisão" },
  { name: "Cavalier Safeguard", category: "Taser", damage: "6A", range: "Perto OK, Afastado -4, Distante —", notes: "Dardo de atordoamento" },

  // Armas pesadas
  { name: "Ingram Valiant", category: "Metralhadora", damage: "8F", range: "Perto OK, Afastado OK, Distante OK", notes: "Fogo de supressão pesado" },
  { name: "Canhão Panther XXL", category: "Canhão de Assalto", damage: "12F", range: "Perto OK*, Afastado OK*, Distante OK", notes: "Dano massivo anti-blindagem" },
  { name: "Granada de Fragmentação", category: "Arma de Projéteis", damage: "12F", range: "Perto OK*, Afastado OK*, Distante —", notes: "Explosivo de fragmentação em área" }
];

// Valida e gera identificadores UUID compatíveis com PostgreSQL
export function isValidUuid(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
}

export function generateCharacterUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Cria uma nova ficha em branco
export function createDefaultCharacter(customAlias = "") {
  const charId = generateCharacterUuid();
  const initialName = customAlias || "";
  return {
    id: charId,
    version: SCHEMA_VERSION,
    system: SYSTEM_NAME,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    character: {
      name: initialName,
      alias: initialName,
      tags: "",
      metatype: "Human",
      archetype: "",
      awakenedType: "",
      gameLevel: "street_runner",
      gender: "",
      age: "",
      height: "",
      weight: "",
      karma: 0,
      totalKarma: 0,
      nuyen: 0,
      plotPoints: 0,
      maxPlotPoints: 5
    },
    // Atributos base 1 (humano começa com Trunfo 2)
    attributes: {
      str: { base: 1, mod: 0 },
      agi: { base: 1, mod: 0 },
      wil: { base: 1, mod: 0 },
      log: { base: 1, mod: 0 },
      cha: { base: 1, mod: 0 },
      edg: { base: 2, mod: 0 }
    },
    // Monitores de dano zerados
    condition: {
      physicalDamage: 0,
      stunDamage: 0,
      armorDamage: 0,
      armorRating: 0,
      armorName: "Sem Armadura",
      edgeCurrent: 2
    },
    // Lances e disposições
    cues: [],
    dispositions: [],
    // Perícias e amplificações
    skills: [],
    knowledgeSkills: [],
    shadowAmps: [],
    // Qualidades iniciais (2 positivas e 1 negativa)
    qualities: [
      { id: "q_pos_1", name: "", type: "positive", effect: "" },
      { id: "q_pos_2", name: "", type: "positive", effect: "" },
      { id: "q_neg_1", name: "", type: "negative", effect: "" }
    ],
    weapons: [],
    armor: [],
    gear: [],
    contacts: [],
    vehicles: [],
    notes: ""
  };
}

// <AUTO-GENERATED:LEGAL:START>
export const APP_VERSION = "1.0.0";
export const APP_AUTHOR = "Pedro Moreira de Souza";
export const APP_COPYRIGHT = "© 2026 Pedro Moreira de Souza. Direitos reservados aos respectivos titulares.";
export const LICENSE_TEXT = "# Licença de Uso e Informações de Autoria\n\n**Projeto:** Terminal de Gerenciamento de Runner (*Shadowrun: Anarchy* — Gerenciador de Fichas)  \n**Autor dos Materiais Originais:** Pedro Moreira de Souza  \n**Ano:** 2026  \n\n---\n\n## 1. Titularidade e Objeto\n\nO código-fonte original, a arquitetura da aplicação, os scripts de construção e empacotamento, os estilos visuais e os textos redigidos pelo autor são de propriedade intelectual exclusiva de **Pedro Moreira de Souza**, protegidos pela legislação brasileira aplicável (incluindo a Lei nº 9.609/1998 e a Lei nº 9.610/1998) e tratados internacionais pertinentes.\n\n---\n\n## 2. Permissões de Uso (Uso Pessoal e Não Comercial)\n\nSão permitidos gratuitamente, para fins estritamente pessoais, recreativos e de estudo:\n\n- **Uso da aplicação:** executar, criar, editar, importar, exportar e imprimir fichas de personagens em sessões de RPG entre amigos ou solo (versão web e desktop);\n- **Consulta e estudo do código:** visualizar e executar localmente o código-fonte disponibilizado no repositório público para fins de aprendizado ou uso pessoal;\n- **Propriedade dos dados do usuário:** todas as fichas, anotações, backups e exportações (arquivos `.json` e `.pdf`) produzidos durante o uso pertencem integralmente aos seus respectivos usuários e jogadores.\n\n---\n\n## 3. Restrições\n\nSem autorização prévia e expressa por escrito do autor, **não é permitido**:\n\n1. Comercializar, vender, alugar, sublicenciar ou cobrar pelo acesso ao aplicativo, ao código-fonte ou a versões derivadas;\n2. Redistribuir publicamente executáveis, instaladores ou pacotes modificados como produto próprio ou de terceiros;\n3. Remover, ocultar ou alterar avisos de autoria, direitos autorais, marca ou referências a licenças de terceiros presentes no aplicativo e em sua documentação.\n\n---\n\n## 4. Propriedade Intelectual de Terceiros e Marcas\n\n- **Shadowrun e Shadowrun: Anarchy:** são marcas registradas e propriedades intelectuais pertencentes aos seus respectivos titulares (**The Topps Company, Inc.** e **Catalyst Game Labs**). Este aplicativo é uma ferramenta independente feita por fã, sem afiliação, patrocínio ou endosso oficial. O uso de nomes de atributos, perícias e termos mecânicos tem finalidade puramente referencial para compatibilidade com fichas de jogo, não incluindo livros, artes oficiais ou material editorial protegido.\n- **Componentes de Terceiros e Fontes:** as fontes tipográficas locais e ferramentas de desenvolvimento integram suas próprias licenças livres (SIL OFL 1.1 e MIT), detalhadas no arquivo `THIRD-PARTY-NOTICES.md`.\n\n---\n\n## 5. Isenção de Garantias e Limitação de Responsabilidade\n\nEste software é fornecido **\"no estado em que se encontra\" (*as is*)**, sem garantias expressas ou implícitas de funcionamento contínuo, adequação a um propósito específico ou ausência de falhas.\n\nNa extensão máxima permitida pela legislação brasileira, o autor não se responsabiliza por eventuais perdas de dados, indisponibilidades ou danos decorrentes do uso ou da impossibilidade de uso do aplicativo. Recomenda-se manter cópias regulares das fichas por meio das funções de exportação e backup do sistema.\n";
export const THIRD_PARTY_NOTICES_TEXT = "# Avisos de Terceiros e Componentes de Código Aberto\n\nEste documento lista as atribuições, marcas e licenças de componentes de terceiros utilizados no projeto **Terminal de Gerenciamento de Runner** (*Shadowrun: Anarchy* — Gerenciador de Fichas).\n\n---\n\n## 1. Referências ao Universo *Shadowrun*\n\n- **Shadowrun** e **Shadowrun: Anarchy** são marcas registradas e propriedades intelectuais pertencentes aos seus respectivos titulares (**The Topps Company, Inc.** e **Catalyst Game Labs**).\n- Este projeto é uma ferramenta complementar e independente, sem fins lucrativos ou comerciais, criada para apoiar partidas recreativas de RPG.\n- O aplicativo não possui afiliação, patrocínio ou endosso oficial das detentoras da franquia. O uso de nomes de atributos, perícias e termos de regras tem finalidade exclusivamente referencial para estruturar a ficha.\n\n---\n\n## 2. Fontes Tipográficas Locais (SIL Open Font License 1.1)\n\nO aplicativo incorpora localmente as seguintes famílias tipográficas para funcionamento offline, todas regidas pela **SIL Open Font License, Version 1.1 (OFL)**:\n\n- **Chakra Petch:** Copyright (c) 2018 Cadson Demak (https://github.com/cadsondemak/chakra-petch)\n- **JetBrains Mono:** Copyright (c) 2020 JetBrains s.r.o. (https://github.com/JetBrains/JetBrainsMono)\n- **Rajdhani:** Copyright (c) 2014 Indian Type Foundry (info@indiantypefoundry.com)\n- **Share Tech Mono:** Copyright (c) 2012 Carrois Type Design / Ralph du Carrois\n- **Space Grotesk:** Copyright (c) 2020 Florian Karsten (https://github.com/floriankarsten/space-grotesk)\n\n### Texto da Licença SIL Open Font License, Version 1.1\n\n```text\nSIL OPEN FONT LICENSE Version 1.1 - 26 February 2007\n\nPREAMBLE\nThe goals of the Open Font License (OFL) are to stimulate worldwide\ndevelopment of collaborative font projects, to support the font creation\nefforts of academic and linguistic communities, and to provide a free and\nopen framework in which fonts may be shared and improved in partnership\nwith others.\n\nThe OFL allows the licensed fonts to be used, studied, modified and\nredistributed freely as long as they are not sold by themselves. The\nfonts, including any derivative works, can be bundled, embedded, \nredistributed and/or sold with any software provided that any reserved\nnames are not used by derivative works. The fonts and derivatives,\nhowever, cannot be released under any other type of license. The\nrequirement for fonts to remain under this license does not apply\nto any document created using the fonts or their derivatives.\n\nDEFINITIONS\n\"Font Software\" refers to the set of files released by the Copyright\nHolder(s) under this license and clearly marked as such. This may include\nsource files, build scripts and documentation.\n\n\"Reserved Font Name\" refers to any names specified as such after the\ncopyright statement(s).\n\n\"Original Version\" refers to the collection of Font Software components as\ndistributed by the Copyright Holder(s).\n\n\"Modified Version\" refers to any derivative made by adding to, deleting,\nor substituting -- in part or in whole -- any of the components of the\nOriginal Version, by changing formats or by porting the Font Software to a\nnew environment.\n\n\"Author\" refers to any designer, engineer, programmer, technical\nwriter or other person who contributed to the Font Software.\n\nPERMISSION & CONDITIONS\nPermission is hereby granted, free of charge, to any person obtaining\na copy of the Font Software, to use, study, copy, merge, embed, modify,\nredistribute, and sell modified and unmodified copies of the Font\nSoftware, subject to the following conditions:\n\n1) Neither the Font Software nor any of its individual components,\nin Original or Modified Versions, may be sold by itself.\n\n2) Original or Modified Versions of the Font Software may be bundled,\nredistributed and/or sold with any software, provided that each copy\ncontains the above copyright notice and this license. These can be\nincluded either as stand-alone text files, human-readable headers or\nin the appropriate machine-readable metadata fields within text or\nbinary files as long as those fields can be easily viewed by the user.\n\n3) No Modified Version of the Font Software may use the Reserved Font\nName(s) unless prominent written permission is granted by the corresponding\nCopyright Holder. This restriction only applies to the primary font name as\npresented to the users.\n\n4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font\nSoftware shall not be used to promote, endorse or advertise any\nModified Version, except to acknowledge the contribution(s) of the\nCopyright Holder(s) and the Author(s) or with their explicit written\npermission.\n\n5) The Font Software, modified or unmodified, in part or in whole,\nmust be distributed entirely under this license, and must not be\ndistributed under any other license. The requirement for fonts to\nremain under this license does not apply to any document created\nusing the fonts or their derivatives.\n\nTERMINATION\nThis license becomes null and void if any of the above conditions are\nnot met.\n\nDISCLAIMER\nTHE FONT SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT\nOF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE\nCOPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,\nINCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL\nDAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING\nFROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS\nIN THE FONT SOFTWARE.\n```\n\n---\n\n## 3. Bibliotecas, Ferramentas e Runtime (Licença MIT e BSD)\n\nO projeto utiliza as seguintes bibliotecas e dependências sob **Licença MIT**:\n\n- **@supabase/supabase-js:** Copyright (c) Supabase, Inc. and contributors (https://github.com/supabase/supabase-js) — cliente empacotado localmente para autenticação, banco de dados e sincronização em tempo real.\n- **Electron:** Copyright (c) Electron contributors / OpenJS Foundation (https://github.com/electron/electron)\n- **electron-builder:** Copyright (c) electron-builder contributors (https://github.com/electron-userland/electron-builder)\n\nO executável empacotado pelo Electron também inclui componentes de runtime como Chromium, Node.js e V8, cujas licenças integrais acompanham a distribuição desktop no arquivo `LICENSES.chromium.html` (e `LICENSE.electron.txt`).\n\n### Texto da Licença MIT\n\n```text\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n```\n";
// <AUTO-GENERATED:LEGAL:END>
