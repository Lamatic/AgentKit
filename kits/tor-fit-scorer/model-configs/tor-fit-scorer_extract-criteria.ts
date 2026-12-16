// Model config: extract-criteria
// Set credentialId / credential_name to your own provider credential in Lamatic Studio.

export const generativeModelName = [
  {
    type: "generator/text",
    params: {},
    configName: "configA",
    model_name: "gemini/gemini-2.5-flash",
    credentialId: "",
    provider_name: "gemini",
    credential_name: ""
  }
];

export default { generativeModelName };
