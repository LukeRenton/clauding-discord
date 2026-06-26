import { describe, expect, it } from "vitest";
import { mapToolToAction } from "../src/daemon/activityMapping.js";

describe("mapToolToAction", () => {
  it("maps Edit/Write/Read to file actions using the basename", () => {
    expect(mapToolToAction("Edit", { file_path: "/home/u/proj/src/app.ts" })).toEqual({
      target: "app.ts",
      kind: "edit",
      literalVerb: "Editing",
    });
    expect(mapToolToAction("Write", { file_path: "C:\\proj\\src\\new.ts" })).toEqual({
      target: "new.ts",
      kind: "edit",
      literalVerb: "Writing",
    });
    expect(mapToolToAction("Read", { file_path: "README.md" }).kind).toBe("read");
  });

  it("classifies Bash commands without ever exposing the command text", () => {
    expect(mapToolToAction("Bash", { command: "git commit -m 'x'" })).toEqual({
      target: "the repo",
      kind: "git",
      literalVerb: "Running git commit",
    });
    expect(mapToolToAction("Bash", { command: "npm test" }).kind).toBe("test");
    expect(mapToolToAction("Bash", { command: "pnpm run build" }).kind).toBe("build");
    expect(mapToolToAction("Bash", { command: "npm install lodash" }).kind).toBe("package");
    expect(mapToolToAction("Bash", { command: "ls -la" }).kind).toBe("terminal");
    expect(mapToolToAction("Bash", { command: "cargo test" }).kind).toBe("test");
  });

  it("maps search, web, mcp and unknown tools", () => {
    expect(mapToolToAction("Grep", {}).kind).toBe("search");
    expect(mapToolToAction("Glob", {}).kind).toBe("search");
    expect(mapToolToAction("WebFetch", {}).kind).toBe("web");
    expect(mapToolToAction("mcp__context7__query-docs", {})).toEqual({
      target: "context7",
      kind: "plug",
      literalVerb: "Using context7",
    });
    expect(mapToolToAction("SomethingNew", {})).toEqual({ kind: "claude", literalVerb: "Working" });
    expect(mapToolToAction(undefined, undefined)).toEqual({ kind: "claude", literalVerb: "Working" });
  });

  it("names the subagent for Task", () => {
    expect(mapToolToAction("Task", { subagent_type: "Explore" })).toEqual({
      target: "the Explore agent",
      kind: "robot",
      literalVerb: "Running an agent",
    });
  });
});
