import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";
import { PAGE_ROUTE, PLUGIN_ID, PLUGIN_VERSION } from "./shared/types.js";

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Etiquetas ZPL",
  description: "Visualiza e edita etiquetas ZPL (Zebra) dos projetos e das tarefas, pelo desenho ou pelo código.",
  author: "Yuri Menezes",
  categories: ["ui", "workspace"],
  capabilities: [
    "projects.read", "project.workspaces.read", "issues.read", "issue.documents.read", "issue.documents.write",
    "ui.page.register", "ui.sidebar.register", "ui.detailTab.register",
  ],
  entrypoints: { worker: "./dist/worker.js", ui: "./dist/ui" },
  ui: {
    slots: [
      { type: "page", id: "zpl-page", displayName: "Etiquetas ZPL", routePath: PAGE_ROUTE, exportName: "LabelsPage" },
      { type: "sidebar", id: "zpl-link", displayName: "Etiquetas ZPL", exportName: "SidebarLink" },
      { type: "detailTab", id: "zpl-issue", displayName: "Etiquetas ZPL", exportName: "IssueLabelsTab", entityTypes: ["issue"] },
    ],
  },
};
export default manifest;
