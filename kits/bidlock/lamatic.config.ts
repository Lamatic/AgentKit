export default {
  name: "BidLock: Evidence-Locked RFP Compliance",
  description: "Shreds an RFP into an atomic compliance matrix, traces every requirement to verbatim proposal evidence that a deterministic Evidence Lock verifies, and drafts guarded fixes for every gap before you submit.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Tanisha Agrawal", email: "b24es1016@iitj.ac.in" },
  tags: ["compliance", "procurement", "rfp", "document-analysis", "verification", "agentic"],
  steps: [
    {
      id: "bidlock-extract-requirements",
      type: "mandatory" as const,
      envKey: "BIDLOCK_EXTRACT_REQUIREMENTS",
    },
    {
      id: "bidlock-trace-evidence",
      type: "mandatory" as const,
      envKey: "BIDLOCK_TRACE_EVIDENCE",
      prerequisiteSteps: ["bidlock-extract-requirements"],
    },
    {
      id: "bidlock-draft-remediation",
      type: "mandatory" as const,
      envKey: "BIDLOCK_DRAFT_REMEDIATION",
      prerequisiteSteps: ["bidlock-trace-evidence"],
    },
  ],
  links: {
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/bidlock",
    deploy:
      "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Fbidlock%2Fapps&env=LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY,BIDLOCK_EXTRACT_REQUIREMENTS,BIDLOCK_TRACE_EVIDENCE,BIDLOCK_DRAFT_REMEDIATION&envDescription=Lamatic%20project%20credentials%20and%20the%20three%20BidLock%20flow%20IDs",
    docs: "https://lamatic.ai/docs",
  },
};
