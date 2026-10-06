/** Catalog domains used when an application is onboarded. */
import { commit, getState } from "../store.js";
import { OWNER_GROUP_LABELS, teamIdForDomain } from "./org.js";

export const DEFAULT_DOMAINS = ["AIDD", "Other", "Connected Apps"];

export function listDomains(state = getState()) {
  const stored = state.settings?.domains;
  if (!Array.isArray(stored)) return [...DEFAULT_DOMAINS];
  const names = stored.map((item) => String(item).trim()).filter(Boolean);
  return names.length ? names : [...DEFAULT_DOMAINS];
}

export function addDomain(name) {
  const value = name.trim();
  if (!value) return "Enter a domain name.";
  if (listDomains().some((item) => item.toLowerCase() === value.toLowerCase())) return "That domain is already in the list.";
  commit((state) => {
    state.settings.domains = [...listDomains(state), value];
  }, { action: "Domain added", detail: value, module: "settings" });
  return "";
}

/** Rename a domain and update applications that still use the old name. */
export function renameDomain(oldName, newName) {
  const value = String(newName || "").trim();
  if (!value) return "Enter a domain name.";
  const domains = listDomains();
  if (!domains.includes(oldName)) return "That domain is not in the list.";
  if (value === oldName) return "";
  if (domains.some((item) => item.toLowerCase() === value.toLowerCase())) return "That domain is already in the list.";
  commit((state) => {
    state.settings.domains = listDomains(state).map((item) => (item === oldName ? value : item));
    state.apps.forEach((app) => {
      if (app.domain !== oldName) return;
      app.domain = value;
      const groupId = teamIdForDomain(value);
      app.ownerGroupId = groupId;
      app.ownerGroupName = OWNER_GROUP_LABELS[groupId] || value;
    });
  }, { action: "Domain renamed", detail: `${oldName} → ${value}`, module: "settings" });
  return "";
}

/** Reserved for a later release. Domains are add/rename only for now. */
export function removeDomain(name) {
  const domains = listDomains();
  if (domains.length <= 1) return "Keep at least one domain.";
  commit((state) => {
    state.settings.domains = listDomains(state).filter((item) => item !== name);
  }, { action: "Domain removed", detail: name, module: "settings" });
  return "";
}
