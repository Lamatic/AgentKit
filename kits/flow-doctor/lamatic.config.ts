export default {
  name: "Flow Doctor",
  description: "Finds the wiring mistakes that let a Lamatic flow test green while returning empty or wrong output, then checks real outputs against expected answers.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Sharif Amlani", email: "sharifocc@gmail.com" },
  tags: ["testing", "quality", "lint", "developer-tools"],
  steps: [
    { id: "flow-doctor-audit", type: "mandatory" as const, envKey: "FLOW_DOCTOR_AUDIT" },
    { id: "flow-doctor-check", type: "mandatory" as const, envKey: "FLOW_DOCTOR_CHECK" }
  ],
  links: {
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/flow-doctor",
    deploy: "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Fflow-doctor%2Fapps&env=FLOW_DOCTOR_AUDIT,FLOW_DOCTOR_CHECK,LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY&envDescription=Lamatic%20API%20credentials%20and%20the%20IDs%20of%20the%20two%20Flow%20Doctor%20flows.",
    docs: "https://lamatic.ai/docs"
  }
};
