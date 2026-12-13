import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'dist-demo', 'dev-dist', 'coverage'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // One key, one shape of data: queries are built only in a queries.ts,
      // key and function together (features/class/queries.ts says why).
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name=/^use(Suspense)?Quer(y|ies)$/] > ObjectExpression > Property[key.name='queryKey']",
          message: 'Build the query in a queries.ts with queryOptions, and pass that here.',
        },
        {
          selector: "CallExpression[callee.property.name=/^(fetch|prefetch|ensure)Query(Data)?$/] > ObjectExpression > Property[key.name='queryKey']",
          message: 'Build the query in a queries.ts with queryOptions, and pass that here.',
        },
        {
          selector: "CallExpression[callee.name='queryOptions']",
          message: 'queryOptions belongs in a queries.ts, so every key is defined in one place.',
        },
      ],
    },
  },
  {
    files: ['**/queries.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
)
