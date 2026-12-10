import js from '@eslint/js';

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setImmediate: 'readonly',
        queueMicrotask: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        // Globali Node 18+ (erano segnalate erroneamente come no-undef)
        fetch: 'readonly',
        AbortController: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        structuredClone: 'readonly',
        crypto: 'readonly',
        AbortSignal: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
      },
    },
    rules: {
      // args/caughtErrors: 'none' → non segnala parametri e variabili di catch inutilizzati
      // (pattern comuni e innocui, es. middleware (req,res,next) o catch (e)). I _veri_
      // var inutilizzati restano segnalati (salvo prefisso _).
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'no-undef': 'error',
      // I catch vuoti sono un pattern voluto in vari punti (best-effort/fallback).
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Disabilitata: unico uso è il match intenzionale del NUL in escapeLdapFilter (RFC 4515).
      'no-control-regex': 'off',
      'prefer-const': 'warn',
      'no-var': 'error',
    },
    ignores: ['node_modules/**', 'coverage/**', 'prisma/migrations*/**'],
  },
];
