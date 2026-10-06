/**
 * Portal settings. Credentials stay in Backstage app-config.yaml.
 * This screen only shows connection status and mock-local preferences.
 */
import { el } from "../dom.js";
import { commit, getState, resetDemo } from "../store.js";
import { requestRefresh } from "../bus.js";
import { can } from "../rbac.js";
import { env } from "../env.js";
import { addDomain, listDomains, renameDomain } from "../services/domains.js";
import { pageHeader, field, guardButton } from "../components/ui.js";
import { confirmModal, openModal } from "../components/modal.js";
import { toast } from "../components/toast.js";

const PLUGINS = [
  ["Microsoft Entra ID", "Sign-in"],
  ["GitHub", `Catalog and source for ${env.githubOrg}`],
  ["GitHub Actions", "Continuous integration"],
  ["Argo CD", `Continuous delivery for EKS, project ${env.argoProject}`],
  ["AWS", "Read EKS, Lambda, and Kinesis"],
  ["Grafana", "Dashboards"],
  ["OpenTelemetry", "Traces and metrics pipeline"],
  ["Prometheus", "Scrapes the OpenTelemetry exporter"],
  ["CodeQL", "Code scanning"],
  ["JFrog", "Container artifacts"],
  ["Jira", env.jiraSite],
  ["Confluence", `Space ${env.confluenceSpace}`],
];

export function render(container) {
  const state = getState();
  const admin = can("settings", "update");
  container.replaceChildren(
    pageHeader("Settings", "Connection status, assessment, domains, and demo data for the Internal Developer Portal."),
    el("section", { class: "card stack" }, [
      el("h2", {}, "Connected plugins"),
      el("p", { class: "hint" }, "Status is read-only. Tokens, PATs, and client secrets stay in app-config.yaml. This portal does not collect them."),
      el("div", { class: "table-wrap" }, el("table", {}, [
        el("tbody", {}, PLUGINS.map(([name, detail]) => el("tr", {}, [
          el("td", {}, name),
          el("td", {}, detail),
          el("td", {}, "Connected"),
        ]))),
      ])),
    ]),
    domainSection(admin),
    el("section", { class: "card stack" }, [
      el("h2", {}, "Assessment"),
      el("p", { class: "hint" }, "Rule-based is the default. Ollama can be selected, and the test shows that this browser cannot reach it."),
      field("Mode", el("select", {
        value: state.settings.assessmentMode,
        disabled: !admin,
        onChange: (event) => save({ assessmentMode: event.target.value }, "Assessment mode", event.target.value),
      }, [el("option", { value: "rule-based" }, "Rule-based"), el("option", { value: "ollama" }, "Local Ollama")])),
      field("Ollama endpoint", el("input", {
        value: state.settings.ollamaEndpoint,
        disabled: !admin,
        onChange: (event) => save({ ollamaEndpoint: event.target.value }, "Ollama endpoint", event.target.value),
      })),
      guardButton("Test Ollama", "settings", "update", "", () => {
        commit((current) => { current.settings.ollamaStatus = "unreachable"; }, {
          action: "Ollama test",
          detail: "Not reachable. Assessment stays rule-based.",
          module: "settings",
        });
        toast("Ollama is not reachable from this mockup. Assessment stays rule-based.", "bad");
      }),
    ]),
    el("section", { class: "card stack" }, [
      el("h2", {}, "Grafana embed"),
      el("p", { class: "hint" }, "Leave this blank to use the in-portal panels. A base URL adds an iframe and is not a secret."),
      field("Base URL", el("input", {
        value: state.settings.grafanaBaseUrl,
        placeholder: "https://grafana.example",
        disabled: !admin,
        onChange: (event) => save({ grafanaBaseUrl: event.target.value.trim() }, "Grafana base URL", event.target.value.trim() || "cleared"),
      })),
    ]),
    el("section", { class: "card stack" }, [
      el("h2", {}, "Demo data"),
      el("p", { class: "hint" }, "Reset returns the 14 assessed applications, clears onboarded examples, and asks for Entra ID sign-in again."),
      guardButton("Reset demo data", "settings", "update", "btn-danger", () => {
        confirmModal({
          title: "Reset demo data",
          body: "The catalog returns to the solution-document portfolio. This browser's saved changes are removed.",
          confirmLabel: "Reset",
          danger: true,
          onConfirm: () => {
            resetDemo();
            location.hash = "#/login";
            location.reload();
          },
        });
      }),
    ]),
  );
}

function domainSection(admin) {
  const domains = listDomains();
  const input = el("input", {
    type: "text",
    placeholder: "Domain name",
    "aria-label": "New domain",
    disabled: !admin,
  });
  return el("section", { class: "card stack" }, [
    el("h2", {}, "Domains"),
    el("p", { class: "hint" }, "Add or rename domains used when an application or template service is onboarded. Delete is not available yet."),
    el("ul", { class: "domain-list" }, domains.map((domain) => el("li", {}, [
      el("span", {}, domain),
      guardButton("Rename", "settings", "update", "btn-ghost btn-sm", () => openRenameDomain(domain)),
    ]))),
    el("div", { class: "cluster" }, [
      input,
      guardButton("Add domain", "settings", "update", "btn-primary", () => {
        const error = addDomain(input.value);
        if (error) {
          toast(error, "bad");
          return;
        }
        input.value = "";
        requestRefresh();
      }),
    ]),
  ]);
}

/** Modal to rename a domain without removing it from the catalog. */
function openRenameDomain(domain) {
  const input = el("input", {
    type: "text",
    value: domain,
    "aria-label": "Renamed domain",
  });
  openModal({
    title: "Rename domain",
    body: el("div", { class: "stack" }, [
      el("p", { class: "hint" }, `Current name: ${domain}`),
      field("New name", input),
    ]),
    actions: (close) => [
      el("button", { type: "button", class: "btn btn-ghost", onClick: close }, "Cancel"),
      el("button", {
        type: "button",
        class: "btn btn-primary",
        onClick: () => {
          const error = renameDomain(domain, input.value);
          if (error) {
            toast(error, "bad");
            return;
          }
          toast(`Domain renamed to ${input.value.trim()}.`);
          close();
          requestRefresh();
        },
      }, "Save"),
    ],
  });
  queueMicrotask(() => {
    input.focus();
    input.select();
  });
}

function save(partial, action, detail) {
  commit((state) => { Object.assign(state.settings, partial); }, { action, detail, module: "settings" });
}
