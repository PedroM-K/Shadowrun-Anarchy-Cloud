/**
 * Terminal Clandestino de Gerenciamento de Runner (Shadowrun: Anarchy)
 * Bundle dos módulos JavaScript para o site e aplicativo desktop.
 */
(function () {
  "use strict";

  // --- Constantes ---
  // Constantes e configurações padrão de Shadowrun: Anarchy

  const SCHEMA_VERSION = 1;
  const SYSTEM_NAME = "Shadowrun: Anarchy";
  const APP_WEB_URL = "https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/";
  const SUPABASE_URL = "https://jvqapjwrwmvxkmsxkoyg.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Hd1funee9wArwmPJpk-B4Q_dhkuOuFX";
  const STORAGE_KEY = "sra_sheet_active_char_v2";
  const STORAGE_ROSTER_KEY = "sra_characters_roster_v2";
  const STORAGE_ACTIVE_ID_KEY = "sra_active_character_id_v2";
  const STORAGE_BACKUP_PREFIX = "sra_sheet_backup_";
  const STORAGE_THEME_KEY = "sra_terminal_theme_v1";
  const STORAGE_CONSENT_KEY = "sra_storage_consent_v1";

  function isDesktopEnvironment() {
    return Boolean(typeof window !== "undefined" && window.electronAPI && window.electronAPI.isDesktop);
  }

  function getLocalStorageConsent() {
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

  function hasLocalPersistenceConsent() {
    return getLocalStorageConsent() === "accepted";
  }

  function getPreferredWebStorage() {
    if (hasLocalPersistenceConsent()) {
      return typeof localStorage !== "undefined" ? localStorage : null;
    }
    if (typeof sessionStorage !== "undefined") return sessionStorage;
    return typeof localStorage !== "undefined" ? localStorage : null;
  }

  function setLocalStorageConsent(decision) {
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

  const DEFAULT_THEME_ID = "matrix";

  const THEME_PRESETS = [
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

  function hexToRgb(hex) {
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

  const METATYPES = {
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

  const GAME_LEVELS = {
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

  const ATTRIBUTES = [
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

  const ATTRIBUTE_SKILL_PRESETS = {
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

  const ACTION_SKILL_ATTRIBUTES = [
    { key: "agi", name: "Agilidade", short: "AGI" },
    { key: "wil", name: "Vontade", short: "WIL" },
    { key: "log", name: "Lógica", short: "LOG" },
    { key: "cha", name: "Carisma", short: "CHA" }
  ];

  const OFFICIAL_SKILL_DESCRIPTIONS = {};
  Object.entries(ATTRIBUTE_SKILL_PRESETS).forEach(([attrKey, list]) => {
    list.forEach(item => {
      OFFICIAL_SKILL_DESCRIPTIONS[`${attrKey}_${item.name}`] = item.desc;
      if (!OFFICIAL_SKILL_DESCRIPTIONS[item.name]) {
        OFFICIAL_SKILL_DESCRIPTIONS[item.name] = item.desc;
      }
    });
  });

  function getSkillDescription(name, attr) {
    if (attr && ATTRIBUTE_SKILL_PRESETS[attr]) {
      const found = ATTRIBUTE_SKILL_PRESETS[attr].find(p => p.name === name);
      if (found) return found.desc;
    }
    return OFFICIAL_SKILL_DESCRIPTIONS[name] || "";
  }


  // Normaliza o personagem garantindo integridade das estruturas sem apagar dados do usuário
  function normalizeCharacterSkills(rawChar) {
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

  const OFFICIAL_SRA_ARMORS = [
    { name: "Sem Armadura", rating: 0, skillMod: 0 },
    { name: "Roupas Executivas Actioneer", rating: 6, skillMod: 1 },
    { name: "Roupa Blindada", rating: 6, skillMod: 1 },
    { name: "Jaqueta de Sintcouro", rating: 6, skillMod: 1 },
    { name: "Colete Blindado", rating: 9, skillMod: 0 },
    { name: "Casacão Revestido", rating: 9, skillMod: 0 },
    { name: "Jaqueta Blindada", rating: 12, skillMod: -1 },
    { name: "Armadura Corporal", rating: 12, skillMod: -1 }
  ];

  const OFFICIAL_SRA_WEAPONS = [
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
  function isValidUuid(value) {
    return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
  }

  function generateCharacterUuid() {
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
  function createDefaultCharacter(customAlias = "") {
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
  const APP_VERSION = "1.0.0";
  const APP_AUTHOR = "Pedro Moreira de Souza";
  const APP_COPYRIGHT = "© 2026 Pedro Moreira de Souza. Direitos reservados aos respectivos titulares.";
  const LICENSE_TEXT = "# Licença de Uso e Informações de Autoria\n\n**Projeto:** Terminal de Gerenciamento de Runner (*Shadowrun: Anarchy* — Gerenciador de Fichas)  \n**Autor dos Materiais Originais:** Pedro Moreira de Souza  \n**Ano:** 2026  \n\n---\n\n## 1. Titularidade e Objeto\n\nO código-fonte original, a arquitetura da aplicação, os scripts de construção e empacotamento, os estilos visuais e os textos redigidos pelo autor são de propriedade intelectual exclusiva de **Pedro Moreira de Souza**, protegidos pela legislação brasileira aplicável (incluindo a Lei nº 9.609/1998 e a Lei nº 9.610/1998) e tratados internacionais pertinentes.\n\n---\n\n## 2. Permissões de Uso (Uso Pessoal e Não Comercial)\n\nSão permitidos gratuitamente, para fins estritamente pessoais, recreativos e de estudo:\n\n- **Uso da aplicação:** executar, criar, editar, importar, exportar e imprimir fichas de personagens em sessões de RPG entre amigos ou solo (versão web e desktop);\n- **Consulta e estudo do código:** visualizar e executar localmente o código-fonte disponibilizado no repositório público para fins de aprendizado ou uso pessoal;\n- **Propriedade dos dados do usuário:** todas as fichas, anotações, backups e exportações (arquivos `.json` e `.pdf`) produzidos durante o uso pertencem integralmente aos seus respectivos usuários e jogadores.\n\n---\n\n## 3. Restrições\n\nSem autorização prévia e expressa por escrito do autor, **não é permitido**:\n\n1. Comercializar, vender, alugar, sublicenciar ou cobrar pelo acesso ao aplicativo, ao código-fonte ou a versões derivadas;\n2. Redistribuir publicamente executáveis, instaladores ou pacotes modificados como produto próprio ou de terceiros;\n3. Remover, ocultar ou alterar avisos de autoria, direitos autorais, marca ou referências a licenças de terceiros presentes no aplicativo e em sua documentação.\n\n---\n\n## 4. Propriedade Intelectual de Terceiros e Marcas\n\n- **Shadowrun e Shadowrun: Anarchy:** são marcas registradas e propriedades intelectuais pertencentes aos seus respectivos titulares (**The Topps Company, Inc.** e **Catalyst Game Labs**). Este aplicativo é uma ferramenta independente feita por fã, sem afiliação, patrocínio ou endosso oficial. O uso de nomes de atributos, perícias e termos mecânicos tem finalidade puramente referencial para compatibilidade com fichas de jogo, não incluindo livros, artes oficiais ou material editorial protegido.\n- **Componentes de Terceiros e Fontes:** as fontes tipográficas locais e ferramentas de desenvolvimento integram suas próprias licenças livres (SIL OFL 1.1 e MIT), detalhadas no arquivo `THIRD-PARTY-NOTICES.md`.\n\n---\n\n## 5. Isenção de Garantias e Limitação de Responsabilidade\n\nEste software é fornecido **\"no estado em que se encontra\" (*as is*)**, sem garantias expressas ou implícitas de funcionamento contínuo, adequação a um propósito específico ou ausência de falhas.\n\nNa extensão máxima permitida pela legislação brasileira, o autor não se responsabiliza por eventuais perdas de dados, indisponibilidades ou danos decorrentes do uso ou da impossibilidade de uso do aplicativo. Recomenda-se manter cópias regulares das fichas por meio das funções de exportação e backup do sistema.\n";
  const THIRD_PARTY_NOTICES_TEXT = "# Avisos de Terceiros e Componentes de Código Aberto\n\nEste documento lista as atribuições, marcas e licenças de componentes de terceiros utilizados no projeto **Terminal de Gerenciamento de Runner** (*Shadowrun: Anarchy* — Gerenciador de Fichas).\n\n---\n\n## 1. Referências ao Universo *Shadowrun*\n\n- **Shadowrun** e **Shadowrun: Anarchy** são marcas registradas e propriedades intelectuais pertencentes aos seus respectivos titulares (**The Topps Company, Inc.** e **Catalyst Game Labs**).\n- Este projeto é uma ferramenta complementar e independente, sem fins lucrativos ou comerciais, criada para apoiar partidas recreativas de RPG.\n- O aplicativo não possui afiliação, patrocínio ou endosso oficial das detentoras da franquia. O uso de nomes de atributos, perícias e termos de regras tem finalidade exclusivamente referencial para estruturar a ficha.\n\n---\n\n## 2. Fontes Tipográficas Locais (SIL Open Font License 1.1)\n\nO aplicativo incorpora localmente as seguintes famílias tipográficas para funcionamento offline, todas regidas pela **SIL Open Font License, Version 1.1 (OFL)**:\n\n- **Chakra Petch:** Copyright (c) 2018 Cadson Demak (https://github.com/cadsondemak/chakra-petch)\n- **JetBrains Mono:** Copyright (c) 2020 JetBrains s.r.o. (https://github.com/JetBrains/JetBrainsMono)\n- **Rajdhani:** Copyright (c) 2014 Indian Type Foundry (info@indiantypefoundry.com)\n- **Share Tech Mono:** Copyright (c) 2012 Carrois Type Design / Ralph du Carrois\n- **Space Grotesk:** Copyright (c) 2020 Florian Karsten (https://github.com/floriankarsten/space-grotesk)\n\n### Texto da Licença SIL Open Font License, Version 1.1\n\n```text\nSIL OPEN FONT LICENSE Version 1.1 - 26 February 2007\n\nPREAMBLE\nThe goals of the Open Font License (OFL) are to stimulate worldwide\ndevelopment of collaborative font projects, to support the font creation\nefforts of academic and linguistic communities, and to provide a free and\nopen framework in which fonts may be shared and improved in partnership\nwith others.\n\nThe OFL allows the licensed fonts to be used, studied, modified and\nredistributed freely as long as they are not sold by themselves. The\nfonts, including any derivative works, can be bundled, embedded, \nredistributed and/or sold with any software provided that any reserved\nnames are not used by derivative works. The fonts and derivatives,\nhowever, cannot be released under any other type of license. The\nrequirement for fonts to remain under this license does not apply\nto any document created using the fonts or their derivatives.\n\nDEFINITIONS\n\"Font Software\" refers to the set of files released by the Copyright\nHolder(s) under this license and clearly marked as such. This may include\nsource files, build scripts and documentation.\n\n\"Reserved Font Name\" refers to any names specified as such after the\ncopyright statement(s).\n\n\"Original Version\" refers to the collection of Font Software components as\ndistributed by the Copyright Holder(s).\n\n\"Modified Version\" refers to any derivative made by adding to, deleting,\nor substituting -- in part or in whole -- any of the components of the\nOriginal Version, by changing formats or by porting the Font Software to a\nnew environment.\n\n\"Author\" refers to any designer, engineer, programmer, technical\nwriter or other person who contributed to the Font Software.\n\nPERMISSION & CONDITIONS\nPermission is hereby granted, free of charge, to any person obtaining\na copy of the Font Software, to use, study, copy, merge, embed, modify,\nredistribute, and sell modified and unmodified copies of the Font\nSoftware, subject to the following conditions:\n\n1) Neither the Font Software nor any of its individual components,\nin Original or Modified Versions, may be sold by itself.\n\n2) Original or Modified Versions of the Font Software may be bundled,\nredistributed and/or sold with any software, provided that each copy\ncontains the above copyright notice and this license. These can be\nincluded either as stand-alone text files, human-readable headers or\nin the appropriate machine-readable metadata fields within text or\nbinary files as long as those fields can be easily viewed by the user.\n\n3) No Modified Version of the Font Software may use the Reserved Font\nName(s) unless prominent written permission is granted by the corresponding\nCopyright Holder. This restriction only applies to the primary font name as\npresented to the users.\n\n4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font\nSoftware shall not be used to promote, endorse or advertise any\nModified Version, except to acknowledge the contribution(s) of the\nCopyright Holder(s) and the Author(s) or with their explicit written\npermission.\n\n5) The Font Software, modified or unmodified, in part or in whole,\nmust be distributed entirely under this license, and must not be\ndistributed under any other license. The requirement for fonts to\nremain under this license does not apply to any document created\nusing the fonts or their derivatives.\n\nTERMINATION\nThis license becomes null and void if any of the above conditions are\nnot met.\n\nDISCLAIMER\nTHE FONT SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT\nOF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE\nCOPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,\nINCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL\nDAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING\nFROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS\nIN THE FONT SOFTWARE.\n```\n\n---\n\n## 3. Bibliotecas, Ferramentas e Runtime (Licença MIT e BSD)\n\nO projeto utiliza as seguintes bibliotecas e dependências sob **Licença MIT**:\n\n- **@supabase/supabase-js:** Copyright (c) Supabase, Inc. and contributors (https://github.com/supabase/supabase-js) — cliente empacotado localmente para autenticação, banco de dados e sincronização em tempo real.\n- **Electron:** Copyright (c) Electron contributors / OpenJS Foundation (https://github.com/electron/electron)\n- **electron-builder:** Copyright (c) electron-builder contributors (https://github.com/electron-userland/electron-builder)\n\nO executável empacotado pelo Electron também inclui componentes de runtime como Chromium, Node.js e V8, cujas licenças integrais acompanham a distribuição desktop no arquivo `LICENSES.chromium.html` (e `LICENSE.electron.txt`).\n\n### Texto da Licença MIT\n\n```text\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n```\n";
  // <AUTO-GENERATED:LEGAL:END>

  // --- Regras e cálculos ---
  // Regras e cálculos derivados de Shadowrun: Anarchy

  // Retorna o total do atributo (base + modificador)
  function getAttributeTotal(charData, attrKey) {
    if (!charData?.attributes?.[attrKey]) return 0;
    const attr = charData.attributes[attrKey];
    return (Number(attr.base) || 0) + (Number(attr.mod) || 0);
  }

  // Calcula a Essência restante subtraindo custos de ciberware/bioware/amps
  function calculateEssence(charData) {
    const amps = Array.isArray(charData?.shadowAmps) ? charData.shadowAmps : [];
    let totalEssenceLoss = 0;

    for (const amp of amps) {
      let cost = 0;
      if (amp.essenceCost !== undefined && amp.essenceCost !== null && amp.essenceCost !== "") {
        cost = Math.max(0, Number(amp.essenceCost) || 0);
      } else if (amp.type === "cyberware") {
        cost = 1.0;
      } else if (amp.type === "bioware") {
        cost = 0.5;
      }
      totalEssenceLoss += cost;
    }

    // Qualidade Biocompatibilidade: ignora 1 ponto de custo de Essência (se houver perda)
    const qualities = Array.isArray(charData?.qualities) ? charData.qualities : [];
    const hasBiocompatibility = qualities.some(q => 
      q.name && q.name.trim().toLowerCase().includes("biocompatibilidade")
    );
    if (hasBiocompatibility && totalEssenceLoss > 0) {
      totalEssenceLoss = Math.max(0, totalEssenceLoss - 1);
    }

    const remaining = Math.max(0, 6.0 - totalEssenceLoss);
    return {
      remaining: Number(remaining.toFixed(2)),
      totalLoss: Number(totalEssenceLoss.toFixed(2))
    };
  }

  // Penalidades por perda de Essência em magia e cura
  function calculateEssencePenalty(essenceRemaining) {
    if (essenceRemaining >= 5.5) return 0;
    if (essenceRemaining >= 3.5) return -1;
    if (essenceRemaining >= 1.5) return -2;
    return -3;
  }

  // Monitor Físico: 8 + metade de Força (arredondado para cima)
  function calculatePhysicalTrackMax(charData) {
    const str = getAttributeTotal(charData, "str");
    return 8 + Math.ceil(str / 2);
  }

  // Monitor de Atordoamento: 8 + metade de Vontade (arredondado para cima)
  function calculateStunTrackMax(charData) {
    const wil = getAttributeTotal(charData, "wil");
    return 8 + Math.ceil(wil / 2);
  }

  // Monitor de Armadura: armadura base + bônus de metatipo e ciberware
  function calculateArmorTrackMax(charData) {
    const raw = charData?.condition?.armorRating;
    let baseArmor = (raw !== undefined && raw !== null && raw !== "") ? Number(raw) : 0;
    if (isNaN(baseArmor)) baseArmor = 0;

    // Personagem sem armadura equipada (0 caixas = monitor oculto)
    if (baseArmor <= 0) {
      return 0;
    }

    // Bônus de Troll (+3 de armadura natural)
    if (charData?.character?.metatype === "Troll") {
      baseArmor += 3;
    }

    // Bônus de blindagem dérmica em Shadow Amps
    const amps = Array.isArray(charData?.shadowAmps) ? charData.shadowAmps : [];
    for (const amp of amps) {
      const text = (amp.name + " " + (amp.effect || "")).toLowerCase();
      if (text.includes("dermal") || text.includes("dérmica") || text.includes("blindagem")) {
        const bonus = Number(amp.level) || 1;
        baseArmor += bonus;
      }
    }

    return Math.max(0, baseArmor);
  }

  // Penalidade de dano: -1 a cada 3 caixas marcadas (Físico ou Atordoamento)
  function calculateWoundPenalty(charData) {
    const physDamage = Math.max(0, Number(charData?.condition?.physicalDamage) || 0);
    const stunDamage = Math.max(0, Number(charData?.condition?.stunDamage) || 0);

    const physPenalty = Math.floor(physDamage / 3);
    const stunPenalty = Math.floor(stunDamage / 3);

    return -(physPenalty + stunPenalty);
  }

  // Reserva de Defesa: Agilidade + Lógica + bônus de amps - penalidade de dano
  function calculateDefensePool(charData) {
    const agi = getAttributeTotal(charData, "agi");
    const log = getAttributeTotal(charData, "log");
    const wounds = calculateWoundPenalty(charData);

    // Verifica reflexos com fio ou amplificações de defesa
    let ampBonus = 0;
    const amps = Array.isArray(charData?.shadowAmps) ? charData.shadowAmps : [];
    for (const amp of amps) {
      const text = (amp.name + " " + (amp.effect || "")).toLowerCase();
      if (text.includes("wired reflexes") || text.includes("reflexos com fio") || text.includes("defesa")) {
        ampBonus += Number(amp.level) || 1;
      }
    }

    const total = Math.max(0, agi + log + ampBonus + wounds);
    return {
      base: agi + log,
      ampBonus,
      wounds,
      total
    };
  }

  // Reserva de Percepção: Lógica + Vontade - penalidade de dano
  function calculatePerceptionPool(charData) {
    const log = getAttributeTotal(charData, "log");
    const wil = getAttributeTotal(charData, "wil");
    const wounds = calculateWoundPenalty(charData);
    const total = Math.max(0, log + wil + wounds);
    return {
      base: log + wil,
      wounds,
      total
    };
  }

  // Defesa Mental/Mágica: Vontade + Lógica - penalidade de dano
  function calculateMentalDefensePool(charData) {
    const wil = getAttributeTotal(charData, "wil");
    const log = getAttributeTotal(charData, "log");
    const wounds = calculateWoundPenalty(charData);
    const total = Math.max(0, wil + log + wounds);
    return {
      base: wil + log,
      wounds,
      total
    };
  }

  // Defesa Matricial: (Lógica * 2) - penalidade de dano
  function calculateMatrixDefensePool(charData) {
    const log = getAttributeTotal(charData, "log");
    const wounds = calculateWoundPenalty(charData);
    const total = Math.max(0, (log * 2) + wounds);
    return {
      base: log * 2,
      wounds,
      total
    };
  }

  // Verifica se a perícia possui uma especialização preenchida
  function hasSkillSpecialization(skill) {
    return Boolean(skill && typeof skill.spec === "string" && skill.spec.trim().length > 0);
  }

  // Verifica se a especialização da perícia está ativa no momento
  function isSkillSpecActive(skill) {
    return hasSkillSpecialization(skill) && skill?.specActive !== false;
  }

  // Reserva de perícia: Atributo + Nível (+2 se especialização ativa) - dano
  function calculateSkillDicePool(charData, skill, useSpecialization) {
    if (!skill) return 0;
    const rating = Number(skill.rating) || 0;
    const attrVal = getAttributeTotal(charData, skill.attr);
    const hasSpec = hasSkillSpecialization(skill);
    const shouldUseSpec = useSpecialization !== undefined ? Boolean(useSpecialization) : (skill.specActive !== false);
    const specBonus = (shouldUseSpec && hasSpec) ? 2 : 0;
    const wounds = calculateWoundPenalty(charData);

    return Math.max(0, rating + attrVal + specBonus + wounds);
  }

  // Contabiliza pontos gastos na criação de personagem
  function calculateCreationPointsSpent(charData) {
    const levelKey = charData?.character?.gameLevel || "street_runner";
    const gameLevel = GAME_LEVELS[levelKey] || GAME_LEVELS.street_runner;
    const metatypeKey = charData?.character?.metatype || "Human";
    const meta = METATYPES[metatypeKey] || METATYPES.Human;

    // 1. Atributos: pontos gastos acima do valor inicial do metatipo
    const metaBase = meta.base || {};
    const metaBonus = meta.bonuses || {};
    const attrs = charData?.attributes || {};

    const strSpent = Math.max(0, (attrs.str?.base ?? metaBase.str ?? 1) - (metaBase.str ?? 1));
    const agiSpent = Math.max(0, (attrs.agi?.base ?? metaBase.agi ?? 1) - (metaBase.agi ?? 1));
    const wilSpent = Math.max(0, (attrs.wil?.base ?? metaBase.wil ?? 1) - (metaBase.wil ?? 1));
    const logSpent = Math.max(0, (attrs.log?.base ?? metaBase.log ?? 1) - (metaBase.log ?? 1));
    const chaSpent = Math.max(0, (attrs.cha?.base ?? metaBase.cha ?? 1) - (metaBase.cha ?? 1));
    const edgSpent = Math.max(0, (attrs.edg?.base ?? metaBase.edg ?? 1) - (metaBase.edg ?? 1));

    const attrPointsSpent = strSpent + agiSpent + wilSpent + logSpent + chaSpent + edgSpent;
    const attrPointsMax = gameLevel.attrPoints;

    // 2. Perícias: pontos gastos nos níveis de perícia
    const armorRating = Number(charData?.condition?.armorRating) || 0;
    const armorSkillMod = (armorRating === 6) ? 1 : ((armorRating === 12) ? -1 : 0);

    const skills = Array.isArray(charData?.skills) ? charData.skills : [];
    let skillPointsSpent = 0;
    skills.forEach(s => {
      skillPointsSpent += Math.max(0, Number(s.rating) || 0);
    });
    const skillPointsMax = Math.max(1, gameLevel.skillPoints + (metaBonus.skillPoints || 0) + armorSkillMod);

    // 3. Shadow Amps: soma dos níveis (+2 se Desperto ou Emergido)
    const amps = Array.isArray(charData?.shadowAmps) ? charData.shadowAmps : [];
    let ampPointsSpent = 0;
    amps.forEach(a => {
      ampPointsSpent += Math.max(1, Number(a.level) || 1);
    });
    const awakenedType = charData?.character?.awakenedType || "";
    if (awakenedType === "awakened" || awakenedType === "emerged" || awakenedType === "awakened_mage" || awakenedType === "awakened_adept" || awakenedType === "emerged_techno") {
      ampPointsSpent += 2;
    }
    const ampPointsMax = gameLevel.ampPoints;

    // Pontos restantes de amps viram Trunfo
    const leftoverAmps = Math.max(0, ampPointsMax - ampPointsSpent);

    const specsCount = skills.filter(s => s.spec && s.spec.trim()).length;

    return {
      gameLevel,
      attrPointsSpent,
      attrPointsMax,
      skillPointsSpent,
      skillPointsMax,
      armorSkillMod,
      ampPointsSpent,
      ampPointsMax,
      leftoverAmps,
      skillsCount: skills.length,
      skillsCountMax: 5, // Começa com até 5 perícias
      specsCount,
      specsCountMax: 1, // Começa com 1 especialização
      weaponsCount: (charData?.weapons || []).length,
      weaponsCountMax: gameLevel.weapons || 2,
      contactsCount: (charData?.contacts || []).length,
      contactsCountMax: gameLevel.contacts || 2
    };
  }

  // Resumo de todos os cálculos derivados
  function calculateDerivedStats(charData) {
    const essence = calculateEssence(charData);
    const essencePenalty = calculateEssencePenalty(essence.remaining);
    const physMax = calculatePhysicalTrackMax(charData);
    const stunMax = calculateStunTrackMax(charData);
    const armorMax = calculateArmorTrackMax(charData);
    const woundPenalty = calculateWoundPenalty(charData);
    const defense = calculateDefensePool(charData);
    const perception = calculatePerceptionPool(charData);
    const mentalDefense = calculateMentalDefensePool(charData);
    const matrixDefense = calculateMatrixDefensePool(charData);
    const creationPoints = calculateCreationPointsSpent(charData);

    return {
      essence,
      essencePenalty,
      physMax,
      stunMax,
      armorMax,
      woundPenalty,
      defense,
      perception,
      mentalDefense,
      matrixDefense,
      creationPoints
    };
  }

  // Cálculos de Veículos e Drones conforme o livro de regras de Shadowrun: Anarchy

  // Reserva de dados para Pilotagem de Veículo ou Drone (Agilidade + Pilotar + RV - ferimentos)
  function calculateVehiclePilotingPool(charData, vehicle) {
    if (!vehicle) {
      return {
        total: 0,
        rawTotal: 0,
        skillName: "Pilotar",
        skillRating: 0,
        hasSpec: false,
        specName: "",
        specActive: false,
        specBonus: 0,
        agi: 0,
        rvBonus: 0,
        wounds: 0
      };
    }

    const agi = getAttributeTotal(charData, "agi");
    const wounds = calculateWoundPenalty(charData);
    const isRv = vehicle.pilotMode === "rv";
    const rvBonus = isRv ? 1 : 0;

    // Identifica se usa Pilotar (Outros) para aéreos/aquáticos ou Pilotar (Terrestres)
    const isOther = vehicle.handlingSkill === "pilot_other" ||
      (vehicle.category && (vehicle.category.toLowerCase().includes("aéreo") || vehicle.category.toLowerCase().includes("aquático") || vehicle.category.toLowerCase().includes("outros")));

    const targetSkillName = isOther ? "Pilotar (Outros)" : "Pilotar (Terrestres)";
    const skills = Array.isArray(charData?.skills) ? charData.skills : [];
    const foundSkill = skills.find(s => s.name === targetSkillName || s.name.toLowerCase().includes(isOther ? "outros" : "terrestres"));

    const skillRating = foundSkill ? (Number(foundSkill.rating) || 0) : 0;
    const hasSpec = hasSkillSpecialization(foundSkill);
    const specActive = isSkillSpecActive(foundSkill);
    const specBonus = specActive ? 2 : 0;

    const rawTotal = agi + skillRating + specBonus + rvBonus + wounds;
    const total = Math.max(0, rawTotal);

    return {
      skillName: targetSkillName,
      skillRating,
      hasSpec,
      specName: hasSpec ? foundSkill.spec.trim() : "",
      specActive,
      specBonus,
      agi,
      rvBonus,
      wounds,
      rawTotal,
      total
    };
  }

  // Defesa do Veículo (Agilidade + Lógica do piloto, +1D se fuseado em RV)
  function calculateVehicleDefensePool(charData, vehicle) {
    const agi = getAttributeTotal(charData, "agi");
    const log = getAttributeTotal(charData, "log");
    const wounds = calculateWoundPenalty(charData);
    const isRv = vehicle?.pilotMode === "rv";
    const rvBonus = isRv ? 1 : 0;

    const total = Math.max(0, agi + log + rvBonus + wounds);

    return {
      agi,
      log,
      rvBonus,
      wounds,
      total
    };
  }

  // Disparo de Armas Embarcadas em Veículo ou Drone (Agilidade + Armas de Veículo, +1D se em RV)
  function calculateVehicleWeaponPool(charData, vehicle) {
    const agi = getAttributeTotal(charData, "agi");
    const wounds = calculateWoundPenalty(charData);
    const isRv = vehicle?.pilotMode === "rv";
    const rvBonus = isRv ? 1 : 0;

    const skills = Array.isArray(charData?.skills) ? charData.skills : [];
    const foundSkill = skills.find(s => s.name === "Armas de Veículo" || s.name.toLowerCase().includes("veículo"));

    const skillRating = foundSkill ? (Number(foundSkill.rating) || 0) : 0;
    const hasSpec = hasSkillSpecialization(foundSkill);
    const specActive = isSkillSpecActive(foundSkill);
    const specBonus = specActive ? 2 : 0;

    const rawTotal = agi + skillRating + specBonus + rvBonus + wounds;
    const total = Math.max(0, rawTotal);

    return {
      skillName: "Armas de Veículo",
      skillRating,
      hasSpec,
      specName: hasSpec ? foundSkill.spec.trim() : "",
      specActive,
      specBonus,
      agi,
      rvBonus,
      wounds,
      rawTotal,
      total
    };
  }

  // Reparo Técnico de Veículo ou Drone (Lógica + Engenharia)
  function calculateVehicleRepairPool(charData) {
    const log = getAttributeTotal(charData, "log");
    const wounds = calculateWoundPenalty(charData);

    const skills = Array.isArray(charData?.skills) ? charData.skills : [];
    const foundSkill = skills.find(s => s.name === "Engenharia" || s.name.toLowerCase().includes("engenharia"));

    const skillRating = foundSkill ? (Number(foundSkill.rating) || 0) : 0;
    const hasSpec = hasSkillSpecialization(foundSkill);
    const specActive = isSkillSpecActive(foundSkill);
    const specBonus = specActive ? 2 : 0;

    const rawTotal = log + skillRating + specBonus + wounds;
    const total = Math.max(0, rawTotal);

    return {
      skillName: "Engenharia",
      skillRating,
      hasSpec,
      specName: hasSpec ? foundSkill.spec.trim() : "",
      specActive,
      specBonus,
      log,
      wounds,
      rawTotal,
      total
    };
  }

  // --- Rolador de dados D6 ---
  // Rolador de dados d6 para Shadowrun: Anarchy

  function rollDie() {
    return Math.floor(Math.random() * 6) + 1;
  }

  function rollD6Pool(poolSize, options = {}) {
    const { useAnarchyDie = true, useEdgePreRoll = false } = options;
    const basePool = Math.max(1, Math.floor(poolSize));
    const dice = [];
    let onesCount = 0;
    let hits = 0;
    let anarchyDieResult = null;

    // O Dado de Falha é um dado extra somado à rolagem
    if (useAnarchyDie) {
      const val = rollDie();
      const isHit = useEdgePreRoll ? (val >= 4) : (val >= 5);
      const isOne = val === 1;

      const anarchyDieObj = {
        value: val,
        isHit,
        isOne,
        isAnarchyDie: true,
        rerolled: false
      };

      anarchyDieResult = anarchyDieObj;
      dice.push(anarchyDieObj);
      if (isHit) hits++;
      if (isOne) onesCount++;
    }

    // Dados da reserva do jogador (basePool) + 1 dado extra se rolar com Trunfo
    const standardDiceCount = basePool + (useEdgePreRoll ? 1 : 0);
    for (let i = 0; i < standardDiceCount; i++) {
      const val = rollDie();
      const isHit = useEdgePreRoll ? (val >= 4) : (val >= 5);
      const isOne = val === 1;
      const isEdgeBonusDie = useEdgePreRoll && (i === standardDiceCount - 1);

      const dieObj = {
        value: val,
        isHit,
        isOne,
        isAnarchyDie: false,
        isEdgeBonusDie,
        rerolled: false
      };

      dice.push(dieObj);
      if (isHit) hits++;
      if (isOne) onesCount++;
    }

    // Verificação de falhas e brechas exclusivamente no Dado de Falha (1 = Falha, 5 ou 6 = Brecha)
    const isAnarchyGlitch = useAnarchyDie && anarchyDieResult?.value === 1;
    const isAnarchyExploit = useAnarchyDie && (anarchyDieResult?.value >= 5);
    const isGlitch = isAnarchyGlitch;

    let glitchStatus = "none";
    if (isGlitch) glitchStatus = "glitch";
    else if (isAnarchyExploit) glitchStatus = "exploit";

    return {
      poolSize: dice.length,
      originalPool: poolSize,
      dice,
      hits,
      onesCount,
      glitchStatus,
      isGlitch,
      isAnarchyGlitch,
      isAnarchyExploit,
      useAnarchyDie,
      useEdgePreRoll,
      timestamp: new Date().toLocaleTimeString()
    };
  }

  function recalculateRollStats(dice, options = {}) {
    const { useAnarchyDie = true, useEdgePreRoll = false } = options;
    let onesCount = 0;
    let hits = 0;
    let anarchyDieResult = null;

    for (let i = 0; i < dice.length; i++) {
      const d = dice[i];
      d.isHit = useEdgePreRoll ? (d.value >= 4) : (d.value >= 5);
      d.isOne = d.value === 1;
      if (d.isAnarchyDie) {
        anarchyDieResult = d;
      }
      if (d.isHit) hits++;
      if (d.isOne) onesCount++;
    }

    const isAnarchyGlitch = useAnarchyDie && anarchyDieResult?.value === 1;
    const isAnarchyExploit = useAnarchyDie && (anarchyDieResult?.value >= 5);
    const isGlitch = isAnarchyGlitch;

    let glitchStatus = "none";
    if (isGlitch) glitchStatus = "glitch";
    else if (isAnarchyExploit) glitchStatus = "exploit";

    return {
      poolSize: dice.length,
      dice,
      hits,
      onesCount,
      glitchStatus,
      isGlitch,
      isAnarchyGlitch,
      isAnarchyExploit,
      useAnarchyDie,
      useEdgePreRoll,
      timestamp: new Date().toLocaleTimeString()
    };
  }

  // Re-rola os dados que não deram acerto usando Trunfo
  function rerollFailedDice(currentRoll) {
    if (!currentRoll || !Array.isArray(currentRoll.dice)) return currentRoll;

    const newDice = currentRoll.dice.map(die => {
      if (!die.isHit) {
        const newVal = rollDie();
        const isHit = currentRoll.useEdgePreRoll ? (newVal >= 4) : (newVal >= 5);
        return {
          ...die,
          value: newVal,
          isHit,
          isOne: newVal === 1,
          rerolled: true
        };
      }
      return { ...die };
    });

    return recalculateRollStats(newDice, {
      useAnarchyDie: currentRoll.useAnarchyDie,
      useEdgePreRoll: currentRoll.useEdgePreRoll
    });
  }



  // --- Cliente Nuvem (Supabase) ---
  // Camada de nuvem, autenticação, sincronização, campanhas e rolagens (Supabase)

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

  function isCloudConfigured() {
    return Boolean(
      SUPABASE_URL &&
      SUPABASE_PUBLISHABLE_KEY &&
      typeof window !== "undefined" &&
      window.supabase &&
      typeof window.supabase.createClient === "function"
    );
  }

  function getSupabaseClient() {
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

  function getCloudAuthState() {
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

  function onCloudAuthChange(cb) {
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

  async function ensureCloudProfile(optionalDisplayName = null) {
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

  async function initCloudAuth() {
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

  async function signInCloud(email, password) {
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

  async function signUpCloud(email, password, displayName) {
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

  async function sendCloudPasswordReset(email) {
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

  async function signOutCloud() {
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

  async function updateCloudDisplayName(newName) {
    const sb = getSupabaseClient();
    if (!sb || !currentUser) throw new Error("Faça login para atualizar seu apelido.");
    const profile = await ensureCloudProfile(newName);
    notifyAuthSubscribers("PROFILE_UPDATED");
    return profile;
  }

  // Converte uma ficha local em payload SQL garantindo UUID válido
  function prepareCharacterForCloud(charData, legacyIdOverride = null) {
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

  function hydrateCloudCharacterRow(row) {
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

  async function fetchCloudCharacters() {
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

  async function upsertCloudCharacter(charData, options = {}) {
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

  async function deleteCloudCharacter(charId) {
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

  async function migrateLegacyLocalCharacters(localChars = []) {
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
  async function createCloudCampaign(name, description = "") {
    const sb = getSupabaseClient();
    if (!sb || !currentUser) throw new Error("Faça login para criar uma campanha.");
    const { data, error } = await sb.rpc("create_campaign", {
      p_name: name,
      p_description: description
    });
    if (error) throw error;
    return data;
  }

  async function fetchMyCampaigns() {
    const sb = getSupabaseClient();
    if (!sb || !currentUser) return [];
    const { data, error } = await sb.rpc("get_my_campaigns");
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function regenerateCloudCampaignInvite(campaignId) {
    const sb = getSupabaseClient();
    if (!sb || !currentUser) throw new Error("Login necessário.");
    const { data, error } = await sb.rpc("regenerate_campaign_invite", {
      p_campaign_id: campaignId
    });
    if (error) throw error;
    return data;
  }

  async function lookupCloudCampaignInvite(inviteCode) {
    const sb = getSupabaseClient();
    if (!sb || !currentUser) throw new Error("Faça login para visualizar este convite.");
    const { data, error } = await sb.rpc("lookup_campaign_invite", {
      p_invite_code: inviteCode
    });
    if (error) throw error;
    return Array.isArray(data) ? (data[0] || null) : data;
  }

  async function joinCloudCampaignByCode(inviteCode, characterId = null) {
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

  async function updateCloudMemberCharacter(campaignId, characterId) {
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

  async function leaveCloudCampaign(campaignId) {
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

  async function removeCloudCampaignPlayer(campaignId, memberUserId) {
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

  async function deleteCloudCampaign(campaignId) {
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

  async function fetchCampaignGmRoster(campaignId) {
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
  function mapServerRollToLocal(row) {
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

  async function performServerDiceRoll(params = {}) {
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

  async function rerollServerDiceWithEdge(parentRollId) {
    const sb = getSupabaseClient();
    if (!sb || !currentUser || !isValidUuid(parentRollId)) return null;

    const { data, error } = await sb.rpc("reroll_dice_with_edge", {
      p_parent_roll_id: parentRollId
    });
    if (error) throw error;
    return mapServerRollToLocal(data);
  }

  async function fetchCampaignDiceRolls(campaignId, limit = 40) {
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
  function subscribeCampaignRealtime(campaignId, handlers = {}) {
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

  function subscribeUserCharactersRealtime(onCharacterUpdate) {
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

  function unsubscribeRealtimeChannel(channel) {
    const sb = getSupabaseClient();
    if (sb && channel) {
      try {
        sb.removeChannel(channel);
      } catch {}
    }
  }

  // --- Persistência local e nuvem ---
  // Gerenciamento de salvamento local e lista de fichas no navegador e desktop (%APPDATA%)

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

  function isCloudSessionActive() {
    return Boolean(cloudSessionUserId && Array.isArray(cloudSessionRoster));
  }

  function getCloudCacheKey(userId) {
    return `sra_cloud_cache_${userId}`;
  }

  function getCloudActiveIdKey(userId) {
    return `sra_cloud_active_${userId}`;
  }

  function getCachedCloudRoster(userId) {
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

  function setCloudRosterSession(userId, roster) {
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

  function clearCloudRosterSession() {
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

  function getUnmigratedGuestCharacters(userId) {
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

  function markGuestMigrationHandled(userId) {
    if (!userId) return;
    try {
      getWebStore()?.setItem(`sra_guest_migrated_${userId}`, "done");
    } catch {}
  }

  // Atualiza o cache em memória a partir do disco no Desktop (ex: após restaurar backup)
  async function reloadRosterFromDesktop() {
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
  function loadRoster() {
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
  function saveRoster(roster, options = {}) {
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
  function getActiveCharacterId() {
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
  function setActiveCharacterId(id) {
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
  function loadCharacter() {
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
  function saveCharacter(charData, options = {}) {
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
  function createCharacterInRoster(nameOrAlias) {
    const newChar = createDefaultCharacter(nameOrAlias || "Novo Runner");
    const roster = loadRoster();
    roster.push(newChar);
    saveRoster(roster);
    setActiveCharacterId(newChar.id);
    saveCharacter(newChar);
    return newChar;
  }

  // Duplica uma ficha existente com um novo ID
  function duplicateCharacterInRoster(charId) {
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
  function deleteCharacterFromRoster(charId) {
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
  function backupCharacter(charData) {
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
  function clearLocalData() {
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
  function hasSavedData() {
    try {
      const store = getWebStore();
      return !!(store?.getItem(STORAGE_ROSTER_KEY) || store?.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  }

  // Carrega o tema salvo do armazenamento autorizado ou do Desktop
  function loadSavedTheme() {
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
  function saveThemeSetting(themeId, customHex = null) {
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

  // --- Importação e exportação ---
  // Importação e exportação de fichas em formato JSON

  // Valida se o objeto importado é uma ficha compatível
  function validateCharacterData(data) {
    const errors = [];

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { valid: false, errors: ["O arquivo JSON não contém um objeto de dados válido."] };
    }

    // Verifica versão do esquema
    if (typeof data.version !== "number") {
      errors.push("Campo obrigatório 'version' ausente ou inválido.");
    }

    // Verifica campos de identidade
    if (!data.character || typeof data.character !== "object") {
      errors.push("Estrutura 'character' ausente ou corrompida.");
    }

    // Verifica campos de atributos
    if (!data.attributes || typeof data.attributes !== "object") {
      errors.push("Estrutura 'attributes' ausente ou corrompida.");
    }

    // Verifica listas de dados
    const expectedArrays = ["skills", "shadowAmps", "qualities", "weapons", "gear", "contacts"];
    for (const arrKey of expectedArrays) {
      if (data[arrKey] && !Array.isArray(data[arrKey])) {
        errors.push(`O campo '${arrKey}' deve ser uma lista (array).`);
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  // Ajusta dados caso venham de versões antigas
  function migrateCharacterData(rawData) {
    const defaultTemplate = createDefaultCharacter();
    const currentVersion = rawData.version || 1;

    // Clona o objeto
    const migrated = JSON.parse(JSON.stringify(rawData));

    // Garante identificador do sistema
    migrated.system = migrated.system || SYSTEM_NAME;

    // Preenche campos ausentes com valores padrão
    migrated.character = {
      ...defaultTemplate.character,
      ...(migrated.character || {})
    };

    migrated.attributes = {
      ...defaultTemplate.attributes,
      ...(migrated.attributes || {})
    };

    for (const key of ["str", "agi", "wil", "log", "cha", "edg"]) {
      if (!migrated.attributes[key]) {
        migrated.attributes[key] = { base: 1, mod: 0 };
      } else {
        migrated.attributes[key].base = Number(migrated.attributes[key].base) || 1;
        migrated.attributes[key].mod = Number(migrated.attributes[key].mod) || 0;
      }
    }

    migrated.condition = {
      ...defaultTemplate.condition,
      ...(migrated.condition || {})
    };

    // Lances e disposições
    migrated.cues = Array.isArray(migrated.cues) ? migrated.cues : defaultTemplate.cues;
    migrated.dispositions = Array.isArray(migrated.dispositions) ? migrated.dispositions : defaultTemplate.dispositions;

    migrated.skills = Array.isArray(migrated.skills) ? migrated.skills : defaultTemplate.skills;
    normalizeCharacterSkills(migrated);
    migrated.knowledgeSkills = Array.isArray(migrated.knowledgeSkills) ? migrated.knowledgeSkills : [];
    migrated.shadowAmps = Array.isArray(migrated.shadowAmps) ? migrated.shadowAmps : defaultTemplate.shadowAmps;
    migrated.qualities = Array.isArray(migrated.qualities) ? migrated.qualities : [];
    migrated.weapons = Array.isArray(migrated.weapons) ? migrated.weapons : [];
    migrated.armor = Array.isArray(migrated.armor) ? migrated.armor : [];
    migrated.gear = Array.isArray(migrated.gear) ? migrated.gear : [];
    migrated.contacts = Array.isArray(migrated.contacts) ? migrated.contacts : [];
    migrated.vehicles = Array.isArray(migrated.vehicles) ? migrated.vehicles : [];
    migrated.notes = typeof migrated.notes === "string" ? migrated.notes : "";

    migrated.version = SCHEMA_VERSION;

    return migrated;
  }

  // Inicia o download do arquivo JSON no navegador
  function exportCharacterToFile(charData) {
    try {
      const charName = charData?.character?.alias || charData?.character?.name || "anarchy-runner";
      const safeFilename = charName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");

      const filename = `${safeFilename || "runner"}.json`;
      const jsonString = JSON.stringify(charData, null, 2);
      const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      return { success: true, filename };
    } catch (err) {
      console.error("Export failed:", err);
      return { success: false, error: err.message };
    }
  }

  // Lê o arquivo JSON selecionado pelo usuário
  function readJsonFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        return reject(new Error("Nenhum arquivo selecionado."));
      }

      if (!file.name.endsWith(".json") && file.type !== "application/json") {
        return reject(new Error("Formato inválido. Por favor selecione um arquivo '.json'."));
      }

      const reader = new FileReader();

      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          const validation = validateCharacterData(parsed);

          if (!validation.valid) {
            return reject(new Error("Arquivo JSON incompatível com a ficha:\n" + validation.errors.join("\n")));
          }

          const migrated = migrateCharacterData(parsed);
          resolve(migrated);
        } catch (err) {
          reject(new Error("Erro ao interpretar arquivo JSON. Verifique se o arquivo está corrompido: " + err.message));
        }
      };

      reader.onerror = () => {
        reject(new Error("Erro ao ler arquivo no navegador."));
      };

      reader.readAsText(file, "UTF-8");
    });
  }

  // --- Estado da aplicação ---
  // Gerenciamento de estado da aplicação e salvamento automático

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

  const store = new CharacterStore();
  if (typeof window !== "undefined") {
    window.SRA_STORE = store;
    window.SRA_STATE = store;
  }

  // --- Campanhas e Mestre ---
  // Gerenciamento de campanhas, links de convite, painel do Mestre e feed em tempo real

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

  function extractInviteCode(rawInput) {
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

  function buildCampaignInviteLink(inviteCode) {
    const code = String(inviteCode || "").trim().toUpperCase();
    if (!code) return "";
    let base = APP_WEB_URL;
    if (typeof window !== "undefined" && window.location && window.location.protocol && window.location.protocol.startsWith("http")) {
      base = window.location.origin + window.location.pathname;
    }
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}campanha=${encodeURIComponent(code)}`;
  }

  function captureInviteFromUrl() {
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

  function getPendingInviteCode() {
    return pendingInviteCode;
  }

  function clearPendingInviteCode() {
    pendingInviteCode = null;
    try {
      sessionStorage.removeItem("sra_pending_invite_code");
    } catch {}
  }

  function onCampaignStateChange(cb) {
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

  function setRemoteCharacterHandler(cb) {
    onRemoteCharCallback = cb;
  }

  function getCampaignStateSnapshot() {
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

  function getActiveCampaignForRoll(characterId) {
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

  function resetCampaignState() {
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

  function prependCampaignRoll(roll) {
    if (!roll || !roll.id) return;
    if (roll.campaignId && roll.campaignId !== selectedCampaignId) return;
    if (campaignRolls.some(r => r.id === roll.id)) return;
    campaignRolls = [roll, ...campaignRolls].slice(0, 50);
    notifyCampaignChange("new_roll");
  }

  async function refreshCampaignData(options = {}) {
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

  async function selectCampaign(campaignId) {
    selectedCampaignId = campaignId || null;
    await syncSelectedCampaignLive(selectedCampaignId);
    notifyCampaignChange("select");
    return getCampaignStateSnapshot();
  }

  async function createCampaignAndSelect(name, description = "") {
    const camp = await createCloudCampaign(name, description);
    await refreshCampaignData({ selectId: camp.id });
    return camp;
  }

  async function regenerateInviteForCampaign(campaignId) {
    const code = await regenerateCloudCampaignInvite(campaignId);
    await refreshCampaignData({ keepSelection: true });
    return code;
  }

  async function previewInviteByCode(rawInput) {
    const code = extractInviteCode(rawInput);
    if (!code) throw new Error("Informe um link ou código de convite válido.");
    const preview = await lookupCloudCampaignInvite(code);
    if (!preview) throw new Error("Campanha não encontrada ou convite expirado.");
    return { ...preview, invite_code: code };
  }

  async function acceptCampaignInvite(inviteCode, characterId) {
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

  async function changeMyCampaignCharacter(campaignId, characterId) {
    await updateCloudMemberCharacter(campaignId, characterId);
    await refreshCampaignData({ keepSelection: true });
  }

  async function leaveSelectedCampaign(campaignId) {
    await leaveCloudCampaign(campaignId);
    await refreshCampaignData({ keepSelection: false });
  }

  async function removePlayerFromSelectedCampaign(campaignId, memberUserId) {
    await removeCloudCampaignPlayer(campaignId, memberUserId);
    await refreshCampaignData({ keepSelection: true });
  }

  async function deleteSelectedCampaign(campaignId) {
    await deleteCloudCampaign(campaignId);
    await refreshCampaignData({ keepSelection: false });
  }

  function updateLocalGmRosterEntry(charData) {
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

  // --- Renderização da interface ---
  // Renderização e atualização da interface do terminal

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

  function showToast(message, type = "info") {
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

  function playTacticalSound(type) {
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

  function openModalWithFocus(modalEl, initialFocusSelector = null) {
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

  function closeModalWithFocus(modalEl) {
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

  function cancelActiveSystemDialog() {
    const modal = document.getElementById("modal-system-dialog");
    if (!modal?.classList.contains("active")) return false;
    const mode = modal.getAttribute("data-mode") || "confirm";
    resolveActiveDialog(mode === "prompt" ? null : false);
    return true;
  }

  function openDialogModal(options = {}) {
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

  function initDiceModalListeners() {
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
  function openDiceModal(options = {}) {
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

  function closeDiceModal() {
    const modal = document.getElementById("modal-dice-roller");
    if (modal) closeModalWithFocus(modal);
  }

  // Executa a rolagem com animação dos dados (autoritativa no servidor quando conectado)
  async function executeModalRoll() {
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
  function renderSheetsModal(roster = [], activeId = "") {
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
  function renderApp(char, derived, eventMeta = {}) {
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
  function syncCyberSelect(selectEl) {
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
  function initCyberSelects() {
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

  function renderArmorSelectorModal(char) {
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
  function renderVehiclesTab(char, derived) {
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
  function applyTheme(themeId, customHex = null) {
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
  function renderThemeModal(activeThemeId, activeCustomHex = null) {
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
  function updateThemeIndicators(activeThemeId, activeCustomHex = null) {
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
  function openThemeModal(activeThemeId, activeCustomHex) {
    const modal = document.getElementById("modal-theme-selector");
    if (!modal) return;
    renderThemeModal(activeThemeId, activeCustomHex);
    openModalWithFocus(modal, ".theme-preset-card.active");
  }

  // Fecha o modal de temas
  function closeThemeModal() {
    const modal = document.getElementById("modal-theme-selector");
    if (modal) closeModalWithFocus(modal);
  }

  // Estado interno da aba ativa no modal de autenticação
  let authModalTab = "login";

  // Sincroniza botão de conta no cabeçalho e banner de inspeção do Mestre
  function syncAccountAndInspectUi() {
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

  function syncPrivacyConsentUi(forceShow = false) {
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

  function hidePrivacyConsentBanner() {
    const banner = document.getElementById("privacy-consent-banner");
    if (banner) banner.classList.remove("active");
  }

  function setAuthModalFeedback(message = "", type = "info") {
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

  function setAuthModalTab(tab = "login") {
    authModalTab = (tab === "signup" || tab === "reset") ? tab : "login";
    setAuthModalFeedback("");
    renderAuthModal();
  }

  function getAuthModalTab() {
    return authModalTab;
  }

  function renderAuthModal() {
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

  function openAuthModal(initialTab = null) {
    if (initialTab === "login" || initialTab === "signup" || initialTab === "reset") {
      authModalTab = initialTab;
    }
    setAuthModalFeedback("");
    renderAuthModal();
    const modal = document.getElementById("modal-auth");
    if (modal) openModalWithFocus(modal, "#auth-input-email");
  }

  function closeAuthModal() {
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

  function renderCampaignsTab() {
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

  function openInviteModal(invitePreview) {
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

  function closeInviteModal() {
    const modal = document.getElementById("modal-campaign-invite");
    if (modal) closeModalWithFocus(modal);
  }


  // --- Controle de eventos e abas ---
  // Inicialização da aplicação, eventos, abas e modais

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



})();
