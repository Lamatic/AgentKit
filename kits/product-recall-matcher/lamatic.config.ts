export default {
  name: "Product Recall Matcher",
  description: "Checks a shop's stock list against U.S. CPSC product recalls. Code finds candidate recalls and checks identifiers, an LLM judges each match, and an evidence lock rejects any match it cannot verify, so every flag links to a real recall notice.",
  version: "1.0.0",
  type: "template",
  author: {
    "name": "Pankhi Shukla",
    "email": "shukla.pankhi@gmail.com"
  },
  tags: [
    "product-safety",
    "recalls",
    "cpsc",
    "retail",
    "ecommerce",
    "inventory",
    "compliance",
    "deterministic"
  ],
  steps: [
    {
      id: "product-recall-matcher",
      type: "mandatory"
    }
  ],
  links: {
    "github": "https://github.com/Lamatic/AgentKit/tree/main/kits/product-recall-matcher"
  }
};
