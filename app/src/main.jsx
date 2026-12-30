import { render } from "preact";
import { App } from "./app.jsx";
import "./styles.css";
import "maplibre-gl/dist/maplibre-gl.css";

render(<App />, document.getElementById("app"));
