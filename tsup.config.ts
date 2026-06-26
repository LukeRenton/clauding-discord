import { defineConfig } from "tsup";

export default defineConfig({
  // cli -> dist/cli.js (the `ccdp` bin); reporter -> dist/reporter.js (the command-hook forwarder)
  entry: { cli: "src/cli.ts", reporter: "src/hooks/reporter.ts" },
  format: ["esm"],
  target: "node18",
  platform: "node",
  outDir: "dist",
  clean: true,
  // No sourcemaps: dist/*.js are committed so the Claude Code plugin can ship pre-built. Keep them lean.
  sourcemap: false,
  // Single-file bundle so the published `ccdp` bin has no runtime dep on node_modules layout.
  // tsup auto-externalizes everything in `dependencies` by default, so `bundle: true` alone
  // leaves bare `import "zod"` etc. in dist/ — fatal for a plugin that ships only dist/ (no
  // node_modules). noExternal forces those deps to be inlined so dist/*.js are truly standalone.
  bundle: true,
  noExternal: [/.*/],
  splitting: false,
  shims: true,
  // Bundled deps include CommonJS modules (@xhayper/discord-rpc) that `require("crypto")` and
  // other Node builtins at runtime. In an ESM output there is no `require` global, so esbuild's
  // fallback throws `Dynamic require of "crypto" is not supported`. Inject a real require via
  // createRequire so those internal builtin requires resolve.
  banner: {
    js: [
      "#!/usr/bin/env node",
      "import { createRequire as __ccdpCreateRequire } from 'node:module';",
      "const require = __ccdpCreateRequire(import.meta.url);",
    ].join("\n"),
  },
});
