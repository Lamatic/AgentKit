export default {
  name: "ToR Fit Scorer",
  description: "Paste a consultancy Terms of Reference and a CV or firm profile to get evidence-backed, weighted scoring against the ToR's own evaluation criteria, a mandatory-requirement check, a Go / Go-with-fixes / No-go verdict, and a draft Expression of Interest.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Abdirisaq Macalin", email: "abdipilot@gmail.com" },
  tags: ["procurement", "consulting", "bid", "evaluation", "generative"],
  steps: [
    {
      id: "tor-fit-scorer",
      type: "mandatory" as const,
      envKey: "TOR_FIT_SCORER",
    },
  ],
  links: {
    demo: "",
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/tor-fit-scorer",
    deploy:
      "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Ftor-fit-scorer%2Fapps&env=TOR_FIT_SCORER,LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY&envDescription=Your%20Lamatic%20ToR%20Fit%20Scorer%20keys%20are%20required.",
    docs: "",
  },
};
