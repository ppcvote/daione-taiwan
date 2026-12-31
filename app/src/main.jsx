import { render } from "preact";
import { App } from "./app.jsx";
import { startServiceWorkerUpdates } from "./sw-update.js";
import "./styles.css";

render(<App />, document.getElementById("app"));
startServiceWorkerUpdates();
