// Copied next to Nitro's prebuilt entry only for the protected QA deployment.
import app from "./index.mjs";
import { privateQaGate } from "./private-qa-gate.mjs";

export default {
  fetch(request, env, ctx) {
    return privateQaGate(request, env, () => app.fetch(request, env, ctx));
  },
};
