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
  "js/vendor/supabase.js",
  "js/cloud.js",
  "js/campaigns.js",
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
this.calculateDefensePool = calculateDefensePool;
this.calculatePerceptionPool = calculatePerceptionPool;
this.calculateMentalDefensePool = calculateMentalDefensePool;
this.calculateMatrixDefensePool = calculateMatrixDefensePool;
this.isValidUuid = isValidUuid;
this.generateCharacterUuid = generateCharacterUuid;
this.getLocalStorageConsent = getLocalStorageConsent;
this.hasLocalPersistenceConsent = hasLocalPersistenceConsent;
this.setLocalStorageConsent = setLocalStorageConsent;
this.LICENSE_TEXT = LICENSE_TEXT;
this.THIRD_PARTY_NOTICES_TEXT = THIRD_PARTY_NOTICES_TEXT;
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

// 7. Testes de Integridade, Regressão e Licenças
console.log("\n[TESTE 7] Regressão de bugs, duplicação, reservas de combate e licenças...");

// 7.1 Preserva o nome "Kage" se escolhido pelo jogador
const kageNorm = rulesSandbox.normalizeCharacterSkills({
  character: { alias: "Kage", name: "Kage Shiranui" }
});
if (kageNorm.character.alias !== "Kage" || kageNorm.character.name !== "Kage Shiranui") {
  console.error("ERRO: normalizeCharacterSkills não deveria apagar alias/name 'Kage':", kageNorm.character);
  process.exit(1);
}
console.log("  OK: Nome e apelido 'Kage' preservados sem apagar ficha do usuário.");

// 7.2 Verifica que electron/main.js chama restoreFullBackup (não restoreBackup inexistente)
const mainJsSrc = fs.readFileSync(path.resolve("electron/main.js"), "utf8");
if (mainJsSrc.includes("storageService.restoreBackup(")) {
  console.error("ERRO: electron/main.js ainda chama storageService.restoreBackup (método inexistente).");
  process.exit(1);
}
if (!mainJsSrc.includes("storageService.restoreFullBackup(")) {
  console.error("ERRO: electron/main.js deveria chamar storageService.restoreFullBackup.");
  process.exit(1);
}
console.log("  OK: electron/main.js chama storageService.restoreFullBackup corretamente.");

// 7.3 Verifica duplicação preservando character.name original
const storageJsCode = fs.readFileSync(path.resolve("js/storage.js"), "utf8")
  .replace(/import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?/g, "")
  .replace(/export\s+(async\s+function|function|const|let|var)\s+/g, "$1 ");
const memStore = {};
const storageSandbox = {
  window: {},
  localStorage: {
    getItem: (k) => (k in memStore ? memStore[k] : null),
    setItem: (k, v) => { memStore[k] = String(v); },
    removeItem: (k) => { delete memStore[k]; }
  },
  console,
  generateCharacterUuid: rulesSandbox.generateCharacterUuid,
  deleteCloudCharacter: () => Promise.resolve({ success: true }),
  createDefaultCharacter: rulesSandbox.createDefaultCharacter,
  normalizeCharacterSkills: rulesSandbox.normalizeCharacterSkills,
  STORAGE_KEY: "k1",
  STORAGE_ROSTER_KEY: "k2",
  STORAGE_ACTIVE_ID_KEY: "k3",
  STORAGE_BACKUP_PREFIX: "b_",
  STORAGE_THEME_KEY: "t1",
  DEFAULT_THEME_ID: "matrix"
};
vm.runInNewContext(storageJsCode + ";this.saveRoster=saveRoster;this.duplicateCharacterInRoster=duplicateCharacterInRoster;", storageSandbox);
storageSandbox.saveRoster([
  { id: "c_dup_1", character: { alias: "Ghostwire", name: "Jax Valentine" }, qualities: [] }
]);
const duplicated = storageSandbox.duplicateCharacterInRoster("c_dup_1");
if (duplicated.character.alias !== "Ghostwire (Cópia)" || duplicated.character.name !== "Jax Valentine") {
  console.error("ERRO: duplicateCharacterInRoster corrompeu alias/name:", duplicated.character);
  process.exit(1);
}
console.log("  OK: Duplicação de ficha preserva o Nome Legal original.");

// 7.4 Reservas derivadas de defesa, percepção, defesa mental e matriz
const combatChar = {
  attributes: { agi: { base: 4, mod: 1 }, log: { base: 3, mod: 0 }, wil: { base: 4, mod: 0 } },
  condition: { physicalDamage: 3, stunDamage: 0 },
  shadowAmps: [{ name: "Reflexos com Fio", level: 2, effect: "" }]
};
const defPool = rulesSandbox.calculateDefensePool(combatChar);
const percPool = rulesSandbox.calculatePerceptionPool(combatChar);
const mentPool = rulesSandbox.calculateMentalDefensePool(combatChar);
const matPool = rulesSandbox.calculateMatrixDefensePool(combatChar);
if (defPool.total !== 9 || percPool.total !== 6 || mentPool.total !== 6 || matPool.total !== 5) {
  console.error("ERRO: Reservas de combate/percepção incorretas:", { defPool, percPool, mentPool, matPool });
  process.exit(1);
}
console.log("  OK: Reservas de Defesa, Percepção, Defesa Mental e Matriz calculadas corretamente.");

// 7.5 Textos legais sincronizados com LICENSE.md e THIRD-PARTY-NOTICES.md
const diskLicense = fs.readFileSync(path.resolve("LICENSE.md"), "utf8").replace(/\r\n/g, "\n");
const diskNotices = fs.readFileSync(path.resolve("THIRD-PARTY-NOTICES.md"), "utf8").replace(/\r\n/g, "\n");
if (rulesSandbox.LICENSE_TEXT !== diskLicense || rulesSandbox.THIRD_PARTY_NOTICES_TEXT !== diskNotices) {
  console.error("ERRO: LICENSE_TEXT / THIRD_PARTY_NOTICES_TEXT em js/constants.js estão dessincronizados dos arquivos Markdown.");
  process.exit(1);
}
console.log("  OK: LICENSE_TEXT e THIRD_PARTY_NOTICES_TEXT sincronizados com LICENSE.md e THIRD-PARTY-NOTICES.md.");

// 8. Testes dos módulos de nuvem e campanhas (UUID, Serialização e Convites)
console.log("\n[TESTE 8] Validação de UUIDs, serialização em nuvem e links de convite...");

const uuidA = rulesSandbox.generateCharacterUuid();
const uuidB = rulesSandbox.generateCharacterUuid();
if (!rulesSandbox.isValidUuid(uuidA) || !rulesSandbox.isValidUuid(uuidB) || uuidA === uuidB) {
  console.error("ERRO: generateCharacterUuid / isValidUuid inválidos:", { uuidA, uuidB });
  process.exit(1);
}
if (rulesSandbox.isValidUuid("char_123456") || rulesSandbox.isValidUuid("")) {
  console.error("ERRO: isValidUuid deveria rejeitar IDs legados ou vazios.");
  process.exit(1);
}
console.log("  OK: Geração e validação de UUID v4 funcionando.");

const cloudJsCode = fs.readFileSync(path.resolve("js/cloud.js"), "utf8")
  .replace(/import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?/g, "")
  .replace(/export\s+(async\s+function|function|const|let|var)\s+/g, "$1 ");
const cloudSandbox = {
  window: {},
  console,
  URL,
  APP_WEB_URL: "https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/",
  SUPABASE_URL: "https://jvqapjwrwmvxkmsxkoyg.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  isValidUuid: rulesSandbox.isValidUuid,
  generateCharacterUuid: rulesSandbox.generateCharacterUuid,
  normalizeCharacterSkills: rulesSandbox.normalizeCharacterSkills
};
vm.runInNewContext(
  cloudJsCode + ";this.prepareCharacterForCloud=prepareCharacterForCloud;this.hydrateCloudCharacterRow=hydrateCloudCharacterRow;",
  cloudSandbox
);

const preparedLegacy = cloudSandbox.prepareCharacterForCloud({
  id: "char_legacy_123",
  character: { name: "Dex", alias: "Static" },
  skills: []
});
if (!rulesSandbox.isValidUuid(preparedLegacy.id) || preparedLegacy.local_legacy_id !== "char_legacy_123" || preparedLegacy.alias !== "Static") {
  console.error("ERRO: prepareCharacterForCloud falhou em converter ficha legada:", preparedLegacy);
  process.exit(1);
}
const fixedUuid = "11111111-1111-4111-8111-111111111111";
const preparedUuid = cloudSandbox.prepareCharacterForCloud({
  id: fixedUuid,
  character: { name: "Kestrel", alias: "Nova" },
  skills: []
});
if (preparedUuid.id !== fixedUuid || preparedUuid.local_legacy_id !== null) {
  console.error("ERRO: prepareCharacterForCloud deveria preservar UUID válido:", preparedUuid);
  process.exit(1);
}
const hydrated = cloudSandbox.hydrateCloudCharacterRow({
  id: fixedUuid,
  owner_id: "22222222-2222-4222-8222-222222222222",
  updated_at: "2026-11-27T12:00:00Z",
  sheet_data: {
    id: "old",
    character: { alias: "Nova" },
    skills: [{ name: "Furtividade", attr: "agi", rating: 3, spec: "Urbana", specActive: false }]
  }
});
if (hydrated.id !== fixedUuid || hydrated._ownerId !== "22222222-2222-4222-8222-222222222222" || hydrated.skills[0].specActive !== false) {
  console.error("ERRO: hydrateCloudCharacterRow incorreto:", hydrated);
  process.exit(1);
}
console.log("  OK: Serialização, conversão legada e hidratação de fichas em nuvem validadas.");

const campaignsJsCode = fs.readFileSync(path.resolve("js/campaigns.js"), "utf8")
  .replace(/import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?/g, "")
  .replace(/export\s+(async\s+function|function|const|let|var)\s+/g, "$1 ");
const campaignsSandbox = {
  window: {},
  console,
  URL,
  APP_WEB_URL: "https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/",
  isValidUuid: rulesSandbox.isValidUuid,
  getCloudAuthState: () => ({ isAuthenticated: false }),
  createCloudCampaign: async () => {},
  fetchMyCampaigns: async () => [],
  regenerateCloudCampaignInvite: async () => "",
  lookupCloudCampaignInvite: async () => null,
  joinCloudCampaignByCode: async () => null,
  updateCloudMemberCharacter: async () => true,
  leaveCloudCampaign: async () => true,
  removeCloudCampaignPlayer: async () => true,
  deleteCloudCampaign: async () => true,
  fetchCampaignGmRoster: async () => [],
  fetchCampaignDiceRolls: async () => [],
  subscribeCampaignRealtime: () => null,
  subscribeUserCharactersRealtime: () => null,
  unsubscribeRealtimeChannel: () => {}
};
vm.runInNewContext(
  campaignsJsCode + ";this.extractInviteCode=extractInviteCode;this.buildCampaignInviteLink=buildCampaignInviteLink;",
  campaignsSandbox
);

if (
  campaignsSandbox.extractInviteCode("https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/?campanha=sr-ab12cd34") !== "SR-AB12CD34" ||
  campaignsSandbox.extractInviteCode("  sr-99aa88bb  ") !== "SR-99AA88BB" ||
  campaignsSandbox.buildCampaignInviteLink("sr-1234abcd") !== "https://pedrom-k.github.io/Shadowrun-Anarchy-Cloud/?campanha=SR-1234ABCD"
) {
  console.error("ERRO: extractInviteCode ou buildCampaignInviteLink retornou valor inesperado.");
  process.exit(1);
}
console.log("  OK: Extração e geração de links de convite de campanha funcionando.");

// 8.4 Consentimento de privacidade e modo "zero rastro" no localStorage
const localMock = new Map();
const sessionMock = new Map();
const makeWebMock = (map) => ({
  get length() { return map.size; },
  key: (i) => Array.from(map.keys())[i] ?? null,
  getItem: (k) => (map.has(k) ? map.get(k) : null),
  setItem: (k, v) => { map.set(k, String(v)); },
  removeItem: (k) => { map.delete(k); }
});
const privacySandbox = {};
vm.runInNewContext(
  constsCleaned + ";this.getLocalStorageConsent=getLocalStorageConsent;this.hasLocalPersistenceConsent=hasLocalPersistenceConsent;this.setLocalStorageConsent=setLocalStorageConsent;",
  Object.assign(privacySandbox, {
    window: {},
    localStorage: makeWebMock(localMock),
    sessionStorage: makeWebMock(sessionMock)
  })
);
if (privacySandbox.getLocalStorageConsent() !== "unset" || privacySandbox.hasLocalPersistenceConsent() !== false) {
  console.error("ERRO: Consentimento inicial deveria ser 'unset' / false antes do aceite.");
  process.exit(1);
}
localMock.set("sra_cloud_cache_test", "cached_sheet");
localMock.set("sra_supabase_auth_v1", "jwt_token");
privacySandbox.setLocalStorageConsent("essential");
if (
  localMock.size !== 0 ||
  sessionMock.get("sra_supabase_auth_v1") !== "jwt_token" ||
  privacySandbox.getLocalStorageConsent() !== "essential"
) {
  console.error("ERRO: Modo essencial deveria limpar sra_* de localStorage mantendo sessão na aba:", {
    localKeys: Array.from(localMock.keys()),
    sessionKeys: Array.from(sessionMock.keys())
  });
  process.exit(1);
}
privacySandbox.setLocalStorageConsent("accepted");
if (
  privacySandbox.getLocalStorageConsent() !== "accepted" ||
  !privacySandbox.hasLocalPersistenceConsent() ||
  localMock.get("sra_supabase_auth_v1") !== "jwt_token"
) {
  console.error("ERRO: Aceitar armazenamento deveria persistir token e consentimento em localStorage.");
  process.exit(1);
}
console.log("  OK: Consentimento de privacidade (apenas essencial / aceitar local) e limpeza verificados.");

// Limpeza da pasta de testes
try {
  fs.rmSync(testDir, { recursive: true, force: true });
} catch {}

console.log("\n=== TODOS OS TESTES PASSARAM COM 100% DE SUCESSO! ===");
