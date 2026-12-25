export default {
  name: "Metric Root-Cause Agent",
  description: "Explains why revenue changed between two months by drilling into a Postgres database by region, category, channel and product.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "GAURAV JADLI", email: "gjadli22comp@student.mes.ac.in" },
  tags: ["analytics", "postgres", "root-cause"],
  steps: [
    { id: "kpi-investigator", type: "mandatory" as const, envKey: "LAMATIC_FLOW_ID" }
  ],
  links: {
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/metric-root-cause-agent",
    deploy: "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits/metric-root-cause-agent/apps&env=LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY,LAMATIC_FLOW_ID"
  }
};
