export default {
  name: "Rubric Evidence Checker",
  description:
    "Checks a student's draft against the assignment rubric before submission. For every criterion it says met, partial or missing, quotes the exact line of the draft that proves it, and the app verifies each quote really exists in the draft before counting it.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Man Pratap Singh Shekhawat", email: "manpratapsinghshekhawat11@gmail.com" },
  tags: ["education", "students", "writing", "feedback", "rubric"],
  steps: [
    { id: "rubric-check", type: "mandatory" as const, envKey: "RUBRIC_CHECK_FLOW_ID" },
    // without it the app works the same, only the "Let the AI read it" button is gone
    { id: "rubric-read", type: "optional" as const, envKey: "RUBRIC_READ_FLOW_ID" },
  ],
  links: {
    demo: "https://rubric-evidence-checker.vercel.app",
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/rubric-evidence-checker",
    deploy:
      "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Frubric-evidence-checker%2Fapps&env=RUBRIC_CHECK_FLOW_ID,LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY&envDescription=Lamatic%20project%20credentials%20and%20the%20rubric-check%20flow%20ID&envLink=https://github.com/Lamatic/AgentKit/tree/main/kits/rubric-evidence-checker",
  },
};
