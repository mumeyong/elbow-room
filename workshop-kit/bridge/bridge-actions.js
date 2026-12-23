// The questions other sites may ask this workshop. They show only what the public page
// shows, and change nothing, so every site may ask.
import { ShopActions } from "../js/shop-actions.js";

export function registerActions(actions) {
  for (const definition of ShopActions.definitions({ availability: "bridge", callerOrigins: ["*"] })) actions.register(definition);
}
