// HTTP test double for SDK/cookie/UI integration ONLY. Not a hosted Auth/RLS test.
// Runs on loopback, outside the app; production code has no test bypass or admin route.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { localIngredients } from "../../src/features/ingredients/data/local-ingredients.ts";
import { createIngredientDictionary } from "../../src/features/ingredients/dictionary.ts";
const dictionary = createIngredientDictionary(localIngredients);
const port = 54329;
let users,
  records,
  tokens,
  imports,
  controls,
  recipes,
  photos,
  media,
  likes,
  saves,
  comments;
function reset() {
  users = new Map([
    [
      "a@hankki.test",
      {
        id: "11111111-1111-4111-8111-111111111111",
        email: "a@hankki.test",
        password: "Test-password-123",
        confirmed: true,
      },
    ],
    [
      "b@hankki.test",
      {
        id: "22222222-2222-4222-8222-222222222222",
        email: "b@hankki.test",
        password: "Test-password-123",
        confirmed: true,
      },
    ],
    [
      "unconfirmed@hankki.test",
      {
        id: "33333333-3333-4333-8333-333333333333",
        email: "unconfirmed@hankki.test",
        password: "Test-password-123",
        confirmed: false,
      },
    ],
  ]);
  recipes = new Map();
  likes = new Set();
  saves = new Set();
  comments = [];
  media = new Map();
  photos = new Map();
  records = new Map();
  tokens = new Map();
  imports = new Set();
  controls = {
    schemaMissing: false,
    schemaMissingPreferences: false,
    expired: false,
  };
}
reset();
function userBody(user) {
  return {
    id: user.id,
    email: user.email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    email_confirmed_at: user.confirmed ? "2026-01-01T00:00:00Z" : null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}
function dataFor(user) {
  if (!records.has(user.id))
    records.set(user.id, {
      profile: { display_name: null },
      pantry: [],
      saved: [],
      preferences: null,
    });
  return records.get(user.id);
}
function session(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, aud: "authenticated", role: "authenticated", exp, iat: exp - 3600, iss: `http://127.0.0.1:${port}/auth/v1` })}.${Buffer.from(randomUUID()).toString("base64url")}`;
  tokens.set(token, user);
  controls.expired = false;
  return {
    access_token: token,
    refresh_token: `refresh-${user.id}`,
    expires_in: 3600,
    expires_at: exp,
    token_type: "bearer",
    user: userBody(user),
  };
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const send = (status, body) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "http://127.0.0.1:3101",
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Cache-Control": "no-store",
    });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  if (req.method === "OPTIONS") return send(204);
  let body = {};
  let rawBytes;
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    rawBytes = Buffer.concat(chunks);
    if (
      rawBytes.length &&
      (req.headers["content-type"] || "").includes("application/json")
    )
      body = JSON.parse(rawBytes.toString());
  } catch {
    return send(400, { message: "invalid fixture JSON" });
  }
  if (url.pathname === "/__test/ready") return send(200, { ready: true });
  if (url.pathname === "/__test/reset") {
    reset();
    return send(200, { ok: true });
  }
  if (url.pathname === "/__test/control") {
    Object.assign(controls, body);
    return send(200, { ok: true });
  }
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  const current = controls.expired ? null : tokens.get(token);
  const fail = (code = "invalid_credentials", status = 400) =>
    send(status, { code, error_code: code, msg: code, message: code });
  if (url.pathname === "/auth/v1/settings")
    return send(200, { external: {}, disable_signup: false });
  if (url.pathname === "/auth/v1/token") {
    const grant = url.searchParams.get("grant_type");
    let user;
    if (grant === "password") {
      user = users.get(body.email);
      if (!user || user.password !== body.password) return fail();
      if (!user.confirmed) return fail("email_not_confirmed");
    } else if (grant === "refresh_token") {
      if (controls.expired) return fail("refresh_token_not_found");
      user = [...users.values()].find(
        (u) => `refresh-${u.id}` === body.refresh_token,
      );
    } else if (
      grant === "pkce" &&
      body.auth_code === "valid-code" &&
      body.code_verifier
    )
      user = users.get("a@hankki.test");
    if (!user) return fail("bad_code_verifier");
    return send(200, session(user));
  }
  if (url.pathname === "/auth/v1/signup") {
    const user = {
      id: randomUUID(),
      email: body.email,
      password: body.password,
      confirmed: false,
    };
    users.set(body.email, user);
    return send(200, userBody(user));
  }
  if (url.pathname === "/auth/v1/recover" || url.pathname === "/auth/v1/resend")
    return send(200, {});
  if (url.pathname === "/auth/v1/verify") {
    if (body.token_hash === "expired") return fail("otp_expired", 403);
    const user =
      body.token_hash === "signup-new"
        ? users.get("new@hankki.test")
        : users.get("a@hankki.test");
    if (!user || !["signup", "recovery"].includes(body.type))
      return fail("otp_expired", 403);
    user.confirmed = true;
    return send(200, session(user));
  }
  if (url.pathname === "/auth/v1/user") {
    if (!current) return fail("bad_jwt", 401);
    if (req.method === "PUT")
      current.password = body.password ?? current.password;
    return send(200, userBody(current));
  }
  if (url.pathname === "/auth/v1/logout") {
    tokens.delete(token);
    return send(204);
  }
  if (url.pathname.startsWith("/storage/v1/object/")) {
    const rest = decodeURIComponent(
      url.pathname.slice("/storage/v1/object/".length),
    ).replace(/^authenticated\//, "");
    const [bucket, ...parts] = rest.split("/");
    const path = parts.join("/");
    const community = bucket === "community-recipe-photos";
    const owned =
      current &&
      (community
        ? media.get(path)?.user_id === current.id
        : path.startsWith(current.id + "/"));
    if (req.method === "GET") {
      if (
        !owned &&
        !(community && req.headers.apikey === "sb_secret_local_fixture_only")
      )
        return send(403, {});
      const p = photos.get(bucket + "/" + path);
      if (!p) return send(404, {});
      res.writeHead(200, {
        "Content-Type": p.type,
        "Cache-Control": "no-store",
      });
      return res.end(p.bytes);
    }
    if (!current) return fail("bad_jwt", 401);
    if (req.method === "POST" && owned) {
      if (controls.photoFailure) return send(503, { message: "upload failed" });
      photos.set(bucket + "/" + path, {
        bytes: rawBytes,
        type: req.headers["content-type"],
      });
      return send(200, { Key: path });
    }
    if (req.method === "DELETE") {
      for (const p of body.prefixes || [])
        if (
          community
            ? media.get(p)?.user_id === current.id
            : p.startsWith(current.id + "/")
        )
          photos.delete(bucket + "/" + p);
      return send(200, []);
    }
    return send(403, {});
  }
  if (url.pathname === "/rest/v1/rpc/community_write") {
    const r = recipes.get(body.p_id);
    if (!current || r?.visibility !== "public") return send(403, {});
    const key = current.id + ":" + r.id;
    if (body.p_action === "like") likes.add(key);
    if (body.p_action === "unlike") likes.delete(key);
    if (body.p_action === "save") {
      if (r.user_id === current.id) return send(400, {});
      saves.add(key);
    }
    if (body.p_action === "unsave") saves.delete(key);
    if (body.p_action === "comment")
      comments.push({
        id: randomUUID(),
        recipe: r.id,
        user: current.id,
        body: body.p_body.trim(),
        createdAt: new Date().toISOString(),
      });
    if (body.p_action === "delete-comment")
      comments = comments.filter(
        (c) =>
          !(
            c.id === body.p_comment &&
            c.user === current.id &&
            c.recipe === r.id
          ),
      );
    return send(200, null);
  }
  if (url.pathname === "/rest/v1/rpc/community_summaries") {
    return send(
      200,
      [...new Set(body.p_ids)]
        .map((id) => recipes.get(id))
        .filter((r) => r?.visibility === "public")
        .map((r) => ({
          id: r.id,
          likes: [...likes].filter((k) => k.endsWith(":" + r.id)).length,
          liked: likes.has(current?.id + ":" + r.id),
          saved: saves.has(current?.id + ":" + r.id),
          ownRecipe: r.user_id === current?.id,
        })),
    );
  }
  if (url.pathname === "/rest/v1/rpc/community_state") {
    const r = recipes.get(body.p_id);
    if (r?.visibility !== "public") return send(200, null);
    const key = current?.id + ":" + r.id;
    return send(200, {
      likes: [...likes].filter((k) => k.endsWith(":" + r.id)).length,
      liked: likes.has(key),
      saved: saves.has(key),
      ownRecipe: r.user_id === current?.id,
      comments: comments
        .filter((c) => c.recipe === r.id)
        .slice(body.p_offset || 0, (body.p_offset || 0) + 20)
        .map((c) => ({
          id: c.id,
          body: c.body,
          createdAt: c.createdAt,
          author: records.get(c.user)?.profile?.display_name || "한끼 요리사",
          mine: c.user === current?.id,
        })),
    });
  }
  if (
    [
      "/rest/v1/rpc/browse_public_recipes",
      "/rest/v1/rpc/saved_community_recipes",
    ].includes(url.pathname)
  ) {
    if (controls.schemaMissing) return send(404, { code: "PGRST202" });
    const pick = (value, keys) =>
      Object.fromEntries(keys.map((k) => [k, value[k]]));
    const safe = (d) => ({
      ...pick(d, [
        "title",
        "description",
        "category",
        "base_servings",
        "minutes",
        "difficulty",
      ]),
      ingredients: d.ingredients.map((i) =>
        pick(i, [
          "name",
          "quantity",
          "unit",
          "cupMl",
          "preparation",
          "optional",
        ]),
      ),
      steps: d.steps.map((i) =>
        pick(i, ["description", "minutes", "heat", "doneness", "caution"]),
      ),
    });
    const result = [...recipes.values()]
      .filter(
        (r) =>
          r.visibility === "public" &&
          (url.pathname.endsWith("browse_public_recipes") ||
            (current && saves.has(current.id + ":" + r.id))) &&
          (!body.p_id || r.id === body.p_id) &&
          (!body.p_query ||
            r.document.title
              .toLowerCase()
              .includes(body.p_query.toLowerCase())) &&
          (!body.p_category || r.document.category === body.p_category),
      )
      .sort(
        (a, b) =>
          (body.p_sort === "updated"
            ? b.updated_at.localeCompare(a.updated_at)
            : b.published_at.localeCompare(a.published_at)) ||
          a.id.localeCompare(b.id),
      )
      .slice(body.p_offset || 0, (body.p_offset || 0) + 24)
      .map((r) => ({
        id: r.id,
        document: safe(r.document),
        author_name:
          records.get(r.user_id)?.profile?.display_name?.trim() ||
          "한끼 요리사",
        public_photo_path: r.public_photo_path ?? null,
        published_at: r.published_at,
        updated_at: r.updated_at,
      }));
    return send(200, result);
  }
  if (!url.pathname.startsWith("/rest/v1/"))
    return send(404, { message: "Unknown fixture endpoint" });
  if (!current) return fail("bad_jwt", 401);
  if (controls.schemaMissing)
    return send(404, { code: "PGRST205", message: "fixture missing schema" });
  const data = dataFor(current);
  const table = url.pathname.slice("/rest/v1/".length);
  if (table === "recipe_public_media") {
    if (req.method === "POST") {
      if (
        body.user_id !== current.id ||
        recipes.get(body.recipe_id)?.user_id !== current.id
      )
        return send(403, {});
      media.set(body.path, { ...body, created_at: new Date().toISOString() });
      return send(201);
    }
    const matches = [...media.values()].filter(
      (m) =>
        m.user_id === current.id &&
        (!url.searchParams.get("path") ||
          url.searchParams.get("path") === `eq.${m.path}`),
    );
    if (req.method === "DELETE") {
      matches.forEach((m) => media.delete(m.path));
      return send(204);
    }
    return send(200, matches);
  }
  if (table === "user_recipes") {
    const matches = [...recipes.values()].filter(
      (r) =>
        r.user_id === current.id &&
        ["id", "revision", "user_id"].every(
          (key) =>
            !url.searchParams.has(key) ||
            url.searchParams.get(key) === `eq.${r[key]}`,
        ),
    );
    const response = (rows) =>
      send(
        200,
        req.headers.accept?.includes("vnd.pgrst.object")
          ? (rows[0] ?? null)
          : rows,
      );
    if (req.method === "GET")
      return response(
        matches.sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
      );
    if (req.method === "POST") {
      if (body.user_id !== current.id) return send(403, {});
      if (recipes.has(body.id)) return send(409, { code: "23505" });
      const row = {
        ...body,
        revision: 1,
        photo_path: null,
        visibility: "private",
        public_photo_path: null,
        published_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      recipes.set(row.id, row);
      return response([row]);
    }
    if (req.method === "PATCH") {
      const rows = matches.map((r) => ({
        ...r,
        ...body,
        revision: r.revision + 1,
        published_at:
          r.published_at ||
          (body.visibility === "public" ? new Date().toISOString() : null),
        public_photo_path:
          body.visibility === "private"
            ? null
            : "public_photo_path" in body
              ? body.public_photo_path
              : r.public_photo_path,
        updated_at: new Date().toISOString(),
      }));
      rows.forEach((r) => recipes.set(r.id, r));
      return response(rows);
    }
    if (req.method === "DELETE") {
      matches.forEach((r) => recipes.delete(r.id));
      return response(matches);
    }
  }
  if (table === "user_preferences") {
    if (controls.schemaMissingPreferences)
      return send(404, {
        code: "PGRST205",
        message: "fixture missing preferences schema",
      });
    const ownerFilter = url.searchParams.get("user_id");
    if (ownerFilter && ownerFilter !== `eq.${current.id}`) return send(200, []);
    if (req.method === "GET")
      return send(200, data.preferences ? [data.preferences] : []);
    if (req.method === "DELETE") {
      data.preferences = null;
      return send(204);
    }
    if (req.method === "POST" || req.method === "PATCH") {
      if (body.user_id !== current.id) return send(403, { code: "42501" });
      const now = new Date().toISOString();
      const next = {
        user_id: current.id,
        schema_version: 1,
        cuisines: [],
        skill: null,
        foods: [],
        avoided_ingredients: [],
        allergies: [],
        allergy_consent: false,
        allergy_consent_at: null,
        allergy_notice_version: null,
        onboarding_status: "incomplete",
        completed_at: null,
        skipped_at: null,
        created_at: now,
        ...data.preferences,
        ...body,
        updated_at: now,
      };
      next.avoided_ingredients = [
        ...new Set(
          next.avoided_ingredients.map((name) => dictionary.canonicalize(name)),
        ),
      ];
      next.allergies = [
        ...new Set(next.allergies.map((name) => dictionary.canonicalize(name))),
      ];
      if (next.allergies.length && !next.allergy_consent)
        return send(400, {
          code: "23514",
          message: "fixture allergy consent required",
        });
      if (!next.allergies.length) {
        next.allergy_consent = false;
        next.allergy_consent_at = null;
        next.allergy_notice_version = null;
      } else {
        next.allergy_consent_at ??= now;
        next.allergy_notice_version = 1;
      }
      next.completed_at =
        next.onboarding_status === "completed"
          ? (next.completed_at ?? now)
          : null;
      next.skipped_at =
        next.onboarding_status === "skipped" ? (next.skipped_at ?? now) : null;
      data.preferences = next;
      return send(
        201,
        req.headers.prefer?.includes("return=representation")
          ? next
          : undefined,
      );
    }
  }
  if (table === "rpc/import_browser_data") {
    const key = `${current.id}:${body.p_import_id}`;
    if (imports.has(key)) return send(200, { already_imported: true });
    const pantry = [
      ...new Set([
        ...data.pantry,
        ...body.p_pantry.map((n) => dictionary.canonicalize(n)),
      ]),
    ];
    if (pantry.length > 50)
      return send(400, { code: "23514", message: "fixture pantry limit" });
    data.pantry = pantry;
    data.saved = [...new Set([...data.saved, ...body.p_saved_recipe_ids])];
    imports.add(key);
    return send(200, { already_imported: false });
  }
  const filter = url.searchParams.get("user_id");
  if (filter && filter !== `eq.${current.id}`) return send(200, []);
  if (req.method === "GET") {
    if (table === "profiles") return send(200, [data.profile]);
    if (table === "pantry_items")
      return send(
        200,
        data.pantry.map((name) => ({ name })),
      );
    if (table === "saved_recipes")
      return send(
        200,
        data.saved.map((recipe_id) => ({ recipe_id })),
      );
  }
  if (req.method === "POST") {
    if (body.user_id !== current.id) return send(403, { code: "42501" });
    if (table === "profiles") data.profile.display_name = body.display_name;
    if (table === "pantry_items")
      data.pantry = [
        ...new Set([...data.pantry, dictionary.canonicalize(body.name)]),
      ];
    if (table === "saved_recipes")
      data.saved = [...new Set([...data.saved, body.recipe_id])];
    return send(201);
  }
  if (req.method === "DELETE") {
    if (table === "pantry_items") {
      const nameFilter = url.searchParams.get("name");
      data.pantry = data.pantry.filter((name) =>
        nameFilter
          ? `eq.${name}` !== nameFilter
          : `eq.${dictionary.key(name)}` !==
            url.searchParams.get("ingredient_key"),
      );
    }
    if (table === "saved_recipes")
      data.saved = data.saved.filter(
        (id) => `eq.${id}` !== url.searchParams.get("recipe_id"),
      );
    return send(204);
  }
  return send(404, { message: "Unknown fixture operation" });
});
server.listen(port, "127.0.0.1", () =>
  console.log("Auth integration HTTP fixture ready on loopback."),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => server.close(() => process.exit(0)));
