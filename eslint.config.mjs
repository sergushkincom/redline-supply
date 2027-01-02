import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Rules for the React Compiler, new in eslint-config-next 16. This app does not
    // use the compiler, so they stay off until the components are written for it.
    rules: {
      'react-hooks/incompatible-library': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'lib/mock/data/**',
    'playwright-report/**',
    'test-results/**',
    'next-env.d.ts',
    'coverage/**',
  ]),
]);

export default eslintConfig;
