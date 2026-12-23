// Starts the assistant in a page's assistant section. The room and the workshops share
// it. It follows the agentify-website skill's site.js: no action on these sites is
// irreversible, so there is no confirmation dialog of its own, only the partner card.
export class AssistantMount {
  /**
   * Boot the runtime.
   *
   * :param options: greeting, the first chat message; siteBase, the folder that holds
   *   agent-manifest.json; onAsked, called with (host, request) when the visitor lets a
   *   request go to another site.
   * :return: The runtime's engine, or null when it could not start.
   */
  static async start({ greeting, siteBase, onAsked = null }) {
    const status = document.querySelector("#assistant-status");
    try {
      const { boot } = await import("../runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
      AssistantMount.engine = engine;
      const card = engine.onConsent;
      engine.onConsent = async (info) => {
        const answer = card(info);
        AssistantMount.focusCard();
        const decision = await answer;
        AssistantMount.keepFocusInChat();
        return decision;
      };
      if (onAsked) AssistantMount.watchCalls(engine, onAsked);
      const waiting = AssistantMount.needsKey(engine);
      status.textContent = waiting ? "To use the assistant, add your own AI provider key under AI model settings. Everything else on this page works without one." : "The assistant is connected to this page.";
      status.dataset.state = waiting ? "waiting" : "ready";
      if (!waiting) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = greeting;
      }
      return engine;
    } catch (error) {
      status.textContent = "The assistant could not load. Everything else on this page still works.";
      status.dataset.state = "failed";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /** The same test as the runtime's "API key required" badge. */
  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Report every request that really goes to another site, including those the visitor
   * chose to always allow, which show no card.
   */
  static watchCalls(engine, onAsked) {
    engine.trace.addEventListener("event", ({ detail }) => {
      if (detail.kind !== "remote_call" || detail.phase !== "start") return;
      onAsked(detail.peerOrigin, detail.requestPayload?.user_message?.text || "");
    });
  }

  /** Name the newest consent card for screen readers and move focus to its title. */
  static focusCard() {
    const card = [...document.querySelectorAll("#ns-msgs .ns-consent")].at(-1);
    const title = card?.querySelector(".ns-consent-title");
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) document.querySelector("#ns-input")?.focus();
  }
}
