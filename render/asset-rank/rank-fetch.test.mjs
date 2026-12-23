// rank.py's thumbnail fetch: a refusing host is asked again by another address (selftest=teton run 50648837399:
// thumb.wikimedia.org 429 x148, www.artic.edu 403 x47). Runs the Python with a fake opener: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const py = (/** @type {string} */ code) => spawnSync("python3", ["-c", `import sys; sys.path.insert(0, ${JSON.stringify(here)}); import rank\n${code}`], { encoding: "utf8" });
const has = spawnSync("python3", ["--version"]).status === 0;

test("rank.py: a 429 from thumb.wikimedia.org is asked again on upload.wikimedia.org at a listed width", { skip: !has }, () => {
  const r = py(`
import io, tempfile, urllib.error
asked = []
class R(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False
def opener(req, timeout=20):
    asked.append(req.full_url)
    if "thumb.wikimedia.org" in req.full_url:
        raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {}, None)
    return R(b"jpegbytes")
u = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Dam.jpg/1280px-Dam.jpg?utm_source=x"
p = rank.fetch(u, tempfile.mkdtemp(), opener=opener)
print(asked)
print(open(p, "rb").read().decode())
print(rank.FETCH_ERRORS.get(u))
print(rank.other_way("https://www.artic.edu/iiif/2/abc/full/400,/0/default.jpg", 403))
print(rank.other_way("https://example.org/a.jpg", 429))
`);
  assert.equal(r.status, 0, r.stderr);
  const [asked, body, err, artic, none] = r.stdout.trim().split("\n");
  assert.match(asked, /thumb\.wikimedia\.org.*upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/4\/4d\/Dam\.jpg\/330px-Dam\.jpg'/);
  assert.equal(body, "jpegbytes");
  assert.equal(err, "None", "a fetch that got through leaves no error");
  assert.equal(artic, "None", "a 403 at the Art Institute is final (measured)");
  assert.equal(none, "None");
});

test("rank.py: a 404 or a 403 is not asked again", { skip: !has }, () => {
  const r = py(`
import tempfile, urllib.error
n = [0]
def opener(req, timeout=20):
    n[0] += 1
    raise urllib.error.HTTPError(req.full_url, 404 if "gone" in req.full_url else 403, "x", {}, None)
print(rank.fetch("https://example.org/gone.jpg", tempfile.mkdtemp(), opener=opener), n[0])
n[0] = 0
u = "https://www.artic.edu/iiif/2/abc/full/400,/0/default.jpg"
print(rank.fetch(u, tempfile.mkdtemp(), opener=opener), n[0], rank.FETCH_ERRORS[u])
`);
  assert.equal(r.status, 0, r.stderr);
  const [gone, artic] = r.stdout.trim().split("\n");
  assert.equal(gone, "None 1");
  assert.equal(artic, "None 1 403");
});

test("rank.py: the downloads take the hosts in turn, so a short time still hears every host", { skip: !has }, () => {
  const r = py(`print(",".join(rank.in_turn(["https://a/1", "https://a/2", "https://a/3", "https://b/1"])))`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "https://a/1,https://b/1,https://a/2,https://a/3");
});
