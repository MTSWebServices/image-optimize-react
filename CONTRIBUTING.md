# Contributing to @mts-pjsc/image-optimize

Thank you for your interest in contributing! This document provides guidelines for contributing to this project.

## How to Contribute

### Reporting Bugs

Before creating bug reports, please check the existing issues. When creating a bug report, include:

- **Clear title and description**
- **Steps to reproduce** the problem
- **Expected behavior** vs **actual behavior**
- **Code samples** that demonstrate the issue
- **Environment details** (React version, Node.js version, Browser, OS)

### Suggesting Enhancements

Enhancement suggestions are welcome! Please provide:

- **Clear description** of the enhancement
- **Use cases** and why it would be useful
- **Possible implementation** approach (if you have ideas)

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Make your changes** following our coding standards
3. **Build and test your changes** with `npm run check` and `npm run test:browser`
4. **Commit your changes** using [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat:` for new features
   - `fix:` for bug fixes
   - `docs:` for documentation changes
   - `chore:` for maintenance tasks
   - `refactor:` for code refactoring
5. **Push to your fork** and submit a pull request

## Development Setup

### Prerequisites

- Node.js (latest LTS version recommended)
- npm

### Setup Steps

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/image-optimize-react.git
cd image-optimize-react

# Install locked dependencies and set up Husky
npm ci

# Install the Playwright browsers once and after Playwright upgrades
npx playwright install --only-shell chromium firefox webkit
```

Husky runs `lint-staged` before each commit to apply ESLint fixes to staged source files.

## Coding Standards

This project uses ESLint and follows TypeScript best practices. Key principles:

### Code Style

- **Line length**: Maximum 120 characters
- **Indentation**: 4 spaces
- **Quotes**: Use double quotes `"` for strings and JSX attributes. Template literals are also allowed.
- **Semicolons**: Always use semicolons
- **Braces**: Always use braces for control structures

### Example

```typescript
// Good
if (condition) {
    doSomething();
}

const message = `Hello ${name}`;

// Bad
if (condition) doSomething();

const message = 'Hello ' + name;
```

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```bash
feat: add support for new ESLint rule
fix: correct TypeScript configuration issue
docs: update README with new examples
chore: upgrade dependencies
```

## Testing

Before submitting your PR:

```bash
# Lint, typecheck, build, run Node tests with coverage and check public types
npm run check

# Run separately against the build from check (or npm run build)
npm run test:browser

# Check for security vulnerabilities
npm audit
```

`npm test` builds the package and runs the `node --test` suite in `test/` without coverage.
`npm run test:coverage` also builds first, then uses c8 to check **each** JavaScript file in `dist/`,
including files not loaded by the tests. Minimum coverage is 90% for lines, statements and functions,
and 75% for branches. See `coverage/lcov-report/index.html` for the detailed report.

`npm run test:types` checks `tests/public-api.tsx` in strict NodeNext mode against the built package exports.
Keep the public API fixture and Playwright specs in `tests/`, outside Node's `test/` discovery directory.
Playwright mounts the built component in Chromium, Firefox and WebKit and intercepts image requests locally.
No optimizer service is required. Both the PR and publish workflows run `check` followed by the browser suite.

## Review Process

1. **Automated checks** run on every PR (tests, linting, security)
2. **Manual review** by maintainers
3. **Feedback** may be provided - please address comments
4. **Approval** - once approved, your PR will be merged

## Release Process

Releases are automated:

1. Maintainer merges PR to `main`
2. Version is bumped automatically
3. Changelog is generated
4. NPM package is published
5. GitHub release is created

## Questions?

- Open an issue with the `question` label
- Check existing issues and discussions

## License

By contributing, you agree that your contributions will be licensed under the Apache-2.0 License.

---

Thank you for contributing to @mts-pjsc/image-optimize! 🎉
