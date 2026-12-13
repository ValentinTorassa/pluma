import type { TenantAgents } from "../types";
import { config } from "./config";
import { messages } from "./messages";

/**
 * /llms.txt (src/lib/agents.ts): los artículos y, al final, el link a la
 * página de la autora. Sin Apuntes y sin figuras. /llms-full.txt y
 * /articulo/<slug>.md son de la feature `agentAccess`, que este tenant no tiene.
 */
export const agents: TenantAgents = {
  issuesTitle: null,
  about: {
    title: messages.about.title,
    links: [{ title: config.author.name, url: "/acerca" }],
  },
  figures: {},
};
