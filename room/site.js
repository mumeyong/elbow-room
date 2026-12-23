import { App } from "./js/app.js";
import { AssistantMount } from "./shared/assistant-mount.js";

await AssistantMount.start({
  greeting: "Tell me what you need and what you can spend. I measure the gap, ask the workshops you agree to, and draw what they offer in your room.",
  siteBase: new URL("./", import.meta.url).href,
  onAsked: (host, text) => App.page.assistantAsked(host, text),
});
