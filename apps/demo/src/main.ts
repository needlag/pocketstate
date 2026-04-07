import "./styles.css";
import { mountApp } from "./app";

function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}

const root = document.querySelector<HTMLElement>("#app");

if (!root) {
  throw new Error("Demo root element was not found.");
}

mountApp(root);
registerServiceWorker();
