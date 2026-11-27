/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";

import { mayDeletePhoto, maySetProfile, planGalleryAdds } from "../galleryPlan.ts";

const a = (n: string) => ({ uri: `file:///c/${n}`, name: n, mimeType: "image/jpeg" });

test("several picked pictures become one gallery record each, never the profile", () => {
  const plan = planGalleryAdds("A1", [a("x.jpg"), a("y.png"), a("z.jpg")], "  left flank ");
  assert.equal(plan.length, 3);
  assert.ok(plan.every((p) => p.context === "gallery" && p.animal === "A1" && p.caption === "left flank"));
  assert.equal(new Set(plan.map((p) => p.asset.name)).size, 3);
  assert.match(plan[1].asset.name, /\.png$/);
  assert.equal(plan[0].asset.uri, "file:///c/x.jpg");
});

test("no caption means no caption key", () => {
  const [p] = planGalleryAdds("A1", [a("x.jpg")], "   ");
  assert.equal("caption" in p, false);
});

test("only a manager deletes, only stored pictures, never the profile photo", () => {
  const stored = { url: "/files/b.jpg", name: "f2" };
  assert.equal(mayDeletePhoto(true, stored, "/files/a.jpg"), true);
  assert.equal(mayDeletePhoto(false, stored, "/files/a.jpg"), false);
  assert.equal(mayDeletePhoto(true, stored, "/files/b.jpg"), false);
  assert.equal(mayDeletePhoto(true, { url: "/files/c.jpg", name: null }, null), false);
});

test("a picture that is already the profile photo cannot be set again", () => {
  assert.equal(maySetProfile({ url: "/files/a.jpg", name: "f1" }, "/files/a.jpg"), false);
  assert.equal(maySetProfile({ url: "/files/b.jpg", name: "f2" }, "/files/a.jpg"), true);
});
