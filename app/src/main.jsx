import { render } from "preact";
import { App } from "./app.jsx";
import { startServiceWorkerUpdates } from "./sw-update.js";
import "./styles.css";
import "maplibre-gl/dist/maplibre-gl.css";

render(<App />, document.getElementById("app"));
startServiceWorkerUpdates();
