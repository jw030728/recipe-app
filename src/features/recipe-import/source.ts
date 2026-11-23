export type ImportSource = {
  url: string;
  site: string;
  author: string;
  yield: string;
  prepTime: string;
  cookTime: string;
};
export function importSource(input: unknown): ImportSource {
  if (!input || typeof input !== "object")
    throw Error("출처 정보를 확인해 주세요.");
  const s = input as ImportSource;
  for (const [key, max] of [
    ["url", 2048],
    ["site", 200],
    ["author", 300],
    ["yield", 100],
    ["prepTime", 80],
    ["cookTime", 80],
  ] as const)
    if (typeof s[key] !== "string" || s[key].length > max)
      throw Error("출처 정보를 확인해 주세요.");
  const u = new URL(s.url);
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
    throw Error("출처 URL을 확인해 주세요.");
  return {
    url: u.href,
    site: s.site,
    author: s.author,
    yield: s.yield,
    prepTime: s.prepTime,
    cookTime: s.cookTime,
  };
}
