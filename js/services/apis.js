/**
 * Application APIs in the Backstage catalog sense:
 * components provide and consume API entities (OpenAPI / GraphQL / asyncapi).
 * See https://demo.backstage.io/ catalog API entities.
 */
import { env } from "../env.js";

const UI_STACKS = new Set(["frontend-angular", "frontend-react", "nextjs"]);

function titleCase(slug) {
  return String(slug || "")
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function openApiDefinition(appName, paths) {
  const pathBlock = paths.map(([path, summary]) => `  ${path}:
    get:
      summary: ${summary}
      responses:
        "200":
          description: OK`).join("\n");
  return `openapi: 3.0.3
info:
  title: ${appName} API
  version: 1.0.0
  description: Catalog API for ${appName} (NH44 IDP mock)
servers:
  - url: https://api.${env.githubOrg}.example/${appName}
paths:
${pathBlock}
`;
}

function graphqlDefinition(appName) {
  return `type Query {
  health: String!
  ${appName.replace(/[^a-zA-Z0-9]/g, "_")}: ServiceInfo
}

type ServiceInfo {
  id: ID!
  name: String!
  status: String!
}
`;
}

/** Build providesApis / consumesApis for a catalog application. */
export function buildApisForApp(spec) {
  if (Array.isArray(spec.providesApis) || Array.isArray(spec.consumesApis)) {
    return {
      providesApis: spec.providesApis || [],
      consumesApis: spec.consumesApis || [],
    };
  }

  const name = spec.name || spec.slug;
  const label = titleCase(spec.slug);
  const isUi = UI_STACKS.has(spec.stackKind) || spec.target === "None";
  const owner = spec.ownerKey || "pavithra";

  if (isUi) {
    const apiName = `${spec.slug.replace(/-ui$/, "")}-api`;
    return {
      providesApis: [],
      consumesApis: [
        {
          name: apiName,
          title: `${titleCase(apiName.replace(/-api$/, ""))} API`,
          type: "openapi",
          lifecycle: "production",
          description: `HTTP API consumed by the ${label} UI.`,
          owner,
          definition: openApiDefinition(apiName, [
            ["/api/health", "Service health"],
            ["/api/items", "List items for the UI"],
          ]),
        },
      ],
    };
  }

  const paths = apiPathsFor(spec);
  const provided = [{
    name: `${spec.slug}-api`,
    title: `${label} API`,
    type: spec.stackKind?.includes("datahub") || spec.slug === "datahub" ? "asyncapi" : "openapi",
    lifecycle: spec.pilot ? "experimental" : "production",
    description: `Primary API provided by ${name}. ${spec.summary || ""}`.trim(),
    owner,
    definition: spec.slug === "datahub"
      ? `asyncapi: 2.6.0
info:
  title: ${label} Events
  version: 1.0.0
channels:
  ${spec.slug}.events:
    subscribe:
      summary: Downstream event stream
`
      : openApiDefinition(name, paths),
  }];

  /* Some services also expose a secondary contract, like the Backstage demo catalog. */
  if (spec.pilot || spec.domain === "Connected Apps") {
    provided.push({
      name: `${spec.slug}-graphql`,
      title: `${label} GraphQL`,
      type: "graphql",
      lifecycle: "production",
      description: `GraphQL facade for ${name}.`,
      owner,
      definition: graphqlDefinition(spec.slug),
    });
  }

  const consumes = [];
  if (spec.auth && spec.auth !== "N/A") {
    consumes.push({
      name: "entra-token-api",
      title: "Entra token API",
      type: "openapi",
      lifecycle: "production",
      description: "Identity token introspection used by plant and connected apps.",
      owner: "admin",
      definition: openApiDefinition("entra-token", [
        ["/oauth2/v2.0/token", "Issue access token"],
        ["/oidc/userinfo", "Resolve signed-in profile"],
      ]),
    });
  }
  if (spec.domain === "Connected Apps" && spec.slug !== "datahub") {
    consumes.push({
      name: "datahub-api",
      title: "Datahub API",
      type: "openapi",
      lifecycle: "production",
      description: "Event and data hub API consumed by connected experiences.",
      owner: "rashi",
      definition: openApiDefinition("datahub", [
        ["/api/events", "Publish or read events"],
        ["/api/streams", "List stream bindings"],
      ]),
    });
  }

  return { providesApis: provided, consumesApis: consumes };
}

function apiPathsFor(spec) {
  const base = [
    ["/api/health", "Liveness and readiness"],
    ["/api/items", `List ${spec.name || spec.slug} records`],
    [`/api/${spec.slug}/status`, "Operational status"],
  ];
  if (spec.slug === "qprms") {
    return [
      ["/api/health", "Liveness and readiness"],
      ["/api/passes", "List gate passes"],
      ["/api/passes/{id}", "Get a gate pass"],
      ["/api/vehicles", "List vehicles at the gate"],
    ];
  }
  if (spec.domain === "AIDD") {
    base.push([`/api/${spec.jira?.toLowerCase() || "records"}`, "Domain records"]);
  }
  return base;
}

/** Backfill APIs on apps saved before this feature existed. */
export function ensureAppApis(apps) {
  return (Array.isArray(apps) ? apps : []).map((app) => {
    if (Array.isArray(app.providesApis) && Array.isArray(app.consumesApis)) return app;
    const built = buildApisForApp(app);
    return { ...app, ...built };
  });
}
