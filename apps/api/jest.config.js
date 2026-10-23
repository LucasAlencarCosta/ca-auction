/**
 * Jest with SWC (Rust compiler) as the transformer: BR-QA-03.
 * BR-QA-01: every business rule has at least one automated test (enforced by test/traceability.spec.ts; matrix in docs/delivery).
 * BR-QA-08: each suite runs on its own database cloned from the template (test/app.ts).
 */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.spec.ts', '<rootDir>/test/**/*.spec.ts'],
  transform: {
    '^.+\\.(t|j)s$': [
      '@swc/jest',
      { jsc: { target: 'es2022', parser: { syntax: 'typescript', decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true }, keepClassNames: true }, module: { type: 'commonjs' } },
    ],
  },
  moduleNameMapper: { '^@leiloes/shared$': '<rootDir>/../../packages/shared/src/index.ts' },
  setupFiles: ['<rootDir>/test/env.ts'],
  testTimeout: 30000,
  maxWorkers: 4,
};
