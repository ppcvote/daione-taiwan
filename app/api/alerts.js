import { handleAlertsRequest } from "../server/alerts-proxy.mjs";

export default function handler(req, res) {
  return handleAlertsRequest(req, res);
}
