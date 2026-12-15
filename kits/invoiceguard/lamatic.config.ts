export default {
  name: "InvoiceGuard",
  description:
    "Checks a vendor invoice against the purchase order and goods receipt before you pay it. Code does the three-way match and the GST checks (GSTIN checksum, IGST vs CGST+SGST, slab maths), and an LLM explains the result and drafts the email to the vendor.",
  version: "1.0.0",
  type: "kit" as const,
  author: { name: "Rahul Ranjan", email: "ranjanr24@iitk.ac.in" },
  tags: ["finance", "accounts-payable", "invoice", "gst", "india", "three-way-match", "structured-output"],
  steps: [
    {
      id: "invoice-audit",
      type: "mandatory" as const,
      envKey: "INVOICE_AUDIT_FLOW_ID",
    },
  ],
  links: {
    github: "https://github.com/Lamatic/AgentKit/tree/main/kits/invoiceguard",
    deploy:
      "https://vercel.com/new/clone?repository-url=https://github.com/Lamatic/AgentKit&root-directory=kits%2Finvoiceguard%2Fapps&env=INVOICE_AUDIT_FLOW_ID,LAMATIC_API_URL,LAMATIC_PROJECT_ID,LAMATIC_API_KEY&envDescription=Lamatic%20keys%20and%20the%20deployed%20invoice-audit%20flow%20ID",
    docs: "https://lamatic.ai/docs",
  },
};
