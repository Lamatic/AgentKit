// Model config: extract-criteria
// Set credentialId / credential_name to your own provider credential in Lamatic Studio.

export const generativeModelName = [
  {
    type: "generator/text",
    params: {},
    configName: "configA",
    model_name: "gemini/gemini-3.5-flash-lite",
    credentialId: "",
    provider_name: "gemini",
    credential_name: ""
  }
];

export default { generativeModelName };
