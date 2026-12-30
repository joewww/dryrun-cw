import js from '@eslint/js'
import globals from 'globals'

export default [
    {
        ignores: ['node_modules/**'],
    },
    js.configs.recommended,
    {
        files: ['**/*.js'],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: 'module',
            globals: {
                ...globals.browser,
            },
        },
        rules: {
            'no-unused-expressions': 'error',
            'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
            'no-case-declarations': 'warn',
        },
    },
    {
        files: ['contest-processor.js'],
        languageOptions: {
            globals: {
                AudioWorkletProcessor: 'readonly',
                registerProcessor: 'readonly',
            },
        },
    },
    {
        files: ['test/**/*.js', 'eslint.config.js'],
        languageOptions: {
            globals: {
                ...globals.node,
            },
        },
    },
]
