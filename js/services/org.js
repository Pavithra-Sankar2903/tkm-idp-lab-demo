/** Organization helpers. Groups form a Backstage-style hierarchy; apps hang under teams. */

const TYPE_ORDER = { organization: 0, department: 1, "sub-department": 2, team: 3 };

/** Catalog domain labels map onto owning teams in the org chart. */
export const DOMAIN_TEAM_IDS = {
  AIDD: "grp-aidd",
  "Connected Apps": "grp-connected",
  Other: "grp-other",
};

export const OWNER_GROUP_LABELS = {
  "grp-aidd": "AIDD Engineering",
  "grp-connected": "Connected Apps",
  "grp-other": "Other Apps",
  "grp-platform": "Platform Admins",
};

export function teamIdForDomain(domain) {
  return DOMAIN_TEAM_IDS[domain] || DOMAIN_TEAM_IDS.Other;
}

export function normalizeGroup(group) {
  return {
    ...group,
    displayName: group.displayName || group.name,
    type: group.type || "team",
    parentId: group.parentId || "",
    memberIds: Array.isArray(group.memberIds) ? group.memberIds : [],
    locked: Boolean(group.locked),
  };
}

/** Inject the org chart when a saved snapshot still has a flat group list. */
export function ensureOrgGroups(groups, seedGroups) {
  const list = (Array.isArray(groups) ? groups : []).map(normalizeGroup);
  const byId = new Map(list.map((group) => [group.id, group]));
  const seedIds = new Set(seedGroups.map((group) => group.id));
  const orgRoot = seedGroups.find((group) => group.type === "organization");

  /* Already hierarchical: keep custom groups and fill in any new seed teams. */
  if (list.some((group) => group.type === "organization")) {
    const missing = seedGroups
      .filter((seed) => !byId.has(seed.id))
      .map((seed) => normalizeGroup(seed));
    return missing.length ? [...list, ...missing] : list;
  }

  const merged = seedGroups.map((seed) => {
    const existing = byId.get(seed.id);
    if (!existing) return normalizeGroup(seed);
    return normalizeGroup({
      ...seed,
      memberIds: existing.memberIds.length ? existing.memberIds : seed.memberIds,
      description: existing.description || seed.description,
    });
  });
  const extras = list
    .filter((group) => !seedIds.has(group.id))
    .map((group) => normalizeGroup({
      ...group,
      parentId: group.parentId || orgRoot?.id || "",
    }));
  return [...merged, ...extras];
}

export function childrenOf(groups, parentId) {
  return groups
    .filter((group) => (group.parentId || "") === (parentId || ""))
    .sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) || a.displayName.localeCompare(b.displayName));
}

export function groupPath(groups, groupId) {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const parts = [];
  let current = byId.get(groupId);
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    parts.unshift(current.displayName || current.name);
    current = current.parentId ? byId.get(current.parentId) : null;
  }
  return parts;
}

export function teamsForUser(groups, userId) {
  return groups.filter((group) => group.type === "team" && group.memberIds.includes(userId));
}

export function resolveOwnerGroup(groups, domain, ownerGroupId = "") {
  const byId = new Map(groups.map((group) => [group.id, group]));
  if (ownerGroupId && byId.has(ownerGroupId)) return byId.get(ownerGroupId);
  return byId.get(teamIdForDomain(domain)) || null;
}

/** Ensure every application has an owning team for the org chart. */
export function ensureAppOrg(apps, groups) {
  return (Array.isArray(apps) ? apps : []).map((app) => {
    const group = resolveOwnerGroup(groups, app.domain, app.ownerGroupId);
    if (!group) return app;
    if (app.ownerGroupId === group.id && app.ownerGroupName === (group.displayName || group.name)) return app;
    return {
      ...app,
      ownerGroupId: group.id,
      ownerGroupName: group.displayName || group.name,
    };
  });
}

export function appsForGroup(apps, groupId) {
  return apps
    .filter((app) => app.ownerGroupId === groupId)
    .sort((a, b) => Number(b.pilot) - Number(a.pilot) || a.name.localeCompare(b.name));
}

/** Ancestor ids that should appear when rendering an application org tree. */
export function groupIdsWithApps(groups, apps) {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const keep = new Set();
  for (const app of apps) {
    let current = byId.get(app.ownerGroupId);
    const seen = new Set();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      keep.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : null;
    }
  }
  return keep;
}
