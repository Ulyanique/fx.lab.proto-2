# Ready-to-use GitHub Actions CI

> Copy this file to `.github/workflows/ci.yml` to enable it. It is not committed as a live workflow
> because the automation token used by this sandbox is not granted the `workflows` permission —
> pushing workflow files from it is rejected by GitHub. Once copied (by any account with write
> access), CI runs typecheck → lint → unit tests → build on every PR and on pushes to `main`,
> and uploads the single-file `dist/index.html` build as an artifact.

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - run: npm ci

      - name: Typecheck
        run: npm run typecheck

      - name: Lint
        run: npm run lint

      - name: Unit tests
        run: npm test

      - name: Build
        run: npm run build

      - name: Upload build artifact
        uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist/
```
