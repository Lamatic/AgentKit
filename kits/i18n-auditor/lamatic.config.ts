export default {
  name: "i18n Auditor",
  description:
    "Audits a translated locale file against its source before release: code checks keys, placeholders, markup, ICU plural categories, length and glossary terms; an agent reviews meaning, omissions, terminology and tone, and its suggestions are verified so they never break a placeholder.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Manmohan Radhesham Zanwar", email: "zanwarmanmohan@gmail.com" },
  tags: ["i18n", "localization", "translation", "developer-tools", "quality"],
  steps: [
    { id: "translation-review", type: "mandatory" as const, envKey: "TRANSLATION_REVIEW_FLOW_ID" },
  ],
  links: {
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/i18n-auditor",
    deploy:
      "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Fi18n-auditor%2Fapps&env=TRANSLATION_REVIEW_FLOW_ID,LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY&envDescription=Lamatic%20project%20credentials%20and%20the%20translation-review%20flow%20ID&envLink=https://github.com/Lamatic/AgentKit/tree/main/kits/i18n-auditor",
  },
};
