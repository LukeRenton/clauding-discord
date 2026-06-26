import { defineConfig } from "tsup";

export default defineConfig({
  // cli -> dist/cli.js (the `ccdp` bin); reporter -> dist/reporter.js (the command-hook forwarder)
  entry: { cli: "src/cli.ts", reporter: "src/hooks/reporter.ts" },
  format: ["esm"],
  target: "node18",
  platform: "node",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  // Single-file bundle so the published `ccdp` bin has no runtime dep on node_modules layout.
  bundle: true,
  splitting: false,
  shims: true,
  banner: { js: "#!/usr/bin/env node" },
});
