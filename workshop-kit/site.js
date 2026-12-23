import { AssistantMount } from "./shared/assistant-mount.js";
import { WORKSHOP } from "./workshop.js";

await AssistantMount.start({
  greeting: `Hello from ${WORKSHOP.name}. Give me the size of your gap and I can tell you what we would make for it, and what it costs.`,
  siteBase: new URL("./", import.meta.url).href,
});
