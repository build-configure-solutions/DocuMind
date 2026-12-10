export default {
  testEnvironment: 'node',
  // ESM support: con "type": "module" nel package.json e l'esecuzione tramite
  // --experimental-vm-modules (vedi script "test" in package.json), Jest tratta
  // i file .js come ESM automaticamente. NON impostare extensionsToTreatAsEsm:
  // ['.js'] — Jest 29+ lo rifiuta come ridondante (è già inferito dal package.json).
  transform: {},
  // Glob patterns
  testMatch: ['**/tests/**/*.test.js'],
  // Coverage
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/index.js',          // entrypoint — testato via integration
    '!src/config/swagger.js', // UI only
  ],
  coverageThreshold: {
    global: {
      statements: 70,
      branches: 60,
      functions: 65,
      lines: 70,
    },
  },
  coverageReporters: ['text', 'lcov', 'html'],
  coverageDirectory: 'coverage',
  // Test grouping
  projects: [
    {
      displayName: 'unit',
      testMatch: ['**/tests/services/**/*.test.js', '**/tests/pipeline/**/*.test.js'],
      testEnvironment: 'node',
      transform: {},
      setupFiles: ['<rootDir>/tests/setupEnv.js'],
    },
    {
      displayName: 'integration',
      testMatch: ['**/tests/integration/**/*.test.js'],
      testEnvironment: 'node',
      transform: {},
      // NB: il timeout dei singoli hook/test lento è impostato inline negli integration
      // test (es. beforeAll(async () => {...}, 60000)). A livello di "projects" l'opzione
      // testTimeout non è riconosciuta da Jest 29 (verrebbe ignorata con un warning).
      setupFiles: ['<rootDir>/tests/setupEnv.js'],
    },
  ],
};
