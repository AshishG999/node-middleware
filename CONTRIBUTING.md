# Contributing to AGStack

## Development Setup

1. Clone the monorepo
2. Install dependencies in dependency order:
   ```bash
   cd agstack-plugin-sdk && npm install && npm run build
   cd ../agstack-logger && npm install && npm run build
   cd ../agstack-storage-postgres && npm install && npm run build
   # ... other packages
   ```
3. Run tests: `npm test`
4. Run typecheck: `npm run typecheck`

## Code Style

- TypeScript strict mode enabled
- ESLint + Prettier for formatting
- Use `async/await` over raw promises
- Parameterized queries for all SQL
- All public APIs must have JSDoc comments

## Pull Request Process

1. Create a feature branch from `main`
2. Write tests for your changes
3. Ensure all tests pass: `npm test`
4. Ensure typecheck passes: `npm run typecheck`
5. Update documentation if needed
6. Create a PR with a clear description

## Package Dependencies

The dependency chain is:
```
@agstack/plugin-sdk (foundation)
  └── @agstack/logger (runtime kernel)
        ├── @agstack/storage-postgres
        ├── @agstack/storage-file
        ├── @agstack/storage-elasticsearch
        ├── @agstack/notification-webhook
        └── @agstack/security
```

Build and test packages in this order.

## Release Process

1. Update version in package.json
2. Run `npm run prepublishOnly` (build + test)
3. Create a git tag: `git tag v<version>`
4. Push tag: `git push origin v<version>`
5. GitHub Actions will publish to npm

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).
