// What this workshop's own assistant can do on this page.
import { App } from "./js/shop-page.js";
import { ShopActions } from "./js/shop-actions.js";

export function registerActions(actions) {
  for (const definition of ShopActions.definitions()) actions.register(definition);
  actions.register({
    name: "show_sizes",
    description: "Fill in this page's size form and show the drawings and prices for the visitor to see. Use the same values as website_find_pieces. Call it when the visitor has given a gap on this page.",
    effect: "write",
    inputSchema: ShopActions.NOTE,
    execute: (note) => App.page.showSizes(note),
  });
}
