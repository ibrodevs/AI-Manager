"use server";

import { getSession } from "./auth";
import { can } from "./permissions";
import { djangoFetch, DjangoError } from "./django";
import { isDjango } from "./env";
import {
  attempt, card, catalog, detail, mapping, mutation, provider, sources,
  type Attempt, type Card, type Detail, type Mutation, type Outcome, type Problem, type Provider, type Source,
} from "./sync";

const root = "/communications/sync/";
const fail = (error: Problem) => ({ ok: false as const, error });
const ok = <T>(data: T) => ({ ok: true as const, data });
async function within<T>(scope: string, work: (companyId: string) => Promise<Outcome<T>>, fallback: Problem = "unavailable"): Promise<Outcome<T>> {
  try {
    if (!isDjango) return fail("unavailable");
    const session = await getSession();
    if (!session) return fail("session");
    const { member, companyId, supportMode } = session;
    if (scope !== companyId + ":" + member.id || supportMode || !can(member.role, "manage_integrations", member.permissions)) return fail("denied");
    return await work(companyId);
  } catch (e) {
    if (!(e instanceof DjangoError)) return fail(fallback);
    switch (e.status) {
      case 400: return fail("invalid");
      case 401: return fail("session");
      case 403: return fail("denied");
      case 404: return fail("missing");
      case 409: return fail("changed");
      case 429: return fail("rate");
      default: return fail(fallback);
    }
  }
}

export async function syncCatalog(scope: string) {
  return within<Card[]>(scope, async companyId =>
    ok(catalog.parse(await djangoFetch(root, { companyId })).items));
}

export async function readSync(scope: string, key: Provider, configured: boolean) {
  return within<{ detail: Detail | null; sources: Source[] }>(scope, async companyId => {
    if (!provider.safeParse(key).success) return fail("invalid");
    const path = root + key + "/";
    // A setup response can be lost after the server saved the connection.
    if (!configured) {
      const current = catalog.parse(await djangoFetch(root, { companyId })).items.find(c => c.provider === key);
      if (!current) return fail("missing");
      configured = current.state !== "not_configured";
    }
    const [row, list] = await Promise.all([
      configured ? djangoFetch(path, { companyId }) : null,
      djangoFetch(path + "sources/", { companyId }),
    ]);
    const data = configured ? detail.parse(row) : null;
    if (data && data.provider !== key) return fail("unavailable");
    return ok({ detail: data, sources: sources.parse(list).items });
  });
}

// Poll the scoped journal only. No credential, provider or transport parameter exists here.
export async function reloadJournal(scope: string, key: Provider) {
  return within<Detail>(scope, async companyId => {
    if (!provider.safeParse(key).success) return fail("invalid");
    const row = detail.parse(await djangoFetch(root + key + "/", { companyId }));
    return row.provider === key ? ok(row) : fail("unavailable");
  });
}

export async function syncAction(scope: string, key: Provider, change: Mutation) {
  return within<Attempt | null>(scope, async companyId => {
    const parsed = mutation.safeParse(change);
    if (!provider.safeParse(key).success || !parsed.success) return fail("invalid");
    const request = parsed.data;
    const path = root + key + "/";
    const send = (method: string, suffix = "", data?: object) =>
      djangoFetch(path + suffix, { method, companyId, body: data && JSON.stringify(data) });
    switch (request.action) {
      case "setup": {
        const row = card.parse(await send("PUT", "", { target: request.target }));
        if (row.provider !== key || row.state !== "prepared" || row.target !== request.target) return fail("uncertain");
        break;
      }
      case "disconnect":
        await send("DELETE");
        break;
      case "map": {
        const { localId, remoteId } = request;
        const row = mapping.parse(await send("POST", "mappings/", { localId, remoteId }));
        if (row.localId !== localId || row.remoteId !== remoteId) return fail("uncertain");
        break;
      }
      case "unmap":
        await send("DELETE", "mappings/" + request.mappingId + "/");
        break;
      case "review": {
        const { mappingId, expectedRevision, remoteVersion } = request;
        const row = detail.parse(await djangoFetch(path, { companyId }));
        const current = row.mappings.find(m => m.id === mappingId);
        if (row.provider !== key || row.revision !== expectedRevision || !current?.canReview || current.remoteVersion !== remoteVersion) return fail("changed");
        await send("POST", "mappings/" + mappingId + "/review/", { expectedRevision, remoteVersion });
        break;
      }
      case "attempt": {
        const { mappingId, expectedRevision, eventId, retryOf } = request;
        const row = attempt.parse(await send("POST", "attempts/", { mappingId, expectedRevision, eventId, retryOf }));
        return row.mappingId === mappingId && row.eventId === eventId ? ok(row) : fail("uncertain");
      }
    }
    return ok(null);
  }, "uncertain");
}
