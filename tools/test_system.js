const fs = require("fs");
const path = require("path");
const os = require("os");
const vm = require("vm");

console.log("=== INICIANDO BATERIA DE TESTES DO SISTEMA DESKTOP ===");

// 1. Teste de Integridade dos Arquivos Estáticos
console.log("\n[TESTE 1] Verificação de integridade de arquivos estáticos...");
const requiredFiles = [
  "index.html",
  "manifest.json",
  "css/theme.css",
  "css/fonts.css",
  "css/animations.css",
  "css/layout.css",
  "css/components.css",
  "js/bundle.js",
  "icons/icon.svg",
  "icons/icon.png",
  "icons/icon.ico",
  "electron/main.js",
  "electron/preload.js",
  "electron/storage-service.js",
  "LICENSE.md",
  "THIRD-PARTY-NOTICES.md",
  "package.json"
];

for (const file of requiredFiles) {
  const fullPath = path.resolve(file);
  if (!fs.existsSync(fullPath)) {
    console.error(`ERRO: Arquivo obrigatório não encontrado: ${file}`);
    process.exit(1);
  }
  const size = fs.statSync(fullPath).size;
  if (size === 0) {
    console.error(`ERRO: Arquivo vazio: ${file}`);
    process.exit(1);
  }
  console.log(`  OK: ${file} (${size} bytes)`);
}

// 2. Teste de Sintaxe JS
console.log("\n[TESTE 2] Validação de sintaxe JavaScript...");
const jsFilesToValidate = [
  "electron/storage-service.js",
  "electron/preload.js",
  "electron/main.js",
  "js/bundle.js"
];

for (const file of jsFilesToValidate) {
  const fullPath = path.resolve(file);
  const code = fs.readFileSync(fullPath, "utf8");
  try {
    new vm.Script(code);
    console.log(`  OK: Sintaxe válida em ${file}`);
  } catch (err) {
    console.error(`ERRO de sintaxe em ${file}:`, err.message);
    process.exit(1);
  }
}

// 3. Teste Unitário do StorageService (Persistência, Atomicidade e Backups)
console.log("\n[TESTE 3] Teste unitário do StorageService...");
const StorageService = require("../electron/storage-service");

const testDir = path.join(os.tmpdir(), "sra_test_userdata_" + Date.now());
fs.mkdirSync(testDir, { recursive: true });

const mockApp = {
  getPath: (name) => {
    if (name === "userData") return testDir;
    return testDir;
  }
};

const storage = new StorageService(mockApp);

// Teste 3.1: Diretórios criados
if (!fs.existsSync(storage.dataDir) || !fs.existsSync(storage.charsDir) || !fs.existsSync(storage.backupsDir)) {
  console.error("ERRO: Diretórios de armazenamento não foram criados corretamente.");
  process.exit(1);
}
console.log("  OK: Diretórios criados em", storage.dataDir);

// Teste 3.2: Salvar personagem
const testChar = {
  id: "char_test_001",
  version: 1,
  character: {
    alias: "Kage-Test",
    name: "Kage Shiranui",
    metatype: "Elf",
    archetype: "Infiltrator"
  },
  attributes: {
    str: { base: 2, mod: 0 },
    agi: { base: 5, mod: 0 }
  }
};

const saveRes = storage.saveCharacter(testChar);
if (!saveRes.success) {
  console.error("ERRO ao salvar personagem:", saveRes);
  process.exit(1);
}
console.log("  OK: saveCharacter executado com sucesso.");

// Teste 3.3: Carregar Roster
const roster = storage.loadRoster();
if (!Array.isArray(roster) || roster.length !== 1 || roster[0].id !== "char_test_001") {
  console.error("ERRO ao carregar roster:", roster);
  process.exit(1);
}
console.log(`  OK: loadRoster retornou ${roster.length} personagem(ns) válido(s).`);

// Teste 3.4: Salvar Roster completo com múltiplos personagens
const testChar2 = {
  id: "char_test_002",
  version: 1,
  character: {
    alias: "Chrome-Samurai",
    name: "Hanz",
    metatype: "Ork",
    archetype: "Street Samurai"
  }
};

const saveRosterRes = storage.saveRoster([testChar, testChar2]);
if (!saveRosterRes.success || saveRosterRes.count !== 2) {
  console.error("ERRO ao salvar roster completo:", saveRosterRes);
  process.exit(1);
}
const updatedRoster = storage.loadRoster();
if (updatedRoster.length !== 2) {
  console.error("ERRO: Roster deveria ter 2 personagens, tem:", updatedRoster.length);
  process.exit(1);
}
console.log("  OK: saveRoster salvou múltiplos personagens com sucesso.");

// Teste 3.5: Auto-Backup
const backupRes = storage.createAutoBackup("unit-test");
if (!backupRes.success || !fs.existsSync(backupRes.path)) {
  console.error("ERRO ao gerar auto-backup:", backupRes);
  process.exit(1);
}
console.log("  OK: Auto-backup gerado com sucesso:", backupRes.filename);

// Teste 3.6: Exportar e Restaurar Backup completo
const exportPath = path.join(testDir, "exported-backup.json");
const exportRes = storage.exportFullBackup(exportPath);
if (!exportRes.success || !fs.existsSync(exportPath)) {
  console.error("ERRO ao exportar backup:", exportRes);
  process.exit(1);
}
console.log("  OK: exportFullBackup gerou arquivo em:", exportPath);

// Deletar um personagem para testar restauração
storage.deleteCharacter("char_test_002");
if (storage.loadRoster().length !== 1) {
  console.error("ERRO ao deletar personagem.");
  process.exit(1);
}
console.log("  OK: deleteCharacter funcionou perfeitamente.");

// Restaurar do arquivo exportado
const restoreRes = storage.restoreFullBackup(exportPath);
if (!restoreRes.success || restoreRes.count !== 2 || storage.loadRoster().length !== 2) {
  console.error("ERRO ao restaurar backup:", restoreRes);
  process.exit(1);
}
console.log("  OK: restoreFullBackup restaurou as 2 fichas com sucesso.");

// Teste 3.7: Settings
storage.saveSettings({ themeId: "crimson", themeCustomHex: "#ff0000" });
const loadedSettings = storage.loadSettings();
if (loadedSettings.themeId !== "crimson") {
  console.error("ERRO ao salvar/carregar settings:", loadedSettings);
  process.exit(1);
}
console.log("  OK: Settings gravadas e restauradas com sucesso.");

// Teste 4: Regras de Armadura (Shadowrun: Anarchy - Pág. 68)
console.log("\n[TESTE 4] Teste unitário das regras de armadura e ocultação de monitor...");
const constsPath = path.resolve("js/constants.js");
const constsCode = fs.readFileSync(constsPath, "utf8");
const rulesPath = path.resolve("js/rules.js");
const rulesCode = fs.readFileSync(rulesPath, "utf8");
// Wrapper para rodar em Node sem ES imports nativos
const rulesSandbox = {};
const constsCleaned = constsCode
  .replace(/import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?/g, "")
  .replace(/export\s+(function|const|let|var)\s+/g, "$1 ");
const rulesCleaned = rulesCode
  .replace(/import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?/g, "")
  .replace(/export\s+(function|const|let|var)\s+/g, "$1 ");
vm.runInNewContext(constsCleaned + "\n" + rulesCleaned + `
;this.calculateArmorTrackMax = calculateArmorTrackMax;
this.calculateCreationPointsSpent = calculateCreationPointsSpent;
this.createDefaultCharacter = createDefaultCharacter;
this.normalizeCharacterSkills = normalizeCharacterSkills;
this.hasSkillSpecialization = hasSkillSpecialization;
this.isSkillSpecActive = isSkillSpecActive;
this.calculateSkillDicePool = calculateSkillDicePool;
this.calculateVehiclePilotingPool = calculateVehiclePilotingPool;
this.calculateVehicleWeaponPool = calculateVehicleWeaponPool;
this.calculateVehicleRepairPool = calculateVehicleRepairPool;
`, rulesSandbox);

// 4.0: Personagem padrão inicia sem armadura (armorRating: 0)
const defaultChar = rulesSandbox.createDefaultCharacter();
if (defaultChar.condition.armorRating !== 0) {
  console.error(`ERRO: createDefaultCharacter deveria inicializar armorRating com 0, retornou: ${defaultChar.condition.armorRating}`);
  process.exit(1);
}
console.log("  OK: Ficha nova/padrão inicia vazia sem armadura (armorRating: 0).");

// 4.1: Personagem sem armadura (armorRating: 0) -> deve retornar 0
const unarmoredChar = { condition: { armorRating: 0 }, character: { metatype: "Human" } };
const maxUnarmored = rulesSandbox.calculateArmorTrackMax(unarmoredChar);
if (maxUnarmored !== 0) {
  console.error(`ERRO: calculateArmorTrackMax para armorRating 0 deveria ser 0, retornou: ${maxUnarmored}`);
  process.exit(1);
}
console.log("  OK: Personagem sem armadura (armorRating 0) resulta em 0 caixas no monitor.");

// 4.2: Personagem com armadura leve (armorRating: 6) -> 6 caixas
const lightArmorChar = { condition: { armorRating: 6 }, character: { metatype: "Human" } };
const maxLight = rulesSandbox.calculateArmorTrackMax(lightArmorChar);
if (maxLight !== 6) {
  console.error(`ERRO: calculateArmorTrackMax para armorRating 6 deveria ser 6, retornou: ${maxLight}`);
  process.exit(1);
}
console.log("  OK: Armadura leve (6) resulta em 6 caixas.");

// 4.3: Troll com armadura padrão (armorRating: 9) -> 9 + 3 = 12 caixas
const trollChar = { condition: { armorRating: 9 }, character: { metatype: "Troll" } };
const maxTroll = rulesSandbox.calculateArmorTrackMax(trollChar);
if (maxTroll !== 12) {
  console.error(`ERRO: Troll com armadura 9 deveria ter 12 caixas, retornou: ${maxTroll}`);
  process.exit(1);
}
console.log("  OK: Troll com armadura 9 recebe +3 caixas de armadura natural (total: 12).");

// 4.4: Modificadores de perícia na criação de personagem
const charArm6 = { condition: { armorRating: 6 }, character: { metatype: "Human", level: "street_runner" }, skills: [] };
const pts6 = rulesSandbox.calculateCreationPointsSpent(charArm6);
if (pts6.armorSkillMod !== 1) {
  console.error(`ERRO: Armadura 6 deveria conceder +1 ponto de perícia, retornou: ${pts6.armorSkillMod}`);
  process.exit(1);
}
console.log("  OK: Armadura de classificação 6 concede +1 ponto de perícia.");

const charArm12 = { condition: { armorRating: 12 }, character: { metatype: "Human", level: "street_runner" }, skills: [] };
const pts12 = rulesSandbox.calculateCreationPointsSpent(charArm12);
if (pts12.armorSkillMod !== -1) {
  console.error(`ERRO: Armadura 12 deveria impor -1 ponto de perícia, retornou: ${pts12.armorSkillMod}`);
  process.exit(1);
}
console.log("  OK: Armadura pesada de classificação 12 impõe penalidade de -1 ponto de perícia.");

const charArm0 = { condition: { armorRating: 0 }, character: { metatype: "Human", level: "street_runner" }, skills: [] };
const pts0 = rulesSandbox.calculateCreationPointsSpent(charArm0);
if (pts0.armorSkillMod !== 0) {
  console.error(`ERRO: Sem armadura (0) não deveria alterar pontos de perícia, retornou: ${pts0.armorSkillMod}`);
  process.exit(1);
}
console.log("  OK: Personagem sem armadura (0) possui modificador neutro (0) de perícia.");

// 5. Teste de Persistência e Não-Regressão de Nomes Editados (F5 / Normalização)
console.log("\n[TESTE 5] Teste de persistência de nomes editados (F5 / Normalização)...");
const testPersistChar = {
  id: "char_persist_test",
  character: {
    alias: "Ghost Runner",
    name: "Zero"
  },
  vehicles: [
    {
      id: "veh_1",
      name: "Drone de Vigilância Ares",
      type: "drone",
      category: "Aéreo / Reconhecimento",
      armorRating: 8,
      armorDamage: 2,
      weapons: [
        {
          name: "Metralhadora Leve Ingram",
          damage: "8F",
          range: "Perto OK, Afastado OK, Distante -2"
        }
      ]
    }
  ],
  weapons: [
    {
      name: "Ares Alpha Personalizada",
      damage: "8F",
      range: "Perto OK, Afastado OK, Distante -2"
    }
  ],
  contacts: [
    {
      name: "Dr. Raven",
      role: "Street Doc",
      notes: "Clínica clandestina em Redmond"
    }
  ]
};

const normChar = rulesSandbox.normalizeCharacterSkills(testPersistChar);
if (normChar.vehicles[0].name !== "Drone de Vigilância Ares") {
  console.error(`ERRO: Nome do veículo foi apagado ou alterado na normalização: '${normChar.vehicles[0].name}'`);
  process.exit(1);
}
console.log("  OK: Nome do veículo editado é preservado na normalização.");

if (normChar.vehicles[0].weapons[0].name !== "Metralhadora Leve Ingram") {
  console.error(`ERRO: Nome da arma montada no veículo foi apagado: '${normChar.vehicles[0].weapons[0].name}'`);
  process.exit(1);
}
console.log("  OK: Nome da arma montada no veículo é preservado na normalização.");

if (normChar.weapons[0].name !== "Ares Alpha Personalizada" || normChar.weapons[0].damage !== "8F") {
  console.error(`ERRO: Arma personalizada foi corrompida na normalização:`, normChar.weapons[0]);
  process.exit(1);
}
console.log("  OK: Arma e dano personalizados são preservados na normalização.");

if (normChar.contacts[0].name !== "Dr. Raven" || normChar.contacts[0].role !== "Street Doc") {
  console.error(`ERRO: Contato foi corrompido na normalização:`, normChar.contacts[0]);
  process.exit(1);
}
console.log("  OK: Contato editado é preservado na normalização.");

// 6. Teste de Ativação/Desativação de Especialização em Perícias e Veículos
console.log("\n[TESTE 6] Teste unitário de ativação/desativação de especialização (+2d6)...");
const specChar = {
  attributes: {
    agi: { base: 4, mod: 0 },
    log: { base: 3, mod: 0 }
  },
  condition: { physicalDamage: 0, stunDamage: 0 },
  skills: [
    { id: "sk_firearms", name: "Armas de Fogo", attr: "agi", rating: 3, spec: "Pistolas", specActive: true },
    { id: "sk_pilot", name: "Pilotar (Terrestres)", attr: "agi", rating: 2, spec: "Motos", specActive: false },
    { id: "sk_gunnery", name: "Armas de Veículo", attr: "agi", rating: 2, spec: "Torretas", specActive: false },
    { id: "sk_eng", name: "Engenharia", attr: "log", rating: 2, spec: "   " }
  ]
};

// 6.1 Especialização ativa (+2d6)
const poolActive = rulesSandbox.calculateSkillDicePool(specChar, specChar.skills[0]);
if (poolActive !== 9) {
  console.error(`ERRO: Reserva com especialização ativa deveria ser 9, retornou: ${poolActive}`);
  process.exit(1);
}
console.log("  OK: Perícia com especialização ativa soma +2d6 (4 + 3 + 2 = 9).");

// 6.2 Desativando especialização via specActive: false
specChar.skills[0].specActive = false;
const poolDisabled = rulesSandbox.calculateSkillDicePool(specChar, specChar.skills[0]);
if (poolDisabled !== 7) {
  console.error(`ERRO: Reserva com especialização desativada deveria ser 7, retornou: ${poolDisabled}`);
  process.exit(1);
}
console.log("  OK: Perícia com especialização desativada remove o bônus (4 + 3 = 7).");

// 6.3 Override explícito no parâmetro useSpecialization
const poolForcedOn = rulesSandbox.calculateSkillDicePool(specChar, specChar.skills[0], true);
const poolForcedOff = rulesSandbox.calculateSkillDicePool(specChar, { ...specChar.skills[0], specActive: true }, false);
if (poolForcedOn !== 9 || poolForcedOff !== 7) {
  console.error(`ERRO: Override explícito falhou (forcedOn=${poolForcedOn}, forcedOff=${poolForcedOff})`);
  process.exit(1);
}
console.log("  OK: Override explícito de especialização funciona nos dois sentidos.");

// 6.4 Especialização só com espaços não concede bônus
const poolBlankSpec = rulesSandbox.calculateSkillDicePool(specChar, specChar.skills[3], true);
if (poolBlankSpec !== 5 || rulesSandbox.hasSkillSpecialization(specChar.skills[3])) {
  console.error(`ERRO: Especialização vazia/espaços não deveria somar bônus, retornou: ${poolBlankSpec}`);
  process.exit(1);
}
console.log("  OK: Especialização vazia/espaços não soma +2d6.");

// 6.5 Cálculos de veículos respeitam specActive
const testVehicle = { category: "Terrestre", handlingSkill: "pilot_ground", pilotMode: "ra" };
const vehPilotOff = rulesSandbox.calculateVehiclePilotingPool(specChar, testVehicle);
const vehWepOff = rulesSandbox.calculateVehicleWeaponPool(specChar, testVehicle);
if (vehPilotOff.total !== 6 || vehPilotOff.specBonus !== 0 || vehWepOff.total !== 6 || vehWepOff.specBonus !== 0) {
  console.error("ERRO: Veículo deveria respeitar specActive=false:", { vehPilotOff, vehWepOff });
  process.exit(1);
}
specChar.skills[1].specActive = true;
const vehPilotOn = rulesSandbox.calculateVehiclePilotingPool(specChar, testVehicle);
if (vehPilotOn.total !== 8 || vehPilotOn.specBonus !== 2) {
  console.error("ERRO: Veículo deveria aplicar +2d6 quando specActive=true:", vehPilotOn);
  process.exit(1);
}
console.log("  OK: Reservas de veículos respeitam o estado ativo/inativo da especialização.");

// 6.6 Normalização preserva specActive=false e inicializa undefined como true
const normSpecChar = rulesSandbox.normalizeCharacterSkills({
  character: {},
  skills: [
    { name: "Armas de Fogo", attr: "agi", rating: 3, spec: "Pistolas", specActive: false },
    { name: "Furtividade", attr: "agi", rating: 2, spec: "Urbana" }
  ]
});
if (normSpecChar.skills[0].specActive !== false || normSpecChar.skills[1].specActive !== true) {
  console.error("ERRO: Normalização falhou ao preservar/inicializar specActive:", normSpecChar.skills);
  process.exit(1);
}
console.log("  OK: Normalização preserva specActive=false e define padrão true em fichas legadas.");

// Limpeza da pasta de testes
try {
  fs.rmSync(testDir, { recursive: true, force: true });
} catch {}

console.log("\n=== TODOS OS TESTES PASSARAM COM 100% DE SUCESSO! ===");
