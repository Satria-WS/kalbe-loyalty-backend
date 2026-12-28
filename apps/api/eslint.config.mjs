import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: {
          // config/*.ts is not part of the TypeScript build, so lint it as a default project.
          allowDefaultProject: ['config/*.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    extends: [tseslint.configs.recommended],
    rules: {
      // Catch missing `await` on async calls.
      '@typescript-eslint/no-floating-promises': 'error',
      // Catch async functions passed where Express expects a void handler.
      '@typescript-eslint/no-misused-promises': 'error',
      // Allow console.error / console.warn only (error-handler uses console.error).
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
);
